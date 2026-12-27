import Link from "next/link";
import { Logo } from "@/components/brand";
import { type ReactNode, Suspense } from "react";
import { logout } from "@/features/auth/actions";
import { requireUser } from "@/lib/auth/user";
import { isAdmin } from "@/lib/orders";

async function Account({ path }: { path: string }) {
  const { supabase, userId, isGuest } = await requireUser(path);
  const [{ data }, admin] = await Promise.all([supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(), isAdmin(supabase)]);
  // Signing out would lock a guest out for good, so that is offered on its own page.
  if (isGuest) {
    return (
      <div className="flex min-w-0 items-center gap-3 text-sm">
        {data && <span className="truncate">{data.display_name}</span>}
        <Link href="/account" className="inline-flex min-h-11 shrink-0 items-center font-bold text-primary underline underline-offset-4">계정 만들기</Link>
      </div>
    );
  }
  return (
    <form action={logout} className="flex min-w-0 items-center gap-4 text-sm">
      {admin && <Link href="/admin" className="inline-flex min-h-11 shrink-0 items-center font-bold text-primary underline underline-offset-4">주문 관리</Link>}
      <Link href="/orders" className="inline-flex min-h-11 shrink-0 items-center">내 주문</Link>
      {data && <span className="hidden truncate text-muted-foreground sm:block">{data.display_name}</span>}
      <button className="min-h-11 shrink-0 cursor-pointer text-muted-foreground underline underline-offset-4 hover:text-foreground">로그아웃</button>
    </form>
  );
}

export function AppShell({ path, children }: { path: string; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-[1120px] px-5">
      <header className="flex h-16 items-center justify-between gap-6 lg:h-20">
        <Link href="/library" className="inline-flex min-h-11 shrink-0 items-center text-primary"><Logo className="h-7" /></Link>
        <Suspense><Account path={path} /></Suspense>
      </header>
      <main className="pb-20 pt-4 lg:pt-8">{children}</main>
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
