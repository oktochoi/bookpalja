"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogHead } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { type AlbumPhoto, PhotoGrid } from "./photo-grid";

export type AlbumWords = { memoryId: string; caption: string; day: string | null; /** YYYY-MM-DD */ date: string | null };

/** Photos, words and dates of the album, each put on the page one by one. `words` null: choosing a photo only. */
export function AlbumPicker({ photos, words, used, onPhoto, onWords, onClose }: {
  photos: AlbumPhoto[];
  words: AlbumWords[] | null;
  used: ReadonlySet<string>;
  onPhoto: (photo: AlbumPhoto) => void;
  onWords: (text: string, memoryId: string, small: boolean) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"photos" | "words">("photos");
  const some = words?.filter((entry) => entry.caption || entry.day) ?? [];
  return (
    <Dialog kind="pick" label={words ? "앨범에서 가져오기" : "사진 바꾸기"} onClose={onClose}>
      <DialogHead onClose={onClose}>
        {words ? (
          <div role="group" aria-label="앨범에서 가져올 것" className="-ml-3 flex gap-1">
            {([["photos", "앨범 사진"], ["words", "앨범 글·날짜"]] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={cn("min-h-11 cursor-pointer rounded-lg px-4 text-sm focus-visible:ring-2 focus-visible:ring-primary", tab === value ? "bg-secondary font-bold text-primary" : "hover:bg-muted")}>{label}</button>
            ))}
          </div>
        ) : <h2 className="text-lg font-bold">어떤 사진으로 바꿀까요?</h2>}
      </DialogHead>
      <div className="min-h-0 overflow-y-auto p-5">
        {tab === "photos" ? <PhotoGrid photos={photos} used={used} onPhoto={onPhoto} /> : some.length ? (
          <ul className="divide-y">
            {some.map(({ memoryId, caption, day }) => (
              <li key={memoryId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 flex-1 basis-60">
                  {caption && <span className="line-clamp-3 whitespace-pre-line break-keep leading-relaxed [overflow-wrap:anywhere]">{caption}</span>}
                  {day && <span className="block text-sm text-muted-foreground">{day}</span>}
                </span>
                <span className="flex gap-2">
                  {caption && <Button variant="outline" onClick={() => onWords(caption, memoryId, false)}>글 넣기</Button>}
                  {day && <Button variant="outline" onClick={() => onWords(day, memoryId, true)}>날짜 넣기</Button>}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="break-keep py-10 text-center text-muted-foreground">책에 넣을 수 있는 글이 아직 앨범에 없어요.</p>}
        <p className="mt-5 break-keep text-sm text-muted-foreground">쓴 사람이 아직 공유하지 않은 기록은 여기에 없어요.</p>
      </div>
    </Dialog>
  );
}
