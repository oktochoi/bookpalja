import { displayFont } from "@/components/display-font";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { FormLoading } from "@/components/loading";
import { Button } from "@/components/ui/button";
import { DeleteAccount, RenameForm } from "@/features/auth/account-forms";
import { AuthForm } from "@/features/auth/auth-form";
import { LeaveGuest } from "@/features/auth/leave-guest";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "내 계정" };

async function Account() {
  const { supabase, userId, isGuest } = await requireUser("/account");
  const [{ data: profile }, { data: session }] = await Promise.all([supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(), supabase.auth.getClaims()]);
  const name = profile?.display_name ?? "";
  if (!isGuest) {
    return (
      <div className="mx-auto max-w-[400px] space-y-10">
        <h1 className={`${displayFont.className} text-[28px] leading-snug`}>내 계정</h1>
        <RenameForm key={name} name={name} />
        <section aria-labelledby="sign-in" className="border-t pt-6">
          <h2 id="sign-in" className="text-sm font-bold">이메일</h2>
          <p className="mt-2 [overflow-wrap:anywhere]">{session?.claims.email}</p>
          <Button asChild variant="outline" size="lg" className="mt-5"><Link href="/auth/update-password?next=/account">비밀번호 바꾸기</Link></Button>
        </section>
        <section className="border-t pt-6"><DeleteAccount guest={false} /></section>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-[400px]">
      <h1 className={`${displayFont.className} break-keep text-[28px] leading-snug`}>계정을 만들어 둘까요?</h1>
      <p className="mb-8 mt-3 break-keep leading-relaxed text-muted-foreground">참여한 앨범과 남긴 기록이 그대로 이어져요. 다른 기기에서도 볼 수 있고, 내 앨범도 만들 수 있어요.</p>
      <AuthForm kind="keep" />
      <div className="mt-12 border-t pt-6">
        <p className="mb-3 break-keep text-sm text-muted-foreground">함께 쓰는 컴퓨터라면 나가 주세요. 이미 있는 계정으로 로그인하면 지금 남긴 기록은 옮겨지지 않아요.</p>
        <LeaveGuest />
        <div className="mt-6"><DeleteAccount guest /></div>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return <AppShell path="/account"><Suspense fallback={<FormLoading />}><Account /></Suspense></AppShell>;
}
