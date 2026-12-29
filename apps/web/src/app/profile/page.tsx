"use client";

import Link from "next/link";
import { useState } from "react";
import { DishCard, RestaurantCard } from "@/components/cards";
import OrderCard from "@/components/OrderCard";
import { CitySelect, DietFields } from "@/components/ProfileFields";
import { Empty, Skeletons } from "@/components/ui";
import { CUISINES, errorText, money } from "@/lib/food";
import type { Profile } from "@/lib/types";
import { useStore } from "@/state/store";

const TABS = ["Overview", "Personal info", "My orders", "Addresses", "Favourites", "Diet", "Budget", "Security"] as const;
type Tab = (typeof TABS)[number];

export default function ProfilePage() {
  const s = useStore();
  const [tab, setTab] = useState<Tab>("Overview");
  if (!s.ready) return <div className="section"><Skeletons /></div>;
  if (!s.token) return <Empty title="No profile yet"><button className="btn" onClick={() => s.setOnboarding(true)}>Create my food profile</button></Empty>;
  return (
    <main className="section profile">
      <aside className="panel side">
        <div className="avatar big">{(s.profile.name || "G").charAt(0).toUpperCase()}</div>
        <h2>{s.profile.name || "Guest"}</h2>
        <nav aria-label="Profile sections">{TABS.map((t) => <button key={t} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>{t}</button>)}</nav>
      </aside>
      <section className="panel content page-enter" key={tab}>
        <h1 className="title">{tab}</h1>
        <Section tab={tab} go={setTab} />
      </section>
    </main>
  );
}

/** A form over a copy of the profile; only the listed fields are sent. */
function Editor({ keys, children }: { keys: (keyof Profile)[]; children: (draft: Profile, set: (p: Partial<Profile>) => void, apply: (p: Profile) => void) => React.ReactNode }) {
  const s = useStore();
  const [draft, setDraft] = useState(s.profile);
  const [busy, setBusy] = useState(false);
  return (
    <form className="form" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      try { await s.saveProfile(Object.fromEntries(keys.map((k) => [k, draft[k]])) as Partial<Profile>); }
      catch (err) { s.toast(errorText(err), true); }
      finally { setBusy(false); }
    }}>
      {children(draft, (p) => setDraft((d) => ({ ...d, ...p })), setDraft)}
      <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
    </form>
  );
}

function Section({ tab, go }: { tab: Tab; go: (t: Tab) => void }) {
  const s = useStore();
  const [label, setLabel] = useState("Home");
  const [text, setText] = useState("");

  if (tab === "Overview") return (
    <>
      <div className="stats">
        <div><b>{s.orders.length}</b>orders</div>
        <div><b>{s.local.restaurants.length + s.local.dishes.length}</b>favourites</div>
        <div><b>{money(s.profile.budget)}</b>budget</div>
      </div>
      <p>{s.profile.city} · {s.profile.address || "No delivery address"}</p>
      {s.profile.createdAt && <p className="meta">Member since {new Date(s.profile.createdAt).toLocaleDateString("en-IN", { dateStyle: "long" })}</p>}
      <button className="btn" onClick={() => go("Personal info")}>Edit profile</button>
    </>
  );
  if (tab === "Personal info") return (
    <Editor keys={["name", "city", "latitude", "longitude"]}>{(d, set) => <>
      <label>Full name<input value={d.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} /></label>
      <label>City<CitySelect value={d.city} onChange={(city) => set({ city })} /></label>
      <button type="button" className="btn ghost" onClick={() => navigator.geolocation?.getCurrentPosition(
        (p) => set({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
        () => s.toast("Location permission wasn't granted.", true))}>{d.latitude === undefined ? "Use my location (enables delivery time)" : "Location set ✓ Update"}</button>
      <p className="meta">Email and phone aren&rsquo;t collected by Twiggy Genie yet.</p>
    </>}</Editor>
  );
  if (tab === "My orders") return <div className="stack">{s.orders.slice(0, 3).map((o) => <OrderCard key={o.id} order={o} />)}<Link href="/orders" className="btn ghost">See all orders</Link></div>;
  if (tab === "Addresses") return (
    <div className="form">
      <p><strong>Default:</strong> {s.profile.address || "None yet"}</p>
      {s.local.addresses.map((a, i) => (
        <div className="panel row between" key={a.label + i}>
          <div><strong>{a.label}</strong><p>{a.text}</p></div>
          <div className="row">
            {a.text === s.profile.address ? <span className="status DELIVERED">Default</span>
              : <button className="btn small ghost" onClick={() => s.saveProfile({ address: a.text }).catch((e) => s.toast(errorText(e), true))}>Make default</button>}
            <button className="link" onClick={() => s.remember((l) => ({ addresses: l.addresses.filter((_, x) => x !== i) }))}>Delete</button>
          </div>
        </div>
      ))}
      <form className="form" onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        s.remember((l) => ({ addresses: [...l.addresses, { label: label.trim() || "Address", text: text.trim() }] }));
        if (!s.profile.address) s.saveProfile({ address: text.trim() }).catch((err) => s.toast(errorText(err), true));
        setText("");
      }}>
        <label>Label<input value={label} onChange={(e) => setLabel(e.target.value)} /></label>
        <label>Address<textarea rows={2} required value={text} onChange={(e) => setText(e.target.value)} /></label>
        <button className="btn">Add address</button>
      </form>
      <p className="meta">Extra addresses are saved on this device. The default one is saved to your account.</p>
    </div>
  );
  if (tab === "Favourites") return (
    <>
      <fieldset><legend>Favourite cuisines</legend><div className="chips">{CUISINES.map((c) => {
        const on = s.local.cuisines.includes(c);
        return <button key={c} className="chip" aria-pressed={on} onClick={() => s.remember((l) => ({ cuisines: on ? l.cuisines.filter((x) => x !== c) : [...l.cuisines, c] }))}>{c}</button>;
      })}</div></fieldset>
      {!s.local.restaurants.length && !s.local.dishes.length && <Empty title="Tap a heart to save favourites" />}
      <div className="grid">{s.local.restaurants.map((r) => <RestaurantCard key={r.id} restaurant={r} />)}</div>
      <div className="grid">{s.local.dishes.map((d) => <DishCard key={d.id} dish={d} restaurant={{ id: d.restaurantId, name: d.restaurant }} showRestaurant />)}</div>
      <p className="meta">Saved on this device.</p>
    </>
  );
  if (tab === "Diet") return <Editor keys={["diet", "allergens"]}>{(d, _set, apply) => <DietFields value={d} onChange={apply} />}</Editor>;
  if (tab === "Budget") return (
    <Editor keys={["budget"]}>{(d, set) => <label>Budget per order (₹)<input type="number" min={1} step={1} required value={d.budget || ""} onChange={(e) => set({ budget: Math.floor(Number(e.target.value)) })} /></label>}</Editor>
  );
  return (
    <div className="form">
      <p>Twiggy Genie has no password login yet. This browser holds a private session token that acts as your key.</p>
      <label className="check"><input type="checkbox" checked={s.local.notify} onChange={(e) => {
        s.remember({ notify: e.target.checked });
        if (e.target.checked && typeof Notification !== "undefined") void Notification.requestPermission();
      }} />Notify me when an order status changes</label>
      <p className="warn">Ending the session is permanent: this profile and its orders can&rsquo;t be opened again.</p>
      <button className="btn ghost" onClick={() => { if (window.confirm("End this session? You can't get it back.")) s.signOut(); }}>End session</button>
    </div>
  );
}
