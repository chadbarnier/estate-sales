import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LocationButton } from "@/components/discovery/location-button";
import { CATEGORIES, SALE_TYPES } from "@/lib/listing/options";
import {
  ACCESS_FILTERS,
  ITEM_FILTERS,
  ENTRY_FILTERS,
  PAYMENT_FILTERS,
  RADIUS_OPTIONS,
  SORT_OPTIONS,
  WHEN_OPTIONS,
  activeFilterCount,
  type SaleFilters,
} from "@/lib/discovery/filters";

const selectClass =
  "min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

function Options({
  legend,
  name,
  type,
  options,
  selected,
  columns = 1,
}: {
  legend: string;
  name: string;
  type: "radio" | "checkbox";
  options: readonly { value: string; label: string }[];
  selected: readonly string[];
  columns?: 1 | 2;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-medium">{legend}</legend>
      <div className={columns === 2 ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border bg-background px-3 py-2 has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
          >
            <input
              type={type}
              name={name}
              value={o.value}
              defaultChecked={selected.includes(o.value)}
              className="size-5 shrink-0 accent-[var(--primary)]"
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Browse filters as a plain GET form: works before JavaScript loads, and the result is a link
 * people can share. Filters sit in a <details> so the phone screen starts with the results.
 */
export function FiltersForm({ filters, signedIn }: { filters: SaleFilters; signedIn: boolean }) {
  const count = activeFilterCount(filters);
  return (
    <form action="/sales" method="get" role="search" aria-label="Find sales" className="flex flex-col gap-3">
      <div className="flex gap-2">
        <label htmlFor="sales-q" className="sr-only">
          Search sales
        </label>
        <Input
          id="sales-q"
          name="q"
          type="search"
          defaultValue={filters.q}
          placeholder="Search: teak, Makita, vinyl…"
          maxLength={100}
          enterKeyHint="search"
        />
        <Button type="submit" aria-label="Search">
          <Search aria-hidden />
          <span className="hidden sm:inline">Search</span>
        </Button>
      </div>
      {filters.view === "map" && <input type="hidden" name="view" value="map" />}

      <details className="group rounded-xl border bg-card">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2 font-medium">
          <span className="flex items-center gap-2">
            <SlidersHorizontal aria-hidden className="size-5" />
            Filters{count > 0 ? ` (${count})` : ""}
          </span>
          <span className="text-muted-foreground group-open:hidden">Show</span>
          <span className="hidden text-muted-foreground group-open:inline">Hide</span>
        </summary>
        <div className="flex flex-col gap-6 border-t p-4">
          <Options
            legend="When"
            name="when"
            type="radio"
            options={WHEN_OPTIONS}
            selected={[filters.when]}
            columns={2}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="sales-from">From (for “Pick dates”)</label>
              <Input id="sales-from" type="date" name="from" defaultValue={filters.from ?? ""} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="sales-to">To</label>
              <Input id="sales-to" type="date" name="to" defaultValue={filters.to ?? ""} />
            </div>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 font-medium">Distance</legend>
            <div className="flex flex-col gap-1">
              <label htmlFor="sales-radius">Within</label>
              <select id="sales-radius" name="radius" defaultValue={filters.radius ?? ""} className={selectClass}>
                <option value="">Any distance</option>
                {RADIUS_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r} km
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="sales-near">Of a suburb or postcode</label>
              <Input
                id="sales-near"
                name="near"
                defaultValue={filters.near}
                maxLength={80}
                autoComplete="address-level2"
              />
            </div>
            <LocationButton lat={filters.lat} lng={filters.lng} />
            <p className="text-muted-foreground">Distances are approximate: we measure to the area, not the house.</p>
          </fieldset>

          <Options legend="Sale type" name="type" type="checkbox" options={SALE_TYPES} selected={filters.types} />
          <Options
            legend="Categories"
            name="category"
            type="checkbox"
            options={CATEGORIES}
            selected={filters.categories}
            columns={2}
          />
          <Options
            legend="Payment"
            name="payment"
            type="checkbox"
            options={PAYMENT_FILTERS}
            selected={filters.payment}
          />
          <Options legend="Entry" name="entry" type="checkbox" options={ENTRY_FILTERS} selected={filters.entry} />
          <Options legend="Access" name="access" type="checkbox" options={ACCESS_FILTERS} selected={filters.access} />
          <Options legend="Items" name="items" type="checkbox" options={ITEM_FILTERS} selected={filters.items} />

          <div className="flex flex-col gap-1">
            <label htmlFor="sales-sort" className="font-medium">
              Sort by
            </label>
            <select id="sales-sort" name="sort" defaultValue={filters.sort} className={selectClass}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button type="submit">Show sales</Button>
            <Button asChild variant="outline">
              <Link href={filters.view === "map" ? "/sales?view=map" : "/sales"}>Clear filters</Link>
            </Button>
          </div>
          {!signedIn && (
            <p className="text-muted-foreground">
              <Link href="/signup?next=%2Fsales" className="font-medium text-primary underline underline-offset-4">
                Create a free account
              </Link>{" "}
              to see photos, the map and addresses.
            </p>
          )}
        </div>
      </details>
    </form>
  );
}
