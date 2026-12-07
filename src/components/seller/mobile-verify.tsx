"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendMobileCode, verifyMobileCode, type MobileState } from "@/app/seller/onboarding/actions";

const idle: MobileState = { status: "idle" };

export function MobileVerify({ mobile, verified }: { mobile: string; verified: boolean }) {
  const [sendState, send, sending] = useActionState(sendMobileCode, idle);
  const [verifyState, verify, verifying] = useActionState(verifyMobileCode, idle);

  if (verified || verifyState.status === "verified") {
    return (
      <p role="status" className="flex items-center gap-2 text-primary">
        <CheckCircle2 aria-hidden className="size-5" /> Your mobile number is confirmed.
      </p>
    );
  }

  const error =
    verifyState.status === "error" ? verifyState.message : sendState.status === "error" ? sendState.message : null;

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <p>
        Please confirm <strong>{mobile}</strong> so we can text you about your sale. We&apos;ll send a 6-digit code.
      </p>
      {sendState.status !== "sent" ? (
        <form action={send}>
          <Button type="submit" variant="outline" disabled={sending}>
            {sending ? "Sending…" : "Text me a code"}
          </Button>
        </form>
      ) : (
        <form action={verify} className="flex flex-col gap-2">
          <Label htmlFor="mobile-code">Code from the text message</Label>
          <div className="flex gap-2">
            <Input
              id="mobile-code"
              name="token"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="max-w-40 text-center tracking-[0.3em]"
              aria-invalid={error ? true : undefined}
            />
            <Button type="submit" disabled={verifying}>
              {verifying ? "Checking…" : "Confirm"}
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
