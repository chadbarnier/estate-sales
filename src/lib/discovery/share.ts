// Share links. Every link carries ?ref=<channel> so share-driven visits can be counted later (M7).

export const SHARE_CHANNELS = ["facebook", "whatsapp", "messenger", "sms", "email", "copy", "native"] as const;
export type ShareChannel = (typeof SHARE_CHANNELS)[number];

export function withRef(url: string, channel: ShareChannel): string {
  const u = new URL(url);
  u.searchParams.set("ref", channel);
  return u.toString();
}

export function shareLinks(url: string, text: string): { channel: ShareChannel; label: string; href: string }[] {
  const enc = encodeURIComponent;
  return [
    {
      channel: "facebook",
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${enc(withRef(url, "facebook"))}`,
    },
    {
      channel: "whatsapp",
      label: "WhatsApp",
      href: `https://wa.me/?text=${enc(`${text} ${withRef(url, "whatsapp")}`)}`,
    },
    { channel: "messenger", label: "Messenger", href: `fb-messenger://share/?link=${enc(withRef(url, "messenger"))}` },
    { channel: "sms", label: "Text message", href: `sms:?&body=${enc(`${text} ${withRef(url, "sms")}`)}` },
    {
      channel: "email",
      label: "Email",
      href: `mailto:?subject=${enc(text)}&body=${enc(`I thought you might like this sale:\n${withRef(url, "email")}`)}`,
    },
  ];
}
