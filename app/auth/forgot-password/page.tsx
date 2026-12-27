import type { Metadata } from "next";
import { AuthForm } from "@/features/auth/auth-form";
import { AuthPage } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "비밀번호 찾기" };

export default function ForgotPasswordPage() {
  return (
    <AuthPage title="비밀번호를 잊으셨나요?">
      <AuthForm kind="forgot" />
    </AuthPage>
  );
}
