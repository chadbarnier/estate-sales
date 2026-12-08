import Link from "next/link";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shown on every test-mode screen (decision 60), so nobody thinks money changed hands. */
export function TestModeNotice({ className }: { className?: string }) {
  return (
    <p
      role="note"
      data-testid="test-mode"
      className={cn(
        "rounded-lg border border-dashed border-amber-600 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900",
        className,
      )}
    >
      Test mode: no real payment is taken
    </p>
  );
}

export function TickList({ items, className }: { items: React.ReactNode[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-2", className)}>
      {items.map((item, i) => (
        <li key={i} className="flex gap-2">
          <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** What paid adds (spec tier table). Later milestones' features say when they arrive. */
export const MEMBER_FEATURES = [
  "See every sale's standout items up to 7 days before it opens (free accounts: 48 hours)",
  "Book entry in the first hour of a sale",
  "Search items across every sale near you",
  "Unlimited saved sales, and alerts for things you collect",
];

/** One calm line where a member feature would be (wireframe 9). */
export function Upsell({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <p className="text-muted-foreground" data-testid={testId}>
      {children}{" "}
      <Link href="/membership" className="font-medium text-primary underline underline-offset-4">
        About membership
      </Link>
    </p>
  );
}

export function DefinitionRows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
