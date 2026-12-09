import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, PageTitle } from "@/components/layout/page-shell";

export const metadata: Metadata = {
  title: "How estate sales work",
  description: "Booking a time, arriving, and being a good guest in someone's home.",
};

const SECTIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: "It's someone's home",
    body: (
      <>
        <p>
          Most estate sales are run by a family after someone they love has died or moved into care. You may meet a
          daughter, a son or a grandchild at the door. Go gently.
        </p>
        <ul className="list-disc pl-5">
          <li>Ask before moving furniture or opening cupboards that are closed.</li>
          <li>Keep negotiating kind. A low offer is fine; a comment about the house or the person isn&apos;t.</li>
          <li>Pay before anything leaves the house, and take large items when you said you would.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Booking a time",
    body: (
      <>
        <p>
          Many sales use booked arrival times so the first hours are calm and nobody lines up at dawn. Your time is when
          you arrive; stay as long as you like.
        </p>
        <p>
          Members can book a little earlier and have the first hour. Any members&apos; times still free the day before
          open to everyone.
        </p>
        <p>
          A booking is for up to 2 adults. Children are welcome and don&apos;t need a place. Bringing more adults? Ask
          them to book their own time on the app.
        </p>
        <p>
          If every time is full, join the waitlist. If someone can&apos;t come, we&apos;ll offer you their place,
          whatever time it is, and hold it for 15 minutes.
        </p>
      </>
    ),
  },
  {
    title: "On the day",
    body: (
      <>
        <p>
          Bring your phone. Your ticket shows a four-letter code that the family checks at the door. From 30 minutes
          before your time, tap &ldquo;I&apos;m here&rdquo; on your ticket once you arrive.
        </p>
        <p>
          Running late? Tell us from your ticket and we&apos;ll move you to the next time with room. If you can&apos;t
          make it, cancel: your place goes to someone waiting.
        </p>
        <p>
          When you leave, tap &ldquo;I&apos;ve left&rdquo; on your ticket. It lets the family know there&apos;s room
          inside. After the booked times, anyone can walk in.
        </p>
      </>
    ),
  },
  {
    title: "Keeping your bookings",
    body: (
      <p>
        Families plan their day around who&apos;s coming. If you book and don&apos;t come or tell us, it counts as a
        missed booking. After three in 90 days, booking pauses for 30 days, and you&apos;re still welcome to walk in.
      </p>
    ),
  },
];

export default function BuyingGuidePage() {
  return (
    <PageShell className="flex max-w-xl flex-col gap-6">
      <PageTitle>How estate sales work</PageTitle>
      {SECTIONS.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h2 className="text-xl">{s.title}</h2>
          {s.body}
        </section>
      ))}
      <p>
        <Link href="/sales" className="font-bold text-fig underline">
          Find a sale near you
        </Link>
      </p>
    </PageShell>
  );
}
