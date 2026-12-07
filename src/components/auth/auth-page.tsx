import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageShell } from "@/components/layout/page-shell";
import { publicEnv } from "@/lib/env";
import { postAuthPath } from "@/lib/safe-redirect";

interface AuthPageProps {
  mode: "login" | "signup";
  nextParam?: string | string[];
}

export function AuthPage({ mode, nextParam }: AuthPageProps) {
  const env = publicEnv();
  const next = postAuthPath(typeof nextParam === "string" ? nextParam : undefined, env.NEXT_PUBLIC_SITE_URL);
  const other = mode === "login" ? "/signup" : "/login";
  const otherHref = next === "/me" ? other : `${other}?next=${encodeURIComponent(next)}`;

  return (
    <PageShell className="max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>{mode === "login" ? "Sign in" : "Create your free account"}</CardTitle>
          <CardDescription>
            {mode === "login"
              ? "Welcome back. Enter your email and we'll send you a sign-in link."
              : "Save sales, book entry times and see full listings. It's free."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <AuthForm
            next={next}
            submitLabel={mode === "login" ? "Email me a sign-in link" : "Create account"}
            googleEnabled={env.NEXT_PUBLIC_AUTH_GOOGLE}
          />
          <p className="text-muted-foreground">
            {mode === "login" ? "New here? " : "Already have an account? "}
            <Link href={otherHref} className="font-medium text-primary underline underline-offset-4">
              {mode === "login" ? "Create a free account" : "Sign in"}
            </Link>
          </p>
        </CardContent>
      </Card>
    </PageShell>
  );
}
