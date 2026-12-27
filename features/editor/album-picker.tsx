"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AssetInfo } from "./element-ops";
import { albumThumb } from "./element-view";

export type AlbumPhoto = AssetInfo & { id: string };
export type AlbumWords = { memoryId: string; caption: string; day: string | null };

/** Photos, words and dates of the album, each put on the page one by one. `words` null: choosing a photo only. */
export function AlbumPicker({ photos, words, used, onPhoto, onWords, onClose }: {
  photos: AlbumPhoto[];
  words: AlbumWords[] | null;
  used: ReadonlySet<string>;
  onPhoto: (photo: AlbumPhoto) => void;
  onWords: (text: string, memoryId: string, small: boolean) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<"photos" | "words">("photos");
  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const some = words?.filter((entry) => entry.caption || entry.day) ?? [];
  const empty = <p className="break-keep py-10 text-center text-muted-foreground">책에 넣을 수 있는 {tab === "photos" ? "사진이" : "글이"} 아직 앨범에 없어요.</p>;
  return (
    <dialog ref={dialogRef} aria-label={words ? "앨범에서 가져오기" : "사진 바꾸기"} onCancel={(event) => { event.preventDefault(); onClose(); }} className="max-h-[85dvh] w-[min(760px,calc(100vw-24px))] flex-col overflow-hidden rounded-[20px] bg-background p-0 text-foreground backdrop:bg-black/45 open:flex">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b p-2 pl-3">
        {words ? (
          <div role="group" aria-label="앨범에서 가져올 것" className="flex gap-1">
            {([["photos", "앨범 사진"], ["words", "앨범 글·날짜"]] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={cn("min-h-11 cursor-pointer rounded-lg px-4 text-sm focus-visible:ring-2 focus-visible:ring-primary", tab === value ? "bg-secondary font-bold text-primary" : "hover:bg-muted")}>{label}</button>
            ))}
          </div>
        ) : <h2 className="pl-2 text-lg font-bold">어떤 사진으로 바꿀까요?</h2>}
        <Button variant="ghost" className="h-11" onClick={onClose}><X />닫기</Button>
      </header>
      <div className="min-h-0 overflow-y-auto p-5">
        {tab === "photos" ? (photos.length ? (
          <ul className="grid grid-cols-3 gap-2 md:grid-cols-5">
            {photos.map((photo, i) => (
              <li key={photo.id}>
                <button type="button" onClick={() => onPhoto(photo)} aria-label={`사진 ${i + 1} 넣기${used.has(photo.id) ? " (이미 책에 있음)" : ""}`} className="relative block w-full cursor-pointer rounded-[2px] focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private photo */}
                  <img src={albumThumb(photo.id)} alt="" loading="lazy" className="aspect-square w-full rounded-[2px] bg-muted object-cover" />
                  {used.has(photo.id) && <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-xs text-white">책에 있음</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : empty) : some.length ? (
          <ul className="divide-y">
            {some.map(({ memoryId, caption, day }) => (
              <li key={memoryId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 flex-1 basis-60">
                  {caption && <span className="line-clamp-3 whitespace-pre-line break-keep leading-relaxed [overflow-wrap:anywhere]">{caption}</span>}
                  {day && <span className="block text-sm text-muted-foreground">{day}</span>}
                </span>
                <span className="flex gap-2">
                  {caption && <Button variant="outline" className="h-11" onClick={() => onWords(caption, memoryId, false)}>글 넣기</Button>}
                  {day && <Button variant="outline" className="h-11" onClick={() => onWords(day, memoryId, true)}>날짜 넣기</Button>}
                </span>
              </li>
            ))}
          </ul>
        ) : empty}
        <p className="mt-5 break-keep text-sm text-muted-foreground">고른 것이 지금 펼친 쪽에 놓여요. 친구의 기록은 책에 담기로 동의한 것만 보여요.</p>
      </div>
    </dialog>
  );
}
