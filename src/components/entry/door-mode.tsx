"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, CloudOff, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { openDoor } from "@/app/bookings/actions";
import { clearEndedDays, loadDay, saveDay, type DoorRecord } from "@/lib/entry/door-store";
import {
  DOOR_STATUS_LABEL,
  applyDoorEvent,
  currentSlotIndex,
  doorStatus,
  earlyBirds,
  adults,
  children,
  findBookings,
  houseInside,
  slotInside,
  whoCame,
  slotPeople,
  type DoorBooking,
  type DoorEvent,
  type DoorManifest,
  type DoorStatus,
} from "@/lib/entry/format";
import { displayTime } from "@/lib/time";

const POLL_MS = 5_000;

const TONE: Record<DoorStatus, string> = {
  not_here: "status-gone",
  here: "status-ok",
  inside: "status-moved",
  left: "status-gone",
  absent: "status-late",
  passed: "status-gone",
};

function shortName(name: string) {
  return name || "Guest";
}

/** A small − n + counter for who came (133). */
function Counter({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <span className="flex-1">{label}</span>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Fewer ${label.toLowerCase()}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        −
      </Button>
      <span className="w-8 text-center text-xl font-extrabold tabular-nums" aria-live="polite">
        {value}
      </span>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`More ${label.toLowerCase()}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </Button>
    </div>
  );
}

export function DoorMode({ saleId, dayId, initialSlotId }: { saleId: string; dayId: string; initialSlotId?: string }) {
  const [rec, setRec] = useState<DoorRecord | null>(null);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const [slotIdx, setSlotIdx] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [came, setCame] = useState({ adults: 1, kids: 0 });
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const recRef = useRef<DoorRecord | null>(null);
  const syncing = useRef(false);

  const commit = useCallback(async (next: DoorRecord) => {
    recRef.current = next;
    setRec(next);
    await saveDay(next).catch(() => undefined);
  }, []);

  const sync = useCallback(async () => {
    if (syncing.current || !recRef.current) return;
    syncing.current = true;
    try {
      let cur = recRef.current;
      if (cur.queue.length > 0) {
        const sent = cur.queue.map((e) => e.id);
        const res = await fetch(`/api/door/${dayId}/sync`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ events: cur.queue }),
        });
        if (res.status === 403) {
          setProblem("Door mode is for the family running this sale.");
          return;
        }
        if (!res.ok) throw new Error("sync");
        cur = recRef.current!;
        await commit({ ...cur, queue: cur.queue.filter((e) => !sent.includes(e.id)) });
      }
      const res = await fetch(`/api/door/${dayId}/manifest`, { cache: "no-store" });
      if (res.status === 403) {
        setProblem("Door mode is for the family running this sale.");
        return;
      }
      if (!res.ok) throw new Error("manifest");
      const manifest = (await res.json()) as DoorManifest;
      await commit({ ...recRef.current!, manifest, syncedAt: new Date().toISOString() });
      setOnline(true);
    } catch {
      setOnline(false);
    } finally {
      syncing.current = false;
    }
  }, [commit, dayId]);

  useEffect(() => {
    let stop = false;
    (async () => {
      await clearEndedDays().catch(() => undefined);
      const saved = await loadDay(dayId).catch(() => ({ dayId, manifest: null, queue: [], syncedAt: null }));
      if (stop) return;
      recRef.current = saved;
      setRec(saved);
      void openDoor(dayId).catch(() => undefined);
      void sync();
    })();
    const poll = setInterval(() => void sync(), POLL_MS);
    const tick = setInterval(() => setNow(new Date()), 15_000);
    const goOnline = () => void sync();
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      stop = true;
      clearInterval(poll);
      clearInterval(tick);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [dayId, sync]);

  // What the family sees: the last list from the server with this phone's unsent taps on top.
  const view = useMemo(() => {
    if (!rec?.manifest) return null;
    return rec.queue.reduce(applyDoorEvent, rec.manifest);
  }, [rec]);

  const tap = useCallback(
    async (e: Omit<DoorEvent, "id" | "at">) => {
      const cur = recRef.current;
      if (!cur) return;
      const ev: DoorEvent = { ...e, id: crypto.randomUUID(), at: new Date().toISOString() };
      await commit({ ...cur, queue: [...cur.queue, ev] });
      void sync();
    },
    [commit, sync],
  );

  const undo = useCallback(
    async (bookingId: string, kind?: DoorEvent["kind"]) => {
      const cur = recRef.current;
      if (!cur) return;
      await commit({
        ...cur,
        queue: cur.queue.filter((e) => e.booking_id !== bookingId || (kind !== undefined && e.kind !== kind)),
      });
    },
    [commit],
  );

  if (problem) return <p className="rounded-lg bg-muted p-4">{problem}</p>;
  if (!view) {
    return (
      <p role="status" className="rounded-lg bg-muted p-4">
        {online ? "Getting today's list…" : "No signal, and this phone hasn't saved today's list yet."}
      </p>
    );
  }

  const tz = view.timezone;
  const slots = view.slots;
  const defaultIdx = initialSlotId
    ? Math.max(
        0,
        slots.findIndex((s) => s.id === initialSlotId),
      )
    : currentSlotIndex(slots, now);
  const idx = Math.min(slotIdx ?? defaultIdx, slots.length - 1);
  const slot = slots[idx];
  const queuedIds = new Set(rec!.queue.map((e) => e.booking_id).filter(Boolean));
  const queuedLeave = new Set(rec!.queue.filter((e) => e.kind === "leave").map((e) => e.booking_id));
  const house = houseInside(view.bookings);
  const slotById = new Map(slots.map((s) => [s.id, s]));
  const walkInsOpen = view.walk_ins && (!view.booked_entry_until || now >= new Date(view.booked_entry_until));

  const row = (b: DoorBooking, withTime: boolean) => {
    const st = doorStatus(b, slotById.get(b.slot_id), now);
    const expanded = open === b.id;
    const queued = queuedIds.has(b.id);
    const bslot = slotById.get(b.slot_id);
    const meta = [
      b.status === "admitted" && b.arrived_adults != null
        ? whoCame(b.arrived_adults, b.arrived_kids ?? 0)
        : adults(b.party_size),
      withTime && bslot ? `booked ${displayTime(bslot.starts_at, tz)}` : null,
      st === "here" && b.checked_in_at ? `tapped "I'm here" at ${displayTime(b.checked_in_at, tz)}` : null,
      st === "left" && b.left_at ? `left ${displayTime(b.left_at, tz)}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <li key={b.id} className="rounded-xl border bg-card" data-testid="door-row" data-code={b.code}>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            setOpen(expanded ? null : b.id);
            setCame({ adults: b.party_size, kids: 0 });
          }}
          className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left"
        >
          <span className="flex flex-1 flex-col">
            <span className="font-bold">{shortName(b.name)}</span>
            <span className="text-[0.9375rem] text-muted-foreground">{meta}</span>
          </span>
          <span className="flex flex-col items-end gap-1">
            <span className={cn("status-pill", TONE[st])}>{DOOR_STATUS_LABEL[st]}</span>
            {queued && <span className="text-xs text-muted-foreground">waiting to send</span>}
          </span>
          <ChevronRight
            aria-hidden
            className={cn("size-5 text-muted-foreground transition-transform", expanded && "rotate-90")}
          />
        </button>
        {expanded && (
          <div className="flex flex-col gap-3 border-t p-3">
            {st === "passed" ? (
              <p>
                Ask them to tap &ldquo;I&apos;m here&rdquo; on their ticket. They&apos;ll get the next free time, and it
                won&apos;t count as a missed booking.
              </p>
            ) : st === "inside" ? (
              queued ? (
                <Button variant="outline" onClick={() => void undo(b.id)}>
                  Undo: not let in
                </Button>
              ) : (
                <>
                  <p>They&apos;re inside. Tap when they leave, so you know how full the house is.</p>
                  <Button variant="outline" onClick={() => void tap({ kind: "leave", booking_id: b.id })}>
                    They&apos;ve left
                  </Button>
                </>
              )
            ) : st === "left" ? (
              queuedLeave.has(b.id) ? (
                <Button variant="outline" onClick={() => void undo(b.id, "leave")}>
                  Undo: still inside
                </Button>
              ) : (
                <p>They left at {b.left_at ? displayTime(b.left_at, tz) : "—"}.</p>
              )
            ) : (
              <>
                <p>Ask {shortName(b.name).split(" ")[0]} to show their ticket. The code should match:</p>
                <div className="flex gap-2" aria-label={`Code ${b.code.split("").join(" ")}`}>
                  {b.code.split("").map((c, i) => (
                    <span
                      key={i}
                      className="code-gun flex size-14 items-center justify-center rounded-lg border-2 border-fig text-3xl"
                    >
                      {c}
                    </span>
                  ))}
                </div>
                <fieldset className="flex flex-col gap-2 rounded-lg bg-muted p-3">
                  <legend className="sr-only">Who came?</legend>
                  <p className="text-[0.9375rem] text-muted-foreground">Who came? Children don&apos;t need a place.</p>
                  <Counter
                    label="Adults"
                    value={came.adults}
                    min={1}
                    max={10}
                    onChange={(n) => setCame((c) => ({ ...c, adults: n }))}
                  />
                  <Counter
                    label="Children"
                    value={came.kids}
                    min={0}
                    max={20}
                    onChange={(n) => setCame((c) => ({ ...c, kids: n }))}
                  />
                </fieldset>
                <Button
                  onClick={() =>
                    void tap({
                      kind: "admit",
                      booking_id: b.id,
                      slot_id: slot?.id ?? b.slot_id,
                      adults: came.adults,
                      kids: came.kids,
                    })
                  }
                >
                  It matches · let them in
                </Button>
                {st === "here" && (
                  <Button variant="outline" onClick={() => void tap({ kind: "absent", booking_id: b.id })}>
                    Mark absent
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </li>
    );
  };

  const found = findBookings(view.bookings, query);
  const lineRows = slot ? view.bookings.filter((b) => b.slot_id === slot.id) : [];
  const birds = slot ? earlyBirds(view, slot.id) : [];

  return (
    <div className="flex flex-col gap-4" data-testid="door-mode">
      {!online && (
        <div role="status" className="flex flex-col gap-1 rounded-xl bg-late-bg p-3" data-testid="offline-banner">
          <p className="flex items-center gap-2 font-bold">
            <CloudOff aria-hidden className="size-5" />
            No signal. Keep going.
          </p>
          <p className="text-[0.9375rem]">
            {rec!.syncedAt ? `Last synced ${displayTime(rec!.syncedAt, tz)}. ` : ""}
            {rec!.queue.length > 0 &&
              `${rec!.queue.length} ${rec!.queue.length === 1 ? "tap" : "taps"} saved on this phone; they'll send when you're back online. `}
            New &ldquo;I&apos;m here&rdquo; taps won&apos;t show until then.
          </p>
        </div>
      )}

      <p className="rounded-xl bg-card px-3 py-2 text-[0.9375rem]" data-testid="house-inside">
        <b>In the house now:</b> {adults(house.adults)}
        {house.kids > 0 && ` and ${children(house.kids)}`} with bookings
        {view.walk_in_count > 0 && `, plus walk-ins`}
      </p>

      <label className="flex min-h-12 items-center gap-2 rounded-xl border bg-card px-3">
        <Search aria-hidden className="size-5 text-muted-foreground" />
        <span className="sr-only">Find a name</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a name"
          className="h-12 flex-1 bg-transparent outline-none"
        />
      </label>

      {query.trim() ? (
        <section className="flex flex-col gap-2" aria-label="Names found">
          <p className="text-muted-foreground">Everyone booked today, whatever their time.</p>
          {found.length === 0 ? (
            <p>
              No one by that name.
              {view.walk_ins && view.booked_entry_until && (
                <> They&apos;re welcome to join the walk-ins from {displayTime(view.booked_entry_until, tz)}.</>
              )}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">{found.map((b) => row(b, true))}</ul>
          )}
        </section>
      ) : (
        slot && (
          <section className="flex flex-col gap-3" aria-labelledby="line-heading">
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Earlier time"
                disabled={idx === 0}
                onClick={() => setSlotIdx(idx - 1)}
              >
                <ChevronLeft />
              </Button>
              <div className="flex flex-col items-center">
                <h2 id="line-heading" className="text-xl" data-testid="line-time">
                  The line · {displayTime(slot.starts_at, tz)}
                </h2>
                <p className={cn("rounded-full px-2 text-[0.9375rem]", slot.members_only && "bg-yel-soft")}>
                  {idx === currentSlotIndex(slots, now) ? "Now · " : ""}
                  {slotInside(view.bookings, slot.id)} of {slot.capacity} adults inside
                  {slot.members_only ? " · members' hour" : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Later time"
                disabled={idx >= slots.length - 1}
                onClick={() => setSlotIdx(idx + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
            <p className="text-muted-foreground">
              Tap a name to check their code, let them in, or note that they&apos;ve left.
            </p>
            {lineRows.length === 0 ? (
              <p>Nobody is booked for this time.</p>
            ) : (
              <ul className="flex flex-col gap-2">{lineRows.map((b) => row(b, false))}</ul>
            )}

            {birds.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl border-2 border-dashed p-3" data-testid="early-birds">
                <p className="font-bold">
                  Room for {slot.capacity - slotPeople(view.bookings, slot.id)} more: early birds
                </p>
                <ul className="flex flex-col gap-2">
                  {birds.map((b) => (
                    <li key={b.id} className="flex items-center gap-3">
                      <span className="flex flex-1 flex-col">
                        <span className="font-bold">{shortName(b.name)}</span>
                        <span className="text-[0.9375rem] text-muted-foreground">
                          Booked {displayTime(slotById.get(b.slot_id)!.starts_at, tz)} · here now ·{" "}
                          {adults(b.party_size)}
                        </span>
                      </span>
                      <Button size="sm" onClick={() => void tap({ kind: "admit", booking_id: b.id, slot_id: slot.id })}>
                        Let in now
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )
      )}

      {walkInsOpen && (
        <section className="flex items-center gap-3 rounded-xl border bg-card p-3" aria-label="Walk-ins">
          <span className="flex-1">
            <span className="font-bold">Walk-ins let in</span>
            <span className="block text-2xl font-extrabold tabular-nums" data-testid="walk-in-count">
              {view.walk_in_count}
            </span>
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="One fewer"
            onClick={() => void tap({ kind: "walk_in", delta: -1 })}
          >
            −
          </Button>
          <Button size="icon" aria-label="One more walk-in" onClick={() => void tap({ kind: "walk_in", delta: 1 })}>
            +
          </Button>
        </section>
      )}

      <p className="text-sm text-muted-foreground">
        Today&apos;s list is saved on this phone (names, party sizes, codes and times) and cleared when the day ends.
      </p>
      <Link href={`/seller/sales/${saleId}/entry/help`} className="min-h-11 self-start text-fig underline">
        Need help?
      </Link>
    </div>
  );
}
