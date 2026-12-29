
import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import prisma from "../lib/prisma.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  publishOrderStatus,
  subscribeToOrder,
} from "../services/orderEvents.js";

const router = Router();

const HIGH_VALUE_THRESHOLD = 2000;

// GET /api/orders - the signed-in user's order history.
router.get("/", authenticate, async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.user!.id },
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    // Order rows don't store the restaurant, so look it up from the dishes.
    const dishes = await prisma.dish.findMany({
      where: { id: { in: orders.flatMap((o) => o.items.map((i) => i.dishId)) } },
      select: { id: true, restaurant: { select: { name: true } } },
    });
    const names = new Map(dishes.map((d) => [d.id, d.restaurant.name]));

    return res.json({
      orders: orders.map((o) => ({ ...o, restaurant: names.get(o.items[0]?.dishId) })),
    });
  } catch (error) {
    console.error("Order history failed:", error);
    return res.status(500).json({ error: "Failed to retrieve order history" });
  }
});

// GET /api/orders/:id/events
// Authenticated live order-status stream.
router.get("/:id/events", authenticate, async (req, res) => {
  try {
    const orderId = String(req.params.id);

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: req.user!.id,
      },
      select: {
        id: true,
        status: true,
        updatedAt: true,
      },
    });

    if (!order) {
      return res.status(404).json({
        error: "Order not found",
      });
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    // Send the current status immediately after connecting.
    res.write(
      `event: order_status\n data: ${JSON.stringify({
        orderId: order.id,
        status: order.status,
        updatedAt: order.updatedAt.toISOString(),
      })}\n\n`.replace("\n data:", "\ndata:")
    );

    const unsubscribe = subscribeToOrder(orderId, (event) => {
      res.write(
        `event: order_status\ndata: ${JSON.stringify(event)}\n\n`
      );
    });

    // Keep the connection alive.
    const heartbeat = setInterval(() => {
      res.write(": keep-alive\n\n");
    }, 20_000);

    req.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  } catch (error) {
    console.error("Order event stream failed:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        error: "Failed to start order event stream",
      });
    }

    res.end();
  }
});

// Normalize allergen names consistently.
function normalizeAllergen(value: string): string {
  const normalized = value
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");

  const aliases: Record<string, string> = {
    peanuts: "peanut",
    peanut: "peanut",
    tree_nuts: "tree_nut",
    tree_nut: "tree_nut",
  };

  return aliases[normalized] ?? normalized;
}

// Revalidate each dish against the user's current profile.
function getDishRestrictionError(
  user: { diet: string; allergens: string[] },
  dish: {
    vegType: string;
    jainFriendly: boolean;
    allergens: string[];
  }
): string | null {
  const allowed =
    user.diet === "veg"
      ? dish.vegType === "veg"
      : user.diet === "jain"
      ? dish.vegType === "veg" && dish.jainFriendly
      : user.diet === "eggetarian"
      ? dish.vegType === "veg" || dish.vegType === "egg"
      : true;

  if (!allowed) {
    return "Dish does not match your dietary preference";
  }

  const restricted = new Set(user.allergens.map(normalizeAllergen));

  const conflicts = [
    ...new Set(
      dish.allergens
        .map(normalizeAllergen)
        .filter((allergen) => restricted.has(allergen))
    ),
  ];

  if (conflicts.length > 0) {
    return `Dish contains your restricted allergens: ${conflicts.join(", ")}`;
  }

  return null;
}

// POST /api/orders/preview
router.post("/preview", authenticate, async (req, res) => {
  try {
    const user = req.user!;

    const cart = await prisma.cart.findUnique({
      where: { userId: user.id },
      include: { items: true },
    });

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({
        error: "Your cart is empty",
      });
    }

    const dishes = await prisma.dish.findMany({
      where: {
        id: {
          in: cart.items.map((item) => item.dishId),
        },
      },
      include: { restaurant: true },
    });

    if (dishes.length !== cart.items.length) {
      return res.status(400).json({
        error: "Some cart items are no longer available",
      });
    }

    const restaurantId = dishes[0].restaurantId;

    if (dishes.some((dish) => dish.restaurantId !== restaurantId)) {
      return res.status(400).json({
        error: "Cart contains multiple restaurants",
      });
    }

    if (dishes.some((dish) => !dish.restaurant.isOpen)) {
      return res.status(400).json({
        error: "Restaurant is currently closed",
      });
    }

    // Recheck dietary and allergen restrictions at preview.
    for (const dish of dishes) {
      const restrictionError = getDishRestrictionError(user, dish);

      if (restrictionError) {
        return res.status(400).json({
          error: restrictionError,
          dishId: dish.id,
          dishName: dish.name,
        });
      }
    }

    const items = cart.items.map((item) => {
      const dish = dishes.find((d) => d.id === item.dishId)!;

      return {
        dishId: dish.id,
        dishName: dish.name,
        quantity: item.quantity,
        unitPrice: dish.price,
        subtotal: dish.price * item.quantity,
      };
    });

    const totalAmount = items.reduce(
      (sum, item) => sum + item.subtotal,
      0
    );

    const cartSnapshot = JSON.stringify(
      [...items].sort((a, b) => a.dishId.localeCompare(b.dishId))
    );

    const confirmationId = randomUUID();

    await prisma.confirmation.create({
      data: {
        id: confirmationId,
        userId: user.id,
        cartSnapshot,
        totalAmount,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });

    return res.json({
      message: "Order preview generated. Confirmation required.",
      restaurant: dishes[0].restaurant.name,
      items,
      totalAmount,
      confirmationId,
      expiresInSeconds: 300,
      requiresAdditionalConfirmation:
        totalAmount > HIGH_VALUE_THRESHOLD,
      ...(totalAmount > HIGH_VALUE_THRESHOLD
        ? {
            additionalConfirmationMessage:
              "This order exceeds ₹2,000. Explicit additional confirmation is required before placement.",
          }
        : {}),
    });
  } catch (error) {
    console.error("Order preview failed:", error);

    return res.status(500).json({
      error: "Failed to preview order",
    });
  }
});

const placeOrderSchema = z.object({
  confirmationId: z.string().uuid(),
  highValueConfirmed: z.boolean().optional().default(false),
});

// POST /api/orders/place
router.post("/place", authenticate, async (req, res) => {
  try {
    const validation = placeOrderSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid order confirmation",
        details: validation.error.flatten(),
      });
    }

    const { confirmationId, highValueConfirmed } = validation.data;
    const user = req.user!;
    const userId = user.id;

    const confirmation = await prisma.confirmation.findFirst({
      where: {
        id: confirmationId,
        userId,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!confirmation) {
      return res.status(400).json({
        error: "Invalid, expired, or already used confirmation",
      });
    }

    const cart = await prisma.cart.findUnique({
      where: { userId },
      include: { items: true },
    });

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({
        error: "Your cart is empty",
      });
    }

    const dishes = await prisma.dish.findMany({
      where: {
        id: { in: cart.items.map((item) => item.dishId) },
      },
      include: { restaurant: true },
    });

    if (dishes.length !== cart.items.length) {
      return res.status(400).json({
        error: "Some cart items are unavailable",
      });
    }

    // Ensure all items still belong to one restaurant.
    const restaurantId = dishes[0].restaurantId;

    if (dishes.some((dish) => dish.restaurantId !== restaurantId)) {
      return res.status(400).json({
        error: "Cart contains multiple restaurants",
      });
    }

    if (dishes.some((dish) => !dish.restaurant.isOpen)) {
      return res.status(400).json({
        error: "Restaurant is currently closed",
      });
    }

    // Recheck restrictions immediately before placement.
    for (const dish of dishes) {
      const restrictionError = getDishRestrictionError(user, dish);

      if (restrictionError) {
        return res.status(400).json({
          error: restrictionError,
          dishId: dish.id,
          dishName: dish.name,
        });
      }
    }

    const currentItems = cart.items.map((item) => {
      const dish = dishes.find((d) => d.id === item.dishId)!;

      return {
        dishId: dish.id,
        dishName: dish.name,
        quantity: item.quantity,
        unitPrice: dish.price,
        subtotal: dish.price * item.quantity,
      };
    });

    const currentSnapshot = JSON.stringify(
      [...currentItems].sort((a, b) =>
        a.dishId.localeCompare(b.dishId)
      )
    );

    const currentTotal = currentItems.reduce(
      (sum, item) => sum + item.subtotal,
      0
    );

    if (
      currentSnapshot !== confirmation.cartSnapshot ||
      currentTotal !== confirmation.totalAmount
    ) {
      return res.status(409).json({
        error: "Cart changed after preview. Please preview again.",
      });
    }

    // Require a separate explicit confirmation above ₹2,000.
    // This does not consume the original confirmation ID.
    if (
      currentTotal > HIGH_VALUE_THRESHOLD &&
      !highValueConfirmed
    ) {
      return res.status(428).json({
        error: "Additional confirmation required",
        message:
          "Your order exceeds ₹2,000. Ask the user for explicit confirmation before placing it.",
        totalAmount: currentTotal,
        requiresAdditionalConfirmation: true,
      });
    }

    const order = await prisma.$transaction(async (tx) => {
      const updatedConfirmation = await tx.confirmation.updateMany({
        where: {
          id: confirmationId,
          userId,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });

      if (updatedConfirmation.count !== 1) {
        throw new Error("CONFIRMATION_ALREADY_USED");
      }

      const createdOrder = await tx.order.create({
        data: {
          userId,
          totalAmount: confirmation.totalAmount,
          status: "PLACED",
          items: {
            create: currentItems.map((item) => ({
              dishId: item.dishId,
              dishName: item.dishName,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
            })),
          },
        },
        include: { items: true },
      });

      await tx.cartItem.deleteMany({
        where: { cartId: cart.id },
      });

      return createdOrder;
    });

    return res.status(201).json({
      message: "Order placed successfully",
      order,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "CONFIRMATION_ALREADY_USED"
    ) {
      return res.status(400).json({
        error: "Confirmation has already been used",
      });
    }

    console.error("Place order failed:", error);

    return res.status(500).json({
      error: "Failed to place order",
    });
  }
});

// GET /api/orders/:id
router.get("/:id", authenticate, async (req, res) => {
  try {
    const orderId = String(req.params.id);

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: req.user!.id,
      },
      include: { items: true },
    });

    if (!order) {
      return res.status(404).json({
        error: "Order not found",
      });
    }

    return res.json({ order });
  } catch (error) {
    console.error("Order tracking failed:", error);

    return res.status(500).json({
      error: "Failed to track order",
    });
  }
});

// POST /api/orders/:id/cancel
router.post("/:id/cancel", authenticate, async (req, res) => {
  try {
    const orderId = String(req.params.id);

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: req.user!.id,
      },
    });

    if (!order) {
      return res.status(404).json({
        error: "Order not found",
      });
    }

    if (order.status !== "PLACED") {
      return res.status(400).json({
        error: "Only placed orders can be cancelled",
      });
    }

    const cancelledOrder = await prisma.order.update({
      where: { id: orderId },
      data: { status: "CANCELLED" },
    });
    publishOrderStatus({
  orderId: cancelledOrder.id,
  status: cancelledOrder.status,
  updatedAt: cancelledOrder.updatedAt.toISOString(),
});
    return res.json({
      message: "Order cancelled successfully",
      order: cancelledOrder,
    });
  } catch (error) {
    console.error("Order cancellation failed:", error);

    return res.status(500).json({
      error: "Failed to cancel order",
    });
  }
});

export default router;
