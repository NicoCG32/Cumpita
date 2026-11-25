import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  source: vi.fn(),
  turnosAt: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: () => ({ handler: (handler: unknown) => handler }),
  }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({ eq: () => ({ abortSignal: () => ({ maybeSingle: state.read }) }) }),
      upsert: (row: unknown) => ({ abortSignal: () => state.write(row) }),
    }),
  },
}));
vi.mock("@/lib/turnos", () => ({
  mergeMinsal: (places: unknown) => places,
  minsalPlaces: () => [],
}));
vi.mock("@/lib/botillerias", () => ({ applyHours: (places: unknown) => places }));
vi.mock("@/lib/ops.server", () => ({ logOps: vi.fn() }));
vi.mock("@/lib/turnos-live", () => ({
  liveTurnos: async () => [],
  mergeTurnos: (places: unknown) => places,
  citySlugsNear: () => ["la-serena"],
  turnosAt: state.turnosAt,
}));

describe("fuente → caché → respuesta de locales", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    state.read.mockReset();
    state.write.mockReset().mockResolvedValue({ error: null });
    state.turnosAt.mockReset().mockImplementation(() => Date.now());
    state.source.mockReset().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            elements: [
              {
                type: "node",
                id: 42,
                lat: -29.9,
                lon: -71.25,
                tags: { shop: "convenience", name: "Local actualizado" },
              },
            ],
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", state.source);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const request = async () => {
    const { getNearbyPlaces } = await import("@/lib/places.functions");
    return (
      getNearbyPlaces as unknown as (options: {
        data: { lat: number; lng: number };
      }) => Promise<{ places: { name: string }[]; meta: { placesAt: number; stale: boolean } }>
    )({ data: { lat: -29.9, lng: -71.25 } });
  };

  it("reconsulta una copia de once horas y devuelve la fecha guardada en Supabase", async () => {
    const old = Date.now() - 11 * 3600000;
    state.read.mockResolvedValue({ data: { places: [], updated_at: new Date(old).toISOString() } });
    const result = await request();
    expect(result.places[0]?.name).toBe("Local actualizado");
    expect(result.meta.placesAt).toBeGreaterThan(old);
    expect(result.meta.stale).toBe(false);
    expect(state.write).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        key: "v3:-29.90,-71.25",
        updated_at: new Date(result.meta.placesAt).toISOString(),
      }),
    );
  });

  it("un fallo del proveedor conserva la fecha antigua y no vuelve a guardar la copia", async () => {
    const old = Date.now() - 11 * 3600000;
    state.read.mockResolvedValue({ data: { places: [], updated_at: new Date(old).toISOString() } });
    state.source.mockRejectedValue(new Error("fuente caída"));
    const result = await request();
    expect(result.meta).toEqual(expect.objectContaining({ placesAt: old, stale: true }));
    expect(state.write).not.toHaveBeenCalled();
  });

  it("también señala turnos desactualizados aunque los locales sean recientes", async () => {
    const old = Date.now() - 11 * 3600000;
    state.read.mockResolvedValue({ data: { places: [], updated_at: new Date().toISOString() } });
    state.turnosAt.mockReturnValue(old);
    expect((await request()).meta.stale).toBe(true);
    expect(state.source).not.toHaveBeenCalled();
  });

  it("no mezcla locales de Calama con la consulta de La Serena", async () => {
    const base = {
      category: "farmacia",
      street: null,
      city: null,
      openingHours: null,
      phone: null,
      osmUrl: "",
    };
    state.read.mockResolvedValue({
      data: {
        places: [
          { ...base, id: "cercano", name: "La Serena", lat: -29.9, lng: -71.25 },
          { ...base, id: "lejano", name: "Calama", lat: -22.46, lng: -68.93 },
        ],
        updated_at: new Date().toISOString(),
      },
    });
    expect((await request()).places.map((place) => place.name)).toEqual(["La Serena"]);
  });
});
