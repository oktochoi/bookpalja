"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ConfirmDialog } from "./ui/dialog";

/** Asks before what was written here is left behind: by a link of ours, a reload or closing the page. */
export function LeaveGuard({ when, title, text }: { when: boolean; title: string; text: string }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wanted = useRef<string | null>(null);
  useEffect(() => {
    if (!when) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    const press = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target || link.origin !== window.location.origin) return;
      event.preventDefault();
      event.stopPropagation(); // before the router hears of it
      wanted.current = link.pathname + link.search + link.hash;
      dialogRef.current?.showModal();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", press, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", press, true);
    };
  }, [when]);
  return (
    <ConfirmDialog
      dialogRef={dialogRef} title={title} text={text} label="나가기" cancel="계속 쓰기" busy={false}
      onConfirm={() => { dialogRef.current?.close(); if (wanted.current) router.push(wanted.current); }}
    />
  );
}
