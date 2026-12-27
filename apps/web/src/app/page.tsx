"use client";

import { useCallback, useEffect, useState } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

type Profile = {
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  city: string;
  budget: number;
  address: string;
};

type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description?: string;
  rating: number;
  isOpen: boolean;
  priceBand: number;
  estimatedDeliveryMinutes?: number | null;
};

type Dish = {
  id: string;
  name: string;
  price: number;
  vegType: string;
  jainFriendly?: boolean;
  spiceLevel?: number;
  rating?: number;
  description?: string;
};

type CartItem = {
  dishId: string;
  dishName: string;
  restaurantId: string;
  restaurant: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

type Cart = {
  itemCount: number;
  items: CartItem[];
  totalAmount: number;
};

type ToolActivity = {
  tool: string;
  status: "running" | "success" | "failed";
};

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  action?: string;
  toolEvents?: ToolActivity[];
};

type Preview = {
  restaurant: string;
  items: {
    dishId: string;
    dishName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }[];
  totalAmount: number;
  confirmationId: string;
  requiresAdditionalConfirmation: boolean;
  additionalConfirmationMessage?: string;
};

type OrderStatusEvent = {
  orderId: string;
  status: string;
  updatedAt: string;
};

async function request(
  path: string,
  token?: string,
  options: RequestInit = {}
) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || data.message || "Something went wrong."
    );
  }

  return data;
}

const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function Home() {
  const [token, setToken] = useState("");

  const [profile, setProfile] = useState<Profile>({
    diet: "veg",
    allergens: [],
    city: "Delhi",
    budget: 500,
    address: "",
  });

  const [starting, setStarting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<Restaurant | null>(null);
  const [menu, setMenu] = useState<Dish[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [search, setSearch] = useState("");
  const currentHour = new Date().getHours();

const foodSuggestions =
  currentHour >= 5 && currentHour < 11
    ? [
        { label: "South Indian", cuisine: "South Indian", emoji: "🥞" },
        { label: "Healthy meals", cuisine: "Healthy", emoji: "🥗" },
      ]
    : currentHour >= 11 && currentHour < 16
      ? [
          { label: "North Indian", cuisine: "North Indian", emoji: "🍛" },
          { label: "Biryani", cuisine: "Biryani", emoji: "🍚" },
        ]
      : currentHour >= 16 && currentHour < 21
        ? [
            { label: "Street Food", cuisine: "Street Food", emoji: "🌮" },
            { label: "Chinese", cuisine: "Chinese", emoji: "🥡" },
          ]
        : [
            { label: "Healthy meals", cuisine: "Healthy", emoji: "🥗" },
            { label: "North Indian", cuisine: "North Indian", emoji: "🍲" },
          ];

const timeGreeting =
  currentHour >= 5 && currentHour < 12
    ? "Good morning"
    : currentHour >= 12 && currentHour < 17
      ? "Good afternoon"
      : currentHour >= 17 && currentHour < 21
        ? "Good evening"
        : "Late-night cravings?";

  const [cart, setCart] = useState<Cart>({
    itemCount: 0,
    items: [],
    totalAmount: 0,
  });

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hi! I'm Twiggy Genie. Tell me what you'd like to eat, and I'll help you find the right food.",
    },
  ]);

  const [message, setMessage] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
const [voiceSupported, setVoiceSupported] = useState(false);

useEffect(() => {
  const browser = window as any;

  setVoiceSupported(
    !!(browser.SpeechRecognition || browser.webkitSpeechRecognition)
  );
}, []);

function startVoiceInput() {
  const browser = window as any;
  const SpeechRecognition =
    browser.SpeechRecognition || browser.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    setError("Voice input is not supported in this browser. Please use Chrome.");
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onstart = () => {
    setIsListening(true);
    setError("");
  };

  recognition.onresult = (event: any) => {
  const transcript = event.results[event.results.length - 1][0].transcript;
  setMessage(transcript);
};

  recognition.onerror = () => {
    setError("Could not recognize your voice. Please try again.");
    setIsListening(false);
  };

  recognition.onend = () => {
    setIsListening(false);
  };

  recognition.start();
}
function speakResponse(text: string) {
  if (typeof window === "undefined") return;
  if (!voiceEnabled || !("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = "en-IN";
  speech.rate = 1;
  speech.pitch = 1;

  window.speechSynthesis.speak(speech);
}
  const [preview, setPreview] = useState<Preview | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);

  const [orderId, setOrderId] = useState("");
  const [orderStatus, setOrderStatus] = useState("");
  const [orderUpdatedAt, setOrderUpdatedAt] = useState("");

  const loadCart = useCallback(async (authToken: string) => {
    const data = await request("/api/cart", authToken);
    setCart(data);
  }, []);

  const searchRestaurants = useCallback(
  async (authToken: string, city: string, cuisine?: string) => {
    const query = new URLSearchParams({ city });

    if (cuisine) {
      query.set("cuisine", cuisine);
    }

    const data = await request(
      `/api/restaurants?${query.toString()}`,
      authToken
    );

    setRestaurants(data.restaurants || []);
  },
  []
);
  // Restore an existing session.
  useEffect(() => {
    const savedToken = window.localStorage.getItem("twiggy_token");

    if (!savedToken) return;

    let active = true;

    setToken(savedToken);
    setStarting(true);

    Promise.all([
      loadCart(savedToken),
      searchRestaurants(savedToken, profile.city),
    ])
      .catch(() => {
        if (!active) return;

        window.localStorage.removeItem("twiggy_token");
        setToken("");
      })
      .finally(() => {
        if (active) setStarting(false);
      });

    return () => {
      active = false;
    };
  }, [loadCart, searchRestaurants, profile.city]);

  // Live order updates using the authenticated Server-Sent Events endpoint.
  useEffect(() => {
    if (!token || !orderId) return;

    const controller = new AbortController();

    async function trackOrder() {
      try {
        const response = await fetch(
          `${API_URL}/api/orders/${encodeURIComponent(orderId)}/events`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "text/event-stream",
            },
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Could not connect to live order tracking.");
        }

        if (!response.body) {
          throw new Error("Live order tracking is not supported.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();

          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            let eventName = "";
            let eventData = "";

            for (const line of block.split("\n")) {
              if (line.startsWith("event:")) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                eventData += line.slice(5).trim();
              }
            }

            if (eventName !== "order_status" || !eventData) {
              continue;
            }

            try {
              const event = JSON.parse(eventData) as OrderStatusEvent;

              setOrderStatus(event.status);
              setOrderUpdatedAt(event.updatedAt);

              if (event.status === "DELIVERED") {
                setMessages((old) => [
                  ...old,
                  {
                    role: "assistant",
                    text: "Your order has been delivered. Enjoy your meal!",
                  },
                ]);
              }
            } catch {
              // Ignore malformed event data and keep listening.
            }
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error("Order tracking error:", err);
        }
      }
    }

    trackOrder();

    return () => {
      controller.abort();
    };
  }, [token, orderId]);

  async function startSession() {
    setError("");
    setStarting(true);

    try {
      const data = await request("/api/eval/token", undefined, {
        method: "POST",
        body: JSON.stringify(profile),
      });

      window.localStorage.setItem("twiggy_token", data.token);
      setToken(data.token);

      await Promise.all([
        loadCart(data.token),
        searchRestaurants(data.token, profile.city),
      ]);

      setMessages([
        {
          role: "assistant",
          text: `Welcome to Twiggy Genie! I've set up your ${profile.diet} profile for ${profile.city}. What would you like to eat today?`,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not start session."
      );
    } finally {
      setStarting(false);
    }
  }

  async function searchAgain() {
    if (!token) return;

    setLoading(true);
    setError("");

    try {
      await searchRestaurants(
        token,
        search.trim() || profile.city
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Search failed."
      );
    } finally {
      setLoading(false);
    }
  }

  async function openMenu(restaurant: Restaurant) {
    setSelectedRestaurant(restaurant);
    setMenu([]);
    setMenuLoading(true);
    setError("");

    try {
      const data = await request(
        `/api/restaurants/${restaurant.id}/menu`,
        token
      );

      const dishes =
        data.dishes ||
        data.restaurant?.dishes ||
        data.menu ||
        [];

      setMenu(dishes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load menu."
      );
    } finally {
      setMenuLoading(false);
    }
  }

  async function addDish(dishId: string) {
    setError("");

    try {
      await request("/api/cart/items", token, {
        method: "POST",
        body: JSON.stringify({ dishId, quantity: 1 }),
      });

      await loadCart(token);
      setPreview(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not add item."
      );
    }
  }

  async function changeQuantity(
    dishId: string,
    quantity: number
  ) {
    setError("");

    try {
      if (quantity <= 0) {
        await removeDish(dishId);
        return;
      }

      await request(
        `/api/cart/items/${encodeURIComponent(dishId)}`,
        token,
        {
          method: "PATCH",
          body: JSON.stringify({ quantity }),
        }
      );

      await loadCart(token);
      setPreview(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update cart."
      );
    }
  }

  async function removeDish(dishId: string) {
    setError("");

    try {
      await request(
        `/api/cart/items/${encodeURIComponent(dishId)}`,
        token,
        { method: "DELETE" }
      );

      await loadCart(token);
      setPreview(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not remove item."
      );
    }
  }
    async function sendMessage(text?: string) {
    const outgoing = (text ?? message).trim();

    if (!outgoing || !token || chatLoading) return;

    setMessage("");
    setError("");
    setChatLoading(true);

    setMessages((old) => [
      ...old,
      { role: "user", text: outgoing },
      {
        role: "assistant",
        text: "Genie is getting things ready...",
        toolEvents: [],
      },
    ]);

    const updateLastAssistant = (
      updater: (current: ChatMessage) => ChatMessage
    ) => {
      setMessages((old) => {
        const updated = [...old];
        const lastIndex = updated.length - 1;

        if (
          lastIndex >= 0 &&
          updated[lastIndex].role === "assistant"
        ) {
          updated[lastIndex] = updater(updated[lastIndex]);
        }

        return updated;
      });
    };

    try {
      const response = await fetch(`${API_URL}/api/agent/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: outgoing }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "The Genie could not respond.");
      }

      if (!response.body) {
        throw new Error("Streaming is not supported by this response.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";
      let completed = false;

      function handleEventBlock(block: string) {
        let eventName = "";
        let eventData = "";

        for (const line of block.split("\n")) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            eventData += line.slice(5).trim();
          }
        }

        if (!eventName || !eventData) return;

        const data = JSON.parse(eventData);

        if (eventName === "tool_start") {
          updateLastAssistant((current) => ({
            ...current,
            text: "Genie is working on your request...",
            toolEvents: [
              ...(current.toolEvents ?? []),
              {
                tool: data.tool,
                status: "running",
              },
            ],
          }));
        }

        if (eventName === "tool_result") {
          updateLastAssistant((current) => ({
            ...current,
            toolEvents: (current.toolEvents ?? []).map((item) => {
              if (
                item.tool === data.tool &&
                item.status === "running"
              ) {
                return {
                  ...item,
                  status: data.success ? "success" : "failed",
                };
              }

              return item;
            }),
          }));
        }

        if (eventName === "done") {
  completed = true;

  const finalReply =
    data.reply || "I couldn't generate a response.";

  updateLastAssistant((current) => ({
    ...current,
    text: finalReply,
    action: data.action,
  }));

  speakResponse(finalReply);
}

        if (eventName === "error") {
          completed = true;
          throw new Error(
            data.error || "The Genie encountered an error."
          );
        }
      }

      while (true) {
        const { value, done } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";

        for (const block of blocks) {
          handleEventBlock(block);
        }
      }

      buffer += decoder.decode();

      if (buffer.trim()) {
        handleEventBlock(buffer);
      }

      if (!completed) {
        throw new Error(
          "The streaming connection ended unexpectedly."
        );
      }

      await loadCart(token);
      setPreview(null);
    } catch (err) {
      const errorText =
        err instanceof Error
          ? err.message
          : "The Genie could not respond.";

      updateLastAssistant((current) => ({
        ...current,
        text: `Sorry, I couldn't complete that request. ${errorText}`,
      }));
    } finally {
      setChatLoading(false);
    }
  }

  async function createPreview() {
    setError("");

    try {
      const data = await request("/api/orders/preview", token, {
        method: "POST",
        body: JSON.stringify({}),
      });

      setPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed.");
    }
  }

  async function placeOrder(highValueConfirmed = false) {
    if (!preview) return;

    setPlacingOrder(true);
    setError("");

    try {
      const data = await request("/api/orders/place", token, {
        method: "POST",
        body: JSON.stringify({
          confirmationId: preview.confirmationId,
          highValueConfirmed,
        }),
      });

      setOrderId(data.order.id);
      setPreview(null);
      await loadCart(token);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Order placement failed."
      );
    } finally {
      setPlacingOrder(false);
    }
  }

  function logout() {
    window.localStorage.removeItem("twiggy_token");
    setToken("");
    setCart({ itemCount: 0, items: [], totalAmount: 0 });
    setRestaurants([]);
    setSelectedRestaurant(null);
    setMenu([]);
    setPreview(null);
    setOrderId("");

    setMessages([
      {
        role: "assistant",
        text: "Your session has ended. Start a new session to order again.",
      },
    ]);
  }

  function updateProfile<K extends keyof Profile>(
    key: K,
    value: Profile[K]
  ) {
    setProfile((old) => ({ ...old, [key]: value }));
  }

  const allergens = [
    "peanut",
    "tree_nut",
    "dairy",
    "gluten",
    "soy",
    "shellfish",
    "egg",
  ];

  if (!token) {
    return (
      <main className="welcome-screen">
        <div className="welcome-card">
          <div className="brand-mark">T</div>
          <p className="eyebrow">YOUR AI FOOD COMPANION</p>
          <h1>
            Good food.
            <br />
            <span>Good mood.</span>
          </h1>
          <p className="welcome-copy">
            Meet Twiggy Genie. Discover restaurants, explore menus and order
            food through a simple conversation.
          </p>

          <div className="profile-form">
            <label>
              Your city
              <input
                value={profile.city}
                onChange={(e) => updateProfile("city", e.target.value)}
                placeholder="e.g. Delhi"
              />
            </label>

            <label>
              Food preference
              <select
                value={profile.diet}
                onChange={(e) =>
                  updateProfile("diet", e.target.value as Profile["diet"])
                }
              >
                <option value="veg">Vegetarian</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-vegetarian</option>
              </select>
            </label>

            <label>
              Budget per order (₹)
              <input
                type="number"
                min="1"
                value={profile.budget}
                onChange={(e) =>
                  updateProfile("budget", Number(e.target.value))
                }
              />
            </label>

            <label>
              Delivery address <span className="optional">Optional</span>
              <input
                value={profile.address}
                onChange={(e) => updateProfile("address", e.target.value)}
                placeholder="Enter your delivery address"
              />
            </label>

            <div className="allergen-section">
              <span className="field-title">Allergies to avoid</span>
              <div className="allergen-list">
                {allergens.map((item) => (
                  <label className="allergen-chip" key={item}>
                    <input
                      type="checkbox"
                      checked={profile.allergens.includes(item)}
                      onChange={(e) =>
                        updateProfile(
                          "allergens",
                          e.target.checked
                            ? [...profile.allergens, item]
                            : profile.allergens.filter((a) => a !== item)
                        )
                      }
                    />
                    {item.replace("_", " ")}
                  </label>
                ))}
              </div>
            </div>

            {error && <p className="error-message">{error}</p>}

            <button
              className="primary-button full-button"
              onClick={startSession}
              disabled={
                starting || !profile.city.trim() || profile.budget <= 0
              }
            >
              {starting ? "Setting things up..." : "Start ordering →"}
            </button>
          </div>

          <p className="welcome-footnote">
            Powered by AI · Built with MCP · Made for food lovers
          </p>
        </div>
      </main>
    );
  }
    return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark small-mark">T</div>
          <div>
            <strong>
              twiggy<span>genie</span>
            </strong>
            <small>Your AI food companion</small>
          </div>
        </div>

        <div className="topbar-right">
          <span className="location-pill">⌖ {profile.city}</span>
          <button className="text-button" onClick={logout}>
            End session
          </button>
        </div>
      </header>

      {error && (
        <div className="global-error">
          <span>{error}</span>
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {orderId && (
        <div className="success-banner">
          <div>
            <strong>Order placed successfully!</strong>
            <p>Your order ID: {orderId}</p>
            {orderStatus && (
              <p>
                Status: <strong>{formatStatus(orderStatus)}</strong>
                {orderUpdatedAt &&
                  ` · Updated ${new Date(orderUpdatedAt).toLocaleTimeString()}`}
              </p>
            )}
          </div>
          <button className="text-button" onClick={() => setOrderId("")}>
            Dismiss
          </button>
        </div>
      )}

      <section className="dashboard">
        <aside className="left-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">DISCOVER</p>
              <h2>Find your food</h2>
            </div>
            <span className="heading-icon">⌕</span>
          </div>
          <div className="food-suggestions">
  <p className="eyebrow">{timeGreeting} · Suggested for you</p>

  <div className="suggestion-list">
    {foodSuggestions.map((item) => (
      <button
        key={item.cuisine}
        className="suggestion-chip"
        onClick={() => {
          setSearch(item.cuisine);
          searchRestaurants(token, profile.city, item.cuisine);
        }}
        disabled={!token || loading}
      >
        {item.emoji} {item.label}
      </button>
    ))}
  </div>
</div>
          <div className="search-row">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && searchAgain()}
              placeholder={`Search in ${profile.city}`}
            />
            <button onClick={searchAgain} disabled={loading}>
              {loading ? "..." : "Go"}
            </button>
          </div>

          <div className="restaurant-list">
            {restaurants.length === 0 && (
              <div className="empty-state">
                <span>🍽️</span>
                <strong>No restaurants found</strong>
                <p>Try another city or search again.</p>
              </div>
            )}

            {restaurants.map((restaurant) => (
              <button
                className={`restaurant-card ${
                  selectedRestaurant?.id === restaurant.id ? "selected" : ""
                }`}
                key={restaurant.id}
                onClick={() => openMenu(restaurant)}
              >
                <div className="restaurant-art">🍲</div>
                <div className="restaurant-info">
                  <strong>{restaurant.name}</strong>
                  <span>
                    {restaurant.cuisine} · {restaurant.city}
                  </span>
                  <div className="restaurant-meta">
                    <span>
                      ★ {restaurant.rating?.toFixed(1) ?? "New"}
                    </span>
                    <span>
                      {restaurant.estimatedDeliveryMinutes
                        ? `${restaurant.estimatedDeliveryMinutes} min`
                        : "Delivery time varies"}
                    </span>
                  </div>
                </div>
                <span
                  className={
                    restaurant.isOpen ? "open-dot" : "closed-dot"
                  }
                />
              </button>
            ))}
          </div>

          {selectedRestaurant && (
            <div className="menu-section">
              <div className="menu-heading">
                <div>
                  <p className="eyebrow">RESTAURANT MENU</p>
                  <h3>{selectedRestaurant.name}</h3>
                </div>
                <button
                  className="close-button"
                  onClick={() => setSelectedRestaurant(null)}
                >
                  ×
                </button>
              </div>

              {menuLoading ? (
                <p className="muted">Loading menu...</p>
              ) : menu.length === 0 ? (
                <p className="muted">No menu items available.</p>
              ) : (
                menu.map((dish) => (
                  <div className="dish-row" key={dish.id}>
                    <div className="dish-info">
                      <strong>{dish.name}</strong>
                      <span>
                        {dish.vegType} · {money(dish.price)}
                      </span>
                    </div>
                    <button
                      className="add-button"
                      onClick={() => addDish(dish.id)}
                    >
                      + Add
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>

        <section className="chat-panel">
          <div className="chat-header">
            <div className="genie-avatar">✦</div>
            <div>
              <h2>Chat with Genie</h2>
              <p>
                <span className="online-dot" /> AI assistant · Ready to help
              </p>
            </div>
            <span className="powered-label">MCP POWERED</span>
          </div>

          <div className="chat-content">
            <div className="chat-date">YOUR FOOD CONVERSATION</div>

            {messages.map((item, index) => (
              <div
                className={`message-row ${item.role}`}
                key={`${index}-${item.role}`}
              >
                {item.role === "assistant" && (
                  <div className="message-avatar">✦</div>
                )}

                <div className="message-bubble">
                  {item.text}

                  {item.toolEvents && item.toolEvents.length > 0 && (
                    <div className="tool-activity">
                      <strong className="tool-activity-heading">
                        Genie activity
                      </strong>

                      {item.toolEvents.map((event, toolIndex) => (
                        <div
                          className="tool-activity-item"
                          key={`${event.tool}-${toolIndex}`}
                        >
                          <span>
                            {event.status === "running"
                              ? "◌"
                              : event.status === "success"
                                ? "✓"
                                : "✕"}
                          </span>

                          <span>
                            {event.tool.replaceAll("_", " ")}
                          </span>

                          <small>
                            {event.status === "running"
                              ? "Running"
                              : event.status === "success"
                                ? "Completed"
                                : "Failed"}
                          </small>
                        </div>
                      ))}
                    </div>
                  )}

                  {item.action && item.action !== "chat" && (
                    <span className="action-label">
                      {item.action.replaceAll("_", " ")}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="suggestions">
            {[
              "Find me vegetarian food",
              "Suggest something under ₹300",
              "Show popular restaurants",
            ].map((suggestion) => (
              <button
                key={suggestion}
                onClick={() => sendMessage(suggestion)}
                disabled={chatLoading}
              >
                {suggestion}
              </button>
            ))}
          </div>

          <form
            className="chat-input-area"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell Genie what you're craving..."
              disabled={chatLoading}
            />
            <button
              type="button"
              onClick={() => {
                if (voiceEnabled) {
                  window.speechSynthesis.cancel();
                }
                setVoiceEnabled((previous) => !previous);
              }}
              title={voiceEnabled ? "Turn voice off" : "Turn voice on"}
            >
              {voiceEnabled ? "🔊" : "🔇"}
            </button>
            <button
  type="button"
  onClick={startVoiceInput}
  disabled={!voiceSupported || chatLoading || isListening}
  title={
    !voiceSupported
      ? "Voice input is not supported"
      : isListening
        ? "Listening..."
        : "Speak your order"
  }
>
  {isListening ? "🔴" : "🎙️"}
</button>
            <button
              type="submit"
              disabled={!message.trim() || chatLoading}
            >
              ↑
            </button>
          </form>

          <p className="chat-disclaimer">
            Always review your cart and confirm before placing an order.
          </p>
        </section>

        <aside className="cart-panel">
          <div className="cart-heading">
            <div>
              <p className="eyebrow">YOUR SELECTION</p>
              <h2>
                Your cart <span>{cart.itemCount}</span>
              </h2>
            </div>
            <span className="cart-icon">🛍️</span>
          </div>

          {cart.items.length === 0 ? (
            <div className="empty-cart">
              <div>🛒</div>
              <strong>Your cart is waiting</strong>
              <p>
                Add dishes from a restaurant or ask Genie to find something
                delicious.
              </p>
            </div>
          ) : (
            <>
              <div className="cart-items">
                {cart.items.map((item) => (
                  <div className="cart-item" key={item.dishId}>
                    <div className="cart-item-main">
                      <strong>{item.dishName}</strong>
                      <span>{item.restaurant}</span>
                      <small>{money(item.unitPrice)} each</small>
                    </div>

                    <div className="quantity-control">
                      <button
                        onClick={() =>
                          changeQuantity(item.dishId, item.quantity - 1)
                        }
                      >
                        −
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        onClick={() =>
                          changeQuantity(item.dishId, item.quantity + 1)
                        }
                      >
                        +
                      </button>
                    </div>

                    <strong className="item-total">
                      {money(item.subtotal)}
                    </strong>
                  </div>
                ))}
              </div>

              <div className="bill-details">
                <div>
                  <span>Item total</span>
                  <strong>{money(cart.totalAmount)}</strong>
                </div>
                <div>
                  <span>Delivery fee</span>
                  <span>Calculated at checkout</span>
                </div>
                <div className="bill-total">
                  <strong>Subtotal</strong>
                  <strong>{money(cart.totalAmount)}</strong>
                </div>
              </div>

              {!preview ? (
                <button
                  className="primary-button full-button"
                  onClick={createPreview}
                >
                  Review order · {money(cart.totalAmount)}
                </button>
              ) : (
                <div className="checkout-preview">
                  <p className="eyebrow">ORDER PREVIEW</p>
                  <h3>Confirm your order</h3>
                  <p className="muted">{preview.restaurant}</p>

                  {preview.items.map((item) => (
                    <div className="preview-item" key={item.dishId}>
                      <span>
                        {item.quantity} × {item.dishName}
                      </span>
                      <strong>{money(item.subtotal)}</strong>
                    </div>
                  ))}

                  <div className="preview-total">
                    <span>Total</span>
                    <strong>{money(preview.totalAmount)}</strong>
                  </div>

                  {preview.requiresAdditionalConfirmation && (
                    <p className="high-value-warning">
                      This order exceeds ₹2,000. A separate confirmation is
                      required.
                    </p>
                  )}

                  <button
                    className="primary-button full-button"
                    onClick={() => placeOrder(false)}
                    disabled={placingOrder}
                  >
                    {placingOrder
                      ? "Placing order..."
                      : preview.requiresAdditionalConfirmation
                        ? "Confirm order details"
                        : "Confirm & place order"}
                  </button>

                  {preview.requiresAdditionalConfirmation && (
                    <button
                      className="secondary-button full-button"
                      onClick={() => placeOrder(true)}
                      disabled={placingOrder}
                    >
                      I explicitly approve the amount
                    </button>
                  )}

                  <button
                    className="text-button cancel-preview"
                    onClick={() => setPreview(null)}
                  >
                    Back to cart
                  </button>
                </div>
              )}
            </>
          )}

          <div className="cart-footer">
            <span>✦</span>
            <p>Good food is just a conversation away.</p>
          </div>
        </aside>
      </section>
    </main>
  );
}