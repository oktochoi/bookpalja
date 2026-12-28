"use server";

import type { AuthError } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authLog, explainAuth } from "@/lib/auth/errors";
import { inviteIn } from "@/lib/friends";
import { HOME_AFTER_LOGIN, safeNext } from "@/lib/auth/paths";
import { isGuest } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";

export type AuthState = {
  error?: string;
  fields?: Partial<Record<"name" | "email" | "password", string>>;
  /** Typed values to put back after an error; never the password. */
  values?: { name?: string; email?: string };
  sentTo?: string;
  /** The account is there, but its email was never confirmed. */
  unconfirmed?: boolean;
};

const email = z.string().trim().pipe(z.email("이메일 주소를 확인해 주세요."));
const newPassword = z.string().min(8, "비밀번호는 8자 이상으로 정해 주세요.").max(72, "비밀번호가 너무 길어요.");
const loginSchema = z.object({ email, password: z.string().min(1, "비밀번호를 입력해 주세요.") });
const signupSchema = z.object({
  name: z.string().trim().min(1, "다른 사람이 알아볼 이름을 적어 주세요.").max(20, "이름은 20자까지 쓸 수 있어요."),
  email,
  password: newPassword,
});

/** Not everyday mistakes such as a wrong password, which only the person can put right. */
const EVERYDAY = ["invalid_credentials", "email_not_confirmed", "weak_password", "same_password", "email_exists"];
function explain(action: string, error: AuthError) {
  if (!EVERYDAY.includes(error.code ?? "")) console.error(authLog(action, error));
  return explainAuth(error);
}

function invalid(form: FormData, error: z.ZodError): AuthState {
  const { fieldErrors } = z.flattenError(error) as { fieldErrors: Record<string, string[] | undefined> };
  return {
    fields: Object.fromEntries(Object.entries(fieldErrors).map(([key, list]) => [key, list?.[0]])),
    values: typed(form),
  };
}
const typed = (form: FormData) => ({
  name: String(form.get("name") ?? ""),
  email: String(form.get("email") ?? ""),
});

/** Supabase only follows this when it is on the project's allow list. */
async function confirmUrl(next: string) {
  const origin = (await headers()).get("origin");
  return origin ? `${origin}/auth/confirm?next=${encodeURIComponent(next)}` : undefined;
}

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
  const input = loginSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(form, input.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) return { error: explain("login", error), values: typed(form), unconfirmed: error.code === "email_not_confirmed" };
  redirect(safeNext(form.get("next")));
}

export async function signup(_: AuthState, form: FormData): Promise<AuthState> {
  const input = signupSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(form, input.error);
  const next = safeNext(form.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.data.email,
    password: input.data.password,
    // Remembered, so that confirming the email also asks to join; see app/auth/confirm.
    options: { data: { display_name: input.data.name, joining: inviteIn(next) ?? undefined }, emailRedirectTo: await confirmUrl(next) },
  });
  // Say the same thing for a known address, so nobody can test who has an account.
  if (error && error.code !== "user_already_exists") return { error: explain("signup", error), values: typed(form) };
  if (data.session) redirect(next);
  return { sentTo: input.data.email };
}

/** Sends the email of a sign-up again. Says the same for every address, as signing up does. */
export async function resendConfirmation(_: AuthState, form: FormData): Promise<AuthState> {
  const input = z.object({ email }).safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(form, input.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email: input.data.email, options: { emailRedirectTo: await confirmUrl(safeNext(form.get("next"))) } });
  if (error) return { error: explain("resendConfirmation", error), values: typed(form) };
  return { sentTo: input.data.email };
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const input = z.object({ email }).safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(form, input.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(input.data.email, {
    redirectTo: await confirmUrl(`/auth/update-password?next=${encodeURIComponent(safeNext(form.get("next")))}`),
  });
  if (error) return { error: explain("requestPasswordReset", error), values: typed(form) };
  return { sentTo: input.data.email };
}

/** Turns a guest into an account: the same person, so everything they wrote stays theirs. */
export async function keepGuest(_: AuthState, form: FormData): Promise<AuthState> {
  const input = z.object({ email }).safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(form, input.error);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims || !isGuest(data.claims)) redirect(HOME_AFTER_LOGIN);
  const { error } = await supabase.auth.updateUser({ email: input.data.email }, { emailRedirectTo: await confirmUrl("/auth/set-password") });
  if (error) return { error: explain("keepGuest", error), values: typed(form) };
  return { sentTo: input.data.email };
}

export const setFirstPassword = async (_: AuthState, form: FormData) => choosePassword(form, "/library?welcome=1", "링크가 만료됐어요. 처음 참여한 브라우저에서 확인 메일을 다시 받아 주세요.");
export const updatePassword = async (_: AuthState, form: FormData) => choosePassword(form, safeNext(form.get("next")), "링크가 만료됐어요. 비밀번호 찾기를 다시 해 주세요.");

async function choosePassword(form: FormData, then: string, expired: string): Promise<AuthState> {
  const input = z.object({ password: newPassword }).safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(form, input.error);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: expired };
  const { error } = await supabase.auth.updateUser(input.data);
  if (error) return { error: explain("updatePassword", error) };
  redirect(then);
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
