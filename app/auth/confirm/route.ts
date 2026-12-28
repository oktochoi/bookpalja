import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { nextFromEmail } from "@/lib/auth/paths";
import { inviteIn } from "@/lib/friends";
import { createClient } from "@/lib/supabase/server";

/** Where links in emails land: `token_hash` from supabase/templates, `code` from the default emails. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const supabase = await createClient();

  const result = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
      : null;
  if (!result || result.error) redirect(type === "recovery" ? "/auth/forgot-password?notice=reset" : "/login?notice=link");
  const next = nextFromEmail(searchParams.get("next"));
  // Only for the invitation they signed up through; no other link may ask in their name.
  const invite = inviteIn(next);
  if (invite && result.data.user?.user_metadata.joining === invite) {
    const { error } = await supabase.rpc("join_album", { token: invite });
    if (error) console.error("join after sign-up", error.code, error.message); // the page offers it again
  }
  // Only somebody without an account confirms an address this way. The emails set up in
  // Supabase may still name the page for changing a password.
  redirect(type === "email_change" ? "/auth/set-password" : next);
}
