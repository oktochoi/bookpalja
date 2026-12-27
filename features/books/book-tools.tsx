"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type RefObject, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TextField } from "@/components/ui/text-field";
import { BOOK_TITLE_MAX } from "@/lib/books";
import { deleteBook, renameBook } from "./actions";

type Book = { id: string; albumId: string; title: string };
type DialogProps = { book: Book; dialogRef: RefObject<HTMLDialogElement | null> };
const OFFLINE = { error: "연결이 끊겼어요. 다시 시도해 주세요." };
const dialogClass = "w-[min(420px,calc(100vw-40px))] rounded-[20px] bg-card p-6 text-base text-foreground backdrop:bg-black/45";

function RenameDialog({ book, dialogRef }: DialogProps) {
  const [title, setTitle] = useState(book.title);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  function submit(event: FormEvent) {
    event.preventDefault();
    start(async () => {
      const result = await renameBook(book.albumId, book.id, title).catch(() => OFFLINE);
      setError(result.error);
      if (!result.error) dialogRef.current?.close();
    });
  }
  return (
    <dialog ref={dialogRef} aria-label="책 제목 바꾸기" className={dialogClass}>
      <form onSubmit={submit}>
        <h2 className="text-xl font-bold">책 제목 바꾸기</h2>
        <TextField className="mt-4" label="새 제목" value={title} onChange={(event) => setTitle(event.target.value)} disabled={pending} autoComplete="off" error={error} hint={`${[...title].length}/${BOOK_TITLE_MAX}자`} />
        <p className="mt-3 break-keep text-sm text-muted-foreground">책장에 보이는 이름이에요. 표지에 적힌 글자는 책을 열어 따로 고쳐 주세요.</p>
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="outline" className="h-12 px-6" disabled={pending} onClick={() => dialogRef.current?.close()}>돌아가기</Button>
          <Button className="h-12 px-6 font-bold" disabled={pending}>{pending ? "바꾸는 중…" : "바꾸기"}</Button>
        </div>
      </form>
    </dialog>
  );
}

function DeleteDialog({ book, dialogRef, leave }: DialogProps & { leave: boolean }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const remove = () =>
    start(async () => {
      const result = await deleteBook(book.albumId, book.id, leave).catch(() => OFFLINE);
      setError(result?.error);
    });
  return (
    <dialog ref={dialogRef} aria-label="책 지우기" className={dialogClass}>
      <h2 className="break-keep text-xl font-bold [overflow-wrap:anywhere]">‘{book.title}’ 책을 지울까요?</h2>
      <p className="mt-2 break-keep leading-relaxed text-muted-foreground">꾸민 내용이 사라지고 되돌릴 수 없어요. 앨범의 사진과 글, 이미 신청한 인쇄 주문은 그대로 남아요. 이 책을 공유했다면 받은 사람도 더 이상 볼 수 없어요.</p>
      {error && <p role="alert" className="mt-3 break-keep font-bold text-destructive">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <Button type="button" variant="outline" className="h-12 px-6" disabled={pending} onClick={() => dialogRef.current?.close()}>돌아가기</Button>
        <Button type="button" variant="destructive" className="h-12 px-6 font-bold" disabled={pending} onClick={remove}>{pending ? "지우는 중…" : "지우기"}</Button>
      </div>
    </dialog>
  );
}

/** The "⋯" next to a book on a shelf. */
export function BookMenu({ book }: { book: Book }) {
  const renameRef = useRef<HTMLDialogElement>(null);
  const deleteRef = useRef<HTMLDialogElement>(null);
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="-mr-2 size-11 shrink-0" aria-label={`${book.title} 관리`}><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44 text-foreground">
          <DropdownMenuItem className="min-h-11 cursor-pointer text-base" onSelect={() => renameRef.current?.showModal()}>제목 바꾸기</DropdownMenuItem>
          <DropdownMenuItem asChild className="min-h-11 cursor-pointer text-base"><Link href={`/books/${book.id}/share`}>공유하기</Link></DropdownMenuItem>
          <DropdownMenuItem asChild className="min-h-11 cursor-pointer text-base"><Link href={`/books/${book.id}/order`}>인쇄 주문하기</Link></DropdownMenuItem>
          <DropdownMenuItem className="min-h-11 cursor-pointer text-base text-destructive focus:text-destructive" onSelect={() => deleteRef.current?.showModal()}>책 지우기</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <RenameDialog key={book.title} book={book} dialogRef={renameRef} />
      <DeleteDialog book={book} dialogRef={deleteRef} leave={false} />
    </>
  );
}

/** The same at the end of the editor's settings. */
export function BookTools({ book }: { book: Book }) {
  const renameRef = useRef<HTMLDialogElement>(null);
  const deleteRef = useRef<HTMLDialogElement>(null);
  const link = "min-h-11 cursor-pointer underline underline-offset-4";
  return (
    <section aria-label="책 관리" className="flex flex-wrap gap-x-5 border-t pt-5">
      <button type="button" className={link} onClick={() => renameRef.current?.showModal()}>제목 바꾸기</button>
      <button type="button" className={`${link} text-destructive`} onClick={() => deleteRef.current?.showModal()}>이 책 지우기</button>
      <RenameDialog key={book.title} book={book} dialogRef={renameRef} />
      <DeleteDialog book={book} dialogRef={deleteRef} leave />
    </section>
  );
}
