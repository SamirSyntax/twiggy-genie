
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

const replaceItemSchema = z.object({
  oldDishId: z.string().min(1),
  newDishId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).optional(),
});

// Normalize allergen names to handle common aliases.
function normalizeAllergen(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const aliases: Record<string, string> = {
    peanuts: "peanut",
    tree_nuts: "tree_nut",
  };

  return aliases[normalized] || normalized;
}

// Validate restaurant availability, diet and allergens.
function validateDishForUser(
  user: NonNullable<Express.Request["user"]>,
  dish: {
    vegType: string;
    jainFriendly: boolean;
    allergens: string[];
    restaurant: {
      isOpen: boolean;
    };
  }
): string | null {
  if (!dish.restaurant.isOpen) {
    return "Restaurant is currently closed";
  }

  const dietAllowed =
    user.diet === "veg"
      ? dish.vegType === "veg"
      : user.diet === "jain"
      ? dish.vegType === "veg" && dish.jainFriendly
      : user.diet === "eggetarian"
      ? ["veg", "egg"].includes(dish.vegType)
      : true;

  if (!dietAllowed) {
    return "Dish does not match your dietary preference";
  }

  const userAllergens = user.allergens.map(normalizeAllergen);

  const conflictingAllergens = dish.allergens.filter(
    (allergen) =>
      userAllergens.includes(normalizeAllergen(allergen))
  );

  if (conflictingAllergens.length > 0) {
    return `Dish contains your restricted allergens: ${conflictingAllergens.join(", ")}`;
  }

  return null;
}

// POST /api/cart/items
// Add a dish to the cart.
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

    // All dishes in a cart must belong to the same restaurant.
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
        select: {
          restaurantId: true,
        },
      });

      const existingRestaurantId =
        existingDishes[0]?.restaurantId;

      if (existingRestaurantId !== dish.restaurantId) {
        return res.status(409).json({
          error:
            "Your cart already contains items from another restaurant",
        });
      }
    }

    // Prevent cumulative quantity from exceeding 20.
    const existingCartItem = await prisma.cartItem.findUnique({
      where: {
        cartId_dishId: {
          cartId: cart.id,
          dishId: dish.id,
        },
      },
    });

    const finalQuantity =
      (existingCartItem?.quantity ?? 0) + quantity;

    if (finalQuantity > 20) {
      return res.status(400).json({
        error: "Maximum quantity of 20 exceeded",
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
        quantity: { increment: quantity },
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
        restaurantId: dish.restaurantId,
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

// POST /api/cart/replace
// Atomically replace a dish with another dish from the same restaurant.
router.post("/replace", authenticate, async (req, res) => {
  try {
    const validation = replaceItemSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid replacement request",
        details: validation.error.flatten(),
      });
    }

    const { oldDishId, newDishId, quantity } = validation.data;
    const user = req.user!;

    if (oldDishId === newDishId) {
      return res.status(400).json({
        error: "The replacement dish must be different",
      });
    }

    const cart = await prisma.cart.findUnique({
      where: { userId: user.id },
    });

    if (!cart) {
      return res.status(404).json({
        error: "Cart not found",
      });
    }

    const replacement = await prisma.$transaction(async (tx) => {
      const oldItem = await tx.cartItem.findUnique({
        where: {
          cartId_dishId: {
            cartId: cart.id,
            dishId: oldDishId,
          },
        },
      });

      if (!oldItem) {
        throw new Error("Original dish is not in your cart");
      }

      const [oldDish, newDish] = await Promise.all([
        tx.dish.findUnique({
          where: { id: oldDishId },
          include: { restaurant: true },
        }),
        tx.dish.findUnique({
          where: { id: newDishId },
          include: { restaurant: true },
        }),
      ]);

      if (!oldDish || !newDish) {
        throw new Error("Original or replacement dish not found");
      }

      // Enforce the same-restaurant rule.
      if (oldDish.restaurantId !== newDish.restaurantId) {
        throw new Error(
          "Replacement must belong to the same restaurant as the original dish"
        );
      }

      // Recheck dietary restrictions, allergens and availability.
      const dishError = validateDishForUser(user, newDish);

      if (dishError) {
        throw new Error(dishError);
      }

      // Avoid duplicate entries for the replacement dish.
      const otherItems = await tx.cartItem.findMany({
        where: {
          cartId: cart.id,
          dishId: { not: oldDishId },
        },
      });

      if (otherItems.some((item) => item.dishId === newDishId)) {
        throw new Error(
          "Replacement dish is already in your cart"
        );
      }

      const finalQuantity = quantity ?? oldItem.quantity;

      await tx.cartItem.delete({
        where: { id: oldItem.id },
      });

      await tx.cartItem.create({
        data: {
          cartId: cart.id,
          dishId: newDishId,
          quantity: finalQuantity,
        },
      });

      return {
        oldDish: oldDish.name,
        newDish: newDish.name,
        restaurantId: newDish.restaurantId,
        restaurant: newDish.restaurant.name,
        quantity: finalQuantity,
        unitPrice: newDish.price,
        subtotal: newDish.price * finalQuantity,
      };
    });

    return res.json({
      message: "Cart item replaced successfully",
      replacement,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Replacement failed";

    return res.status(400).json({
      error: message,
    });
  }
});

// GET /api/cart
// Retrieve the current user's cart.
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

    const items = cart.items.map((item) => {
      const dish = dishes.find(
        (d) => d.id === item.dishId
      );

      if (!dish) {
        throw new Error(`Dish ${item.dishId} no longer exists`);
      }

      return {
        dishId: dish.id,
        dishName: dish.name,
        restaurantId: dish.restaurantId,
        restaurant: dish.restaurant.name,
        quantity: item.quantity,
        unitPrice: dish.price,
        subtotal: dish.price * item.quantity,
      };
    });

    const totalAmount = items.reduce(
      (sum, item) => sum + item.subtotal,
      0
    );

    return res.json({
      itemCount: items.reduce(
        (sum, item) => sum + item.quantity,
        0
      ),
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
// Update an item's quantity.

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
// Remove an item from the cart.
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
