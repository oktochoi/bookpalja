import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { pageEdges } from "@/features/editor/open-book";
import { cn } from "@/lib/utils";

type Sample = { src: StaticImageData; alt: string; sizes: string; first?: boolean; className?: string };
const Paper = ({ src, alt, sizes, first }: Omit<Sample, "className">) => <Image src={src} alt={alt} sizes={sizes} placeholder="blur" loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} className="block h-full w-full" />;

/** An open book. The pictures come from scripts/landing-books.ts. */
export function OpenSample({ className, children, ...paper }: Sample & { children?: ReactNode }) {
  return (
    <div className={cn("relative aspect-[296/210]", className)}>
      <div aria-hidden className="absolute inset-0 flex">
        <div className="flex-1 rounded-l-[2px] bg-white" style={{ boxShadow: pageEdges(3, -1) }} />
        <div className="flex-1 rounded-r-[2px] bg-white" style={{ boxShadow: pageEdges(3, 1) }} />
      </div>
      <div className="relative h-full overflow-hidden rounded-[2px]"><Paper {...paper} /></div>
      <div aria-hidden className="absolute inset-y-0 left-1/2 w-[7%] -translate-x-1/2 bg-gradient-to-r from-transparent via-black/[0.13] to-transparent" />
      {children}
    </div>
  );
}

export function CoverSample({ className, ...paper }: Sample) {
  return (
    <div className={cn("relative aspect-[148/210] rounded-l-[1px] rounded-r-[3px]", className)} style={{ boxShadow: pageEdges(3, 1) }}>
      <div className="h-full overflow-hidden rounded-l-[1px] rounded-r-[3px]"><Paper {...paper} /></div>
      <span aria-hidden className="absolute inset-y-0 left-[3%] w-px bg-black/15" />
    </div>
  );
}
