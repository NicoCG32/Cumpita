import { focusManager, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getNearbyPlaces } from "@/lib/places.functions";
import { needsPlacesRefresh, nextPlacesRefresh } from "@/lib/places-freshness";

const subscribeToFocus = (onChange: () => void) => focusManager.subscribe(onChange);
const isActive = () => focusManager.isFocused();

export function useNearbyPlaces(loc: { lat: number; lng: number }, enabled: boolean) {
  const fetchPlaces = useServerFn(getNearbyPlaces);
  const active = useSyncExternalStore(subscribeToFocus, isActive, () => false);
  return useQuery({
    queryKey: ["places", loc.lat.toFixed(3), loc.lng.toFixed(3)],
    queryFn: () => fetchPlaces({ data: { lat: loc.lat, lng: loc.lng } }),
    enabled: enabled && active,
    staleTime: (query) =>
      needsPlacesRefresh(query.state.data?.meta, query.state.dataUpdatedAt)
        ? 0
        : nextPlacesRefresh(query.state.data?.meta, query.state.dataUpdatedAt),
    refetchInterval: (query) => nextPlacesRefresh(query.state.data?.meta),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: (query) => needsPlacesRefresh(query.state.data?.meta),
    refetchOnReconnect: (query) => needsPlacesRefresh(query.state.data?.meta),
  });
}
