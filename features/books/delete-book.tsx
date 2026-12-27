"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteBook } from "./actions";

export function DeleteBook({ albumId, bookId }: { albumId: string; bookId: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const remove = () =>
    start(async () => {
      const result = await deleteBook(albumId, bookId).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      if (result?.error) setError(result.error);
    });
  return (
    <section className="border-t pt-5">
      <button type="button" className="min-h-11 cursor-pointer text-destructive underline underline-offset-4" onClick={() => dialogRef.current?.showModal()}>이 책 지우기</button>
      <dialog ref={dialogRef} aria-labelledby="delete-book" className="w-[min(400px,calc(100vw-40px))] rounded-[20px] bg-card p-6 text-base text-foreground backdrop:bg-black/45">
        <h2 id="delete-book" className="text-xl font-bold">이 책을 지울까요?</h2>
        <p className="mt-2 break-keep leading-relaxed text-muted-foreground">꾸민 내용이 사라지고 되돌릴 수 없어요. 앨범의 사진과 글은 그대로 남아요.</p>
        {error && <p role="alert" className="mt-3 break-keep font-bold text-destructive">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="outline" className="h-12 px-6" disabled={pending} onClick={() => dialogRef.current?.close()}>돌아가기</Button>
          <Button type="button" variant="destructive" className="h-12 px-6 font-bold" disabled={pending} onClick={remove}>{pending ? "지우는 중…" : "지우기"}</Button>
        </div>
      </dialog>
    </section>
  );
}
