"use client";

import Link from "next/link";
import { useState } from "react";
import { blockedReason, dishFacts, money, words } from "@/lib/food";
import type { Dish, Restaurant } from "@/lib/types";
import { useStore } from "@/state/store";
import Art from "./Art";
import { Icon, Modal } from "./ui";

function Heart({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button type="button" className="heart" aria-pressed={on} aria-label={`${on ? "Remove" : "Save"} ${label}`} onClick={onClick}><Icon name="heart" /></button>;
}

export function RestaurantCard({ restaurant: r }: { restaurant: Restaurant }) {
  const { local, remember } = useStore();
  const saved = local.restaurants.some((x) => x.id === r.id);
  return (
    <article className="card restaurant-card">
      <Link href={`/restaurants/${r.id}`} className="card-link">
        <div className={`card-art tone-${r.priceBand}`}><Art name={r.cuisine} />{!r.isOpen && <span className="badge">Closed</span>}</div>
        <div className="card-body">
          <h3>{r.name}</h3>
          <p>{r.cuisine} · {"₹".repeat(r.priceBand)}</p>
          <p className="meta"><b className="rating">★ {r.rating.toFixed(1)}</b>
            {r.estimatedDeliveryMinutes != null && <span>~{r.estimatedDeliveryMinutes} min</span>}
            {r.distanceKm != null && <span>{r.distanceKm} km</span>}
          </p>
        </div>
      </Link>
      <Heart on={saved} label={r.name} onClick={() => remember((l) => ({ restaurants: saved ? l.restaurants.filter((x) => x.id !== r.id) : [r, ...l.restaurants] }))} />
    </article>
  );
}

export function Quantity({ dishId, name, quantity }: { dishId: string; name: string; quantity: number }) {
  const { setQuantity, busy } = useStore();
  return (
    <div className="qty">
      <button type="button" aria-label={`One less ${name}`} disabled={busy} onClick={() => setQuantity(dishId, quantity - 1)}>−</button>
      <span key={quantity}>{quantity}</span>
      <button type="button" aria-label={`One more ${name}`} disabled={busy || quantity >= 20} onClick={() => setQuantity(dishId, quantity + 1)}>+</button>
    </div>
  );
}

export function DishCard({ dish, restaurant, showRestaurant = false }: { dish: Dish; restaurant: { id: string; name: string; isOpen?: boolean }; showRestaurant?: boolean }) {
  const { token, profile, cart, local, remember, addDish, busy } = useStore();
  const [details, setDetails] = useState(false);
  const line = cart.items.find((i) => i.dishId === dish.id);
  const blocked = token ? blockedReason(dish, profile) : null;
  const closed = restaurant.isOpen === false;
  const saved = local.dishes.some((d) => d.id === dish.id);
  const toggle = () => remember((l) => ({
    dishes: saved ? l.dishes.filter((d) => d.id !== dish.id)
      : [{ ...dish, restaurantId: restaurant.id, restaurant: restaurant.name }, ...l.dishes],
  }));
  return (
    <article className={`card dish-card ${blocked || closed ? "off" : ""}`}>
      <button type="button" className="card-art tone-1" onClick={() => setDetails(true)} aria-label={`Details for ${dish.name}`}><Art name={dish.name} /></button>
      <Heart on={saved} label={dish.name} onClick={toggle} />
      <div className="card-body">
        <h3><span className={`mark ${dish.vegType}`} title={dish.vegType} />{dish.name}</h3>
        {showRestaurant && <Link href={`/restaurants/${restaurant.id}`} className="meta">{restaurant.name}</Link>}
        <p className="meta">{dishFacts(dish)}</p>
        {(blocked || closed) && <p className="warn">{closed ? "Restaurant is closed" : blocked}</p>}
        <div className="card-foot">
          <div><strong>{money(dish.price)}</strong><b className="rating">★ {dish.rating.toFixed(1)}</b></div>
          {line ? <Quantity dishId={dish.id} name={dish.name} quantity={line.quantity} />
            : <button type="button" className="btn small" disabled={busy || !!blocked || closed} onClick={() => addDish(dish, restaurant)}>Add</button>}
        </div>
      </div>
      <Modal open={details} onClose={() => setDetails(false)} label={dish.name}>
        <div className="card-art tone-2"><Art name={dish.name} /></div>
        <h2>{dish.name}</h2>
        <p>{restaurant.name} · {money(dish.price)} · ★ {dish.rating.toFixed(1)}</p>
        <p>{dishFacts(dish)}</p>
        <p>{dish.allergens.length ? `Listed allergens: ${dish.allergens.map(words).join(", ")}.` : "No allergens are listed for this dish."}</p>
        <button type="button" className="btn ghost" onClick={() => setDetails(false)}>Close</button>
      </Modal>
    </article>
  );
}
