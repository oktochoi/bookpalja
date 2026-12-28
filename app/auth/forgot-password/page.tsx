import type { Metadata } from "next";
import { AuthEntry, AuthPage, type AuthSearch } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "비밀번호 찾기" };

export default function ForgotPasswordPage({ searchParams }: { searchParams: AuthSearch }) {
  return (
    <AuthPage title="비밀번호를 잊으셨나요?">
      <AuthEntry kind="forgot" search={searchParams} />
    </AuthPage>
  );
}
