import { displayFont } from "@/components/display-font";
import { type ReactNode, Suspense } from "react";
import { AppHeader } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { SiteFooter } from "@/components/site-footer";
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
      <main className="mx-auto grid w-full max-w-[1120px] flex-1 items-start gap-16 px-5 py-10 md:grid-cols-2 md:items-center md:py-16">
        <div aria-hidden className="hidden justify-center md:flex"><BookCover title="우리의 슬기로운 순간들" color="cobalt" className="w-64 -rotate-3" /></div>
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
