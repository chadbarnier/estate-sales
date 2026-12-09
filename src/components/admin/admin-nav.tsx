"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/review", label: "Review queue" },
  { href: "/admin/help", label: "Help messages" },
  { href: "/admin/care", label: "Care tasks" },
  { href: "/admin/insights", label: "Insights" },
  { href: "/admin/billing", label: "Member billing" },
  { href: "/admin/promo-codes", label: "Promo codes" },
];

export function AdminNav({ counts }: { counts: { review: number; care: number; help: number } }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="border-b">
      <ul className="mx-auto flex max-w-5xl flex-wrap gap-x-1 px-4">
        {ITEMS.map((item) => {
          const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
          const count =
            item.href === "/admin/review"
              ? counts.review
              : item.href === "/admin/care"
                ? counts.care
                : item.href === "/admin/help"
                  ? counts.help
                  : 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 border-b-2 px-3 whitespace-nowrap",
                  active ? "border-primary font-medium" : "border-transparent text-muted-foreground",
                )}
              >
                {item.label}
                {count > 0 && (
                  <span className="rounded-full bg-primary px-2 text-sm text-primary-foreground">
                    {count}
                    <span className="sr-only"> waiting</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
