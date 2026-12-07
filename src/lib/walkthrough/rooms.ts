/**
 * The room walkthrough: which rooms a house has, and the checklist made from them.
 * Pure functions, shared by the server and the client.
 */

export const ROOM_KINDS = [
  "living",
  "dining",
  "kitchen",
  "bedroom",
  "study",
  "laundry",
  "granny_flat",
  "storage",
  "garage",
  "shed",
  "outdoor",
  "other",
] as const;

export type RoomKind = (typeof ROOM_KINDS)[number];

export function isRoomKind(s: string): s is RoomKind {
  return (ROOM_KINDS as readonly string[]).includes(s);
}

/** Rooms asked as a number ("How many bedrooms?"), with their limits and defaults. */
export const COUNTED_ROOMS = [
  { kind: "bedroom", label: "Bedrooms", singular: "Bedroom", max: 8, initial: 3 },
  { kind: "living", label: "Living areas", singular: "Lounge", max: 4, initial: 1 },
  { kind: "dining", label: "Dining areas", singular: "Dining room", max: 3, initial: 1 },
] as const satisfies readonly { kind: RoomKind; label: string; singular: string; max: number; initial: number }[];

/** Rooms asked as yes/no, in the order shown. */
export const OPTIONAL_ROOMS = [
  { kind: "kitchen", label: "Kitchen", initial: true },
  { kind: "laundry", label: "Laundry", initial: true },
  { kind: "study", label: "Study", initial: false },
  { kind: "garage", label: "Garage", initial: true },
  { kind: "shed", label: "Shed", initial: false },
  { kind: "outdoor", label: "Garden or patio", initial: true },
  { kind: "granny_flat", label: "Granny flat", initial: false },
  { kind: "storage", label: "Attic or storage", initial: false },
  { kind: "other", label: "Other", initial: false },
] as const satisfies readonly { kind: RoomKind; label: string; initial: boolean }[];

export const ROOM_KIND_LABELS: Record<RoomKind, string> = {
  living: "Lounge",
  dining: "Dining room",
  kitchen: "Kitchen",
  bedroom: "Bedroom",
  study: "Study",
  laundry: "Laundry",
  granny_flat: "Granny flat",
  storage: "Attic or storage",
  garage: "Garage",
  shed: "Shed",
  outdoor: "Garden or patio",
  other: "Other",
};

export interface RoomPlan {
  kind: RoomKind;
  name: string;
  sort: number;
}

export type RoomCounts = Partial<Record<"bedroom" | "living" | "dining", number>>;

/**
 * Turns the seller's answers into a checklist in a sensible walking order: living areas,
 * kitchen, bedrooms, then the rest, outdoors last. Numbered names only when there's more than one.
 */
export function buildRooms(counts: RoomCounts, extras: readonly string[]): RoomPlan[] {
  const wanted = new Set(extras.filter(isRoomKind));
  const out: RoomPlan[] = [];
  for (const kind of ROOM_KINDS) {
    const counted = COUNTED_ROOMS.find((c) => c.kind === kind);
    if (counted) {
      const n = Math.max(0, Math.min(counted.max, Math.floor(counts[counted.kind] ?? 0)));
      for (let i = 1; i <= n; i++) {
        out.push({ kind, name: n > 1 ? `${counted.singular} ${i}` : counted.singular, sort: 0 });
      }
    } else if (wanted.has(kind)) {
      out.push({ kind, name: ROOM_KIND_LABELS[kind], sort: 0 });
    }
  }
  return out.map((r, i) => ({ ...r, sort: (i + 1) * 10 }));
}

export type RoomStatus = "todo" | "done" | "nothing_for_sale";

export interface RoomProgressInput {
  id: string;
  status: string;
  sort: number;
}

/** The next room to do after `currentId` (wrapping round), or null when every room is finished. */
export function nextRoom<T extends RoomProgressInput>(rooms: readonly T[], currentId?: string): T | null {
  const ordered = [...rooms].sort((a, b) => a.sort - b.sort);
  const start = currentId ? ordered.findIndex((r) => r.id === currentId) + 1 : 0;
  for (let i = 0; i < ordered.length; i++) {
    const room = ordered[(start + i) % ordered.length]!;
    if (room.status === "todo" && room.id !== currentId) return room;
  }
  return null;
}

export function roomsDone(rooms: readonly { status: string }[]): number {
  return rooms.filter((r) => r.status !== "todo").length;
}

/**
 * Buyer-facing wording for a room's not-for-sale things. Labels are shown as the seller typed them
 * (no articles added, so "Mum's chair" stays natural).
 */
export function notForSaleSentence(roomName: string, labels: readonly string[]): string | null {
  if (labels.length === 0) return null;
  return `Everything in the ${roomName.toLowerCase()} is for sale except: ${labels.join(", ")}.`;
}

export const PHOTO_TIPS = [
  { head: "Daylight, lights on", body: "Open the blinds and switch on every light." },
  { head: "Hold the phone sideways", body: "Stand in the doorway or a corner to fit the room in." },
  { head: "One or two wide photos per room", body: "That's enough to list the sale." },
  {
    head: "Then anything special, up close",
    body: "Good furniture, collections, tools. Optional, but these draw a crowd.",
  },
] as const;
