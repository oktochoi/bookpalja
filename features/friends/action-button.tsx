"use client";

import { type ComponentProps, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { Result } from "./actions";

type Props = {
  label: string;
  /** Read out instead of the label when several rows have the same button. */
  name?: string;
  run: () => Promise<Result>;
  variant?: ComponentProps<typeof Button>["variant"];
  className?: string;
  /** Asks first, for things that are hard to take back. */
  confirm?: { title: string; text: string; label: string };
};

export function ActionButton({ label, name, run, variant = "outline", className = "h-11 px-4", confirm }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const go = () =>
    start(async () => {
      setError(null);
      const result = await run().catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      if (result?.error) return setError(result.error);
      dialogRef.current?.close();
    });
  const problem = error && <p role="alert" className="mt-2 break-keep text-sm font-bold text-destructive">{error}</p>;
  if (!confirm) return <div><Button type="button" variant={variant} className={className} aria-label={name} disabled={pending} onClick={go}>{pending ? "잠시만요…" : label}</Button>{problem}</div>;
  return (
    <>
      <Button type="button" variant={variant} className={className} aria-label={name} onClick={() => dialogRef.current?.showModal()}>{label}</Button>
      <dialog ref={dialogRef} aria-label={confirm.title} className="w-[min(420px,calc(100vw-40px))] rounded-[20px] bg-card p-6 text-foreground backdrop:bg-black/45">
        <h2 className="break-keep text-xl font-bold">{confirm.title}</h2>
        <p className="mt-2 break-keep leading-relaxed text-muted-foreground">{confirm.text}</p>
        {problem}
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="outline" className="h-12 px-6" disabled={pending} onClick={() => dialogRef.current?.close()}>돌아가기</Button>
          <Button type="button" variant="destructive" className="h-12 px-6 font-bold" disabled={pending} onClick={go}>{pending ? "잠시만요…" : confirm.label}</Button>
        </div>
      </dialog>
    </>
  );
}
