import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { displayFont } from "./display-font";

/** The heading of a page. `own`: words somebody wrote, such as the name of an album, stay in the letters of the app. */
export const PageTitle = ({ own = false, className, children }: { own?: boolean; className?: string; children: ReactNode }) => (
  <h1 className={cn("break-keep text-title [overflow-wrap:anywhere] lg:text-title-lg", own ? "font-bold" : displayFont.className, className)}>{children}</h1>
);
