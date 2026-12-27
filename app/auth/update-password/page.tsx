import type { Metadata } from "next";
import { AuthForm } from "@/features/auth/auth-form";
import { AuthPage } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "새 비밀번호" };

export default function UpdatePasswordPage() {
  return (
    <AuthPage title="새 비밀번호를 정해 주세요.">
      <AuthForm kind="update" />
    </AuthPage>
  );
}
