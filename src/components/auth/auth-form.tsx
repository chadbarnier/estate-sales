"use client";

import { useActionState, useState } from "react";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { requestMagicLink, signInWithGoogle, verifyEmailCode, type AuthFormState } from "@/app/auth/actions";

interface AuthFormProps {
  next: string;
  submitLabel: string;
  googleEnabled: boolean;
}

const idle: AuthFormState = { status: "idle" };

export function AuthForm({ next, submitLabel, googleEnabled }: AuthFormProps) {
  const [linkState, sendLink, sending] = useActionState(requestMagicLink, idle);
  const [codeState, checkCode, checking] = useActionState(verifyEmailCode, idle);
  const [changingEmail, setChangingEmail] = useState(false);

  const sentTo = !changingEmail && linkState.status === "sent" ? linkState.email : null;

  if (sentTo) {
    return (
      <div className="flex flex-col gap-5">
        <div role="status" className="flex gap-3 rounded-lg bg-accent p-4 text-accent-foreground">
          <MailCheck aria-hidden className="mt-0.5 size-6 shrink-0" />
          <p>
            We&apos;ve emailed a sign-in link to <strong className="break-all">{sentTo}</strong>. Tap the link in that
            email, or type the 6-digit code from it below.
          </p>
        </div>

        <form action={checkCode} className="flex flex-col gap-3" noValidate>
          <input type="hidden" name="email" value={sentTo} />
          <input type="hidden" name="next" value={next} />
          <Label htmlFor="token">6-digit code</Label>
          <Input
            id="token"
            name="token"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            required
            aria-invalid={codeState.status === "error" || undefined}
            aria-describedby={codeState.status === "error" ? "token-error" : undefined}
            className="text-center text-xl tracking-[0.4em]"
          />
          {codeState.status === "error" && (
            <p id="token-error" role="alert" className="text-destructive">
              {codeState.message}
            </p>
          )}
          <Button type="submit" disabled={checking}>
            {checking ? "Checking…" : "Continue"}
          </Button>
        </form>

        <Button type="button" variant="link" onClick={() => setChangingEmail(true)}>
          Use a different email
        </Button>
      </div>
    );
  }

  const defaultEmail = linkState.status === "error" ? linkState.email : undefined;

  return (
    <div className="flex flex-col gap-5">
      <form
        action={(fd) => {
          setChangingEmail(false);
          return sendLink(fd);
        }}
        className="flex flex-col gap-3"
        noValidate
      >
        <input type="hidden" name="next" value={next} />
        <Label htmlFor="email">Email address</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={defaultEmail}
          aria-invalid={linkState.status === "error" || undefined}
          aria-describedby={linkState.status === "error" ? "email-error" : "email-help"}
        />
        {linkState.status === "error" ? (
          <p id="email-error" role="alert" className="text-destructive">
            {linkState.message}
          </p>
        ) : (
          <p id="email-help" className="text-muted-foreground">
            We&apos;ll email you a link. No password needed.
          </p>
        )}
        <Button type="submit" disabled={sending}>
          {sending ? "Sending…" : submitLabel}
        </Button>
      </form>

      {googleEnabled && (
        <>
          <div className="flex items-center gap-3 text-muted-foreground">
            <Separator className="flex-1" />
            <span>or</span>
            <Separator className="flex-1" />
          </div>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <Button type="submit" variant="outline" className="w-full">
              <GoogleMark />
              Continue with Google
            </Button>
          </form>
        </>
      )}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5">
      <path
        fill="#4285F4"
        d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.3-4.8 3.3-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.9A11 11 0 0 0 12 23z"
      />
      <path fill="#FBBC05" d="M5.8 14c-.2-.7-.4-1.3-.4-2s.1-1.4.4-2V7.1H2.1a11 11 0 0 0 0 9.8L5.8 14z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.6l3.2-3.2A11 11 0 0 0 2.1 7.1L5.8 10c.9-2.7 3.3-4.6 6.2-4.6z" />
    </svg>
  );
}
