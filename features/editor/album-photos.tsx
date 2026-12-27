"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { AssetInfo } from "./element-ops";
import { albumThumb } from "./element-view";

export type AlbumPhoto = AssetInfo & { id: string };

/** Photos of the album that may go in this book. */
export function AlbumPhotos({ photos, used, onPick, onClose }: { photos: AlbumPhoto[]; used: ReadonlySet<string>; onPick: (photo: AlbumPhoto) => void; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={dialogRef} aria-labelledby="album-photos" onCancel={(event) => { event.preventDefault(); onClose(); }} className="max-h-[85dvh] w-[min(760px,calc(100vw-24px))] flex-col overflow-hidden rounded-[20px] bg-background p-0 text-foreground backdrop:bg-black/45 open:flex">
      <header className="flex shrink-0 items-center justify-between border-b py-2 pl-5 pr-2">
        <h2 id="album-photos" className="text-lg font-bold">앨범 사진 넣기</h2>
        <Button variant="ghost" className="h-11" onClick={onClose}><X />닫기</Button>
      </header>
      <div className="min-h-0 overflow-y-auto p-5">
        {photos.length ? (
          <ul className="grid grid-cols-3 gap-2 md:grid-cols-5">
            {photos.map((photo, i) => (
              <li key={photo.id}>
                <button type="button" onClick={() => onPick(photo)} aria-label={`사진 ${i + 1} 넣기${used.has(photo.id) ? " (이미 책에 있음)" : ""}`} className="relative block w-full cursor-pointer rounded-[2px] focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private photo */}
                  <img src={albumThumb(photo.id)} alt="" loading="lazy" className="aspect-square w-full rounded-[2px] bg-muted object-cover" />
                  {used.has(photo.id) && <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-xs text-white">책에 있음</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="break-keep py-10 text-center text-muted-foreground">책에 넣을 수 있는 사진이 없어요.</p>
        )}
        <p className="mt-5 break-keep text-sm text-muted-foreground">새 사진은 앨범에 먼저 남겨 주세요. 친구의 사진은 책에 담기로 동의한 것만 보여요.</p>
      </div>
    </dialog>
  );
}
