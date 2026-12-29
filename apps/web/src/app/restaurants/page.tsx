"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DishCard, RestaurantCard } from "@/components/cards";
import { Empty, Skeletons } from "@/components/ui";
import { useCatalog } from "@/lib/catalog";
import { CUISINES } from "@/lib/food";
import { useStore } from "@/state/store";

export default function Page() {
  return <Suspense fallback={<div className="section"><Skeletons count={8} /></div>}><Route /></Suspense>;
}

function Route() {
  const cuisine = useSearchParams().get("cuisine") ?? "";
  return <Explore key={cuisine} initial={cuisine} />;
}

function Explore({ initial }: { initial: string }) {
  const s = useStore();
  const { data, error, retry } = useCatalog(s.profile.city, s.profile.latitude, s.profile.longitude);
  const [mode, setMode] = useState<"restaurants" | "dishes">("restaurants");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ cuisine: initial, rating: 0, price: 0, diet: "", open: true, sort: "rating" });
  const [limit, setLimit] = useState(24);
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setLimit(24); };
  const text = q.trim().toLowerCase();

  const dietOk = (vegType: string, jain: boolean) =>
    !f.diet || (f.diet === "jain" ? jain && vegType === "veg" : f.diet === "egg" ? vegType !== "nonveg" : vegType === f.diet);
  const dishes = data?.dishes ?? [];
  const withDiet = new Set(dishes.filter((d) => dietOk(d.vegType, d.jainFriendly)).map((d) => d.restaurant.id));
  const match = (r: { cuisine: string; rating: number; priceBand: number; isOpen: boolean }) =>
    (!f.cuisine || r.cuisine === f.cuisine) && r.rating >= f.rating && (!f.price || r.priceBand <= f.price) && (!f.open || r.isOpen);
  const by = <T extends { rating: number }>(cost: (x: T) => number, eta: (x: T) => number) => (a: T, b: T) =>
    f.sort === "low" ? cost(a) - cost(b) : f.sort === "high" ? cost(b) - cost(a) : f.sort === "fast" ? eta(a) - eta(b) : b.rating - a.rating;

  const restaurants = (data?.restaurants ?? [])
    .filter((r) => match(r) && withDiet.has(r.id) && `${r.name} ${r.cuisine}`.toLowerCase().includes(text))
    .sort(by((r) => r.priceBand, (r) => r.estimatedDeliveryMinutes ?? 999));
  const found = dishes
    .filter((d) => match(d.restaurant) && dietOk(d.vegType, d.jainFriendly) && d.name.toLowerCase().includes(text))
    .sort(by((d) => d.price, (d) => d.prepMinutes));
  const names = [...new Set(mode === "dishes" ? dishes.map((d) => d.name.split(" (")[0]) : restaurants.map((r) => r.name))];
  const saveSearch = () => text && s.remember((l) => ({ searches: [q.trim(), ...l.searches.filter((x) => x !== q.trim())].slice(0, 5) }));

  return (
    <main className="section">
      <h1 className="title">Explore {s.profile.city}</h1>
      <div className="segment" role="group" aria-label="Search for">
        {(["restaurants", "dishes"] as const).map((m) => <button key={m} aria-pressed={mode === m} onClick={() => { setMode(m); setLimit(24); }}>{m}</button>)}
      </div>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); saveSearch(); }}>
        <input list="suggestions" aria-label={`Search ${mode}`} placeholder={`Search ${mode}…`} value={q} onChange={(e) => setQ(e.target.value)} onBlur={saveSearch} />
        <datalist id="suggestions">{names.map((n) => <option key={n} value={n} />)}</datalist>
      </form>
      {s.local.searches.length > 0 && <div className="chips"><span className="meta">Recent:</span>{s.local.searches.map((x) => <button key={x} className="chip" onClick={() => setQ(x)}>{x}</button>)}</div>}
      <div className="filters">
        <select aria-label="Cuisine" value={f.cuisine} onChange={(e) => set({ cuisine: e.target.value })}><option value="">All cuisines</option>{CUISINES.map((c) => <option key={c}>{c}</option>)}</select>
        <select aria-label="Rating" value={f.rating} onChange={(e) => set({ rating: Number(e.target.value) })}><option value={0}>Any rating</option><option value={3.5}>3.5+ ★</option><option value={4}>4+ ★</option><option value={4.5}>4.5+ ★</option></select>
        <select aria-label="Price level" value={f.price} onChange={(e) => set({ price: Number(e.target.value) })}><option value={0}>Any price</option><option value={1}>₹</option><option value={2}>Up to ₹₹</option><option value={3}>Up to ₹₹₹</option></select>
        <select aria-label="Diet" value={f.diet} onChange={(e) => set({ diet: e.target.value })}><option value="">Any diet</option><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="egg">Veg + egg</option><option value="nonveg">Has non-veg</option></select>
        <select aria-label="Sort by" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>
          <option value="rating">Top rated</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option>
          {(mode === "dishes" || s.profile.latitude !== undefined) && <option value="fast">{mode === "dishes" ? "Quickest to cook" : "Fastest delivery"}</option>}
        </select>
        <label className="check"><input type="checkbox" checked={f.open} onChange={(e) => set({ open: e.target.checked })} />Open now</label>
      </div>
      {error && <Empty title="Couldn't load"><p>{error}</p><button className="btn" onClick={retry}>Try again</button></Empty>}
      {!data && !error && <Skeletons count={8} />}
      {data && !(mode === "dishes" ? found : restaurants).length && <Empty title="Nothing matches">
        <p>{f.cuisine && !data.restaurants.some((r) => r.cuisine === f.cuisine) ? `There are no ${f.cuisine} restaurants in ${s.profile.city}. Try another city from the top bar.` : "Loosen a filter or try another word."}</p>
      </Empty>}
      <div className="grid stagger">
        {mode === "restaurants" ? restaurants.slice(0, limit).map((r) => <RestaurantCard key={r.id} restaurant={r} />)
          : found.slice(0, limit).map((d) => <DishCard key={d.id} dish={d} restaurant={d.restaurant} showRestaurant />)}
      </div>
      {(mode === "dishes" ? found : restaurants).length > limit && <button className="btn ghost more" onClick={() => setLimit(limit + 24)}>Show more</button>}
    </main>
  );
}
