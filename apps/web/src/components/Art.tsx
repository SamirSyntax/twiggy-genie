import { dishCategory } from "@/lib/food";

const INK = "#2b140c";
type Kind = "rice" | "dosa" | "sweet" | "salad" | "snack" | "wok" | "curry" | "fish";

/** Original flat food drawings, since the dataset has no photos and none are invented. */
export function kindOf(name: string): Kind {
  if (/fish|prawn|crab|seafood/i.test(name)) return "fish";
  const c = dishCategory(name);
  if (/biryani|rice/i.test(name) || c === "Rice & meals") return "rice";
  if (c === "South Indian") return "dosa";
  if (c === "Sweets" || /dessert/i.test(name)) return "sweet";
  if (c === "Bowls & salads" || /healthy/i.test(name)) return "salad";
  if (c === "Snacks & breads" || /street/i.test(name)) return "snack";
  if (c === "Wok" || /chinese/i.test(name)) return "wok";
  return "curry";
}

const ART: Record<Kind, React.ReactNode> = {
  rice: <><path d="M22 62q6-36 38-36t38 36z" fill="#ffc93c" /><g fill="#e8371e"><circle cx="45" cy="45" r="4" /><circle cx="72" cy="50" r="4" /></g><path d="M57 34l9 8M50 56l10-4" stroke="#1e8e4e" strokeWidth="4" fill="none" /><path d="M12 62h96q-6 30-48 30T12 62z" fill="#e8371e" /></>,
  dosa: <><ellipse cx="60" cy="70" rx="50" ry="22" fill="#fff4da" /><path d="M16 68L96 34q12 8 4 22L30 82z" fill="#f2a33c" /><circle cx="42" cy="56" r="11" fill="#1e8e4e" /><circle cx="86" cy="76" r="10" fill="#e8371e" /></>,
  sweet: <><ellipse cx="60" cy="76" rx="46" ry="16" fill="#fff4da" /><g fill="#9a4a22"><circle cx="44" cy="62" r="17" /><circle cx="76" cy="62" r="17" /><circle cx="60" cy="44" r="17" /></g><path d="M60 26q4-14 16-12-2 14-16 12z" fill="#1e8e4e" /></>,
  salad: <><g fill="#2fae64"><circle cx="40" cy="50" r="18" /><circle cx="68" cy="42" r="20" /><circle cx="86" cy="56" r="14" /></g><g fill="#e8371e"><circle cx="52" cy="52" r="7" /><circle cx="80" cy="46" r="6" /></g><path d="M14 58h92q-6 34-46 34T14 58z" fill="#fff4da" /></>,
  snack: <><ellipse cx="60" cy="78" rx="48" ry="14" fill="#fff4da" /><path d="M24 62q2-32 36-32t36 32z" fill="#f2a33c" /><path d="M22 62q10 9 19 0t19 0 19 0 19 0" stroke="#1e8e4e" strokeWidth="6" fill="none" /><path d="M26 68h68q-2 14-34 14T26 68z" fill="#d9822b" /></>,
  wok: <><path d="M20 56q12-20 24 0t24 0 24 0" stroke="#ffc93c" strokeWidth="7" fill="none" /><path d="M24 48q12-18 24 0t24 0 22 0" stroke="#f2a33c" strokeWidth="6" fill="none" /><path d="M66 44l34-32M76 50l34-28" stroke={INK} strokeWidth="4" /><path d="M14 60h92q-8 30-46 30T14 60z" fill="#e8371e" /></>,
  curry: <><ellipse cx="60" cy="60" rx="46" ry="20" fill="#f28c28" /><g fill="#fff4da"><rect x="38" y="50" width="14" height="12" rx="3" /><rect x="66" y="56" width="14" height="12" rx="3" /></g><path d="M58 52q6-12 16-6-4 10-16 6z" fill="#1e8e4e" /><path d="M14 60q6 34 46 34t46-34q-10 20-46 20T14 60z" fill="#7a3a20" /></>,
  fish: <><ellipse cx="60" cy="74" rx="50" ry="18" fill="#fff4da" /><path d="M22 58q28-34 62-2l20-16v36L84 62Q52 94 22 58z" fill="#2f86c9" /><circle cx="38" cy="54" r="4" fill="#fff4da" /></>,
};

export default function Art({ name, className = "" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 110" className={`art-svg ${className}`} aria-hidden="true" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
      {ART[kindOf(name)]}
    </svg>
  );
}
