"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

/** Only for what a link says and where it goes: the pages behind it check for themselves. */
const SESSION = /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.\d+)?=./;
const useSignedIn = () => useSyncExternalStore(() => () => {}, () => SESSION.test(document.cookie), () => false);

export function Start({ className }: { className?: string }) {
  const here = useSignedIn();
  return <Button asChild size="xl" className={className}><Link href={here ? "/library" : "/signup?next=/library"}>시작하기</Link></Button>;
}
export function HeaderEntrance() {
  const here = useSignedIn();
  return <Link href={here ? "/library" : "/login?next=/library"} className="inline-flex min-h-11 items-center font-bold">{here ? "내 책장" : "로그인"}</Link>;
}
