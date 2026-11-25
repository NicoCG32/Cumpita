import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPlacesLoader, zoneCacheKey } from "@/lib/places-cache";
import { PLACES_MAX_AGE_MS, PLACES_RETRY_MS } from "@/lib/places-freshness";
import type { Place } from "@/lib/places";

const place = (id: string): Place => ({
  id,
  name: id,
  category: "minimarket",
  lat: -29.9,
  lng: -71.25,
  city: null,
  street: null,
  openingHours: null,
  phone: null,
  osmUrl: "",
});

describe("actualización de la caché de locales", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-24T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("reutiliza la copia cuando aún no cumple tres horas", async () => {
    const read = vi
      .fn()
      .mockResolvedValue({ places: [place("guardado")], at: Date.now() - PLACES_MAX_AGE_MS + 1 });
    const fetch = vi.fn();
    const write = vi.fn();
    const result = await createPlacesLoader({ read, fetch, write })(-29.9, -71.25);
    expect(result.stale).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it("espera la fuente para una copia de once horas y guarda su fecha real", async () => {
    const read = vi
      .fn()
      .mockResolvedValue({ places: [place("viejo")], at: Date.now() - 11 * 3600000 });
    let resolveSource!: (places: Place[]) => void;
    const fetch = vi.fn(
      () =>
        new Promise<Place[]>((resolve) => {
          resolveSource = resolve;
        }),
    );
    const write = vi.fn().mockResolvedValue(undefined);
    const load = createPlacesLoader({ read, fetch, write });
    let completed = false;
    const first = load(-29.9, -71.25).then((result) => {
      completed = true;
      return result;
    });
    const second = load(-29.9, -71.25);
    await Promise.resolve();
    expect(completed).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    resolveSource([place("actualizado")]);
    const [result, shared] = await Promise.all([first, second]);
    expect(result).toEqual({ places: [place("actualizado")], at: Date.now(), stale: false });
    expect(shared).toEqual(result);
    expect(write).toHaveBeenCalledExactlyOnceWith(
      zoneCacheKey(-29.9, -71.25),
      [place("actualizado")],
      Date.now(),
    );
  });

  it.each(["error", "vacío"])(
    "conserva la fecha anterior si la fuente falla: %s",
    async (failure) => {
      const at = Date.now() - PLACES_MAX_AGE_MS;
      const read = vi.fn().mockResolvedValue({ places: [place("viejo")], at });
      const fetch =
        failure === "error"
          ? vi.fn().mockRejectedValue(new Error("sin conexión"))
          : vi.fn().mockResolvedValue([]);
      const write = vi.fn();
      const load = createPlacesLoader({ read, fetch, write });
      expect(await load(-29.9, -71.25)).toEqual({ places: [place("viejo")], at, stale: true });
      await load(-29.9, -71.25);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(write).not.toHaveBeenCalled();
      vi.advanceTimersByTime(PLACES_RETRY_MS);
      await load(-29.9, -71.25);
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );

  it("propaga el fallo sin copia para permitir los respaldos del servidor", async () => {
    const load = createPlacesLoader({
      read: vi.fn().mockResolvedValue(null),
      write: vi.fn(),
      fetch: vi.fn().mockRejectedValue(new Error("sin fuente")),
    });
    await expect(load(-29.9, -71.25)).rejects.toThrow("sin fuente");
  });
});
