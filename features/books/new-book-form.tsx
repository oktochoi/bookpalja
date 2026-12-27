"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { albumThumb } from "@/features/editor/element-view";
import { BOOK_TITLE_MAX, type BookMemory, draftMemories } from "@/lib/books";
import { formatDay } from "@/lib/memories";
import { newId } from "@/lib/new-id";
import { DRAFT_MAX_PAGES, draftPageCount } from "@/lib/print/draft-book";
import { cn } from "@/lib/utils";
import { createBookFromAlbum } from "./actions";

type Props = { albumId: string; albumTitle: string; memories: BookMemory[] };

/** Next keeps a visited form alive when you leave; a new visit has to start over. */
export function NewBookForm(props: Props) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

function Form({ albumId, albumTitle, memories }: Props) {
  const idRef = useRef<string | null>(null);
  const [title, setTitle] = useState(albumTitle);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const chosen = useMemo(() => memories.filter((memory) => !left.has(memory.id)), [memories, left]);
  const pages = useMemo(() => draftPageCount(draftMemories(chosen)), [chosen]);
  const tooThick = pages > DRAFT_MAX_PAGES;

  const toggle = (id: string) =>
    setLeft((all) => {
      const next = new Set(all);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await createBookFromAlbum({ id: (idRef.current ??= newId()), albumId, title, memoryIds: chosen.map((memory) => memory.id) })
        .catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <TextField label="책 제목" value={title} onChange={(event) => setTitle(event.target.value)} disabled={pending} autoComplete="off" hint={`${[...title].length}/${BOOK_TITLE_MAX}자`} className="max-w-[480px]" />
      <fieldset disabled={pending} className="min-w-0">
        <legend className="font-bold">책에 담을 기록</legend>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6">
          <p className="break-keep text-sm text-muted-foreground">날짜 순서로 한 쪽씩 배치해 드려요. 만든 다음 자유롭게 옮기고 꾸밀 수 있어요.</p>
          <button type="button" className="min-h-11 cursor-pointer text-sm underline underline-offset-4" onClick={() => setLeft(chosen.length ? new Set(memories.map((memory) => memory.id)) : new Set())}>{chosen.length ? "모두 빼기" : "모두 담기"}</button>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4 lg:grid-cols-5">
          {memories.map((memory) => {
            const on = !left.has(memory.id);
            const [photo] = memory.photos;
            return (
              <li key={memory.id}>
                <label className="block cursor-pointer text-sm">
                  <input type="checkbox" checked={on} onChange={() => toggle(memory.id)} className="peer sr-only" />
                  <span className={cn("relative block aspect-square overflow-hidden rounded-[2px] bg-card ring-offset-2 ring-offset-background peer-focus-visible:ring-2 peer-focus-visible:ring-primary", !on && "opacity-40")}>
                    {photo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- private photo
                      <img src={albumThumb(photo.id)} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="line-clamp-6 whitespace-pre-line break-keep p-4 pr-11 leading-relaxed [overflow-wrap:anywhere]">{memory.caption}</span>
                    )}
                    {memory.photos.length > 1 && <span className="absolute bottom-2 left-2 rounded bg-black/65 px-1.5 py-0.5 text-xs text-white">{memory.photos.length}장</span>}
                    <span aria-hidden className={cn("absolute right-2 top-2 grid size-7 place-items-center rounded-full border-2 border-white text-sm font-bold text-white shadow", on ? "bg-primary" : "bg-black/40")}>{on && "✓"}</span>
                  </span>
                  <span className="mt-2 block">{formatDay(memory.occurred_on)}</span>
                  {photo && memory.caption && <span className="block truncate text-muted-foreground">{memory.caption}</span>}
                  {!memory.print_ok && <span className="block break-keep text-xs text-muted-foreground">{memory.author_name} · 디지털만 동의</span>}
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="sticky bottom-0 -mx-5 border-t bg-background px-5 py-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))]">
        {(error || tooThick) && <p role="alert" className="mb-2 break-keep font-bold text-destructive">{error ?? `${pages}쪽이 돼요. 책은 ${DRAFT_MAX_PAGES}쪽까지라 기록을 조금 줄여 주세요.`}</p>}
        <div className="flex items-center justify-between gap-4">
          <p aria-live="polite" className="text-sm">{chosen.length ? `기록 ${chosen.length}개 · ${pages}쪽` : "담은 기록이 없어요"}</p>
          <Button className="h-12 px-8 text-base font-bold" disabled={pending || !chosen.length || tooThick}>{pending ? "만드는 중…" : "책 만들기"}</Button>
        </div>
      </div>
    </form>
  );
}
