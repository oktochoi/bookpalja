"use client";

import { type ComponentProps, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { Result } from "./actions";

type Props = {
  label: string;
  /** Read out instead of the label when several rows have the same button. */
  name?: string;
  run: () => Promise<Result>;
  /** Said when it worked and the page does not show it by itself. */
  done?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
  /** Asks first, for things that are hard to take back. */
  confirm?: { title: string; text: string; label: string; tone?: "default" | "danger" };
};

export function ActionButton({ label, name, run, done, variant = "outline", size, className, confirm }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const go = () =>
    start(async () => {
      setError(null);
      const result = await run().catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      if (result?.error) return setError(result.error);
      dialogRef.current?.close();
      if (done) toast(done);
    });
  if (!confirm) return <div><Button type="button" variant={variant} size={size} className={className} aria-label={name} disabled={pending} onClick={go}>{pending ? "잠시만요…" : label}</Button>{error && <p role="alert" className="mt-2 break-keep text-sm font-bold text-destructive">{error}</p>}</div>;
  return (
    <>
      <Button type="button" variant={variant} size={size} className={className} aria-label={name} onClick={() => dialogRef.current?.showModal()}>{label}</Button>
      <ConfirmDialog dialogRef={dialogRef} title={confirm.title} text={confirm.text} label={confirm.label} tone={confirm.tone} busy={pending} error={error} onConfirm={go} />
    </>
  );
}
