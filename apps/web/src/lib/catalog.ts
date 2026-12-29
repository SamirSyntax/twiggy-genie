import { useEffect, useState } from "react";
import { api } from "./api";
import type { CatalogDish, Restaurant } from "./types";

type Catalog = { restaurants: Restaurant[]; dishes: CatalogDish[] };
const cache = new Map<string, Promise<Catalog>>();

/** The API has no city-wide dish search, so this loads each menu once (four at a time) and caches it. */
function load(city: string, latitude?: number, longitude?: number) {
  const key = `${city}|${latitude}|${longitude}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = (async () => {
      const query: Record<string, string> = { city };
      if (latitude !== undefined && longitude !== undefined) {
        query.latitude = String(latitude);
        query.longitude = String(longitude);
      }
      const restaurants = await api.restaurants(query);
      const queue = [...restaurants];
      const dishes: CatalogDish[] = [];
      await Promise.all(Array.from({ length: 4 }, async () => {
        for (let r = queue.shift(); r; r = queue.shift()) {
          const { menu } = await api.menu(r.id);
          for (const d of menu) dishes.push({ ...d, restaurant: r });
        }
      }));
      return { restaurants, dishes };
    })();
    hit.catch(() => cache.delete(key));
    cache.set(key, hit);
  }
  return hit;
}

export function useCatalog(city: string, latitude?: number, longitude?: number) {
  const [state, setState] = useState<{ key: string; data?: Catalog; error?: string }>({ key: "" });
  const [attempt, setAttempt] = useState(0);
  const key = `${city}|${latitude}|${longitude}|${attempt}`;
  useEffect(() => {
    let live = true;
    load(city, latitude, longitude).then(
      (data) => live && setState({ key, data }),
      (e: Error) => live && setState({ key, error: e.message }),
    );
    return () => { live = false; };
  }, [city, latitude, longitude, key]);
  const current = state.key === key ? state : undefined;
  return { data: current?.data, error: current?.error, retry: () => setAttempt((n) => n + 1) };
}
