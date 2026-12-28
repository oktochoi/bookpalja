"use client";

import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { cn } from "@/lib/utils";
import { Input, field } from "./input";

export function TextField({ label, hint, error, className, children, ...props }: Omit<ComponentProps<"input">, "children"> & { label: string; hint?: string; error?: string; /** On top of the field, at its end. */ children?: ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-bold">{label}</label>
      <div className="relative mt-2">
        <Input
          id={id}
          className={cn(children && "pr-12")}
          aria-invalid={!!error}
          aria-describedby={note ? `${id}-note` : undefined}
          {...props}
        />
        {children}
      </div>
      {note && <p id={`${id}-note`} className={cn("mt-1.5 text-sm", error ? "text-destructive" : "text-muted-foreground")}>{note}</p>}
    </div>
  );
}

/** Several lines, or a list to choose from: the same label, field and note. */
export function TextArea({ label, note, className, ...props }: ComponentProps<"textarea"> & { label: ReactNode; note?: ReactNode }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-bold">{label}</label>
      <textarea id={id} rows={3} className={cn(field, "mt-2 block resize-y py-3 leading-relaxed")} {...props} />
      {note}
    </div>
  );
}
export function SelectField({ label, className, ...props }: ComponentProps<"select"> & { label: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-bold">{label}</label>
      <select id={id} className={cn(field, "mt-2 block h-12")} {...props} />
    </div>
  );
}

/** What is typed can be looked at, which saves a second field to repeat it in. */
export function PasswordField(props: Omit<ComponentProps<typeof TextField>, "type" | "children">) {
  const [shown, setShown] = useState(false);
  return (
    <TextField {...props} type={shown ? "text" : "password"} autoCapitalize="off" spellCheck={false}>
      <button type="button" aria-label="입력한 글자 보기" aria-pressed={shown} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-r-[10px] text-muted-foreground">
        {shown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
      </button>
    </TextField>
  );
}
