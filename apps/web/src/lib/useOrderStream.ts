import { useEffect, useState } from "react";
import { ApiError, api } from "./api";
import { readEvents } from "./sse";
import type { Order, Status } from "./types";

export type Link = "connecting" | "live" | "reconnecting" | "closed";
const done = (s: Status) => s === "DELIVERED" || s === "CANCELLED";

/** Loads one order, follows its live stream, and reconnects with a growing delay. */
export function useOrderStream(token: string, id: string, onChange: () => void) {
  const [order, setOrder] = useState<Order | null>(null);
  const [link, setLink] = useState<Link>("connecting");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let delay = 1000;
    async function connect() {
      try {
        // Re-read first: changes made while disconnected (including a cancel) are not replayed.
        const fresh = await api.order(token, id);
        if (controller.signal.aborted) return;
        setOrder(fresh);
        setError("");
        if (done(fresh.status)) { setLink("closed"); return; }
        await readEvents(`/api/orders/${encodeURIComponent(id)}/events`, token, (name, data) => {
          if (name !== "order_status") return;
          const status = data.status as Status;
          setOrder((o) => o && { ...o, status, updatedAt: String(data.updatedAt) });
          onChange();
          if (done(status)) { setLink("closed"); controller.abort(); }
        }, { signal: controller.signal, onOpen: () => { delay = 1000; setLink("live"); } });
      } catch (e) {
        if (controller.signal.aborted) return;
        if (e instanceof ApiError && (e.status === 404 || e.status === 401)) { setError(e.message); setLink("closed"); return; }
      }
      if (controller.signal.aborted) return;
      setLink("reconnecting");
      timer = setTimeout(connect, delay);
      delay = Math.min(delay * 2, 15000);
    }
    connect();
    return () => { controller.abort(); clearTimeout(timer); };
    // onChange is intentionally left out so the stream isn't reopened on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, id]);

  return { order, setOrder, link, error };
}
