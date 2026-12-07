import { PROHIBITED_ITEMS } from "@/lib/listing/options";

export function ProhibitedItems() {
  return (
    <details className="rounded-lg border bg-muted/50 p-4">
      <summary className="min-h-11 cursor-pointer py-2 font-medium">Things that can&apos;t be sold</summary>
      <ul className="mt-2 list-disc pl-5">
        {PROHIBITED_ITEMS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="mt-2 text-muted-foreground">If you&apos;re unsure about something, ask us before the sale.</p>
    </details>
  );
}
