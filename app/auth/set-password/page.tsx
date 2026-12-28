import type { Metadata } from "next";
import { AuthEntry, AuthPage, type AuthSearch } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "계정 만들기" };

/** The last step for somebody who joined with just a name and confirmed their email. */
export default function SetPasswordPage({ searchParams }: { searchParams: AuthSearch }) {
  return (
    <AuthPage title="비밀번호를 정해 주세요.">
      <AuthEntry kind="first" search={searchParams} />
    </AuthPage>
  );
}
