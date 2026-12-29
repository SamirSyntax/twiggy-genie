"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Art from "@/components/Art";
import CartList from "@/components/CartList";
import { DishCard } from "@/components/cards";
import { Empty, Skeletons } from "@/components/ui";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { dishCategory } from "@/lib/food";
import type { Dish, Restaurant } from "@/lib/types";
import { useStore } from "@/state/store";

export default function RestaurantPage() {
  const { id } = useParams<{ id: string }>();
  return <Menu key={id} id={id} />;
}

function Menu({ id }: { id: string }) {
  const s = useStore();
  const { remember } = s;
  const [data, setData] = useState<{ restaurant: Restaurant; menu: Dish[] } | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const catalog = useCatalog(s.profile.city, s.profile.latitude, s.profile.longitude);
  const extra = catalog.data?.restaurants.find((r) => r.id === id);

  useEffect(() => {
    api.menu(id).then(setData).catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (!data || !s.ready) return;
    remember((l) => ({ recent: [data.restaurant, ...l.recent.filter((r) => r.id !== data.restaurant.id)].slice(0, 8) }));
  }, [data, s.ready, remember]);

  if (error) return <Empty title="Couldn't open this restaurant"><p>{error}</p><Link href="/restaurants" className="btn">Back to restaurants</Link></Empty>;
  if (!data) return <div className="section"><div className="skeleton banner-skeleton" /><Skeletons count={6} /></div>;

  const r = { ...data.restaurant, ...extra };
  const dishes = data.menu.filter((d) => d.name.toLowerCase().includes(q.trim().toLowerCase()));
  const groups = [...new Set(data.menu.map((d) => dishCategory(d.name)))].sort();
  const slug = (g: string) => g.replace(/\W+/g, "-").toLowerCase();

  return (
    <main className="section">
      <header className="restaurant-banner">
        <div>
          <Link href="/restaurants" className="link">← All restaurants</Link>
          <h1>{r.name}</h1>
          <p>{r.cuisine} · {r.city}{r.priceBand ? ` · ${"₹".repeat(r.priceBand)}` : ""}</p>
          {r.description && <p className="meta">{r.description}</p>}
          <div className="chips">
            <span className="chip">★ {r.rating.toFixed(1)}</span>
            <span className="chip">{r.isOpen ? "Open now" : "Closed"}{r.openHours && ` · ${r.openHours}`}</span>
            <span className="chip">{r.estimatedDeliveryMinutes != null ? `About ${r.estimatedDeliveryMinutes} min, ${r.distanceKm} km` : "Add your location in Profile for delivery time"}</span>
          </div>
        </div>
        <Art name={r.cuisine} className="float" />
      </header>
      <div className="with-aside">
        <div>
          <div className="menu-tools">
            <input aria-label="Search this menu" placeholder="Search this menu…" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="chips">{groups.map((g) => <a key={g} className="chip" href={`#${slug(g)}`}>{g}</a>)}</div>
          </div>
          {!dishes.length && <Empty title="No dishes match" />}
          {groups.map((g) => {
            const list = dishes.filter((d) => dishCategory(d.name) === g);
            return list.length > 0 && (
              <section key={g} id={slug(g)} className="menu-group">
                <h2>{g}</h2>
                <div className="grid">{list.map((d) => <DishCard key={d.id} dish={d} restaurant={r} />)}</div>
              </section>
            );
          })}
        </div>
        <aside className="panel sticky"><h2>Your cart</h2><CartList /></aside>
      </div>
    </main>
  );
}
