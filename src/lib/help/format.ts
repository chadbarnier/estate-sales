/** "Ask for help" (decision 132): shared by the person's help page and the admin queue. */
export const HELP_TOPICS = ["general", "door", "opening", "booking", "setup", "listing"] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

export const HELP_TOPIC_LABEL: Record<HelpTopic, string> = {
  general: "General",
  door: "At the door",
  opening: "Opening late",
  booking: "A booking",
  setup: "Setting up a sale",
  listing: "A listing",
};

export function helpTopic(v: unknown): HelpTopic {
  return HELP_TOPICS.includes(v as HelpTopic) ? (v as HelpTopic) : "general";
}

export const HELP_MAX = 1000;

export interface HelpMessage {
  id: string;
  from_admin: boolean;
  body: string;
  created_at: string;
}

export interface HelpThread {
  id: string;
  user_id: string;
  sale_id: string | null;
  sale_title: string | null;
  topic: HelpTopic;
  status: "open" | "answered" | "closed";
  started_by_admin: boolean;
  created_at: string;
  last_message_at: string;
  messages: HelpMessage[];
}

export const HELP_STATUS_LABEL: Record<HelpThread["status"], string> = {
  open: "Waiting for our reply",
  answered: "We've replied",
  closed: "Sorted",
};
