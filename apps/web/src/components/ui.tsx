"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Icon({ name }: { name: "home" | "search" | "genie" | "orders" | "user" | "cart" | "heart" | "mic" | "sound" | "moon" }) {
  const paths = {
    home: "M3 11l9-8 9 8M5 10v10h14V10", search: "M11 4a7 7 0 100 14 7 7 0 000-14zm5 12l5 5",
    genie: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 16v5M16.5 18.500h5", orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
    user: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-5 15-5 16 0", cart: "M4 8h16l-2 12H6zM9 8a3 3 0 016 0",
    heart: "M12 20S3 14.500 3 8.500C3 4 9 3 12 7c3-4 9-3 9 1.500C21 14.500 12 20 12 20z",
    mic: "M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3",
    sound: "M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 010 6", moon: "M20 14A8 8 0 1110 4a7 7 0 0010 10z",
  };
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

/** Fades a section in when it scrolls into view. */
export function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.classList.add("reveal");
    const watcher = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { el.classList.add("seen"); watcher.disconnect(); }
    }, { rootMargin: "0px 0px -40px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  return <div ref={ref} className={className}>{children}</div>;
}

export const Skeletons = ({ count = 4 }: { count?: number }) => (
  <div className="grid" aria-busy="true" aria-label="Loading">{Array.from({ length: count }, (_, i) => <div key={i} className="skeleton" />)}</div>
);

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><h3>{title}</h3>{children}</div>;
}

/** Native dialog gives focus trapping and Escape for free. */
export function Modal({ open, onClose, label, className = "", children }: { open: boolean; onClose: () => void; label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-label={label} className={className} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open && <div className="dialog-body">{children}</div>}
    </dialog>
  );
}
