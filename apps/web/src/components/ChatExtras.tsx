"use client";

import Link from "next/link";
import type { CatalogDish, ChatMessage, Restaurant } from "@/lib/types";
import { useStore } from "@/state/store";
import { DishCard, RestaurantCard } from "./cards";

const CART_TOOLS = ["add_to_cart", "remove_from_cart", "replace_cart_item", "preview_order"];

/** Cards for places and dishes the reply actually names, matched against the real menu data. */
export default function ChatExtras({ message, last, catalog }: { message: ChatMessage; last: boolean; catalog?: { restaurants: Restaurant[]; dishes: CatalogDish[] } }) {
  const s = useStore();
  const text = message.text.toLowerCase();
  const mentions = (name: string) => new RegExp(`(^|[^a-z0-9])${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9(])`).test(text);
  const places = catalog?.restaurants.filter((r) => mentions(r.name)).slice(0, 4) ?? [];
  const ids = new Set(places.map((r) => r.id));
  const dishes = catalog?.dishes.filter((d) => ids.has(d.restaurant.id) && mentions(d.name)).slice(0, 4) ?? [];
  const tools = message.tools?.filter((t) => t.status === "success").map((t) => t.tool) ?? [];
  const showCart = last && tools.some((t) => CART_TOOLS.includes(t)) && s.cart.itemCount > 0;
  const confirm = last && (tools.includes("preview_order") || message.action === "additional_approval_required");
  if (!places.length && !dishes.length && !showCart && !confirm && message.action !== "order_placed") return null;

  return (
    <div className="chat-extras">
      {dishes.length ? <div className="rail">{dishes.map((d) => <DishCard key={d.id} dish={d} restaurant={d.restaurant} showRestaurant />)}</div>
        : places.length > 0 && <div className="rail">{places.map((r) => <RestaurantCard key={r.id} restaurant={r} />)}</div>}
      {showCart && <div className="panel">
        <strong>Your cart now · {s.cart.items[0].restaurant}</strong>
        <dl className="price">{s.cart.items.map((i) => <div key={i.dishId}><dt>{i.quantity} × {i.dishName}</dt><dd>₹{i.subtotal}</dd></div>)}<div className="grand"><dt>Total</dt><dd>{s.total}</dd></div></dl>
      </div>}
      {confirm && <div className="panel confirm">
        <strong>{message.action === "additional_approval_required" ? "Second approval needed" : "Waiting for your confirmation"}</strong>
        <p className="meta">Check the order above. Nothing is placed until you confirm.</p>
        <div className="row"><button className="btn small" disabled={s.chatting} onClick={() => s.ask("yes")}>Yes, place it</button><button className="btn small ghost" disabled={s.chatting} onClick={() => s.ask("no")}>No, don&rsquo;t</button></div>
      </div>}
      {message.action === "order_placed" && <Link href="/orders" className="btn small">Track my order</Link>}
    </div>
  );
}
