import { adults } from "@/lib/entry/format";

/** The entry ticket in the brand style: fig, a perforation with notches, and the code in price-gun type. */
export function Ticket({ party, time, line, code }: { party: number; time: string; line: string; code: string }) {
  return (
    <div className="overflow-hidden rounded-[18px] bg-fig text-paper" data-testid="ticket">
      <div className="relative flex flex-col border-b-2 border-dashed border-white/25 p-4">
        <span className="text-xs font-extrabold tracking-[0.14em] text-[#ffb3cf] uppercase">
          Admit {adults(party)} · Children welcome
        </span>
        <span className="mt-2 mb-1.5 font-display text-4xl leading-none font-extrabold tracking-[-0.04em]">{time}</span>
        <span>{line}</span>
        <span aria-hidden className="absolute bottom-0 -left-2.5 size-5 translate-y-1/2 rounded-full bg-background" />
        <span aria-hidden className="absolute -right-2.5 bottom-0 size-5 translate-y-1/2 rounded-full bg-background" />
      </div>
      <div className="flex flex-col gap-1.5 p-4">
        <span className="text-sm text-[#ffd0e0]">Show this at the door</span>
        <span className="code-gun text-[2.75rem] leading-none" data-testid="booking-code">
          {code}
        </span>
      </div>
    </div>
  );
}
