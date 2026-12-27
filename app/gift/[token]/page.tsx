import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { OpenGift } from "@/features/sharing/open-gift";
import { isGiftToken } from "@/lib/sharing";
import { createClient } from "@/lib/supabase/server";

// The address is the secret, so it must not travel in referrers or search results.
export const metadata: Metadata = { title: "책 선물", referrer: "no-referrer", robots: { index: false } };
type Params = Promise<{ token: string }>;

const Wrapped = () => (
  <div aria-hidden className="relative mx-auto mb-10 w-40 rounded-l-[2px] rounded-r-[4px] bg-primary shadow-[0_16px_32px_-14px_rgb(34_36_31/0.45)] [aspect-ratio:148/210]">
    <span className="absolute inset-y-0 left-1/2 w-4 -translate-x-1/2 bg-[#f4c86b]" />
    <span className="absolute inset-x-0 top-[38%] h-4 bg-[#f4c86b]" />
  </div>
);

async function Gift({ params }: { params: Params }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data: gift, error } = isGiftToken(token) ? await supabase.rpc("gift_info", { token }) : { data: null, error: null };
  if (error) console.error("gift", error.code, error.message);
  if (!gift) {
    return (
      <>
        <h1 className="break-keep text-2xl font-bold leading-snug">{error ? "선물을 불러오지 못했어요." : "이 책을 열 수 없어요."}</h1>
        <p className="mt-3 break-keep leading-relaxed text-muted-foreground">{error ? "잠시 후 링크를 다시 열어 주세요." : "보낸 사람에게 확인해 주세요. 이미 받은 책이라면 내 책장에 있어요."}</p>
        {!error && <Button asChild variant="outline" size="lg" className="mt-7"><Link href="/library">내 책장으로</Link></Button>}
      </>
    );
  }
  const { data: session } = await supabase.auth.getClaims();
  const next = new URLSearchParams({ next: `/gift/${token}` });
  return (
    <>
      <Wrapped />
      <p className="break-keep text-muted-foreground">당신에게, 우리의 이야기를.</p>
      <h1 className="mt-2 break-keep text-2xl font-bold leading-snug [overflow-wrap:anywhere]">{gift.from_name}님이 ‘{gift.title}’ 책을 선물했어요.</h1>
      {gift.message && <p className="mt-6 whitespace-pre-line break-keep rounded-2xl bg-card p-5 text-left leading-relaxed [overflow-wrap:anywhere]">{gift.message}</p>}
      <div className="mt-8 space-y-3">
        {gift.opened ? <Button asChild size="lg" className="w-full"><Link href={`/read/${gift.opened}`}>책 열어보기</Link></Button> : <OpenGift token={token} />}
        {!session?.claims && (
          <>
            <p className="break-keep text-sm text-muted-foreground">가입하지 않아도 열 수 있어요. 계정으로 열면 다른 기기의 책장에서도 볼 수 있어요.</p>
            <p className="flex flex-wrap justify-center gap-x-6 text-sm">
              <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={`/login?${next}`}>로그인하고 열기</Link>
              <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={`/signup?${next}`}>가입하고 열기</Link>
            </p>
          </>
        )}
      </div>
    </>
  );
}

export default function GiftPage({ params }: { params: Params }) {
  return (
    <div className="mx-auto min-h-dvh max-w-[1120px] px-5">
      <header className="flex h-16 items-center lg:h-20"><Link href="/" className="inline-flex min-h-11 items-center text-primary"><Logo className="h-7" /></Link></header>
      <main className="mx-auto max-w-sm pb-20 pt-8 text-center">
        <Suspense fallback={<p role="status" className="py-24 text-muted-foreground">선물을 가져오는 중이에요…</p>}><Gift params={params} /></Suspense>
      </main>
    </div>
  );
}
