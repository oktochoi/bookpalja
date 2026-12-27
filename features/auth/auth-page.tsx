import { displayFont } from "@/components/display-font";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { type ReactNode, Suspense } from "react";
import { BookCover } from "@/components/book-cover";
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
    <div className="mx-auto flex min-h-dvh max-w-[1120px] flex-col px-5">
      <header className="flex h-16 items-center lg:h-20"><Link href="/" className="inline-flex min-h-11 items-center text-primary"><Logo className="h-7" /></Link></header>
      <main className="grid flex-1 items-start gap-16 pb-16 pt-8 md:grid-cols-2 md:items-center md:pt-0">
        <div aria-hidden className="hidden justify-center md:flex"><BookCover title="우리의 슬기로운 순간들" color="cobalt" className="w-64 -rotate-3" /></div>
        <div className="w-full max-w-[400px]">
          <h1 className={`${displayFont.className} break-keep text-[28px] leading-snug lg:text-4xl`}>{title}</h1>
          <p className="mb-8 mt-3 break-keep leading-relaxed text-muted-foreground">{lead}</p>
          {children}
        </div>
      </main>
    </div>
  );
}

/** Reads the address (?next=) while the rest of the page is already on screen. */
export const AuthEntry = ({ kind, search }: { kind: "login" | "signup"; search: AuthSearch }) => (
  <Suspense fallback={<div className="h-80" />}><Form kind={kind} search={search} /></Suspense>
);
