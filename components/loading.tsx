import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A place for something that is on its way. */
const Bone = ({ className, style }: { className?: string; style?: CSSProperties }) => <span style={style} className={cn("block rounded-md bg-border/70", className)} />;

/** Comes in a moment late, so that a fast page does not flash. */
const Loading = ({ label = "불러오는 중", className, children }: { label?: string; className?: string; children: ReactNode }) => (
  <div role="status" className={cn("animate-in fade-in fill-mode-both delay-150 duration-300 motion-reduce:animate-none", className)}>
    <span className="sr-only">{label}</span>
    <div aria-hidden className="motion-safe:animate-pulse">{children}</div>
  </div>
);

const Cover = ({ className }: { className?: string }) => <Bone className={cn("rounded-l-[2px] rounded-r-[4px] [aspect-ratio:148/210]", className)} />;
const Lines = ({ className }: { className?: string }) => <div className={cn("space-y-2", className)}><Bone className="h-4 w-3/5" /><Bone className="h-3 w-2/5" /></div>;

export const bookGrid = "grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-8";
export const albumGrid = "grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3";

export const ShelfLoading = () => (
  <Loading className="mt-8">
    <Bone className="mb-6 h-7 w-14 lg:h-8" />
    <div className={albumGrid}>
      {[0, 1, 2].map((n) => (
        <div key={n} className={cn(n > 0 && "max-sm:hidden")}>
          <div className="grid aspect-[4/3] place-items-center rounded-xl bg-border/70"><span className="block w-[43%] rounded-l-[2px] rounded-r-[4px] bg-card/70 [aspect-ratio:148/210]" /></div>
          <Lines className="mt-4" />
        </div>
      ))}
    </div>
  </Loading>
);

export const AlbumLoading = () => (
  <Loading>
    <div className="flex items-center gap-5 md:gap-7"><Cover className="w-[76px] md:w-24" /><div className="flex-1 space-y-4"><Bone className="h-8 w-3/5 max-w-80 lg:h-10" /><Bone className="h-4 w-2/5 max-w-52" /></div></div>
    <div className={cn(bookGrid, "mt-20")}>{[0, 1, 2, 3, 4].map((n) => <div key={n} className={cn(n > 1 && "max-md:hidden", n > 3 && "max-lg:hidden")}><Cover /><Lines className="mt-4" /></div>)}</div>
  </Loading>
);

/** Rows of people or orders. */
export const ListLoading = ({ className }: { className?: string }) => (
  <Loading className={cn("mt-6", className)}>
    <div className="divide-y border-y">{[0, 1, 2].map((n) => <div key={n} className="flex items-center gap-4 py-6"><Bone className="size-10 shrink-0 rounded-full" /><Lines className="flex-1" /></div>)}</div>
  </Loading>
);

/** A picture beside what is to be filled in or read. */
export const FormLoading = ({ heading = false }: { heading?: boolean }) => (
  <Loading>
    {heading && <Bone className="mb-8 mt-14 h-9 w-3/5 max-w-72" />}
    <div className="grid gap-8 md:grid-cols-[1fr_minmax(0,400px)] md:gap-14">
      <Bone className="aspect-[4/3] w-full rounded-xl" />
      <div className="space-y-6">{[0, 1, 2].map((n) => <div key={n} className="space-y-2"><Bone className="h-4 w-24" /><Bone className="h-12 w-full rounded-lg" /></div>)}</div>
    </div>
  </Loading>
);

/** An open A5 book whose leaf turns over and over. */
export const BookLoading = ({ label = "책을 여는 중", className }: { label?: string; className?: string }) => (
  <div role="status" className={cn("grid min-h-[60dvh] animate-in place-items-center fade-in fill-mode-both delay-150 duration-300 motion-reduce:animate-none", className)}>
    <span className="sr-only">{label}</span>
    <div aria-hidden className="relative w-40 [aspect-ratio:296/210] [perspective:700px] lg:w-48">
      <div className="absolute inset-0 grid grid-cols-2 rounded-[3px] bg-card shadow-[0_16px_32px_-14px_rgb(39_37_45/0.45)]">
        <span className="flex flex-col gap-2 border-r p-[14%]"><span className="block flex-1 rounded-[2px] bg-secondary" /><span className="block h-1 w-3/5 rounded-full bg-muted" /></span>
        <span className="flex flex-col gap-2 p-[14%]"><span className="block h-1/3 rounded-[2px] bg-peach" /><span className="block flex-1 rounded-[2px] bg-secondary" /></span>
      </div>
      <span className="leaf leaf-loop absolute inset-y-0 left-1/2 w-1/2 origin-left rounded-r-[3px] border-l bg-card shadow-[0_0_12px_-4px_rgb(39_37_45/0.35)]" />
    </div>
  </div>
);
