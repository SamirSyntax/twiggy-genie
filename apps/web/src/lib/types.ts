export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type Profile = {
  name: string; diet: Diet; allergens: string[]; city: string; budget: number;
  address: string; latitude?: number; longitude?: number; createdAt?: string;
};
export type Restaurant = {
  id: string; name: string; city: string; cuisine: string; description?: string;
  rating: number; isOpen: boolean; priceBand: number; openHours?: string;
  estimatedDeliveryMinutes?: number | null; distanceKm?: number | null;
};
export type Dish = {
  id: string; name: string; price: number; vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean; spiceLevel: number; allergens: string[]; rating: number; prepMinutes: number;
};
export type CatalogDish = Dish & { restaurant: Restaurant };
export type CartItem = {
  dishId: string; dishName: string; restaurantId: string; restaurant: string;
  quantity: number; unitPrice: number; subtotal: number;
};
export type Cart = { itemCount: number; items: CartItem[]; totalAmount: number };
export type Preview = {
  restaurant: string; totalAmount: number; confirmationId: string; requiresAdditionalConfirmation: boolean;
  items: { dishId: string; dishName: string; quantity: number; unitPrice: number; subtotal: number }[];
};
export const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type Status = (typeof STATUSES)[number] | "CANCELLED";
export type Order = {
  id: string; status: Status; totalAmount: number; createdAt: string; updatedAt: string;
  restaurant?: string; address?: string;
  items?: { dishId: string; dishName: string; quantity: number; unitPrice: number }[];
};
export type ToolEvent = { tool: string; status: "running" | "success" | "failed" };
export type ChatMessage = { id: number; role: "you" | "genie"; text: string; tools?: ToolEvent[]; action?: string; pending?: boolean; failed?: boolean };
