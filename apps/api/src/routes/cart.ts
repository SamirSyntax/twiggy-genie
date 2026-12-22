
import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

const addItemSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).default(1),
});

router.post("/items", authenticate, async (req, res) => {
  try {
    // 1. Validate request body
    const validation = addItemSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid cart item",
        details: validation.error.flatten(),
      });
    }

    const { dishId, quantity } = validation.data;
    const user = req.user!;

    // 2. Find the requested dish
    const dish = await prisma.dish.findUnique({
      where: { id: dishId },
      include: { restaurant: true },
    });

    if (!dish) {
      return res.status(404).json({
        error: "Dish not found",
      });
    }

    // 3. Check restaurant availability
    if (!dish.restaurant.isOpen) {
      return res.status(400).json({
        error: "Restaurant is currently closed",
      });
    }

    // 4. Enforce dietary restrictions
    const allowed =
      user.diet === "veg"
        ? dish.vegType === "veg"
        : user.diet === "jain"
        ? dish.vegType === "veg" && dish.jainFriendly
        : user.diet === "eggetarian"
        ? dish.vegType !== "nonveg"
        : true;

    if (!allowed) {
      return res.status(400).json({
        error: "Dish does not match your dietary preference",
      });
    }

    // 5. Check allergens
    const conflictingAllergens = dish.allergens.filter(
      (allergen) =>
        user.allergens.some(
          (userAllergen) =>
            userAllergen.toLowerCase() === allergen.toLowerCase()
        )
    );

    if (conflictingAllergens.length > 0) {
      return res.status(400).json({
        error: "Dish contains your restricted allergens",
        allergens: conflictingAllergens,
      });
    }

    // 6. Create or retrieve the user's cart
    const cart = await prisma.cart.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id },
    });

    // 7. Ensure all cart items belong to the same restaurant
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

    // 8. Add item or increase its quantity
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
      const dish = dishes.find((d) => d.id === item.dishId)!;

      return {
        dishId: dish.id,
        dishName: dish.name,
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


const updateQuantitySchema = z.object({
  quantity: z.number().int().min(1).max(20),
});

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
    const cart = await prisma.cart.findUnique({
      where: { userId: req.user!.id },
    });

    if (!cart) {
      return res.status(404).json({ error: "Cart not found" });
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

router.delete("/items/:dishId", authenticate, async (req, res) => {
  try {
    const dishId = String(req.params.dishId);

    const cart = await prisma.cart.findUnique({
      where: { userId: req.user!.id },
    });

    if (!cart) {
      return res.status(404).json({ error: "Cart not found" });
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
