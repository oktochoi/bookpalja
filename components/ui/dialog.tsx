"use client";

import { X } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button, IconButton } from "./button";

const base = "text-foreground backdrop:bg-black/40";
const KINDS = {
  /** A short question. */
  ask: "w-[min(420px,calc(100vw-40px))] rounded-2xl bg-card p-6 text-base",
  /** Something to choose, with a head and a body that scrolls; from below on phones. */
  pick: "max-h-[88dvh] w-[min(760px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl bg-background p-0 open:flex max-md:m-0 max-md:mt-auto max-md:w-screen max-md:max-w-none max-md:rounded-b-none max-md:[padding-bottom:env(safe-area-inset-bottom)]",
  /** At the side, or from below on phones; the page stays in sight. */
  side: "m-0 ml-auto h-dvh max-h-none w-[min(380px,100vw)] max-w-none flex-col border-l bg-background p-0 open:flex max-md:mt-auto max-md:h-auto max-md:max-h-[80dvh] max-md:w-screen max-md:rounded-t-2xl max-md:border-l-0 max-md:border-t md:backdrop:bg-black/10",
  full: "m-0 h-dvh max-h-none w-screen max-w-none bg-desk",
};

/** Opened by `dialogRef`, or open as long as it is there when it has `onClose`. */
export function Dialog({ label, kind = "ask", dialogRef, onClose, className, children }: {
  label: string;
  kind?: keyof typeof KINDS;
  dialogRef?: RefObject<HTMLDialogElement | null>;
  onClose?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const ownRef = useRef<HTMLDialogElement>(null);
  const ref = dialogRef ?? ownRef;
  const stays = !!onClose;
  useEffect(() => {
    if (!stays) return;
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, [stays, ref]);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={onClose && ((event) => { event.preventDefault(); onClose(); })}
      // The dialog itself is only hit beside its content.
      onClick={onClose && kind === "side" ? (event) => event.target === event.currentTarget && onClose() : undefined}
      className={cn(base, KINDS[kind], className)}
    >
      {children}
    </dialog>
  );
}

export const DialogHead = ({ children, onClose }: { children: ReactNode; onClose: () => void }) => (
  <header className="flex shrink-0 items-center justify-between gap-2 border-b py-2 pl-5 pr-2">
    {children}
    <IconButton label="닫기" onClick={onClose}><X /></IconButton>
  </header>
);

/** Asks before something with consequences. `tone`: red only where something is lost for good. */
export function ConfirmDialog({ dialogRef, title, text, label, tone = "danger", cancel = "돌아가기", busyLabel = "잠시만요…", busy, error, onConfirm }: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  title: string;
  text: string;
  label: string;
  tone?: "default" | "danger";
  cancel?: string;
  busyLabel?: string;
  busy: boolean;
  error?: string | null;
  onConfirm: () => void;
}) {
  return (
    <Dialog label={title} dialogRef={dialogRef}>
      <h2 className="break-keep text-xl font-bold [overflow-wrap:anywhere]">{title}</h2>
      <p className="mt-2 whitespace-pre-line break-keep leading-relaxed text-muted-foreground">{text}</p>
      {error && <p role="alert" className="mt-3 break-keep text-sm font-bold text-destructive">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <Button type="button" size="lg" variant="outline" disabled={busy} onClick={() => dialogRef.current?.close()}>{cancel}</Button>
        <Button type="button" size="lg" variant={tone === "danger" ? "destructive" : "default"} disabled={busy} onClick={onConfirm}>{busy ? busyLabel : label}</Button>
      </div>
    </Dialog>
  );
}
