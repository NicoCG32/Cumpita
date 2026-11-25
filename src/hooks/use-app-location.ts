import { useCallback, useEffect, useRef, useState } from "react";
import { ZONES } from "@/lib/places";

type Position = { lat: number; lng: number };
type Location = Position & { name: string };
const LAST_ZONE_KEY = "cumpita-last-zone";

function lastZone() {
  try {
    const name = localStorage.getItem(LAST_ZONE_KEY);
    return ZONES.find((zone) => zone.name === name) ?? null;
  } catch {
    return null;
  }
}

export function useAppLocation() {
  const [loc, setLoc] = useState<Location>({ name: "Elige tu ubicación", lat: 0, lng: 0 });
  const [ready, setReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsOn, setGpsOn] = useState(false);
  const [userPos, setUserPos] = useState<Position | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const mode = useRef<"gps" | "manual">("gps");

  useEffect(
    () => () => {
      requestId.current += 1;
    },
    [],
  );

  const selectZone = useCallback((zone: Location) => {
    requestId.current += 1;
    mode.current = "manual";
    setLoc(zone);
    setReady(true);
    setLocating(false);
    setGpsOn(false);
    setUserPos(null);
    setError(null);
    try {
      localStorage.setItem(LAST_ZONE_KEY, zone.name);
    } catch {
      // La selección sigue funcionando si el almacenamiento está bloqueado.
    }
  }, []);

  const updatePosition = useCallback((position: Position) => {
    if (mode.current !== "gps") return;
    setUserPos(position);
    setLoc({ name: "Tu ubicación", ...position });
  }, []);

  const locate = useCallback(() => {
    const id = ++requestId.current;
    mode.current = "gps";
    setError(null);
    setLocating(true);
    const fail = (message: string) => {
      if (id !== requestId.current) return;
      const fallback = lastZone();
      if (fallback) {
        mode.current = "manual";
        setLoc(fallback);
        setReady(true);
      }
      setGpsOn(false);
      setUserPos(null);
      setLocating(false);
      setError(message);
    };
    if (!navigator.geolocation) {
      fail("Tu navegador no permite usar la ubicación. Elige tu zona manualmente.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (id !== requestId.current) return;
        updatePosition({ lat: position.coords.latitude, lng: position.coords.longitude });
        setReady(true);
        setLocating(false);
        setGpsOn(true);
      },
      (err) =>
        fail(
          err.code === 1
            ? "Sin permiso de ubicación. Actívalo en los ajustes del navegador o elige tu zona manualmente."
            : "No pudimos ubicarte ahora. Prueba de nuevo o elige tu zona manualmente.",
        ),
      { timeout: 8000, maximumAge: 60000 },
    );
  }, [updatePosition]);

  return { loc, ready, locating, gpsOn, userPos, updatePosition, locate, selectZone, error };
}
