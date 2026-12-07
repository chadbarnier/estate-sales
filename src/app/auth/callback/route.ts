import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { postAuthPath } from "@/lib/safe-redirect";

/** OAuth (Google) and same-browser PKCE links land here with ?code=. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const site = publicEnv().NEXT_PUBLIC_SITE_URL;
  const next = postAuthPath(searchParams.get("next"), site);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, site));
  }

  return NextResponse.redirect(new URL("/auth/error?reason=link", site));
}
