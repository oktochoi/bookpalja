"use client";

import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";

export function TextField({ label, hint, error, className, children, ...props }: Omit<ComponentProps<"input">, "children"> & { label: string; hint?: string; error?: string; /** On top of the field, at its end. */ children?: ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-bold">{label}</label>
      <div className="relative mt-2">
        <Input
          id={id}
          className={cn("h-12 bg-card md:text-base", children && "pr-12", error && "border-destructive")}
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

/** What is typed can be looked at, which saves a second field to repeat it in. */
export function PasswordField(props: Omit<ComponentProps<typeof TextField>, "type" | "children">) {
  const [shown, setShown] = useState(false);
  return (
    <TextField {...props} type={shown ? "text" : "password"} autoCapitalize="off" spellCheck={false}>
      <button type="button" aria-label="입력한 글자 보기" aria-pressed={shown} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-r-[10px] text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        {shown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
      </button>
    </TextField>
  );
}
