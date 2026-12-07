"use client";

import { useEffect, useRef, useState } from "react";
import { MarkerClusterer } from "@googlemaps/markerclusterer";
import { loadGoogleMaps } from "@/lib/maps/load";

export interface MapPin {
  id: string;
  slug: string;
  title: string;
  suburb: string;
  lat: number;
  lng: number;
  /** false = the fuzzed point: drawn as a 600 m circle, never as a pin on a house. */
  exact: boolean;
}

const SYDNEY = { lat: -33.87, lng: 151.21 };
const FUZZ_RADIUS_M = 600;

/**
 * Sales on a Google map. Before reveal each sale is a 600 m circle around its fuzzed point
 * (which is itself up to 400 m from the house). The coordinates come from the server already gated.
 */
export function SalesMap({ pins, mapsKey }: { pins: MapPin[]; mapsKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cleanups: (() => void)[] = [];
    loadGoogleMaps(mapsKey)
      .then((maps) => {
        if (cancelled || !ref.current) return;
        const map = new maps.Map(ref.current, {
          center: pins[0] ? { lat: pins[0].lat, lng: pins[0].lng } : SYDNEY,
          zoom: 11,
          clickableIcons: false,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
        });
        const info = new maps.InfoWindow();
        const bounds = new maps.LatLngBounds();
        const markers = pins.map((p) => {
          const position = { lat: p.lat, lng: p.lng };
          bounds.extend(position);
          const marker = new maps.Marker({ position, title: `${p.title}, ${p.suburb}` });
          if (!p.exact) {
            const circle = new maps.Circle({
              map,
              center: position,
              radius: FUZZ_RADIUS_M,
              strokeColor: "#2f5d4c",
              strokeOpacity: 0.7,
              strokeWeight: 1,
              fillColor: "#2f5d4c",
              fillOpacity: 0.15,
              clickable: false,
            });
            cleanups.push(() => circle.setMap(null));
          }
          marker.addListener("click", () => {
            const box = document.createElement("div");
            const link = document.createElement("a");
            link.href = `/sales/${p.slug}`;
            link.textContent = p.title;
            link.style.fontWeight = "600";
            const where = document.createElement("div");
            where.textContent = p.exact ? p.suburb : `${p.suburb} (approximate area)`;
            box.append(link, where);
            info.setContent(box);
            info.open({ map, anchor: marker });
          });
          return marker;
        });
        const clusterer = new MarkerClusterer({ map, markers });
        cleanups.push(() => clusterer.clearMarkers());
        if (pins.length > 1) map.fitBounds(bounds, 48);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      cleanups.forEach((c) => c());
    };
  }, [pins, mapsKey]);

  if (failed) {
    return (
      <p className="rounded-xl border p-4 text-muted-foreground">
        The map couldn&apos;t load. The list still shows every sale.
      </p>
    );
  }
  return (
    <div
      ref={ref}
      role="region"
      aria-label="Map of sales"
      data-testid="sales-map"
      className="h-[60dvh] min-h-80 w-full rounded-xl border bg-muted md:h-[calc(100dvh-12rem)]"
    />
  );
}
