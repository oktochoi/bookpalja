import type { Metadata } from "next";
import { AuthEntry, AuthPage, type AuthSearch } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "가입하기" };

export default function SignupPage({ searchParams }: { searchParams: AuthSearch }) {
  return (
    <AuthPage title="우리의 추억을 시작해요." lead="앨범을 만들고 다른 기기에서도 이어 보세요.">
      <AuthEntry kind="signup" search={searchParams} />
    </AuthPage>
  );
}
