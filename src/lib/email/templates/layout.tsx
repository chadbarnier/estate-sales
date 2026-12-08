import { Body, Container, Head, Html, Preview, Section, Text } from "@react-email/components";

export function EmailLayout({
  preview,
  appName,
  children,
  footer,
}: {
  preview: string;
  appName: string;
  children: React.ReactNode;
  /** Why the person is getting this email. Defaults to the seller wording. */
  footer?: string;
}) {
  return (
    <Html lang="en-AU">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: "#fbfaf7", fontFamily: "Arial, Helvetica, sans-serif", color: "#1c1917" }}>
        <Container style={{ maxWidth: 520, padding: "24px 16px" }}>
          <Text style={{ fontSize: 18, fontWeight: 600, margin: "0 0 16px" }}>{appName}</Text>
          <Section>{children}</Section>
          <Text style={{ fontSize: 13, color: "#57534e", marginTop: 32 }}>
            {footer ?? `You're getting this email because you listed a sale with ${appName}.`} Just reply if you need
            help: a real person reads every message.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export const p = { fontSize: 16, lineHeight: "24px", margin: "0 0 16px" } as const;
export const button = {
  backgroundColor: "#2f5d4c",
  color: "#ffffff",
  padding: "12px 20px",
  borderRadius: 8,
  fontSize: 16,
  textDecoration: "none",
  display: "inline-block",
} as const;
