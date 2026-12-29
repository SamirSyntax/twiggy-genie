"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { money, words } from "@/lib/food";
import type { Order } from "@/lib/types";
import { useStore } from "@/state/store";

export function ReorderButton({ order }: { order: Order }) {
  const s = useStore();
  const router = useRouter();
  if (!order.items?.length) return null;
  const items = order.items;
  return (
    <button className="btn small ghost" disabled={s.busy} onClick={async () => {
      if (s.cart.itemCount && !window.confirm("Replace what's in your cart with this order?")) return;
      const ok = await s.changeCart(async (t) => {
        for (const item of s.cart.items) await api.removeItem(t, item.dishId);
        for (const item of items) await api.addItem(t, item.dishId, item.quantity);
      }, "Added to your cart at today's prices");
      if (ok) router.push("/checkout");
    }}>Reorder</button>
  );
}

export default function OrderCard({ order }: { order: Order }) {
  return (
    <article className="panel order-card">
      <div className="row between">
        <div><strong>{order.restaurant ?? "Your order"}</strong><p className="meta">#{order.id.slice(-6)} · {new Date(order.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p></div>
        <span className={`status ${order.status}`}>{words(order.status)}</span>
      </div>
      <p>{order.items?.map((i) => `${i.quantity} × ${i.dishName}`).join(", ")}</p>
      <div className="row between">
        <strong>{money(order.totalAmount)}</strong>
        <div className="row"><ReorderButton order={order} />
          <Link className="btn small" href={`/orders/${order.id}`}>{order.status === "DELIVERED" || order.status === "CANCELLED" ? "View details" : "Track order"}</Link></div>
      </div>
    </article>
  );
}
