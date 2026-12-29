"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import CartList from "@/components/CartList";
import { Empty, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText, money } from "@/lib/food";
import type { Preview } from "@/lib/types";
import { useStore } from "@/state/store";

export default function Checkout() {
  const s = useStore();
  const router = useRouter();
  const [preview, setPreview] = useState<{ cart: string; data: Preview } | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const signature = JSON.stringify(s.cart.items.map((i) => [i.dishId, i.quantity]));
  // A preview is only shown while the cart it was made from is unchanged.
  const current = preview?.cart === signature ? preview.data : null;
  const delivery = address ?? s.profile.address;

  if (s.ready && !s.token) return <Empty title="Set up your profile to check out"><button className="btn" onClick={() => s.setOnboarding(true)}>Get started</button></Empty>;

  async function review() {
    setWorking(true); setError("");
    try {
      if (delivery.trim() && delivery !== s.profile.address) await s.saveProfile({ address: delivery });
      setApproved(false);
      setPreview({ cart: signature, data: await api.preview(s.token) });
    } catch (e) { setError(errorText(e)); }
    finally { setWorking(false); }
  }

  async function place() {
    if (!current) return;
    setWorking(true); setError("");
    try {
      const { order } = await api.place(s.token, current.confirmationId, current.requiresAdditionalConfirmation && approved);
      await s.orderPlaced(order, current.restaurant);
      router.push(`/orders/${order.id}`);
    } catch (e) {
      setPreview(null);
      setError(errorText(e));
      setWorking(false);
    }
  }

  return (
    <main className="section">
      <h1 className="title">Checkout</h1>
      <div className="with-aside">
        <div className="panel"><h2>Order summary</h2><CartList checkout /></div>
        <aside className="panel sticky form">
          <h2>Delivery</h2>
          {s.local.addresses.length > 0 && <div className="chips">{s.local.addresses.map((a) => <button key={a.label + a.text} className="chip" aria-pressed={delivery === a.text} onClick={() => { setAddress(a.text); setPreview(null); }}>{a.label}</button>)}</div>}
          <label>Delivery address<textarea rows={3} value={delivery} onChange={(e) => { setAddress(e.target.value); setPreview(null); }} /></label>
          <p className="meta">Contact: {s.profile.name || "Guest"}. No phone or email is stored.</p>
          <p className="meta">No online payment is set up, so nothing is charged. No delivery fee or tax is added by the server.</p>
          {error && <p className="warn" role="alert">{error}</p>}
          <button className="btn wide" disabled={working || s.busy || !s.cart.itemCount || !delivery.trim()} onClick={review}>{working && !current ? "Checking…" : "Review order"}</button>
          {!delivery.trim() && <p className="meta">Add an address to continue.</p>}
        </aside>
      </div>
      <Modal open={!!current} onClose={() => setPreview(null)} label="Confirm your order">
        {current && <>
          <h2>Confirm your order</h2>
          <p><strong>{current.restaurant}</strong></p>
          <dl className="price">
            {current.items.map((i) => <div key={i.dishId}><dt>{i.quantity} × {i.dishName}</dt><dd>{money(i.subtotal)}</dd></div>)}
            <div className="grand"><dt>Total</dt><dd>{money(current.totalAmount)}</dd></div>
          </dl>
          <p>Deliver to: {delivery}</p>
          {current.requiresAdditionalConfirmation && <label className="check warn"><input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />This is over ₹2,000. I approve {money(current.totalAmount)}.</label>}
          <p className="meta">This preview expires in 5 minutes.</p>
          <div className="row">
            <button className="btn" disabled={working || (current.requiresAdditionalConfirmation && !approved)} onClick={place}>{working ? "Placing…" : "Place order"}</button>
            <button className="btn ghost" onClick={() => setPreview(null)}>Go back</button>
          </div>
        </>}
      </Modal>
    </main>
  );
}
