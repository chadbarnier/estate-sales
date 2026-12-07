"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { FieldError, FieldLabel } from "@/components/forms/fields";
import { useFieldValue, useFormContext } from "@/components/forms/step-form";
import { AU_STATES } from "@/lib/listing/options";

interface Saved {
  street: string | null;
  suburb: string | null;
  state: string | null;
  postcode: string | null;
}

// Minimal shapes for the parts of the Google Maps Places (New) API we use.
interface Prediction {
  text: { text: string };
  toPlace(): {
    fetchFields(o: { fields: string[] }): Promise<unknown>;
    addressComponents?: { types: string[]; longText: string; shortText: string }[];
    location?: { lat(): number; lng(): number };
  };
}
interface PlacesLib {
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions(
      req: Record<string, unknown>,
    ): Promise<{ suggestions: { placePrediction: Prediction | null }[] }>;
  };
  AutocompleteSessionToken: new () => unknown;
}
type GoogleGlobal = { maps: { importLibrary(name: "places"): Promise<PlacesLib> } };

let loader: Promise<PlacesLib> | null = null;
function loadPlaces(key: string): Promise<PlacesLib> {
  loader ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&v=weekly&region=AU&language=en-AU&callback=__mapsReady`;
    s.async = true;
    (window as unknown as Record<string, unknown>).__mapsReady = () => resolve();
    s.onerror = () => reject(new Error("Maps failed to load"));
    document.head.appendChild(s);
  }).then(() => (window as unknown as { google: GoogleGlobal }).google.maps.importLibrary("places"));
  return loader;
}

export function AddressFields({
  saved,
  coords,
  mapsKey,
}: {
  saved: Saved;
  coords: { lat: number; lng: number } | null;
  mapsKey: string | null;
}) {
  const { errors } = useFormContext();
  const id = useId();
  const street = useFieldValue("street", saved.street);
  const suburb = useFieldValue("suburb", saved.suburb);
  const state = useFieldValue("state", saved.state);
  const postcode = useFieldValue("postcode", saved.postcode);
  const refs = {
    street: useRef<HTMLInputElement>(null),
    suburb: useRef<HTMLInputElement>(null),
    state: useRef<HTMLSelectElement>(null),
    postcode: useRef<HTMLInputElement>(null),
  };
  const [place, setPlace] = useState<{ lat: number; lng: number; marker: string } | null>(
    coords && saved.street
      ? { ...coords, marker: `${saved.street}|${saved.suburb}|${saved.state}|${saved.postcode}` }
      : null,
  );

  const field = (name: keyof typeof refs, label: string, input: React.ReactNode) => (
    <div className="flex flex-col gap-2">
      <FieldLabel htmlFor={`${id}-${name}`}>{label}</FieldLabel>
      {input}
      <FieldError id={`${id}-${name}-error`}>{errors[name]}</FieldError>
    </div>
  );
  const invalid = (name: string) => (errors[name] ? true : undefined);
  const describe = (name: string) => (errors[name] ? `${id}-${name}-error` : undefined);

  return (
    <div className="flex flex-col gap-4">
      {mapsKey && (
        <PlaceSearch
          mapsKey={mapsKey}
          onSelect={(a) => {
            refs.street.current!.value = a.street;
            refs.suburb.current!.value = a.suburb;
            refs.state.current!.value = a.state;
            refs.postcode.current!.value = a.postcode;
            setPlace({ lat: a.lat, lng: a.lng, marker: `${a.street}|${a.suburb}|${a.state}|${a.postcode}` });
          }}
        />
      )}
      {field(
        "street",
        "Street address",
        <Input
          ref={refs.street}
          id={`${id}-street`}
          name="street"
          autoComplete="address-line1"
          defaultValue={street}
          aria-invalid={invalid("street")}
          aria-describedby={describe("street")}
        />,
      )}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="col-span-2">
          {field(
            "suburb",
            "Suburb",
            <Input
              ref={refs.suburb}
              id={`${id}-suburb`}
              name="suburb"
              autoComplete="address-level2"
              defaultValue={suburb}
              aria-invalid={invalid("suburb")}
              aria-describedby={describe("suburb")}
            />,
          )}
        </div>
        {field(
          "state",
          "State",
          <NativeSelect
            ref={refs.state}
            id={`${id}-state`}
            name="state"
            defaultValue={state || "NSW"}
            aria-invalid={invalid("state")}
          >
            {AU_STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </NativeSelect>,
        )}
        {field(
          "postcode",
          "Postcode",
          <Input
            ref={refs.postcode}
            id={`${id}-postcode`}
            name="postcode"
            inputMode="numeric"
            maxLength={4}
            autoComplete="postal-code"
            defaultValue={postcode}
            aria-invalid={invalid("postcode")}
            aria-describedby={describe("postcode")}
          />,
        )}
      </div>
      {place && (
        <>
          <input type="hidden" name="lat" value={place.lat} />
          <input type="hidden" name="lng" value={place.lng} />
          <input type="hidden" name="place_address" value={place.marker} />
        </>
      )}
    </div>
  );
}

function PlaceSearch({
  mapsKey,
  onSelect,
}: {
  mapsKey: string;
  onSelect: (a: { street: string; suburb: string; state: string; postcode: string; lat: number; lng: number }) => void;
}) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Prediction[]>([]);
  const [active, setActive] = useState(-1);
  const [failed, setFailed] = useState(false);
  const token = useRef<unknown>(null);
  const listId = useId();

  useEffect(() => {
    if (query.trim().length < 4) {
      setOptions([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const places = await loadPlaces(mapsKey);
        token.current ??= new places.AutocompleteSessionToken();
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query,
          includedRegionCodes: ["au"],
          sessionToken: token.current,
        });
        setOptions(suggestions.flatMap((s) => (s.placePrediction ? [s.placePrediction] : [])).slice(0, 5));
        setActive(-1);
      } catch {
        setFailed(true);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query, mapsKey]);

  const choose = async (p: Prediction) => {
    const place = p.toPlace();
    await place.fetchFields({ fields: ["addressComponents", "location"] });
    token.current = null; // a session ends when a place is chosen
    const part = (type: string, short = false) => {
      const c = place.addressComponents?.find((x) => x.types.includes(type));
      return c ? (short ? c.shortText : c.longText) : "";
    };
    const unit = part("subpremise");
    const street = [unit ? `${unit}/` : "", part("street_number"), " ", part("route")].join("").trim();
    if (place.location) {
      onSelect({
        street,
        suburb: part("locality"),
        state: part("administrative_area_level_1", true),
        postcode: part("postal_code"),
        lat: place.location.lat(),
        lng: place.location.lng(),
      });
    }
    setQuery(p.text.text);
    setOptions([]);
  };

  if (failed) return null; // fall back to typing the address

  return (
    <div className="relative flex flex-col gap-2">
      <label htmlFor={`${listId}-input`} className="font-medium">
        Find the address
      </label>
      <Input
        id={`${listId}-input`}
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Start typing the street address"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, options.length - 1));
          else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
          else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            void choose(options[active]!);
          } else if (e.key === "Escape") setOptions([]);
        }}
      />
      {options.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full z-10 mt-1 w-full rounded-lg border bg-popover shadow-md"
        >
          {options.map((o, i) => (
            <li
              key={o.text.text}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className="flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 aria-selected:bg-accent"
              onMouseDown={(e) => {
                e.preventDefault();
                void choose(o);
              }}
            >
              <MapPin aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              {o.text.text}
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted-foreground">Or type it into the boxes below.</p>
    </div>
  );
}
