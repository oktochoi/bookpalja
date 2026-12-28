import { cn } from "@/lib/utils";
import { textLink } from "@/components/ui/text-link";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { type ReactNode, Suspense } from "react";
import { requireUser } from "@/lib/auth/user";
import { isAdmin } from "@/lib/orders";
import { ProfileMenu } from "./profile-menu";
import { SiteFooter } from "./site-footer";

async function Account({ path }: { path: string }) {
  const { supabase, userId, isGuest } = await requireUser(path);
  const [{ data }, admin] = await Promise.all([supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(), isAdmin(supabase)]);
  // Signing out would lock a guest out for good, so that is offered on its own page.
  if (isGuest) {
    return (
      <div className="flex min-w-0 items-center gap-3 text-sm">
        {data && <span className="truncate">{data.display_name}</span>}
        <Link href="/account" className={cn(textLink("strong"), "shrink-0")}>계정 만들기</Link>
      </div>
    );
  }
  return <ProfileMenu name={data?.display_name ?? "내 계정"} admin={admin} />;
}

/** The white bar over every page of the app. */
export const AppHeader = ({ home = "/library", children }: { home?: string; children?: ReactNode }) => (
  <header className="border-b bg-card">
    <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-6 px-5">
      <Link href={home} className="inline-flex min-h-11 shrink-0 items-center text-primary"><Logo className="h-7" /></Link>
      {children}
    </div>
  </header>
);

/** `footer={false}`: for a page to work in or look at a book on. */
export function AppShell({ path, footer = true, children }: { path: string; footer?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader><Suspense fallback={<span aria-hidden className="size-9 rounded-full bg-muted" />}><Account path={path} /></Suspense></AppHeader>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-5 pb-20 pt-4 lg:pt-8">{children}</main>
      {footer && <SiteFooter />}
    </div>
  );
}

export function Notice({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center lg:py-24">
      <p className="break-keep text-xl font-bold">{title}</p>
      {children && <p className="mt-3 break-keep leading-relaxed text-muted-foreground">{children}</p>}
      {action && <div className="mt-7 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
