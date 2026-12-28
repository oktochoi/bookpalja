"use client";

import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PrivatePhoto } from "@/components/private-photo";
import { PHOTOS_MAX, type Photo } from "@/lib/memories";
import { newId } from "@/lib/new-id";
import { cn } from "@/lib/utils";
import { preparePhoto } from "./prepare-photo";
import { PHOTO_TYPES, unopened } from "./upload-photo";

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
      <ul className="grid grid-cols-4 gap-2">
        {photos.map((one, i) => (
          <li key={one.key} className="relative">
            <PrivatePhoto src={"photo" in one ? `/api/photos/${one.photo.id}/thumb` : one.url} alt={`기록의 사진 ${i + 1}`} className="aspect-square w-full rounded-[2px] bg-muted object-cover" />
            <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => onChange((all) => all.filter(({ key }) => key !== one.key))} className="absolute right-0 top-0 grid size-11 cursor-pointer place-items-start justify-items-end p-1"><span className="grid size-7 place-items-center rounded-full bg-black/65 text-white"><X className="size-4" /></span></button>
          </li>
        ))}
        {room > 0 && (
          <li>
            <label className={cn("grid aspect-square min-h-11 w-full cursor-pointer place-items-center rounded-[10px] border-2 border-dashed border-input bg-card text-primary focus-within:ring-2 focus-within:ring-primary hover:border-primary", (disabled || opening) && "pointer-events-none opacity-50")}>
              <ImagePlus aria-hidden className="size-5" /><span className="sr-only">사진 더 추가하기</span>
              <input type="file" multiple accept={PHOTO_TYPES} onChange={(event) => pick(event.target)} className="sr-only" />
            </label>
          </li>
        )}
      </ul>
    </fieldset>
  );
}
