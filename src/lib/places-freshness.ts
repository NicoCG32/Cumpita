export const PLACES_MAX_AGE_MS = 3 * 60 * 60 * 1000;
export const PLACES_RETRY_MS = 5 * 60 * 1000;

export type FreshnessMeta = {
  placesAt: number | null;
  turnosAt: number | null;
  stale: boolean;
};

export function isPlacesStale(at: number | null, now = Date.now()) {
  return at == null || !Number.isFinite(at) || now - at >= PLACES_MAX_AGE_MS;
}

export function needsPlacesRefresh(meta: FreshnessMeta | undefined, now = Date.now()) {
  return (
    !meta ||
    meta.stale ||
    isPlacesStale(meta.placesAt, now) ||
    (meta.turnosAt != null && isPlacesStale(meta.turnosAt, now))
  );
}

/** Tras un fallo se reintenta sin consultar al proveedor en un bucle continuo. */
export function nextPlacesRefresh(meta: FreshnessMeta | undefined, now = Date.now()) {
  if (needsPlacesRefresh(meta, now)) return PLACES_RETRY_MS;
  const timestamps = [meta!.placesAt!, meta!.turnosAt].filter(
    (at): at is number => at != null && Number.isFinite(at),
  );
  return Math.max(1000, Math.min(...timestamps) + PLACES_MAX_AGE_MS - now);
}
