/**
 * Small, plain pieces for Insights: stat tiles and one-series bar lists. One hue (fig) for magnitude,
 * a label and the number on every row (so nothing relies on colour), and the row's title for hover.
 */
export function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border bg-card p-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-2xl font-extrabold tabular-nums">{value}</span>
      {note && <span className="text-sm text-muted-foreground">{note}</span>}
    </div>
  );
}

export function BarList({
  title,
  rows,
  empty = "Nothing yet.",
  unit = "",
}: {
  title: string;
  rows: { label: string; value: number }[];
  empty?: string;
  unit?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-4" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <table className="w-full border-separate border-spacing-y-1">
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} title={`${r.label}: ${r.value}${unit}`}>
                <th scope="row" className="w-28 pr-2 text-left align-middle text-[0.9375rem] font-normal">
                  {r.label}
                </th>
                <td className="align-middle">
                  <div className="flex items-center gap-2">
                    <div
                      className="h-3 rounded-r-[4px] bg-fig"
                      style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
                      aria-hidden
                    />
                    <span className="text-[0.9375rem] tabular-nums">
                      {r.value}
                      {unit}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** "12 min" / "1 h 5 min"; a dash when there's nothing to measure. */
export function minutes(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  const m = Math.round(v);
  const sign = m < 0 ? "−" : "";
  const a = Math.abs(m);
  return a >= 60 ? `${sign}${Math.floor(a / 60)} h ${a % 60} min` : `${sign}${a} min`;
}
