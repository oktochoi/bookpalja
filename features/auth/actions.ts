"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { HOME_AFTER_LOGIN, safeNext } from "@/lib/auth/paths";
import { isGuest } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";

export type AuthState = {
  error?: string;
  fields?: Partial<Record<"name" | "email" | "password", string>>;
  /** Typed values to put back after an error; never the password. */
  values?: { name?: string; email?: string };
  sentTo?: string;
};

const email = z.string().trim().pipe(z.email("이메일 주소를 확인해 주세요."));
const newPassword = z.string().min(8, "비밀번호는 8자 이상으로 정해 주세요.").max(72, "비밀번호가 너무 길어요.");
const loginSchema = z.object({ email, password: z.string().min(1, "비밀번호를 입력해 주세요.") });
const signupSchema = z.object({
  name: z.string().trim().min(1, "친구들이 알아볼 이름을 적어 주세요.").max(20, "이름은 20자까지 쓸 수 있어요."),
  email,
  password: newPassword,
});

const ERRORS: Record<string, string> = {
  invalid_credentials: "이메일이나 비밀번호가 맞지 않아요.",
  email_not_confirmed: "아직 이메일 확인 전이에요. 메일함의 확인 링크를 눌러 주세요.",
  weak_password: "더 추측하기 어려운 비밀번호로 정해 주세요.",
  same_password: "지금과 다른 비밀번호로 정해 주세요.",
  email_exists: "이 이메일은 쓸 수 없어요. 이미 계정이 있다면 로그인해 주세요.",
  over_email_send_rate_limit: "메일을 너무 자주 요청했어요. 잠시 후 다시 시도해 주세요.",
  over_request_rate_limit: "요청이 많아요. 잠시 후 다시 시도해 주세요.",
};
const explain = (code?: string) => ERRORS[code ?? ""] ?? "처리하지 못했어요. 잠시 후 다시 시도해 주세요.";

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
  if (error) return { error: explain(error.code), values: typed(form) };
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
    options: { data: { display_name: input.data.name }, emailRedirectTo: await confirmUrl(next) },
  });
  // Say the same thing for a known address, so nobody can test who has an account.
  if (error && error.code !== "user_already_exists") return { error: explain(error.code), values: typed(form) };
  if (data.session) redirect(next);
  return { sentTo: input.data.email };
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const input = z.object({ email }).safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(form, input.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(input.data.email, {
    redirectTo: await confirmUrl("/auth/update-password"),
  });
  if (error) return { error: explain(error.code), values: typed(form) };
  return { sentTo: input.data.email };
}

/** Turns a guest into an account: the same person, so everything they wrote stays theirs. */
export async function keepGuest(_: AuthState, form: FormData): Promise<AuthState> {
  const input = z.object({ email }).safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(form, input.error);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims || !isGuest(data.claims)) redirect(HOME_AFTER_LOGIN);
  const { error } = await supabase.auth.updateUser({ email: input.data.email }, { emailRedirectTo: await confirmUrl("/auth/update-password") });
  if (error) return { error: explain(error.code), values: typed(form) };
  return { sentTo: input.data.email };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  const input = z.object({ password: newPassword }).safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(form, input.error);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "링크가 만료됐어요. 비밀번호 찾기를 다시 해 주세요." };
  const { error } = await supabase.auth.updateUser(input.data);
  if (error) return { error: explain(error.code) };
  redirect(HOME_AFTER_LOGIN);
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
