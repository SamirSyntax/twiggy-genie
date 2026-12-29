"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError, api } from "@/lib/api";
import { errorText, money, words } from "@/lib/food";
import { readEvents } from "@/lib/sse";
import { TOKEN_KEY, drop, read, readToken, write } from "@/lib/storage";
import type { Cart, ChatMessage, Dish, Order, Profile, Restaurant, ToolEvent } from "@/lib/types";

const GUEST: Profile = { name: "", diet: "nonveg", allergens: [], city: "Delhi", budget: 500, address: "" };
const EMPTY: Cart = { itemCount: 0, items: [], totalAmount: 0 };

/** Kept in this browser only; the database has no tables for these. */
export type Local = {
  restaurants: Restaurant[]; dishes: (Dish & { restaurantId: string; restaurant: string })[];
  recent: Restaurant[]; searches: string[]; addresses: { label: string; text: string }[];
  cuisines: string[]; notify: boolean; orderIds: string[]; orderMeta: Record<string, { restaurant: string; address: string }>;
};
const NO_LOCAL: Local = { restaurants: [], dishes: [], recent: [], searches: [], addresses: [], cuisines: [], notify: true, orderIds: [], orderMeta: {} };

type Toast = { id: number; text: string; bad?: boolean };

function useStoreValue() {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState("");
  const [profile, setProfile] = useState<Profile>(GUEST);
  const [cart, setCart] = useState<Cart>(EMPTY);
  const [orders, setOrders] = useState<Order[]>([]);
  const [local, setLocal] = useState<Local>(NO_LOCAL);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState(false);
  const [chatting, setChatting] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [onboarding, setOnboarding] = useState(false);
  const [conflict, setConflict] = useState<{ dish: Dish; restaurant: string } | null>(null);
  const [offline, setOffline] = useState("");
  const lock = useRef(false);
  const chatLock = useRef(false);
  const statuses = useRef(new Map<string, string>());
  const nextId = useRef(1);

  const toast = useCallback((text: string, bad = false) => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const remember = useCallback((patch: Partial<Local> | ((l: Local) => Partial<Local>)) => {
    setLocal((old) => {
      const next = { ...old, ...(typeof patch === "function" ? patch(old) : patch) };
      write("twiggy_local", next);
      return next;
    });
  }, []);

  const loadCart = useCallback(async (t: string) => setCart(await api.cart(t)), []);

  /** Uses the history endpoint; on an API that doesn't have it yet, looks up orders remembered here. */
  const loadOrders = useCallback(async (t: string) => {
    const saved = read<Local>("twiggy_local", NO_LOCAL);
    let list: Order[];
    try { list = await api.orders(t); }
    catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) throw e;
      const found = await Promise.all((saved.orderIds ?? []).map((id) => api.order(t, id).catch(() => null)));
      list = found.filter((o): o is Order => !!o);
    }
    list = list.map((o) => ({ ...saved.orderMeta?.[o.id], ...o }));
    for (const o of list) {
      const before = statuses.current.get(o.id);
      if (before && before !== o.status && saved.notify !== false) {
        toast(`Order #${o.id.slice(-6)} is now ${words(o.status)}.`);
        if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
          new Notification("Twiggy Genie", { body: `Your order is now ${words(o.status)}.` });
        }
      }
      statuses.current.set(o.id, o.status);
    }
    setOrders(list);
  }, [toast]);

  const restore = useCallback(async (t: string) => {
    const p = await api.profile(t);
    setProfile(p);
    setToken(t);
    await Promise.all([loadCart(t), loadOrders(t)]);
  }, [loadCart, loadOrders]);

  const boot = useCallback(async () => {
    setLocal({ ...NO_LOCAL, ...read<Partial<Local>>("twiggy_local", {}) });
    setMessages(read<ChatMessage[]>("twiggy_chat", []).map((m) => ({ ...m, pending: false })));
    nextId.current = Date.now();
    const saved = readToken();
    setOffline("");
    try {
      if (saved) await restore(saved);
      else setProfile((p) => ({ ...p, city: read("twiggy_city", p.city) }));
    } catch (e) {
      // Only forget the session if the API rejects it, not when the server is asleep or offline.
      if (e instanceof ApiError && e.status === 401) { drop(TOKEN_KEY); setToken(""); }
      else setOffline(errorText(e));
    } finally { setReady(true); }
  }, [restore]);

  useEffect(() => {
    const timer = setTimeout(boot, 0);
    return () => clearTimeout(timer);
  }, [boot]);

  useEffect(() => { if (ready) write("twiggy_chat", messages.slice(-40)); }, [messages, ready]);

  const active = orders.some((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED");
  useEffect(() => {
    if (!token || !active) return;
    const timer = setInterval(() => { loadOrders(token).catch(() => {}); }, 15000);
    return () => clearInterval(timer);
  }, [token, active, loadOrders]);

  /** One cart change at a time; the cart is always re-read from the server afterwards. */
  const changeCart = useCallback(async (action: (t: string) => Promise<unknown>, done?: string) => {
    if (!token) { setOnboarding(true); return false; }
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      await action(token);
      await loadCart(token);
      if (done) toast(done);
      return true;
    } catch (e) {
      toast(errorText(e), true);
      await loadCart(token).catch(() => {});
      return false;
    } finally { lock.current = false; setBusy(false); }
  }, [token, loadCart, toast]);

  const addDish = (dish: Dish, restaurant: { id: string; name: string }) => {
    if (cart.items.length && cart.items[0].restaurantId !== restaurant.id) {
      setConflict({ dish, restaurant: restaurant.name });
      return Promise.resolve(false);
    }
    return changeCart((t) => api.addItem(t, dish.id), `${dish.name} added to your cart`);
  };

  const confirmSwitch = async () => {
    if (!conflict) return;
    const { dish } = conflict;
    const old = cart.items;
    setConflict(null);
    await changeCart(async (t) => {
      for (const item of old) await api.removeItem(t, item.dishId);
      await api.addItem(t, dish.id);
    }, `Started a new cart with ${dish.name}`);
  };

  const setQuantity = (dishId: string, quantity: number) =>
    changeCart((t) => (quantity < 1 ? api.removeItem(t, dishId) : api.setQuantity(t, dishId, quantity)));

  const startSession = async (draft: Profile) => {
    const { token: t } = await api.createSession(draft);
    try { localStorage.setItem(TOKEN_KEY, t); } catch {}
    if (draft.name.trim()) await api.saveProfile(t, { name: draft.name }).catch(() => {});
    setMessages([]);
    await restore(t);
    setOnboarding(false);
    toast(`You're set up for ${draft.city}.`);
  };

  const saveProfile = async (patch: Partial<Profile>) => {
    setProfile(await api.saveProfile(token, patch));
    toast("Saved.");
  };

  const setCity = async (city: string) => {
    write("twiggy_city", city);
    if (!token) { setProfile((p) => ({ ...p, city })); return; }
    await saveProfile({ city }).catch((e) => toast(errorText(e), true));
  };

  const signOut = () => {
    drop(TOKEN_KEY); drop("twiggy_chat"); drop("twiggy_local");
    setToken(""); setCart(EMPTY); setOrders([]); setLocal(NO_LOCAL); setMessages([]);
    setProfile({ ...GUEST, city: profile.city });
    statuses.current.clear();
  };

  const orderPlaced = async (order: Order, restaurant: string) => {
    remember((l) => ({
      orderIds: [order.id, ...l.orderIds].slice(0, 30),
      orderMeta: { ...l.orderMeta, [order.id]: { restaurant, address: profile.address } },
    }));
    statuses.current.set(order.id, order.status);
    await Promise.all([loadCart(token), loadOrders(token)]).catch(() => {});
  };

  const ask = async (text: string) => {
    const message = text.trim();
    if (!message) return;
    if (!token) { setOnboarding(true); return; }
    if (chatLock.current) return;
    chatLock.current = true;
    setChatting(true);
    const id = (nextId.current += 2);
    setMessages((m) => [...m, { id: id - 1, role: "you", text: message }, { id, role: "genie", text: "", tools: [], pending: true }]);
    const update = (fn: (m: ChatMessage) => ChatMessage) => setMessages((all) => all.map((m) => (m.id === id ? fn(m) : m)));
    try {
      let finished = false;
      await readEvents("/api/agent/chat/stream", token, (name, data) => {
        if (name === "tool_start") {
          update((m) => ({ ...m, tools: [...(m.tools ?? []), { tool: String(data.tool), status: "running" } as ToolEvent] }));
        } else if (name === "tool_result") {
          update((m) => {
            const tools = [...(m.tools ?? [])];
            const i = tools.findIndex((t) => t.tool === data.tool && t.status === "running");
            if (i >= 0) tools[i] = { ...tools[i], status: data.success ? "success" : "failed" };
            return { ...m, tools };
          });
        } else if (name === "done") {
          finished = true;
          update((m) => ({ ...m, pending: false, text: String(data.reply || "I couldn't generate a response."), action: String(data.action ?? "") }));
        } else if (name === "error") {
          throw new Error(String(data.error || "Genie hit an error."));
        }
      }, { body: { message } });
      if (!finished) throw new Error("The connection ended early. Check your cart and orders before retrying.");
    } catch (e) {
      update((m) => ({ ...m, pending: false, failed: true, text: errorText(e) }));
    } finally {
      await Promise.all([loadCart(token), loadOrders(token)]).catch(() => {});
      chatLock.current = false;
      setChatting(false);
    }
  };

  return {
    ready, offline, retry: boot, token, profile, cart, orders, local, messages, toasts, busy, chatting, drawer, onboarding, conflict,
    setDrawer, setOnboarding, setConflict, toast, remember, addDish, confirmSwitch, setQuantity, changeCart,
    startSession, saveProfile, setCity, signOut, orderPlaced, loadOrders, ask, clearChat: () => setMessages([]),
    total: money(cart.totalAmount),
  };
}

const Store = createContext<ReturnType<typeof useStoreValue> | null>(null);
export function StoreProvider({ children }: { children: ReactNode }) {
  return <Store.Provider value={useStoreValue()}>{children}</Store.Provider>;
}
export function useStore() {
  const value = useContext(Store);
  if (!value) throw new Error("useStore needs StoreProvider");
  return value;
}
