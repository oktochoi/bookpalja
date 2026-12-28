import type { Metadata } from "next";
import { AuthEntry, AuthPage, type AuthSearch } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "인증 메일 다시 받기" };

export default function ResendPage({ searchParams }: { searchParams: AuthSearch }) {
  return (
    <AuthPage title="인증 메일을 다시 보낼게요.">
      <AuthEntry kind="resend" search={searchParams} />
    </AuthPage>
  );
}
