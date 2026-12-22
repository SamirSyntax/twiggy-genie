
import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma.js";

const router = Router();

// Validate search query parameters
const searchSchema = z.object({
  city: z.string().trim().min(1).optional(),
  cuisine: z.string().trim().min(1).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  isOpen: z.enum(["true", "false"]).optional(),
  maxPriceBand: z.coerce.number().int().min(1).max(4).optional(),
  vegOnly: z.enum(["true", "false"]).optional(),
});

router.get("/", async (req, res) => {
  try {
    const validation = searchSchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid search parameters",
        details: validation.error.flatten(),
      });
    }

    const {
      city,
      cuisine,
      minRating,
      isOpen,
      maxPriceBand,
      vegOnly,
    } = validation.data;

    const restaurants = await prisma.restaurant.findMany({
      where: {
        city: city
          ? { equals: city, mode: "insensitive" }
          : undefined,

        cuisine: cuisine
          ? { equals: cuisine, mode: "insensitive" }
          : undefined,

        rating: minRating !== undefined
          ? { gte: minRating }
          : undefined,

        isOpen: isOpen !== undefined
          ? isOpen === "true"
          : undefined,

        priceBand: maxPriceBand !== undefined
          ? { lte: maxPriceBand }
          : undefined,

        dishes: vegOnly === "true"
          ? { some: { vegType: "veg" } }
          : undefined,
      },

      orderBy: {
        rating: "desc",
      },
    });

    return res.json({
      count: restaurants.length,
      restaurants,
    });

  } catch (error) {
    console.error("Restaurant search failed:", error);

    return res.status(500).json({
      error: "Failed to search restaurants",
    });
  }
});


const menuQuerySchema = z.object({
  vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
  jainFriendly: z.enum(["true", "false"]).optional(),
  maxPrice: z.coerce.number().positive().optional(),
  maxSpiceLevel: z.coerce.number().int().min(1).max(5).optional(),
});

router.get("/:id/menu", async (req, res) => {
  try {
    const restaurantId = req.params.id;

    const validation = menuQuerySchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid menu filters",
        details: validation.error.flatten(),
      });
    }

    const {
      vegType,
      jainFriendly,
      maxPrice,
      maxSpiceLevel,
    } = validation.data;

    const restaurant = await prisma.restaurant.findUnique({
      where: {
        id: restaurantId,
      },

      include: {
        dishes: {
          where: {
            vegType: vegType,
            jainFriendly:
              jainFriendly !== undefined
                ? jainFriendly === "true"
                : undefined,
            price:
              maxPrice !== undefined
                ? { lte: maxPrice }
                : undefined,
            spiceLevel:
              maxSpiceLevel !== undefined
                ? { lte: maxSpiceLevel }
                : undefined,
          },

          orderBy: {
            rating: "desc",
          },
        },
      },
    });

    if (!restaurant) {
      return res.status(404).json({
        error: "Restaurant not found",
      });
    }

    return res.json({
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        city: restaurant.city,
        cuisine: restaurant.cuisine,
        rating: restaurant.rating,
        isOpen: restaurant.isOpen,
      },
      count: restaurant.dishes.length,
      menu: restaurant.dishes,
    });

  } catch (error) {
    console.error("Menu retrieval failed:", error);

    return res.status(500).json({
      error: "Failed to retrieve restaurant menu",
    });
  }
});

export default router;
