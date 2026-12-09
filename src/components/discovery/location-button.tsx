"use client";

import { useState } from "react";
import { LocateFixed, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Fills hidden lat/lng inputs from the browser's location (rounded to about 1 km). */
export function LocationButton({ lat, lng }: { lat: number | null; lng: number | null }) {
  const [point, setPoint] = useState(lat != null && lng != null ? { lat, lng } : null);
  const [message, setMessage] = useState<string | null>(null);

  function locate() {
    if (!("geolocation" in navigator)) {
      setMessage("Your browser can't share your location. Type a suburb instead.");
      return;
    }
    setMessage("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const round = (n: number) => Math.round(n * 100) / 100;
        setPoint({ lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) });
        setMessage(null);
      },
      () => setMessage("We couldn't get your location. Type a suburb instead."),
      { maximumAge: 10 * 60 * 1000, timeout: 10_000 },
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {point ? (
        <>
          <input type="hidden" name="lat" value={point.lat} />
          <input type="hidden" name="lng" value={point.lng} />
          <div className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1">
            <span>Near your location</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setPoint(null)}
              aria-label="Stop using my location"
            >
              <X aria-hidden />
            </Button>
          </div>
        </>
      ) : (
        <Button type="button" variant="outline" onClick={locate}>
          <LocateFixed aria-hidden />
          Use my location
        </Button>
      )}
      <p role="status" className="text-muted-foreground empty:hidden">
        {message}
      </p>
    </div>
  );
}
