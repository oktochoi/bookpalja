import type { Metadata } from "next";
import { AuthForm } from "@/features/auth/auth-form";
import { AuthPage } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "새 비밀번호" };

export default function UpdatePasswordPage() {
  return (
    <AuthPage title="새 비밀번호를 정해 주세요." lead="바꾼 뒤에는 바로 책장으로 이동해요.">
      <AuthForm kind="update" />
    </AuthPage>
  );
}
