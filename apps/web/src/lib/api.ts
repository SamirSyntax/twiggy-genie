import type { Cart, Dish, Order, Preview, Profile, Restaurant } from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function http<T>(path: string, token?: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError("Can't reach the Twiggy Genie server. Please try again.", 0);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.error || data.message || "Something went wrong.", response.status);
  return data as T;
}

type RawProfile = Partial<Omit<Profile, "address" | "latitude" | "longitude">> &
  Pick<Profile, "diet" | "allergens" | "city" | "budget"> &
  { address: string | null; latitude: number | null; longitude: number | null };

const toProfile = (p: RawProfile): Profile => ({
  name: p.name && p.name !== "Food Genie User" ? p.name : "", diet: p.diet, allergens: p.allergens ?? [], city: p.city, budget: p.budget,
  address: p.address ?? "", latitude: p.latitude ?? undefined, longitude: p.longitude ?? undefined,
  createdAt: p.createdAt,
});

export const api = {
  createSession: (p: Profile) => http<{ token: string }>("/api/eval/token", undefined, "POST",
    { diet: p.diet, allergens: p.allergens, city: p.city, budget: p.budget, address: p.address.trim() || undefined }),
  profile: async (t: string) => toProfile((await http<{ profile: RawProfile }>("/api/profile", t)).profile),
  saveProfile: async (t: string, p: Partial<Profile>) => {
    const { name, address, createdAt: _ignored, ...rest } = p;
    void _ignored;
    const data = await http<{ profile: RawProfile }>("/api/profile", t, "PATCH",
      { ...rest, name: name?.trim() || undefined, address: address?.trim() || undefined });
    return toProfile(data.profile);
  },
  restaurants: async (query: Record<string, string>) =>
    (await http<{ restaurants: Restaurant[] }>(`/api/restaurants?${new URLSearchParams(query)}`)).restaurants,
  menu: (id: string) => http<{ restaurant: Restaurant; menu: Dish[] }>(`/api/restaurants/${encodeURIComponent(id)}/menu`),
  cart: (t: string) => http<Cart>("/api/cart", t),
  addItem: (t: string, dishId: string, quantity = 1) => http("/api/cart/items", t, "POST", { dishId, quantity }),
  setQuantity: (t: string, dishId: string, quantity: number) => http(`/api/cart/items/${encodeURIComponent(dishId)}`, t, "PATCH", { quantity }),
  removeItem: (t: string, dishId: string) => http(`/api/cart/items/${encodeURIComponent(dishId)}`, t, "DELETE"),
  replaceItem: (t: string, oldDishId: string, newDishId: string) => http("/api/cart/replace", t, "POST", { oldDishId, newDishId }),
  preview: (t: string) => http<Preview>("/api/orders/preview", t, "POST", {}),
  place: (t: string, confirmationId: string, highValueConfirmed: boolean) =>
    http<{ order: Order }>("/api/orders/place", t, "POST", { confirmationId, highValueConfirmed }),
  orders: async (t: string) => (await http<{ orders: Order[] }>("/api/orders", t)).orders,
  order: async (t: string, id: string) => (await http<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}`, t)).order,
  cancel: async (t: string, id: string) => (await http<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}/cancel`, t, "POST")).order,
};
