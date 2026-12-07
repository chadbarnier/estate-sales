/**
 * Seller-facing copy that changes with seller_mode.
 * Tone rules (spec): plain and kind; in bereavement mode never "Hurry", "Don't miss out",
 * countdowns or exclamation marks; say "your family's things", not "inventory".
 */
export type SellerMode = "bereavement" | "care_move" | "standard";

const COPY = {
  dashboardTitle: {
    bereavement: "Your sale",
    care_move: "Your sale",
    standard: "Your sales",
  },
  dashboardIntro: {
    bereavement:
      "We're sorry for your loss. Take this at whatever pace suits you. Everything saves as you go, and a real person is here if you'd like help.",
    care_move: "We'll help you plan a sale that finishes well before the move. Everything saves as you go.",
    standard: "Set up your sale in a few steps. Everything saves as you go.",
  },
  startSale: {
    bereavement: "Start setting up the sale",
    care_move: "Start setting up the sale",
    standard: "Start a new sale",
  },
  startAnotherSale: {
    bereavement: "Set up another sale",
    care_move: "Set up another sale",
    standard: "Start another sale",
  },
  submitted: {
    bereavement:
      "Thank you. We'll look over your listing, usually within a day, and email you when it's ready. There's nothing else you need to do for now.",
    care_move: "Thanks. We'll review your listing, usually within a day, and email you when it's approved.",
    standard: "Thanks. We'll review your listing, usually within a day, and email you when it's approved.",
  },
  photosIntro: {
    bereavement:
      "Photos of the rooms help people see what's there. Five is enough to start. Please leave out mail, documents, family photos and people's faces.",
    care_move:
      "Add at least five photos of the rooms. Please leave out mail, documents, family photos and people's faces.",
    standard:
      "Add at least five photos of the rooms. Please leave out mail, documents, family photos and people's faces.",
  },
} satisfies Record<string, Record<SellerMode, string>>;

export type CopyKey = keyof typeof COPY;

export function sellerCopy(key: CopyKey, mode: SellerMode | null | undefined): string {
  return COPY[key][mode ?? "standard"];
}

/** Every bereavement string, for the tone test. */
export function allBereavementCopy(): string[] {
  return Object.values(COPY).map((v) => v.bereavement);
}

export const URGENCY_PATTERNS = [
  /!/,
  /hurry/i,
  /don'?t miss/i,
  /last chance/i,
  /only \d+ (days?|hours?) left/i,
  /act now/i,
];
