"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import Art from "@/components/Art";
import { ReorderButton } from "@/components/OrderCard";
import OrderTimeline from "@/components/OrderTimeline";
import { Empty, Skeletons } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText, money, words } from "@/lib/food";
import { useOrderStream } from "@/lib/useOrderStream";
import { useStore } from "@/state/store";

const LINK = { connecting: "Connecting…", live: "Live updates on", reconnecting: "Connection lost. Reconnecting…", closed: "Tracking finished" };

export default function Tracking() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  if (!s.ready) return <div className="section"><Skeletons /></div>;
  if (!s.token) return <Empty title="Sign-in session not found"><p>Orders can only be opened on the device that placed them.</p></Empty>;
  return <Track key={id} id={id} />;
}

function Track({ id }: { id: string }) {
  const s = useStore();
  const { order, setOrder, link, error } = useOrderStream(s.token, id, () => { s.loadOrders(s.token).catch(() => {}); });
  const [busy, setBusy] = useState(false);
  if (error) return <Empty title="Couldn't load this order"><p>{error}</p><Link href="/orders" className="btn">My orders</Link></Empty>;
  if (!order) return <div className="section"><Skeletons /><p className="meta">{LINK[link]}</p></div>;
  const meta = s.orders.find((o) => o.id === id) ?? s.local.orderMeta[id];

  return (
    <main className="section narrow">
      <Link href="/orders" className="link">← My orders</Link>
      <div className="panel track-hero">
        <Art name="snack" className={order.status === "DELIVERED" || order.status === "CANCELLED" ? "" : "ride"} />
        <div>
          <p className={`live ${link}`} role="status">{LINK[link]}</p>
          <h1 className="title">{words(order.status)}</h1>
          <p className="meta">Order #{order.id.slice(-6)} · updated {new Date(order.updatedAt).toLocaleTimeString("en-IN")}</p>
        </div>
      </div>
      <div className="panel"><OrderTimeline status={order.status} /><p className="meta">Progress is simulated by the server, about one step every 30 seconds. No courier or arrival time is tracked.</p></div>
      <div className="panel">
        <h2>{meta?.restaurant ?? "Order summary"}</h2>
        <dl className="price">
          {order.items?.map((i) => <div key={i.dishId}><dt>{i.quantity} × {i.dishName}</dt><dd>{money(i.unitPrice * i.quantity)}</dd></div>)}
          <div className="grand"><dt>Total</dt><dd>{money(order.totalAmount)}</dd></div>
        </dl>
        {meta?.address && <p>Delivering to: {meta.address}</p>}
        <div className="row">
          <ReorderButton order={order} />
          {order.status === "PLACED" && <button className="btn small ghost" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const next = await api.cancel(s.token, id);
              setOrder({ ...order, ...next });
              s.toast("Order cancelled.");
            } catch (e) { s.toast(errorText(e), true); }
            finally { setBusy(false); s.loadOrders(s.token).catch(() => {}); }
          }}>Cancel order</button>}
        </div>
      </div>
    </main>
  );
}
