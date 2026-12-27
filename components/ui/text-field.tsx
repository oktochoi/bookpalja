import { type ComponentProps, useId } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";

export function TextField({ label, hint, error, className, ...props }: ComponentProps<"input"> & { label: string; hint?: string; error?: string }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-bold">{label}</label>
      <Input
        id={id}
        className={cn("mt-2 h-12 bg-card md:text-base", error && "border-destructive")}
        aria-invalid={!!error}
        aria-describedby={note ? `${id}-note` : undefined}
        {...props}
      />
      {note && <p id={`${id}-note`} className={cn("mt-1.5 text-sm", error ? "text-destructive" : "text-muted-foreground")}>{note}</p>}
    </div>
  );
}
