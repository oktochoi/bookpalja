import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** What everything to write or choose in looks like, however many lines it has. `focus`, not `focus-visible`: the parts of a date are focused without the latter. */
export const field =
  "w-full rounded-[10px] border border-input bg-card px-3 text-base transition-colors placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive";

export const Input = ({ className, ...props }: ComponentProps<"input">) => <input className={cn(field, "flex h-12", className)} {...props} />;
