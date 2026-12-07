// Add to calendar: an .ics file and Google Calendar links. One event per sale day.
// The address goes in only when it has already been revealed to this viewer.

export interface CalendarSale {
  id: string;
  title: string;
  url: string;
  suburb: string | null;
  state: string | null;
  street: string | null; // null unless revealed for this viewer
  postcode: string | null;
  revealAt: string | null;
  days: { date: string; opens_at: string; closes_at: string }[];
}

/** 20261212T210000Z */
function utcStamp(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/** RFC 5545 text escaping. */
export function escapeIcs(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds lines longer than 75 octets (RFC 5545 §3.1). */
export function foldLine(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  out.push(current);
  return out.join("\r\n ");
}

export function locationText(sale: Pick<CalendarSale, "street" | "suburb" | "state" | "postcode">): string {
  const area = [sale.suburb, sale.state, sale.postcode].filter(Boolean).join(" ");
  return sale.street ? `${sale.street}, ${area}` : area;
}

function details(sale: CalendarSale): string {
  const lines = [`Sale page: ${sale.url}`];
  if (!sale.street && sale.revealAt) lines.push("The full address appears on the sale page shortly before it opens.");
  return lines.join("\n");
}

export function buildIcs(sale: CalendarSale, now = new Date()): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Estate Sales//Discovery//EN", "CALSCALE:GREGORIAN"];
  lines.push("METHOD:PUBLISH");
  for (const day of sale.days) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${sale.id}-${day.date}@estate-sales`,
      `DTSTAMP:${utcStamp(now.toISOString())}`,
      `DTSTART:${utcStamp(day.opens_at)}`,
      `DTEND:${utcStamp(day.closes_at)}`,
      `SUMMARY:${escapeIcs(sale.title)}`,
      `LOCATION:${escapeIcs(locationText(sale))}`,
      `DESCRIPTION:${escapeIcs(details(sale))}`,
      `URL:${sale.url}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

export function googleCalendarUrl(sale: CalendarSale, day: CalendarSale["days"][number]): string {
  const u = new URL("https://calendar.google.com/calendar/render");
  u.searchParams.set("action", "TEMPLATE");
  u.searchParams.set("text", sale.title);
  u.searchParams.set("dates", `${utcStamp(day.opens_at)}/${utcStamp(day.closes_at)}`);
  u.searchParams.set("details", details(sale));
  u.searchParams.set("location", locationText(sale));
  return u.toString();
}

export function directionsUrls(lat: number, lng: number) {
  const dest = `${lat},${lng}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`,
    apple: `https://maps.apple.com/?daddr=${encodeURIComponent(dest)}`,
  };
}
