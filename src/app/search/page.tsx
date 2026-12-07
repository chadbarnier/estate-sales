import { redirect } from "next/navigation";
import { filtersHref, parseFilters } from "@/lib/discovery/filters";

// /search?q= is the same browse page with a keyword.
export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  redirect(filtersHref(parseFilters(await searchParams)));
}
