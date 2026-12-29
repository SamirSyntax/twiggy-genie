"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { blockedReason, money } from "@/lib/food";
import type { Dish } from "@/lib/types";
import { useStore } from "@/state/store";
import Art from "./Art";
import { Quantity } from "./cards";
import { Empty } from "./ui";

export default function CartList({ onNavigate, checkout = false }: { onNavigate?: () => void; checkout?: boolean }) {
  const s = useStore();
  const restaurantId = s.cart.items[0]?.restaurantId;
  const [menu, setMenu] = useState<{ id: string; dishes: Dish[] }>({ id: "", dishes: [] });
  useEffect(() => {
    if (!restaurantId) return;
    let live = true;
    api.menu(restaurantId).then((d) => live && setMenu({ id: restaurantId, dishes: d.menu })).catch(() => {});
    return () => { live = false; };
  }, [restaurantId]);

  if (!s.cart.items.length) {
    return (
      <Empty title="Your cart is empty">
        <Art name="curry" className="float" />
        <Link href="/restaurants" className="btn" onClick={onNavigate}>Browse restaurants</Link>
      </Empty>
    );
  }
  const options = (menu.id === restaurantId ? menu.dishes : [])
    .filter((d) => !blockedReason(d, s.profile) && !s.cart.items.some((c) => c.dishId === d.id));
  const suggestions = options.filter((d) => s.cart.totalAmount + d.price <= s.profile.budget).slice(0, 3);
  const over = s.cart.totalAmount - s.profile.budget;

  return (
    <div className="cart-list">
      <p>From <Link href={`/restaurants/${restaurantId}`} onClick={onNavigate}><strong>{s.cart.items[0].restaurant}</strong></Link></p>
      <ul>
        {s.cart.items.map((item) => (
          <li key={item.dishId}>
            <div className="thumb"><Art name={item.dishName} /></div>
            <div><strong>{item.dishName}</strong><span className="meta">{money(item.unitPrice)} each</span></div>
            <b>{money(item.subtotal)}</b>
            <div className="cart-controls">
              <Quantity dishId={item.dishId} name={item.dishName} quantity={item.quantity} />
              <select aria-label={`Replace ${item.dishName}`} value="" disabled={s.busy || !options.length}
                onChange={(e) => s.changeCart((t) => api.replaceItem(t, item.dishId, e.target.value), "Dish replaced")}>
                <option value="">Replace…</option>
                {options.map((d) => <option key={d.id} value={d.id}>{d.name} · {money(d.price)}</option>)}
              </select>
              <button className="link" disabled={s.busy} onClick={() => s.setQuantity(item.dishId, 0)}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <dl className="price"><div><dt>Item total</dt><dd>{s.total}</dd></div><div className="grand"><dt>Total</dt><dd>{s.total}</dd></div></dl>
      <div className="budget"><i style={{ width: `${Math.min(100, (s.cart.totalAmount / s.profile.budget) * 100)}%` }} className={over > 0 ? "over" : ""} /></div>
      <p className={over > 0 ? "warn" : "meta"}>{over > 0 ? `${money(over)} over your ${money(s.profile.budget)} budget` : `${money(-over)} left in your ${money(s.profile.budget)} budget`}</p>
      {suggestions.length > 0 && <>
        <h3>Goes with this, within budget</h3>
        {suggestions.map((d) => (
          <div className="row between suggestion" key={d.id}><span>{d.name} · {money(d.price)}</span>
            <button className="btn small ghost" disabled={s.busy} onClick={() => s.addDish(d, { id: restaurantId, name: s.cart.items[0].restaurant })}>Add</button></div>
        ))}
      </>}
      {!checkout && <>
        <Link href="/checkout" className="btn wide" onClick={onNavigate}>Proceed to checkout</Link>
        <Link href={`/restaurants/${restaurantId}`} className="link" onClick={onNavigate}>Continue shopping</Link>
      </>}
    </div>
  );
}
