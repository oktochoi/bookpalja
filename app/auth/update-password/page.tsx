import type { Metadata } from "next";
import { AuthEntry, AuthPage, type AuthSearch } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "새 비밀번호" };

export default function UpdatePasswordPage({ searchParams }: { searchParams: AuthSearch }) {
  return (
    <AuthPage title="새 비밀번호를 정해 주세요.">
      <AuthEntry kind="update" search={searchParams} />
    </AuthPage>
  );
}
