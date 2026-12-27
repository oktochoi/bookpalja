import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { type BookPage, album, memoryById } from "./data";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900";
const BUTTON = `inline-flex min-h-12 items-center justify-center rounded-[10px] px-5 text-[15px] font-bold ${FOCUS} disabled:cursor-not-allowed`;
export const primaryButton = `${BUTTON} bg-neutral-900 text-white hover:bg-neutral-700 disabled:bg-neutral-300 disabled:text-neutral-600`;
export const secondaryButton = `${BUTTON} border border-neutral-400 bg-white hover:bg-neutral-100 disabled:text-neutral-500`;
export const textButton = `inline-flex min-h-11 items-center underline underline-offset-4 ${FOCUS}`;
export const field = `block w-full rounded-[10px] border border-neutral-400 bg-white px-4 text-base ${FOCUS}`;

/** Grey stand-in for a photo; the label says what belongs here. */
export function PhotoBox({ label, ratio, className, small }: { label: string; ratio?: number; className?: string; small?: boolean }) {
  return (
    <div
      role="img"
      aria-label={`예시 사진: ${label}`}
      className={cn("relative grid place-items-center overflow-hidden rounded-[2px] bg-neutral-300 text-neutral-700", className)}
      style={ratio ? { aspectRatio: ratio } : undefined}
    >
      <svg aria-hidden className="absolute inset-0 h-full w-full text-neutral-400/60" preserveAspectRatio="none" viewBox="0 0 100 100">
        <path d="M0 0 100 100M100 0 0 100" stroke="currentColor" vectorEffect="non-scaling-stroke" />
      </svg>
      {!small && <span aria-hidden className="relative bg-neutral-300 px-2 text-center text-xs">{label}</span>}
    </div>
  );
}

/** One A5 page. Text sizes follow the page width through container units. */
export function PageMock({ page, small }: { page: BookPage; small?: boolean }) {
  const memory = memoryById(page.memoryId);
  const photos = memory?.photos ?? [];
  const caption = memory && (
    <div className="mt-[4cqw] text-[4.6cqw] leading-relaxed">
      <p className="line-clamp-3">{memory.caption}</p>
      <p className="mt-[1.5cqw] text-[3.6cqw] text-neutral-600">{memory.author}</p>
    </div>
  );
  return (
    <div className="h-full w-full overflow-hidden bg-white [container-type:inline-size]">
      {page.kind === "cover" && (
        <div className="flex h-full flex-col p-[9cqw]">
          <PhotoBox label="표지 사진" small={small} className="flex-1" />
          <p className="mt-[7cqw] text-[8.5cqw] font-bold leading-tight">{album.title}</p>
          <p className="mt-[2cqw] text-[4.2cqw] text-neutral-600">{album.period}</p>
        </div>
      )}
      {page.kind === "photo" && (
        <div className="flex h-full flex-col p-[9cqw]">
          <PhotoBox label={photos[0]?.label ?? "사진"} small={small} className="min-h-0 flex-1" />
          {caption}
        </div>
      )}
      {page.kind === "grid" && (
        <div className="flex h-full flex-col p-[9cqw]">
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-[2.5cqw]">
            {photos.slice(0, 4).map((photo) => <PhotoBox key={photo.label} label={photo.label} small={small} />)}
          </div>
          {caption}
        </div>
      )}
      {page.kind === "letter" && memory && (
        <div className="flex h-full flex-col justify-center p-[14cqw] text-[5cqw] leading-[1.9]">
          <p>{memory.caption}</p>
          <p className="mt-[6cqw] text-right text-[4.2cqw]">{memory.author}</p>
        </div>
      )}
      {page.kind === "back" && <p className="flex h-full items-end justify-center pb-[10cqw] text-[4cqw] text-neutral-500">책팔자.</p>}
    </div>
  );
}

/** Two facing pages with a visible fold: an A4 sheet folded in half. */
export function OpenBook({ left, right, className }: { left: BookPage; right: BookPage; className?: string }) {
  return (
    <div role="img" aria-label="펼친 포토북 예시" className={cn("flex border border-neutral-400 shadow-lg", className)} style={{ aspectRatio: 296 / 210 }}>
      <div className="w-1/2 border-r border-neutral-300"><PageMock page={left} /></div>
      <div className="w-1/2"><PageMock page={right} /></div>
    </div>
  );
}

export function Notice({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-5 py-20 text-center">
      <p className="text-xl font-bold">{title}</p>
      {children && <p className="mt-2 text-neutral-700">{children}</p>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
