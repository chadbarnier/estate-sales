/**
 * Door mode's offline store (decision 96): today's list and the taps not yet sent, in IndexedDB on
 * this phone only. Cleared once the day has ended.
 */
import type { DoorEvent, DoorManifest } from "./format";

const DB = "door-mode";
const STORE = "days";

export interface DoorRecord {
  dayId: string;
  manifest: DoorManifest | null;
  queue: DoorEvent[];
  syncedAt: string | null;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "dayId" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req.result);
    };
    t.onerror = () => reject(t.error);
  });
}

export async function loadDay(dayId: string): Promise<DoorRecord> {
  const rec = (await tx("readonly", (s) => s.get(dayId))) as DoorRecord | undefined;
  return rec ?? { dayId, manifest: null, queue: [], syncedAt: null };
}

export async function saveDay(rec: DoorRecord): Promise<void> {
  await tx("readwrite", (s) => s.put(rec));
}

/** Remove any saved day whose sale day has finished (names and codes don't linger). */
export async function clearEndedDays(now = new Date()): Promise<void> {
  const all = (await tx("readonly", (s) => s.getAll())) as DoorRecord[];
  for (const r of all) {
    const ended = r.manifest && new Date(r.manifest.closes_at).getTime() + 2 * 3600_000 < now.getTime();
    if (ended && r.queue.length === 0) await tx("readwrite", (s) => s.delete(r.dayId));
  }
}
