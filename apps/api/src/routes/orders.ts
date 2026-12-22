
import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import prisma from "../lib/prisma.js";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";

const router = Router();

router.post("/preview", authenticate, async (req, res) => {
  try {
    const cart = await prisma.cart.findUnique({
      where: { userId: req.user!.id },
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

    if (
      dishes.some((dish) => dish.restaurantId !== restaurantId)
    ) {
      return res.status(400).json({
        error: "Cart contains multiple restaurants",
      });
    }

    if (!dishes[0].restaurant.isOpen) {
      return res.status(400).json({
        error: "Restaurant is currently closed",
      });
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
        userId: req.user!.id,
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
});

router.post("/place", authenticate, async (req, res) => {
  try {
    const validation = placeOrderSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid confirmation ID",
        details: validation.error.flatten(),
      });
    }

    const { confirmationId } = validation.data;
    const userId = req.user!.id;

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

    if (dishes.some((dish) => !dish.restaurant.isOpen)) {
      return res.status(400).json({
        error: "Restaurant is currently closed",
      });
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

    if (
      currentSnapshot !== confirmation.cartSnapshot ||
      currentItems.reduce((sum, item) => sum + item.subtotal, 0) !==
        confirmation.totalAmount
    ) {
      return res.status(409).json({
        error: "Cart changed after preview. Please preview again.",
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

router.get("/:id", authenticate, async (req, res) => {
  try {
    const orderId = String(req.params.id);

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: req.user!.id,
      },
      include: {
        items: true,
      },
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
      return res.status(404).json({ error: "Order not found" });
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
