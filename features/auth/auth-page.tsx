import travelCover from "@/assets/landing/travel-cover.webp";
import travelOpen from "@/assets/landing/travel-open.webp";
import { displayFont } from "@/components/display-font";
import { type ReactNode, Suspense } from "react";
import { AppHeader } from "@/components/app-shell";
import { SiteFooter } from "@/components/site-footer";
import { CoverSample, OpenSample } from "@/features/landing/sample-book";
import { safeNext } from "@/lib/auth/paths";
import { AuthForm } from "./auth-form";

export type AuthSearch = Promise<{ next?: string; notice?: string }>;
const NOTICES: Record<string, string> = {
  link: "링크를 확인하지 못했어요. 이미 확인을 마쳤다면 로그인하고, 아니라면 메일을 다시 받아 주세요.",
};

async function Form({ kind, search }: { kind: "login" | "signup"; search: AuthSearch }) {
  const { next, notice } = await search;
  return (
    <>
      {notice && NOTICES[notice] && <p role="alert" className="mb-6 break-keep border-l-2 border-primary pl-4 leading-relaxed">{NOTICES[notice]}</p>}
      <AuthForm kind={kind} next={next === undefined ? undefined : safeNext(next)} />
    </>
  );
}

export function AuthPage({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader home="/" />
      <main className="mx-auto grid w-full max-w-[1120px] flex-1 items-start gap-10 px-5 py-10 md:grid-cols-2 md:items-center md:py-16 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-20">
        <figure className="hidden md:block">
          <div aria-hidden className="relative pb-[16%]">
            <OpenSample src={travelOpen} alt="" sizes="(min-width: 1120px) 600px, 50vw" />
            <CoverSample src={travelCover} alt="" sizes="180px" className="absolute bottom-0 right-[6%] w-[28%] rotate-3" />
          </div>
          <figcaption className="mt-6 text-sm text-muted-foreground">모아로 만든 예시 책이에요.</figcaption>
        </figure>
        <div className="w-full max-w-[400px]">
          <h1 className={`${displayFont.className} break-keep text-[28px] leading-snug lg:text-4xl`}>{title}</h1>
          <p className="mb-8 mt-3 break-keep leading-relaxed text-muted-foreground">{lead}</p>
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

/** Reads the address (?next=) while the rest of the page is already on screen. */
export const AuthEntry = ({ kind, search }: { kind: "login" | "signup"; search: AuthSearch }) => (
  <Suspense fallback={<div className="h-80" />}><Form kind={kind} search={search} /></Suspense>
);
