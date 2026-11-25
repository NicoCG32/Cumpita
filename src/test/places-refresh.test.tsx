import { act, cleanup, renderHook } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
} from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLACES_MAX_AGE_MS, PLACES_RETRY_MS } from "@/lib/places-freshness";

const fetchPlaces = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => fetchPlaces }));
vi.mock("@/lib/places.functions", () => ({ getNearbyPlaces: vi.fn() }));
import { useNearbyPlaces } from "@/hooks/use-nearby-places";

const response = (at = Date.now(), stale = false) => ({
  places: [],
  live: false,
  meta: { placesAt: at, turnosAt: null, stale },
});
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
const flush = async (ms = 1) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe("actualización con usuarios activos", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-24T12:00:00Z"));
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    focusManager.setFocused(true);
    onlineManager.setOnline(true);
    fetchPlaces.mockReset().mockImplementation(async () => response());
  });
  afterEach(() => {
    cleanup();
    client.clear();
    focusManager.setFocused(undefined);
    vi.useRealTimers();
  });

  it("no consulta una ciudad por defecto mientras espera la ubicación", async () => {
    const { rerender } = renderHook(
      ({ ready }) => useNearbyPlaces({ lat: -29.9, lng: -71.25 }, ready),
      { wrapper, initialProps: { ready: false } },
    );
    await flush();
    expect(fetchPlaces).not.toHaveBeenCalled();
    rerender({ ready: true });
    await flush();
    expect(fetchPlaces).toHaveBeenCalledExactlyOnceWith({ data: { lat: -29.9, lng: -71.25 } });
  });

  it("vuelve a consultar al alcanzar tres horas con la app abierta", async () => {
    fetchPlaces.mockResolvedValueOnce(response(Date.now() - PLACES_MAX_AGE_MS + 60000));
    renderHook(() => useNearbyPlaces({ lat: -29.9, lng: -71.25 }, true), { wrapper });
    await flush();
    await flush(59998);
    expect(fetchPlaces).toHaveBeenCalledTimes(1);
    await flush(2);
    expect(fetchPlaces).toHaveBeenCalledTimes(2);
  });

  it("no inicia consultas si la app ya está en segundo plano", async () => {
    focusManager.setFocused(false);
    renderHook(() => useNearbyPlaces({ lat: -29.9, lng: -71.25 }, true), { wrapper });
    await flush(1000);
    expect(fetchPlaces).not.toHaveBeenCalled();
    act(() => focusManager.setFocused(true));
    await flush();
    expect(fetchPlaces).toHaveBeenCalledTimes(1);
  });

  it("volver a una app con datos recientes no provoca otra consulta", async () => {
    renderHook(() => useNearbyPlaces({ lat: -29.9, lng: -71.25 }, true), { wrapper });
    await flush();
    act(() => focusManager.setFocused(false));
    await flush(60000);
    act(() => focusManager.setFocused(true));
    await flush();
    expect(fetchPlaces).toHaveBeenCalledTimes(1);
  });

  it("no actualiza en segundo plano y consulta al volver a la app vencida", async () => {
    fetchPlaces.mockResolvedValueOnce(response(Date.now() - PLACES_MAX_AGE_MS + 1000));
    renderHook(() => useNearbyPlaces({ lat: -29.9, lng: -71.25 }, true), { wrapper });
    await flush();
    act(() => focusManager.setFocused(false));
    await flush(2000);
    expect(fetchPlaces).toHaveBeenCalledTimes(1);
    act(() => focusManager.setFocused(true));
    await flush();
    expect(fetchPlaces).toHaveBeenCalledTimes(2);
  });

  it("reintenta una copia antigua en cinco minutos y al recuperar la conexión", async () => {
    fetchPlaces.mockResolvedValue(response(Date.now() - 11 * 3600000, true));
    renderHook(() => useNearbyPlaces({ lat: -29.9, lng: -71.25 }, true), { wrapper });
    await flush();
    await flush(PLACES_RETRY_MS);
    expect(fetchPlaces).toHaveBeenCalledTimes(2);
    act(() => onlineManager.setOnline(false));
    await flush();
    act(() => onlineManager.setOnline(true));
    await flush();
    expect(fetchPlaces).toHaveBeenCalledTimes(3);
  });
});
