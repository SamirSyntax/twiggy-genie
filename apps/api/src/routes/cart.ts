import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

const addItemSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).default(1),
});

const updateQuantitySchema = z.object({
  quantity: z.number().int().min(1).max(20),
});

// Normalize allergen names to avoid mismatches such as
// "peanuts" vs "peanut" and "tree nuts" vs "tree_nut".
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

// Centralized dietary validation.
function isDietAllowed(
  diet: string,
  vegType: string,
  jainFriendly: boolean
): boolean {
  if (diet === "veg") {
    return vegType === "veg";
  }

  if (diet === "jain") {
    return vegType === "veg" && jainFriendly;
  }

  if (diet === "eggetarian") {
    return vegType === "veg" || vegType === "egg";
  }

  return true;
}

// Centralized allergen validation.
function getConflictingAllergens(
  userAllergens: string[],
  dishAllergens: string[]
): string[] {
  const restricted = new Set(userAllergens.map(normalizeAllergen));

  return dishAllergens.filter((allergen) =>
    restricted.has(normalizeAllergen(allergen))
  );
}

// Validate a dish against the user's profile and restaurant status.
function validateDishForUser(
  user: {
    diet: string;
    allergens: string[];
  },
  dish: {
    vegType: string;
    jainFriendly: boolean;
    allergens: string[];
    restaurant: { isOpen: boolean };
  }
): string | null {
  if (!dish.restaurant.isOpen) {
    return "Restaurant is currently closed";
  }

  if (!isDietAllowed(user.diet, dish.vegType, dish.jainFriendly)) {
    return "Dish does not match your dietary preference";
  }

  const conflicts = getConflictingAllergens(
    user.allergens,
    dish.allergens
  );

  if (conflicts.length > 0) {
    return `Dish contains your restricted allergens: ${conflicts.join(", ")}`;
  }

  return null;
}

// POST /api/cart/items
router.post("/items", authenticate, async (req, res) => {
  try {
    const validation = addItemSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid cart item",
        details: validation.error.flatten(),
      });
    }

    const { dishId, quantity } = validation.data;
    const user = req.user!;

    const dish = await prisma.dish.findUnique({
      where: { id: dishId },
      include: { restaurant: true },
    });

    if (!dish) {
      return res.status(404).json({
        error: "Dish not found",
      });
    }

    const dishError = validateDishForUser(user, dish);

    if (dishError) {
      return res.status(400).json({
        error: dishError,
      });
    }

    const cart = await prisma.cart.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id },
    });

    const existingItems = await prisma.cartItem.findMany({
      where: { cartId: cart.id },
    });

    if (existingItems.length > 0) {
      const existingDishes = await prisma.dish.findMany({
        where: {
          id: {
            in: existingItems.map((item) => item.dishId),
          },
        },
        select: { restaurantId: true },
      });

      const existingRestaurantId = existingDishes[0]?.restaurantId;

      if (existingRestaurantId !== dish.restaurantId) {
        return res.status(409).json({
          error: "Your cart already contains items from another restaurant",
        });
      }
    }

    const existingCartItem = existingItems.find(
      (item) => item.dishId === dish.id
    );

    const newQuantity = (existingCartItem?.quantity ?? 0) + quantity;

    if (newQuantity > 20) {
      return res.status(400).json({
        error: "Maximum quantity of 20 per dish exceeded",
      });
    }

    const cartItem = await prisma.cartItem.upsert({
      where: {
        cartId_dishId: {
          cartId: cart.id,
          dishId: dish.id,
        },
      },
      update: {
        quantity: newQuantity,
      },
      create: {
        cartId: cart.id,
        dishId: dish.id,
        quantity,
      },
    });

    return res.status(201).json({
      message: "Item added to cart successfully",
      item: {
        dishId: dish.id,
        dishName: dish.name,
        restaurant: dish.restaurant.name,
        quantity: cartItem.quantity,
        unitPrice: dish.price,
        subtotal: dish.price * cartItem.quantity,
      },
    });
  } catch (error) {
    console.error("Add to cart failed:", error);

    return res.status(500).json({
      error: "Failed to add item to cart",
    });
  }
});

// GET /api/cart
router.get("/", authenticate, async (req, res) => {
  try {
    const cart = await prisma.cart.findUnique({
      where: { userId: req.user!.id },
      include: {
        items: true,
      },
    });

    if (!cart || cart.items.length === 0) {
      return res.json({
        itemCount: 0,
        items: [],
        totalAmount: 0,
      });
    }

    const dishes = await prisma.dish.findMany({
      where: {
        id: {
          in: cart.items.map((item) => item.dishId),
        },
      },
      include: {
        restaurant: true,
      },
    });

    const items = cart.items.flatMap((item) => {
      const dish = dishes.find((d) => d.id === item.dishId);

      if (!dish) {
        return [];
      }

      return [{
        dishId: dish.id,
        dishName: dish.name,
        restaurant: dish.restaurant.name,
        quantity: item.quantity,
        unitPrice: dish.price,
        subtotal: dish.price * item.quantity,
      }];
    });

    const totalAmount = items.reduce(
      (sum, item) => sum + item.subtotal,
      0
    );

    return res.json({
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      items,
      totalAmount,
    });
  } catch (error) {
    console.error("View cart failed:", error);

    return res.status(500).json({
      error: "Failed to retrieve cart",
    });
  }
});

// PATCH /api/cart/items/:dishId
router.patch("/items/:dishId", authenticate, async (req, res) => {
  try {
    const validation = updateQuantitySchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid quantity",
        details: validation.error.flatten(),
      });
    }

    const { quantity } = validation.data;
    const dishId = String(req.params.dishId);
    const user = req.user!;

    const cart = await prisma.cart.findUnique({
      where: { userId: user.id },
    });

    if (!cart) {
      return res.status(404).json({
        error: "Cart not found",
      });
    }

    const existingItem = await prisma.cartItem.findUnique({
      where: {
        cartId_dishId: {
          cartId: cart.id,
          dishId,
        },
      },
    });

    if (!existingItem) {
      return res.status(404).json({
        error: "Item not found in your cart",
      });
    }

    const dish = await prisma.dish.findUnique({
      where: { id: dishId },
      include: { restaurant: true },
    });

    if (!dish) {
      return res.status(404).json({
        error: "Dish not found",
      });
    }

    const dishError = validateDishForUser(user, dish);

    if (dishError) {
      return res.status(400).json({
        error: dishError,
      });
    }

    const updatedItem = await prisma.cartItem.update({
      where: { id: existingItem.id },
      data: { quantity },
    });

    return res.json({
      message: "Cart quantity updated",
      dishId,
      quantity: updatedItem.quantity,
    });
  } catch (error) {
    console.error("Update cart item failed:", error);

    return res.status(500).json({
      error: "Failed to update cart item",
    });
  }
});

// DELETE /api/cart/items/:dishId
router.delete("/items/:dishId", authenticate, async (req, res) => {
  try {
    const dishId = String(req.params.dishId);

    const cart = await prisma.cart.findUnique({
      where: { userId: req.user!.id },
    });

    if (!cart) {
      return res.status(404).json({
        error: "Cart not found",
      });
    }

    const existingItem = await prisma.cartItem.findUnique({
      where: {
        cartId_dishId: {
          cartId: cart.id,
          dishId,
        },
      },
    });

    if (!existingItem) {
      return res.status(404).json({
        error: "Item not found in your cart",
      });
    }

    await prisma.cartItem.delete({
      where: { id: existingItem.id },
    });

    return res.json({
      message: "Item removed successfully",
      dishId,
    });
  } catch (error) {
    console.error("Remove cart item failed:", error);

    return res.status(500).json({
      error: "Failed to remove cart item",
    });
  }
});

export default router;