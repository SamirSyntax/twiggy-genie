"use client";

import { useEffect, useRef, useState } from "react";
import ChatExtras from "@/components/ChatExtras";
import { Empty, Icon } from "@/components/ui";
import { useCatalog } from "@/lib/catalog";
import { words } from "@/lib/food";
import { speak, useVoice } from "@/lib/useVoice";
import { useStore } from "@/state/store";

const PROMPTS = ["Find me something spicy", "Show popular restaurants nearby", "I want something under ₹300", "Recommend vegetarian food", "Replace my current dish with something healthier", "What can I order for dinner?"];

/** Renders **bold** from the reply; all other text stays plain. */
const rich = (text: string) => text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

export default function Genie() {
  const s = useStore();
  const [draft, setDraft] = useState("");
  const [aloud, setAloud] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const shouldAutoScroll = useRef(true);
  const spoken = useRef<number | null>(null);
  const catalog = useCatalog(s.profile.city, s.profile.latitude, s.profile.longitude);
  const voice = useVoice(setDraft, (t) => s.toast(t, true));
  const last = s.messages[s.messages.length - 1];

  // Only follow new messages when the user is already near the bottom.
useEffect(() => {
  const container = log.current;

  if (!container || !shouldAutoScroll.current) return;

  container.scrollTo({
    top: container.scrollHeight,
    behavior: "smooth",
  });
}, [s.messages]);
  useEffect(() => {
    if (!last || last.role !== "genie" || last.pending) return;
    if (aloud && spoken.current !== last.id) speak(last.text);
    spoken.current = last.id;
  }, [last, aloud]);

  if (s.ready && !s.token) return <Empty title="Meet Genie"><p>Set your diet and allergies first, so suggestions are safe.</p><button className="btn" onClick={() => s.setOnboarding(true)}>Get started</button></Empty>;

const send = (text: string) => {
  if (!s.chatting && text.trim()) {
    shouldAutoScroll.current = true;
    setDraft("");
    s.ask(text);
  }
};
  return (
    <main className="genie">
      <header className="row between">
        <div className="row"><span className="orb" aria-hidden="true">✦</span><div><h1>Genie</h1><p className="meta">Your food concierge in {s.profile.city}</p></div></div>
        <div className="row">
          <button className="icon-btn" aria-pressed={aloud} aria-label="Read replies aloud" onClick={() => { if (aloud) window.speechSynthesis?.cancel(); setAloud(!aloud); }}><Icon name="sound" /></button>
          <button
  type="button"
  className="link"
  disabled={s.chatting || !s.messages.length}
  onClick={s.clearChat}
>
  Clear chat
</button>
        </div>
      </header>


<div
  className="log"
  ref={log}
  aria-live="polite"
  onScroll={() => {
    const container = log.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight;

    shouldAutoScroll.current = distanceFromBottom < 120;
  }}
>
  {!s.messages.length && (
    <Empty title="What are you craving?">
      <p>Ask in your own words.</p>
    </Empty>
  )}

  {s.messages.map((m) => (
    <div key={m.id} className={`turn ${m.role}`}>
      {!!m.tools?.length && (
        <ul className="tools">
          {m.tools.map((t, i) => (
            <li key={i} className={t.status}>
              {t.status === "running"
                ? "⟳"
                : t.status === "success"
                ? "✓"
                : "✕"}{" "}
              {words(t.tool)}
            </li>
          ))}
        </ul>
      )}

      {m.pending ? (
        <div className="msg typing" aria-label="Genie is searching">
          <i /><i /><i />
        </div>
      ) : (
        <div className={`msg ${m.failed ? "failed" : ""}`}>
          {rich(m.text)}
        </div>
      )}

      {m.role === "genie" && !m.pending && (
        <ChatExtras
          message={m}
          last={m.id === last?.id}
          catalog={catalog.data}
        />
      )}
    </div>
  ))}
</div>

      <div className="chips scroll">
  {PROMPTS.map((p) => (
    <button
      type="button"
      key={p}
      className="chip"
      disabled={s.chatting}
      onClick={() => send(p)}
    >
      {p}
    </button>
  ))}
</div>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
        {voice.supported && <button type="button" className="icon-btn" aria-label="Speak your message" aria-pressed={voice.listening} disabled={voice.listening} onClick={voice.listen}><Icon name="mic" /></button>}
        <input aria-label="Message Genie" placeholder={voice.listening ? "Listening…" : "Message Genie…"} maxLength={4000} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="btn" disabled={s.chatting || !draft.trim()}>Send</button>
      </form>
    </main>
  );
}
