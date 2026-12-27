import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./brand";

/** A page with one thing to say. It asks the server for nothing, so it also works when that is what failed. */
export const NoticePage = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex min-h-dvh flex-col">
    <header className="px-5 py-4"><Link href="/" aria-label="모아 첫 화면" className="inline-flex min-h-11 items-center"><Logo className="h-7 w-auto text-primary" /></Link></header>
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center gap-4 px-5 pb-32">
      <h1 className="break-keep text-[28px] font-bold leading-snug lg:text-[36px]">{title}</h1>
      {children}
    </main>
  </div>
);
