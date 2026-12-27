"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { BOOK_TITLE_MAX } from "@/lib/books";
import { newId } from "@/lib/new-id";
import { createBook } from "./actions";

type Props = { albumId: string; albumTitle: string };

/** Next keeps a visited form alive when you leave; a new visit has to start over. */
export function NewBookForm(props: Props) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

function Form({ albumId, albumTitle }: Props) {
  const idRef = useRef<string | null>(null);
  const [title, setTitle] = useState(albumTitle);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await createBook({ id: (idRef.current ??= newId()), albumId, title }).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      if (result?.error) setError(result.error);
    });
  }
  return (
    <form onSubmit={submit} className="max-w-[480px] space-y-6">
      <TextField label="책 제목" value={title} onChange={(event) => setTitle(event.target.value)} disabled={pending} autoComplete="off" hint={`${[...title].length}/${BOOK_TITLE_MAX}자`} />
      <p className="break-keep leading-relaxed text-muted-foreground">표지에 제목만 적힌 8쪽짜리 빈 책으로 시작해요. 앨범의 사진과 글은 원하는 것만 골라 넣을 수 있어요.</p>
      {error && <p role="alert" className="break-keep font-bold text-destructive">{error}</p>}
      <Button className="h-12 w-full px-10 text-base font-bold md:w-auto" disabled={pending}>{pending ? "만드는 중…" : "책 만들기"}</Button>
    </form>
  );
}
