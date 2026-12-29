"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { errorText, money } from "@/lib/food";
import type { Profile } from "@/lib/types";
import { useStore } from "@/state/store";
import CartList from "./CartList";
import { CitySelect, DietFields } from "./ProfileFields";
import { Icon, Modal } from "./ui";

const LINKS = [["/", "Home", "home"], ["/restaurants", "Explore", "search"], ["/genie", "AI Genie", "genie"], ["/orders", "Orders", "orders"], ["/profile", "Profile", "user"]] as const;

export default function Shell({ children }: { children: ReactNode }) {
  const s = useStore();
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const current = (href: string) => (href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined;
  const toggleTheme = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("twiggy_theme", next); } catch {}
  };

  return (
    <>
      <header className={`nav ${scrolled ? "scrolled" : ""}`}>
        <Link href="/" className="logo"><span>✦</span> Twiggy <em>Genie</em></Link>
        <CitySelect value={s.profile.city} onChange={s.setCity} />
        <nav aria-label="Main">
          {LINKS.slice(0, 2).map(([href, text]) => <Link key={href} href={href} aria-current={current(href)}>{text}</Link>)}
          <Link href="/#categories">Categories</Link>
          {LINKS.slice(2, 4).map(([href, text]) => <Link key={href} href={href} aria-current={current(href)}>{text}</Link>)}
        </nav>
        <div className="nav-actions">
          <button className="icon-btn" onClick={toggleTheme} aria-label="Switch light or dark theme"><Icon name="moon" /></button>
          {s.token ? <Link href="/profile" className="avatar" aria-label="Your profile">{(s.profile.name || "G").charAt(0).toUpperCase()}</Link>
            : <button className="btn small" onClick={() => s.setOnboarding(true)}>Get started</button>}
          <button className="icon-btn" onClick={() => s.setDrawer(true)} aria-label={`Cart, ${s.cart.itemCount} items`}>
            <Icon name="cart" />{s.cart.itemCount > 0 && <span className="count" key={s.cart.itemCount}>{s.cart.itemCount}</span>}
          </button>
        </div>
      </header>

      {s.offline && <div className="banner" role="alert">{s.offline} <button className="btn small ghost" onClick={s.retry}>Retry</button></div>}
      <div className="page">{children}</div>

      <footer className="foot">
        <p className="foot-title">Your cravings, one conversation away.</p>
        <p>Order statuses and delivery times are simulated. No payment is taken.</p>
      </footer>

      {s.cart.itemCount > 0 && path !== "/checkout" && path !== "/genie" && (
        <button className="float-cart btn" onClick={() => s.setDrawer(true)}>{s.cart.itemCount} in cart · {money(s.cart.totalAmount)}</button>
      )}
      <nav className="tabbar" aria-label="Mobile">
        {LINKS.map(([href, text, icon]) => <Link key={href} href={href} aria-current={current(href)}><Icon name={icon} />{text}</Link>)}
      </nav>

      <Modal open={s.drawer} onClose={() => s.setDrawer(false)} label="Your cart" className="drawer">
        <div className="row between"><h2>Your cart</h2><button className="link" onClick={() => s.setDrawer(false)}>Close</button></div>
        <CartList onNavigate={() => s.setDrawer(false)} />
      </Modal>
      <Modal open={!!s.conflict} onClose={() => s.setConflict(null)} label="Start a new cart?">
        <h2>Start a new cart?</h2>
        <p>Your cart has food from {s.cart.items[0]?.restaurant}. Empty it and add from {s.conflict?.restaurant}?</p>
        <div className="row"><button className="btn" onClick={s.confirmSwitch}>Start new cart</button><button className="btn ghost" onClick={() => s.setConflict(null)}>Keep current</button></div>
      </Modal>
      <Modal open={s.onboarding} onClose={() => s.setOnboarding(false)} label="Set up your food profile">
        <Onboarding />
      </Modal>
      <div className="toasts" aria-live="polite">{s.toasts.map((t) => <div key={t.id} className={`toast ${t.bad ? "bad" : ""}`}>{t.text}</div>)}</div>
    </>
  );
}

function Onboarding() {
  const s = useStore();
  const [draft, setDraft] = useState<Profile>({ ...s.profile, diet: "veg" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form className="form" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setError("");
      try { await s.startSession(draft); } catch (err) { setError(errorText(err)); setBusy(false); }
    }}>
      <h2>Set your table</h2>
      <p className="meta">No password needed. This creates a private session on this device.</p>
      <label>Your name (optional)<input value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
      <div className="two">
        <label>City<CitySelect value={draft.city} onChange={(city) => setDraft({ ...draft, city })} /></label>
        <label>Budget per order (₹)<input type="number" min={1} step={1} required value={draft.budget || ""} onChange={(e) => setDraft({ ...draft, budget: Math.floor(Number(e.target.value)) })} /></label>
      </div>
      <DietFields value={draft} onChange={setDraft} />
      <label>Delivery address (optional)<input value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} /></label>
      {error && <p className="warn" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? "Setting up…" : "Start ordering"}</button>
      <button type="button" className="link" onClick={() => s.setOnboarding(false)}>Just browsing</button>
    </form>
  );
}
