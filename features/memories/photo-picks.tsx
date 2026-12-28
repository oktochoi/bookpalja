"use client";

import { ArrowLeft, ArrowRight, CalendarDays, Trash2, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { PrivatePhoto } from "@/components/private-photo";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Zoomable } from "./zoomable";

export type Pick = { key: string; src: string; /** Where there is a larger one. */ large?: string; error?: string; /** The day it goes under, and how that is said. "": none yet. */ day?: { value: string; label: string } };
export const moved = <T,>(all: T[], from: number, to: number): T[] => {
  const next = all.filter((_, i) => i !== from);
  next.splice(to, 0, all[from]);
  return next;
};

/** The phone's own calendar behind a few words: the input itself lies over them, unseen. */
const PhotoDay = ({ n, day, onChange, className }: { n: number; day: NonNullable<Pick["day"]>; onChange: (value: string) => void; className?: string }) => (
  <label className={cn("relative flex min-h-10 items-center justify-center gap-1 rounded-md text-sm font-bold focus-within:outline focus-within:outline-2 focus-within:outline-primary", className)}>
    <CalendarDays aria-hidden className="size-4 shrink-0" />
    <span aria-hidden className="truncate">{day.label}</span>
    <input
      type="date"
      aria-label={`사진 ${n} 날짜`}
      value={day.value}
      onChange={(event) => onChange(event.target.value)}
      // With a mouse only its small icon would open the calendar.
      onClick={(event) => { if (matchMedia("(pointer: fine)").matches) try { event.currentTarget.showPicker(); } catch { /* typed instead */ } }}
      className="absolute inset-0 size-full min-w-0 cursor-pointer appearance-none text-base opacity-0"
    />
  </label>
);

const action = "flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] text-sm font-bold hover:bg-white/10 focus-visible:outline-white disabled:cursor-default disabled:opacity-40 [&>svg]:size-5 [&>svg]:shrink-0";

/** The photos of a memory while it is written, all of them on one screen. Pressed, one opens large, where it is also moved or taken out. */
export function PhotoPicks({ photos, name, onMove, onRemove, onDay, children }: { photos: Pick[]; /** "고른 사진": followed by its number. */ name: string; onMove: (from: number, to: number) => void; onRemove: (key: string) => void; onDay?: (key: string, value: string) => void; /** The place to add more. */ children?: ReactNode }) {
  const [openKey, setOpen] = useState<string | null>(null);
  const at = photos.findIndex(({ key }) => key === openKey);
  const shown = photos[at];
  const go = (by: number) => { if (photos[at + by]) setOpen(photos[at + by].key); };
  function remove(key: string) {
    if (key === openKey) setOpen((photos[at + 1] ?? photos[at - 1])?.key ?? null);
    onRemove(key);
  }
  const single = photos.length === 1 && !children;
  return (
    <>
      <ol className={cn("grid gap-2", !single && "grid-cols-3")}>
        {photos.map(({ key, src, error, day }, i) => (
          <li key={key} className="min-w-0">
            <div className="relative">
            <button type="button" aria-label={`사진 ${i + 1} 크게 보기`} onClick={() => setOpen(key)} className={cn("relative block w-full cursor-zoom-in overflow-hidden rounded-[2px] bg-muted", !single && "aspect-square", error && "ring-2 ring-destructive")}>
              <PrivatePhoto src={src} alt={`${name} ${i + 1}`} className={single ? "max-h-[480px] w-full object-contain" : "size-full object-cover"} />
              {photos.length > 1 && <span aria-hidden className="absolute left-1.5 top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-black/65 px-1.5 text-xs font-bold text-white">{i ? i + 1 : "대표"}</span>}
            </button>
            <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => remove(key)} className="absolute right-0 top-0 grid size-11 cursor-pointer place-items-start justify-items-end p-1.5"><span className="grid size-7 place-items-center rounded-full bg-black/65 text-white"><X className="size-4" /></span></button>
            {/* On the photo, so that ten of them still fit one screen. */}
            {day && onDay && <PhotoDay n={i + 1} day={day} onChange={(value) => onDay(key, value)} className={cn("absolute inset-x-0 bottom-0 min-h-9 rounded-none rounded-b-[2px] text-xs text-white focus-within:-outline-offset-2 focus-within:outline-white sm:text-sm", day.value ? "bg-black/60" : "bg-primary")} />}
            </div>
            {error && <p className="mt-1 break-keep text-xs font-bold text-destructive">{error}</p>}
          </li>
        ))}
        {children && <li className="min-w-0">{children}</li>}
      </ol>
      {shown && (
        <Dialog kind="full" label="고른 사진 크게 보기" onClose={() => setOpen(null)} className="bg-[#17161a] text-white">
          <div className="flex h-full flex-col" onKeyDown={(event) => { if (event.key === "ArrowLeft") go(-1); if (event.key === "ArrowRight") go(1); }}>
            <div className="flex items-center justify-between p-2 md:p-4">
              <p aria-live="polite" className="pl-3 text-sm tabular-nums">{at + 1} / {photos.length}{at === 0 && photos.length > 1 && " · 대표 사진"}</p>
              {shown.day && onDay && <PhotoDay n={at + 1} day={shown.day} onChange={(value) => onDay(shown.key, value)} className="min-h-12 bg-white/10 px-4 hover:bg-white/20 focus-within:outline-white" />}
              <button type="button" aria-label="닫기" onClick={() => setOpen(null)} className="grid size-12 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline-white"><X /></button>
            </div>
            <Zoomable key={shown.key} onSwipe={go} className="min-h-0 flex-1">
              <PrivatePhoto src={shown.large ?? shown.src} alt="" className="size-full object-contain" />
            </Zoomable>
            <div className="mx-auto flex w-full max-w-lg gap-1 px-3 pt-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))]">
              {photos.length > 1 && (
                <>
                  <button type="button" className={action} disabled={at === 0} onClick={() => onMove(at, at - 1)}><ArrowLeft aria-hidden />앞으로</button>
                  <button type="button" className={action} disabled={at === 0} onClick={() => onMove(at, 0)}>대표로</button>
                  <button type="button" className={action} disabled={at === photos.length - 1} onClick={() => onMove(at, at + 1)}>뒤로<ArrowRight aria-hidden /></button>
                </>
              )}
              <button type="button" className={action} onClick={() => remove(shown.key)}><Trash2 aria-hidden />빼기</button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
