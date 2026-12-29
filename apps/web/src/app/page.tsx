"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Art from "@/components/Art";
import { DishCard, RestaurantCard } from "@/components/cards";
import { Empty, Reveal, Skeletons } from "@/components/ui";
import { useCatalog } from "@/lib/catalog";
import { CUISINES, blockedReason, mealTime, money } from "@/lib/food";
import type { CatalogDish } from "@/lib/types";
import { useStore } from "@/state/store";

const PROMPTS = ["Find me something spicy", "Dinner under ₹300", "Recommend vegetarian food"];

/** Highest rated first, at most one per dish name and per restaurant so a row has variety. */
function varied(list: CatalogDish[], count: number) {
  const names = new Set<string>(), places = new Set<string>();
  return [...list].sort((a, b) => b.rating - a.rating || a.price - b.price).filter((d) => {
    const name = d.name.split(" (")[0];
    if (names.has(name) || places.has(d.restaurant.id)) return false;
    names.add(name); places.add(d.restaurant.id);
    return true;
  }).slice(0, count);
}

export default function Home() {
  const s = useStore();
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const { data, error, retry } = useCatalog(s.profile.city, s.profile.latitude, s.profile.longitude);
  // The catalog only arrives in the browser, so reading the clock here can't cause a hydration mismatch.
  const time = data ? mealTime(new Date().getHours()) : null;

  const genie = (text: string) => {
    if (!text.trim()) return;
    if (!s.token) { s.setOnboarding(true); return; }
    s.ask(text);
    router.push("/genie");
  };

  const open = data?.dishes.filter((d) => d.restaurant.isOpen && (!s.token || !blockedReason(d, s.profile))) ?? [];
  const top = varied(open, 4);
  const today = varied(open.filter((d) => time?.cuisines.includes(d.restaurant.cuisine) && !top.includes(d)), 4);
  const pastIds = new Set(s.orders.flatMap((o) => o.items?.map((i) => i.dishId) ?? []));
  const liked = new Set([...s.local.cuisines, ...(data?.dishes.filter((d) => pastIds.has(d.id)).map((d) => d.restaurant.cuisine) ?? [])]);
  const forYou = varied(open.filter((d) => d.price <= s.profile.budget && (!liked.size || liked.has(d.restaurant.cuisine)) && !top.includes(d) && !today.includes(d)), 4);
  const featured = data?.restaurants.filter((r) => r.isOpen).slice(0, 4) ?? [];
  const row = (dishes: CatalogDish[]) => <div className="grid">{dishes.map((d) => <DishCard key={d.id} dish={d} restaurant={d.restaurant} showRestaurant />)}</div>;

  return (
    <main>
      <section className="hero">
        <div>
          <p className="eyebrow">{time ? time.greeting : "AI food concierge"}{s.profile.name && `, ${s.profile.name}`}</p>
          <h1>Your cravings, <em>one conversation</em> away.</h1>
          <p className="lead">Tell Genie what you want. It searches real menus in {s.profile.city}, fills your cart and waits for your yes.</p>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); genie(prompt); }}>
            <input aria-label="Ask Genie" placeholder="Something spicy under ₹300…" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            <button className="btn">Ask Genie</button>
          </form>
          <div className="chips">{PROMPTS.map((p) => <button key={p} className="chip" onClick={() => genie(p)}>{p}</button>)}</div>
          <div className="row">
            <a href="#popular" className="btn ghost">Explore food</a>
            <Link href="/restaurants" className="btn ghost">Discover restaurants</Link>
          </div>
        </div>
        <div className="plate" aria-hidden="true">
          <Art name="Biryani" className="main" />
          <Art name="Masala Dosa" className="float a" />
          <Art name="Gulab Jamun" className="float b" />
          <Art name="Noodles" className="float c" />
        </div>
      </section>

      <Reveal className="section">
        <h2 id="categories">What are you in the mood for?</h2>
        <div className="categories">
          {CUISINES.map((c) => {
            const count = data?.restaurants.filter((r) => r.cuisine === c).length;
            return (
              <Link key={c} href={`/restaurants?cuisine=${encodeURIComponent(c)}`} className={`category ${count === 0 ? "none" : ""}`}>
                <Art name={c} /><span>{c}</span>
                {count !== undefined && <small>{count ? `${count} place${count > 1 ? "s" : ""}` : `None in ${s.profile.city}`}</small>}
              </Link>
            );
          })}
        </div>
      </Reveal>

      {error && <Empty title="Couldn't load the food"><p>{error}</p><button className="btn" onClick={retry}>Try again</button></Empty>}
      {!data && !error && <div className="section"><Skeletons /><p className="meta">Loading menus. A sleeping server can take a minute to wake.</p></div>}

      {s.local.recent.length > 0 && <Reveal className="section"><h2>Recently viewed</h2><div className="grid">{s.local.recent.slice(0, 4).map((r) => <RestaurantCard key={r.id} restaurant={r} />)}</div></Reveal>}

      {data && <>
        <Reveal className="section">
          <div className="row between"><h2>Top-rated restaurants in {s.profile.city}</h2><Link href="/restaurants" className="link">See all</Link></div>
          <div className="grid">{featured.map((r) => <RestaurantCard key={r.id} restaurant={r} />)}</div>
        </Reveal>
        <Reveal className="section"><h2 id="popular">Top-rated dishes</h2>{row(top)}</Reveal>
        {today.length > 0 && <Reveal className="section"><h2>Today&rsquo;s picks</h2><p className="meta">Chosen for this time of day: {time?.cuisines.join(" and ")}.</p>{row(today)}</Reveal>}
        {s.token && forYou.length > 0 && <Reveal className="section">
          <h2>Recommended for you</h2>
          <p className="meta">Suits your diet and allergies, under {money(s.profile.budget)}{liked.size ? `, from ${[...liked].join(", ")}` : ""}.</p>
          {row(forYou)}
        </Reveal>}
        <Reveal className="section promo">
          <h2>Want a personal pick?</h2>
          <p>Genie reads your diet, allergies and budget, then searches live menus.</p>
          <button className="btn" onClick={() => genie("Recommend something for me based on my profile")}>Ask for my recommendations</button>
        </Reveal>
      </>}
    </main>
  );
}
