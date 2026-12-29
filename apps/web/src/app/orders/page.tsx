"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import OrderCard from "@/components/OrderCard";
import { Empty, Skeletons } from "@/components/ui";
import { errorText } from "@/lib/food";
import { useStore } from "@/state/store";

const TABS = ["All", "Active", "Delivered", "Cancelled"] as const;

export default function Orders() {
  const s = useStore();
  const { token, loadOrders, toast } = s;
  const [tab, setTab] = useState<(typeof TABS)[number]>("All");
  useEffect(() => { if (token) loadOrders(token).catch((e) => toast(errorText(e), true)); }, [token, loadOrders, toast]);

  if (!s.ready) return <div className="section"><Skeletons /></div>;
  if (!s.token) return <Empty title="Your orders live here"><button className="btn" onClick={() => s.setOnboarding(true)}>Get started</button></Empty>;
  const list = s.orders.filter((o) => tab === "All" || (tab === "Active" ? o.status !== "DELIVERED" && o.status !== "CANCELLED" : o.status === tab.toUpperCase()));
  return (
    <main className="section narrow">
      <h1 className="title">My orders</h1>
      <div className="segment" role="group" aria-label="Filter orders">{TABS.map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
      {!list.length && <Empty title="No orders here"><Link href="/restaurants" className="btn">Find food</Link></Empty>}
      <div className="stack stagger">{list.map((o) => <OrderCard key={o.id} order={o} />)}</div>
    </main>
  );
}
