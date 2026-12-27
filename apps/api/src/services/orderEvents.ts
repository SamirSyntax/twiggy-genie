export type OrderStatusEvent = {
  orderId: string;
  status: string;
  updatedAt: string;
};

type Listener = (event: OrderStatusEvent) => void;

const listeners = new Map<string, Set<Listener>>();

export function subscribeToOrder(
  orderId: string,
  listener: Listener
) {
  if (!listeners.has(orderId)) {
    listeners.set(orderId, new Set());
  }

  listeners.get(orderId)!.add(listener);

  return () => {
    const orderListeners = listeners.get(orderId);
    if (!orderListeners) return;

    orderListeners.delete(listener);

    if (orderListeners.size === 0) {
      listeners.delete(orderId);
    }
  };
}

export function publishOrderStatus(event: OrderStatusEvent) {
  const orderListeners = listeners.get(event.orderId);

  if (!orderListeners) return;

  for (const listener of orderListeners) {
    listener(event);
  }
}