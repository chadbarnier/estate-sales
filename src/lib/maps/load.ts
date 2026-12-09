// Loads the Google Maps JS API once per page (browser only).
let script: Promise<void> | null = null;

export function loadGoogleMaps(key: string): Promise<typeof google.maps> {
  script ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&v=weekly&region=AU&language=en-AU&callback=__mapsReady`;
    s.async = true;
    (window as unknown as Record<string, unknown>).__mapsReady = () => resolve();
    s.onerror = () => {
      script = null;
      reject(new Error("Maps failed to load"));
    };
    document.head.appendChild(s);
  });
  return script.then(() => window.google.maps);
}
