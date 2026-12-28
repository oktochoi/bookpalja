import travelCover from "@/assets/landing/travel-cover.webp";
import travelOpen from "@/assets/landing/travel-open.webp";
import { displayFont } from "@/components/display-font";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { AppHeader } from "@/components/app-shell";
import { SiteFooter } from "@/components/site-footer";
import { CoverSample, OpenSample } from "@/features/landing/sample-book";
import { safeNext } from "@/lib/auth/paths";
import { isGuest } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { AuthForm, type AuthKind } from "./auth-form";

export type AuthSearch = Promise<{ next?: string; notice?: string }>;
const NOTICES: Record<string, string> = {
  link: "링크를 확인하지 못했어요. 이미 확인을 마쳤다면 로그인하고, 아니라면 메일을 다시 받아 주세요.",
  reset: "링크를 확인하지 못했어요. 메일을 다시 받아 주세요.",
  bye: "탈퇴했어요. 내 사진과 글을 지웠어요.",
};

async function Form({ kind, search }: { kind: AuthKind; search: AuthSearch }) {
  const { next, notice } = await search;
  if (kind === "login" || kind === "signup") {
    // A guest may still want to sign in with an account they have.
    const { data } = await (await createClient()).auth.getClaims();
    if (data?.claims && !isGuest(data.claims)) redirect(safeNext(next));
  }
  return (
    <>
      {notice && NOTICES[notice] && <p role="alert" className="mb-6 break-keep border-l-2 border-primary pl-4 leading-relaxed">{NOTICES[notice]}{notice === "link" && <Link href="/auth/resend" className="mt-1 flex min-h-11 items-center font-bold text-primary underline underline-offset-4">인증 메일 다시 받기</Link>}</p>}
      <AuthForm kind={kind} next={next === undefined ? undefined : safeNext(next)} />
    </>
  );
}

export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader home="/" />
      <main className="mx-auto grid w-full max-w-[1120px] flex-1 items-start gap-10 px-5 py-10 md:grid-cols-2 md:items-center md:py-16 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-20">
        <figure className="hidden md:block">
          <div aria-hidden className="relative pb-[16%]">
            <OpenSample src={travelOpen} alt="" sizes="(min-width: 1120px) 600px, 50vw" />
            <CoverSample src={travelCover} alt="" sizes="180px" className="absolute bottom-0 right-[6%] w-[28%] rotate-3" />
          </div>
          <figcaption className="mt-6 text-sm text-muted-foreground">예시 책</figcaption>
        </figure>
        <div className="w-full max-w-[400px]">
          <h1 className={`${displayFont.className} mb-8 break-keep text-[28px] leading-snug lg:text-4xl`}>{title}</h1>
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

/** Reads the address (?next=) while the rest of the page is already on screen. */
export const AuthEntry = ({ kind, search }: { kind: AuthKind; search: AuthSearch }) => (
  <Suspense fallback={<div className="h-80" />}><Form kind={kind} search={search} /></Suspense>
);
