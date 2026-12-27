import { displayFont } from "@/components/display-font";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ToLibrary } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { AuthForm } from "@/features/auth/auth-form";
import { LeaveGuest } from "@/features/auth/leave-guest";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "계정 만들기" };

async function Account() {
  const { isGuest } = await requireUser("/account");
  if (!isGuest) return <Notice title="이미 계정이 있어요." action={<ToLibrary />}>어느 기기에서든 로그인하면 이어서 볼 수 있어요.</Notice>;
  return (
    <div className="mx-auto max-w-[400px]">
      <h1 className={`${displayFont.className} break-keep text-[28px] leading-snug`}>계정을 만들어 둘까요?</h1>
      <p className="mb-8 mt-3 break-keep leading-relaxed text-muted-foreground">참여한 앨범과 남긴 기록이 그대로 이어져요. 다른 기기에서도 볼 수 있고, 내 앨범도 만들 수 있어요.</p>
      <AuthForm kind="keep" />
      <div className="mt-12 border-t pt-6">
        <p className="mb-3 break-keep text-sm text-muted-foreground">함께 쓰는 컴퓨터라면 나가 주세요. 이미 있는 계정으로 로그인하면 지금 남긴 기록은 옮겨지지 않아요.</p>
        <LeaveGuest />
      </div>
    </div>
  );
}

export default function AccountPage() {
  return <AppShell path="/account"><Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">불러오는 중이에요…</p>}><Account /></Suspense></AppShell>;
}
