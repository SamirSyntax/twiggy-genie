import type { Dish, Profile } from "./types";

export const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
export const CUISINES = ["Biryani", "North Indian", "South Indian", "Chinese", "Street Food", "Healthy", "Seafood", "Desserts"];
export const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "shellfish", "egg"];
export const DIETS = [["veg", "Vegetarian"], ["jain", "Jain"], ["eggetarian", "Eggetarian"], ["nonveg", "Non-veg"]] as const;
export const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const words = (s: string) => s.replaceAll("_", " ").toLowerCase();
export const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

/** Mirrors the API's diet and allergen rules so blocked dishes are explained early. The API still decides. */
export function blockedReason(dish: Dish, profile: Profile): string | null {
  const ok = profile.diet === "veg" ? dish.vegType === "veg"
    : profile.diet === "jain" ? dish.vegType === "veg" && dish.jainFriendly
    : profile.diet === "eggetarian" ? dish.vegType !== "nonveg" : true;
  if (!ok) return `Not ${profile.diet === "veg" ? "vegetarian" : profile.diet}`;
  const hits = dish.allergens.filter((a) => profile.allergens.includes(a));
  return hits.length ? `Contains ${hits.map(words).join(", ")}` : null;
}

/** The dataset has no menu categories, so they are derived from the dish name. */
export function dishCategory(name: string): string {
  if (/biryani|rice|khichdi|thali/i.test(name)) return "Rice & meals";
  if (/dosa|idli|vada(?! pav)|upma/i.test(name)) return "South Indian";
  if (/brownie|jamun|rasmalai|custard|chikki/i.test(name)) return "Sweets";
  if (/salad|bowl|quinoa|sprouts/i.test(name)) return "Bowls & salads";
  if (/puri|pav|dabeli|roll|chaat|bhature|paratha/i.test(name)) return "Snacks & breads";
  if (/noodles|manchurian|kung pao|chilli/i.test(name)) return "Wok";
  return "Curries & mains";
}

/** A dish has no written description in the data, so this states only facts that are. */
export const dishFacts = (d: Dish) =>
  `${["Mild", "Gently spiced", "Medium spicy", "Spicy", "Very spicy"][d.spiceLevel - 1] ?? "Spice unknown"} · ready in ${d.prepMinutes} min` +
  (d.jainFriendly ? " · Jain friendly" : "");

export function mealTime(hour: number) {
  if (hour >= 5 && hour < 11) return { greeting: "Good morning", cuisines: ["South Indian", "Healthy"] };
  if (hour >= 11 && hour < 16) return { greeting: "Good afternoon", cuisines: ["North Indian", "Biryani"] };
  if (hour >= 16 && hour < 21) return { greeting: "Good evening", cuisines: ["Street Food", "Chinese"] };
  return { greeting: "Late-night cravings?", cuisines: ["Healthy", "North Indian"] };
}
