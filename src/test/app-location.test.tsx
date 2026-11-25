import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppLocation } from "@/hooks/use-app-location";
import { ZONES } from "@/lib/places";

const requests: { success: PositionCallback; error: PositionErrorCallback | null | undefined }[] =
  [];
const position = (latitude: number, longitude: number): GeolocationPosition => ({
  timestamp: Date.now(),
  coords: {
    latitude,
    longitude,
    accuracy: 10,
    altitude: null,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
    toJSON: () => ({}),
  },
  toJSON: () => ({}),
});
const denied = {
  code: 1,
  message: "denied",
  PERMISSION_DENIED: 1,
  POSITION_UNAVAILABLE: 2,
  TIMEOUT: 3,
} as GeolocationPositionError;

describe("prioridad de ubicación", () => {
  beforeEach(() => {
    localStorage.clear();
    requests.length = 0;
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((success, error) => {
          requests.push({ success, error });
        }),
      },
    });
  });
  afterEach(cleanup);

  it("espera el GPS y consulta la posición actual en lugar de Calama", () => {
    localStorage.setItem("cumpita-last-zone", ZONES[0]!.name);
    const { result } = renderHook(() => useAppLocation());
    expect(result.current.ready).toBe(false);
    act(() => result.current.locate());
    expect(result.current.ready).toBe(false);
    act(() => requests[0]!.success(position(-29.9533, -71.3436)));
    expect(result.current.loc).toEqual({ name: "Tu ubicación", lat: -29.9533, lng: -71.3436 });
    expect(result.current.ready).toBe(true);
    expect(result.current.gpsOn).toBe(true);
  });

  it("sin permiso y sin zona previa pide elegir, sin asignar Calama", () => {
    const { result } = renderHook(() => useAppLocation());
    act(() => result.current.locate());
    act(() => requests[0]!.error?.(denied));
    expect(result.current.ready).toBe(false);
    expect(result.current.loc.name).toBe("Elige tu ubicación");
    expect(result.current.error).toContain("Sin permiso");
  });

  it("recupera la última zona manual cuando el GPS falla", () => {
    localStorage.setItem("cumpita-last-zone", ZONES[3]!.name);
    const { result } = renderHook(() => useAppLocation());
    act(() => result.current.locate());
    act(() => requests[0]!.error?.(denied));
    expect(result.current.loc).toEqual(ZONES[3]);
    expect(result.current.ready).toBe(true);
    expect(result.current.gpsOn).toBe(false);
  });

  it("una respuesta GPS tardía no reemplaza una zona elegida manualmente", () => {
    const { result } = renderHook(() => useAppLocation());
    act(() => result.current.locate());
    act(() => result.current.selectZone(ZONES[3]!));
    act(() => requests[0]!.success(position(-22.46, -68.93)));
    expect(result.current.loc).toEqual(ZONES[3]);
    expect(result.current.userPos).toBeNull();
    expect(localStorage.getItem("cumpita-last-zone")).toBe(ZONES[3]!.name);
  });
});
