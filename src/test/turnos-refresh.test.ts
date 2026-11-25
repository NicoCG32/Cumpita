import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({ eq: () => ({ abortSignal: () => ({ maybeSingle: db.read }) }) }),
      upsert: (row: unknown) => ({ abortSignal: () => db.write(row) }),
    }),
  },
}));
vi.mock("@/lib/ops.server", () => ({ logOps: vi.fn() }));

const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "ItemList", itemListElement: [{ item: { "@type": "Pharmacy", name: "Farmacia actual", geo: { latitude: -29.9, longitude: -71.25 } } }] })}</script>`;

describe("actualización de turnos", () => {
  beforeEach(() => {
    vi.resetModules();
    db.read.mockReset().mockResolvedValue({
      data: { places: [], updated_at: new Date(Date.now() - 11 * 3600000).toISOString() },
    });
    db.write.mockReset().mockResolvedValue({ error: null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("comparte una consulta activa y espera la página antes de responder", async () => {
    let finish!: (value: Response) => void;
    const source = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal("fetch", source);
    const { cityTurnos, turnosAt } = await import("@/lib/turnos-live");
    const first = cityTurnos("la-serena");
    const second = cityTurnos("la-serena");
    await vi.waitFor(() => expect(source).toHaveBeenCalledTimes(1));
    finish(new Response(html));
    const [a, b] = await Promise.all([first, second]);
    expect(a?.[0]?.name).toBe("Farmacia Actual");
    expect(b).toEqual(a);
    expect(db.write).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ updated_at: new Date(turnosAt("la-serena")!).toISOString() }),
    );
  });

  it("si la fuente falla conserva la copia y espacia nuevos intentos", async () => {
    const source = vi.fn().mockRejectedValue(new Error("sin fuente"));
    vi.stubGlobal("fetch", source);
    const { cityTurnos, turnosAt } = await import("@/lib/turnos-live");
    await cityTurnos("la-serena");
    const at = turnosAt("la-serena");
    await cityTurnos("la-serena");
    expect(source).toHaveBeenCalledTimes(1);
    expect(turnosAt("la-serena")).toBe(at);
    expect(db.write).not.toHaveBeenCalled();
  });
});
