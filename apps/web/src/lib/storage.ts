export function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}
export function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
export function drop(key: string) {
  try { localStorage.removeItem(key); } catch {}
}
export const TOKEN_KEY = "twiggy_token"; // same key as before, so existing sessions keep working
export const readToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
