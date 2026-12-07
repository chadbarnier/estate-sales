/** Shared shape for server action form state. */
export type FormValues = Record<string, string | string[]>;

export type FormState =
  { status: "idle" } | { status: "error"; errors: Record<string, string>; values: FormValues; message?: string };

export const idleState: FormState = { status: "idle" };

/** FormData → plain object; repeated keys (checkbox groups) become arrays. Files are ignored. */
export function formValues(formData: FormData): FormValues {
  const out: FormValues = {};
  for (const [key, raw] of formData.entries()) {
    if (typeof raw !== "string" || key.startsWith("$ACTION")) continue;
    const prev = out[key];
    if (prev === undefined) out[key] = raw;
    else out[key] = Array.isArray(prev) ? [...prev, raw] : [prev, raw];
  }
  return out;
}

export function getAll(values: FormValues, key: string): string[] {
  const v = values[key];
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}

export function getOne(values: FormValues, key: string): string | undefined {
  const v = values[key];
  return Array.isArray(v) ? v[0] : v;
}

/** Fields named "days.0.date" → { days: [{ date }] } (only for the given prefix). */
export function indexedRows(values: FormValues, prefix: string): Record<string, string>[] {
  const rows: Record<string, string>[] = [];
  for (const [key, v] of Object.entries(values)) {
    const m = new RegExp(`^${prefix}\\.(\\d+)\\.(\\w+)$`).exec(key);
    if (!m) continue;
    const i = Number(m[1]);
    rows[i] ??= {};
    rows[i]![m[2]!] = Array.isArray(v) ? v[0]! : v;
  }
  return rows.filter(Boolean);
}

export function errorState(errors: Record<string, string>, values: FormValues, message?: string): FormState {
  return { status: "error", errors, values, message };
}
