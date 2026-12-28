"use client";

import { ImagePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PHOTOS_MAX, type Photo } from "@/lib/memories";
import { newId } from "@/lib/new-id";
import { cn } from "@/lib/utils";
import { PhotoPicks, moved } from "./photo-picks";
import { preparePhoto } from "./prepare-photo";
import { FILE_OVER, PHOTO_TYPES, unopened } from "./upload-photo";

/** One that is in the memory, or one that was chosen here and is sent when the edit is saved. */
export type EditPhoto = { key: string; photo: Photo } | { key: string; blob: Blob; url: string; assetId?: string };
export const kept = (photos: Photo[]): EditPhoto[] => photos.map((photo) => ({ key: photo.id, photo }));

/** The photos of a memory while it is edited. Nothing is sent or deleted before it is saved. */
export function MemoryPhotos({ photos, onChange, disabled }: { photos: EditPhoto[]; onChange: (change: (photos: EditPhoto[]) => EditPhoto[]) => void; disabled: boolean }) {
  const [opening, setOpening] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const made = useRef<string[]>([]);
  useEffect(() => { const urls = made.current; return () => urls.splice(0).forEach((url) => URL.revokeObjectURL(url)); }, []);
  const room = PHOTOS_MAX - photos.length;

  async function pick(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = "";
    const problems = files.length > room ? [`사진은 한 기록에 ${PHOTOS_MAX}장까지예요. ${files.length - room}장은 담지 않았어요.`] : [];
    setOpening(true);
    for (const file of files.slice(0, room)) {
      try {
        const blob = await preparePhoto(file); // one at a time: phones run out of memory
        const url = URL.createObjectURL(blob);
        made.current.push(url);
        onChange((all) => [...all, { key: newId(), blob, url }]);
      } catch {
        problems.push(unopened(file));
      }
    }
    setNotice(problems.join("\n") || null);
    setOpening(false);
  }
  return (
    <fieldset disabled={disabled || opening} className="min-w-0">
      <legend className="mb-2 text-sm font-bold">사진 {photos.length}장</legend>
      {notice && <p role="alert" className="mb-3 whitespace-pre-line break-keep rounded-[10px] bg-secondary px-4 py-3 text-sm leading-relaxed [overflow-wrap:anywhere]">{notice}</p>}
      <PhotoPicks name="기록의 사진" photos={photos.map((one) => ({ key: one.key, ...("photo" in one ? { src: `/api/photos/${one.photo.id}/thumb`, large: `/api/photos/${one.photo.id}/view` } : { src: one.url }) }))} onMove={(from, to) => onChange((all) => moved(all, from, to))} onRemove={(key) => onChange((all) => all.filter((one) => one.key !== key))}>
        {room > 0 && (
          <label className={cn("relative flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed border-input bg-card text-sm font-bold text-primary hover:border-primary", (disabled || opening) && "pointer-events-none opacity-50")}>
            <ImagePlus aria-hidden className="size-6" />더 추가
            <input type="file" multiple accept={PHOTO_TYPES} onChange={(event) => pick(event.target)} className={FILE_OVER} />
          </label>
        )}
      </PhotoPicks>
    </fieldset>
  );
}
