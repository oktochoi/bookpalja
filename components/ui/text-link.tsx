import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Words that can be pressed: also for a <button> or a <summary>. `strong` is what most people came for. */
export const textLink = (kind: "strong" | "quiet" = "quiet") =>
  cn("inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4", kind === "strong" ? "font-bold text-primary decoration-primary/40 hover:decoration-primary" : "decoration-foreground/40 hover:decoration-foreground");

/** Above the heading of a page: where it belongs. */
export const BackLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="mb-2 inline-flex min-h-11 max-w-full items-center text-sm underline-offset-4 hover:underline"><span className="truncate">← {children}</span></Link>
);
