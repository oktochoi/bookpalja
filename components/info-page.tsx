import Link from "next/link";
import type { ReactNode } from "react";
import { AppHeader } from "./app-shell";
import { displayFont } from "./display-font";
import { SiteFooter } from "./site-footer";

/** A page to read, open to everyone. */
export function InfoPage({ title, draft, children }: { title: string; draft?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader home="/"><Link href="/library" className="inline-flex min-h-11 items-center font-bold">내 책장</Link></AppHeader>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-5 pb-20 pt-8 lg:pb-28 lg:pt-14">
        {draft && <p role="note" className="mb-8 max-w-[720px] break-keep border-l-2 border-destructive pl-4 text-sm leading-relaxed">개발용 초안이에요. 정해지지 않은 값은 [ ]로 표시했고, 공개 사이트에서는 이 페이지가 열리지 않아요. 값은 lib/site.ts에 적어요.</p>}
        <h1 className={`${displayFont.className} break-keep text-[32px] leading-snug lg:text-[44px]`}>{title}</h1>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

/** One heading and what belongs to it. */
export const InfoSection = ({ title, id, children }: { title: string; id?: string; children: ReactNode }) => (
  <section id={id} className="mt-12 max-w-[720px] scroll-mt-8 lg:mt-14">
    <h2 className="break-keep text-xl font-bold lg:text-2xl">{title}</h2>
    <div className="mt-4 space-y-3 break-keep leading-relaxed [overflow-wrap:anywhere] [&_a]:underline [&_a]:underline-offset-4 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">{children}</div>
  </section>
);
