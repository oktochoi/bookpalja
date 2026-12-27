import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { nextFromEmail } from "@/lib/auth/paths";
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
  redirect(result && !result.error ? nextFromEmail(searchParams.get("next")) : "/login?notice=link");
}
