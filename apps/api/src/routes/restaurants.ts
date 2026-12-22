
import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma.js";
import { calculateDistance } from "../utils/distance.js";

const router = Router();

// Restaurant search filters
const searchSchema = z
  .object({
    city: z.string().trim().min(1).optional(),
    cuisine: z.string().trim().min(1).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    isOpen: z.enum(["true", "false"]).optional(),
    maxPriceBand: z.coerce.number().int().min(1).max(4).optional(),
    vegOnly: z.enum(["true", "false"]).optional(),

    // Customer location
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),

    // Distance and delivery-time filters
    maxDistanceKm: z.coerce.number().positive().optional(),
    maxEtaMinutes: z.coerce.number().positive().optional(),
  })
  .refine(
    (data) =>
      (data.latitude === undefined) ===
      (data.longitude === undefined),
    {
      message: "Latitude and longitude must be provided together",
    }
  )
  .refine(
    (data) =>
      (data.maxDistanceKm === undefined &&
        data.maxEtaMinutes === undefined) ||
      (data.latitude !== undefined && data.longitude !== undefined),
    {
      message:
        "Latitude and longitude are required for distance or ETA filters",
    }
  );

// Search restaurants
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
      latitude,
      longitude,
      maxDistanceKm,
      maxEtaMinutes,
    } = validation.data;

    const restaurants = await prisma.restaurant.findMany({
      where: {
        city: city
          ? { equals: city, mode: "insensitive" }
          : undefined,

        cuisine: cuisine
          ? { equals: cuisine, mode: "insensitive" }
          : undefined,

        rating:
          minRating !== undefined
            ? { gte: minRating }
            : undefined,

        isOpen:
          isOpen !== undefined
            ? isOpen === "true"
            : undefined,

        priceBand:
          maxPriceBand !== undefined
            ? { lte: maxPriceBand }
            : undefined,

        dishes:
          vegOnly === "true"
            ? { some: { vegType: "veg" } }
            : undefined,
      },

      include: {
        dishes: {
          where:
            vegOnly === "true"
              ? { vegType: "veg" }
              : undefined,
          select: {
            prepMinutes: true,
          },
        },
      },

      orderBy: {
        rating: "desc",
      },
    });

    // Calculate distance and estimated delivery time
    const restaurantsWithEta = restaurants.map((restaurant) => {
      const distanceKm =
        latitude !== undefined && longitude !== undefined
          ? calculateDistance(
              latitude,
              longitude,
              restaurant.lat,
              restaurant.lng
            )
          : null;

      // Use the minimum preparation time among available dishes
      const prepMinutes =
        restaurant.dishes.length > 0
          ? Math.min(
              ...restaurant.dishes.map((dish) => dish.prepMinutes)
            )
          : null;

      // Simulated travel estimate:
      // Road distance = straight-line distance * 1.3
      // Average delivery speed = 25 km/hour
      const travelMinutes =
        distanceKm !== null
          ? Math.ceil((distanceKm * 1.3 / 25) * 60)
          : null;

      const estimatedDeliveryMinutes =
        prepMinutes !== null && travelMinutes !== null
          ? prepMinutes + travelMinutes
          : null;

      // Do not return all dish records in restaurant search
      const { dishes, ...restaurantDetails } = restaurant;

      return {
        ...restaurantDetails,
        distanceKm,
        prepMinutes,
        travelMinutes,
        estimatedDeliveryMinutes,
      };
    });

    // Apply distance and ETA filters
    const filteredRestaurants = restaurantsWithEta.filter(
      (restaurant) => {
        if (maxDistanceKm !== undefined) {
          if (
            restaurant.distanceKm === null ||
            restaurant.distanceKm > maxDistanceKm
          ) {
            return false;
          }
        }

        if (maxEtaMinutes !== undefined) {
          if (
            restaurant.estimatedDeliveryMinutes === null ||
            restaurant.estimatedDeliveryMinutes > maxEtaMinutes
          ) {
            return false;
          }
        }

        return true;
      }
    );

    return res.json({
      count: filteredRestaurants.length,
      restaurants: filteredRestaurants,
    });
  } catch (error) {
    console.error("Restaurant search failed:", error);

    return res.status(500).json({
      error: "Failed to search restaurants",
    });
  }
});

// Menu filters
const menuQuerySchema = z.object({
  vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
  jainFriendly: z.enum(["true", "false"]).optional(),
  maxPrice: z.coerce.number().positive().optional(),
  maxSpiceLevel: z.coerce.number().int().min(1).max(5).optional(),
});

// Get restaurant menu
router.get("/:id/menu", async (req, res) => {
  try {
    const restaurantId = String(req.params.id);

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
            vegType,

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
