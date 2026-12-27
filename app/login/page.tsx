import type { Metadata } from "next";
import { AuthEntry, AuthPage, type AuthSearch } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "로그인" };

export default function LoginPage({ searchParams }: { searchParams: AuthSearch }) {
  return (
    <AuthPage title="다시 만나 반가워요." lead="모아 둔 추억을 이어서 볼까요?">
      <AuthEntry kind="login" search={searchParams} />
    </AuthPage>
  );
}
