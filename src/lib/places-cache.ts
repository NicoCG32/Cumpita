import type { Place } from "./places";
import { isPlacesStale, PLACES_RETRY_MS } from "./places-freshness";

export type CachedPlaces = { at: number; places: Place[] };
export type PlacesBase = { places: Place[]; at: number | null; stale: boolean };
export const zoneCacheKey = (lat: number, lng: number) => `v3:${lat.toFixed(2)},${lng.toFixed(2)}`;

export function createPlacesLoader(deps: {
  read: (key: string) => Promise<CachedPlaces | null>;
  write: (key: string, places: Place[], at: number) => Promise<void>;
  fetch: (lat: number, lng: number) => Promise<Place[]>;
}) {
  const pending = new Map<string, Promise<PlacesBase>>();
  const retryAfter = new Map<string, number>();

  return async (lat: number, lng: number): Promise<PlacesBase> => {
    const key = zoneCacheKey(lat, lng);
    const running = pending.get(key);
    if (running) return running;

    const task = (async (): Promise<PlacesBase> => {
      const cached = await deps.read(key);
      if (cached && !isPlacesStale(cached.at)) {
        return { places: cached.places, at: cached.at, stale: false };
      }
      if (cached && Date.now() < (retryAfter.get(key) ?? 0)) {
        return { places: cached.places, at: cached.at, stale: true };
      }
      try {
        const places = await deps.fetch(lat, lng);
        if (cached && !places.length) throw new Error("La fuente devolvió una lista vacía.");
        const at = Date.now();
        if (places.length) await deps.write(key, places, at);
        retryAfter.delete(key);
        return { places, at, stale: false };
      } catch (error) {
        if (!cached) throw error;
        retryAfter.set(key, Date.now() + PLACES_RETRY_MS);
        return { places: cached.places, at: cached.at, stale: true };
      }
    })();
    pending.set(key, task);
    try {
      return await task;
    } finally {
      pending.delete(key);
    }
  };
}
