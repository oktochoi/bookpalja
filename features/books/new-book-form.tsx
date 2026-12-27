"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { BOOK_TITLE_MAX } from "@/lib/books";
import { type AlbumPhoto, PhotoGrid } from "@/features/editor/photo-grid";
import { newId } from "@/lib/new-id";
import { createBook } from "./actions";

type Props = { albumId: string; albumTitle: string; photos: AlbumPhoto[] };

/** Next keeps a visited form alive when you leave; a new visit has to start over. */
export function NewBookForm(props: Props) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

const NONE: ReadonlySet<string> = new Set();

function Form({ albumId, albumTitle, photos }: Props) {
  const idRef = useRef<string | null>(null);
  const [title, setTitle] = useState(albumTitle);
  const [coverId, setCoverId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await createBook({ id: (idRef.current ??= newId()), albumId, title, coverId }).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      if (result?.error) setError(result.error);
    });
  }
  return (
    <form onSubmit={submit} className="max-w-[640px] space-y-8">
      <TextField label="책 제목" value={title} onChange={(event) => setTitle(event.target.value)} disabled={pending} autoComplete="off" hint={`${[...title].length}/${BOOK_TITLE_MAX}자`} />
      {photos.length > 0 && (
        <fieldset disabled={pending}>
          <legend className="mb-3 font-bold">표지 사진 <span className="font-normal text-muted-foreground">(선택)</span></legend>
          <div className="max-h-[420px] overflow-y-auto p-1"><PhotoGrid photos={photos} used={NONE} chosen={coverId ? [coverId] : []} onPhoto={({ id }) => setCoverId(id === coverId ? null : id)} /></div>
        </fieldset>
      )}
      <p className="break-keep leading-relaxed text-muted-foreground">안쪽은 비어 있어요. 앨범의 사진과 글을 원하는 것만 골라 넣어 보세요.</p>
      {error && <p role="alert" className="break-keep font-bold text-destructive">{error}</p>}
      <Button className="h-12 w-full px-10 text-base font-bold md:w-auto" disabled={pending}>{pending ? "만드는 중…" : "책 만들기"}</Button>
    </form>
  );
}
