import "dotenv/config";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "./generated/prisma/client.js";

const prisma = new PrismaClient();

// Types matching the actual JSON dataset
interface RestaurantData {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface DishData {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

async function main() {
  // Read JSON files from the root data folder
  const restaurantsPath = resolve(
    process.cwd(),
    "../../data/restaurants.json"
  );

  const dishesPath = resolve(
    process.cwd(),
    "../../data/dishes.json"
  );

  const restaurants: RestaurantData[] = JSON.parse(
    readFileSync(restaurantsPath, "utf-8")
  );

  const dishes: DishData[] = JSON.parse(
    readFileSync(dishesPath, "utf-8")
  );

  console.log("Starting database seeding...");

  // Insert restaurants
  const restaurantResult = await prisma.restaurant.createMany({
    data: restaurants.map((restaurant) => ({
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: restaurant.description,
      lat: restaurant.lat,
      lng: restaurant.lng,
      rating: restaurant.rating,
      openHours: restaurant.open_hours,
      isOpen: restaurant.is_open,
      priceBand: restaurant.price_band,
    })),
    skipDuplicates: true,
  });

  console.log(`Restaurants inserted: ${restaurantResult.count}`);

  // Insert dishes
  const dishResult = await prisma.dish.createMany({
    data: dishes.map((dish) => ({
      id: dish.id,
      restaurantId: dish.restaurant_id,
      name: dish.name,
      vegType: dish.veg_type,
      jainFriendly: dish.jain_friendly,
      spiceLevel: dish.spice_level,
      allergens: dish.allergens,
      price: dish.price,
      prepMinutes: dish.prep_minutes,
      rating: dish.rating,
    })),
    skipDuplicates: true,
  });

  console.log(`Dishes inserted: ${dishResult.count}`);
  console.log("Database seeding completed!");
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
