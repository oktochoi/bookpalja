"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { type Memory, type Sharing, formatDay } from "@/lib/memories";
import { deleteMemory, editMemory } from "./actions";
import { MemoryFields } from "./memory-fields";
import { SharingFields } from "./sharing-fields";

/** The author's own words, with ways to change or delete them. */
export function OwnMemoryText({ memory, askConsent }: { memory: Memory; askConsent: boolean }) {
  const { id, album_id: albumId, revision } = memory;
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<{ caption: string; day: string; sharing: Sharing } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const OFFLINE = "연결이 끊겼어요. 다시 시도해 주세요.";

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError(null);
    start(async () => {
      const result = await editMemory({ id, albumId, revision, caption: draft.caption, occurred_on: draft.day || null, ...draft.sharing }).catch(() => ({ error: OFFLINE }));
      if (result.error) return setError(result.error);
      setDraft(null);
      router.refresh();
    });
  }
  function remove() {
    setError(null);
    start(async () => {
      const result = await deleteMemory(albumId, id);
      if (result?.error) setError(result.error);
      dialogRef.current?.close();
    });
  }

  const problem = error && <p role="alert" className="break-keep font-bold text-destructive">{error}</p>;
  if (draft) {
    return (
      <form onSubmit={save} className="space-y-6">
        <MemoryFields caption={draft.caption} onCaption={(caption) => setDraft({ ...draft, caption })} day={draft.day} onDay={(day) => setDraft({ ...draft, day })} disabled={pending} />
        <SharingFields value={draft.sharing} onChange={(sharing) => setDraft({ ...draft, sharing })} askConsent={askConsent} disabled={pending} />
        {problem}
        <div className="flex gap-3">
          <Button className="h-12 px-8 text-base font-bold" disabled={pending}>{pending ? "저장하는 중…" : "저장"}</Button>
          <Button type="button" variant="outline" className="h-12 px-6 text-base" disabled={pending} onClick={() => { setDraft(null); setError(null); }}>취소</Button>
        </div>
      </form>
    );
  }
  return (
    <>
      <MemoryText memory={memory} />
      {askConsent && memory.visibility === "members" && <p className="mt-6 text-sm text-muted-foreground">책에 담기: {memory.print_consent ? "디지털과 인쇄 모두 동의" : memory.digital_consent ? "디지털만 동의" : "동의 안 함"}</p>}
      <div className="mt-6 flex gap-5 text-sm">
        <button type="button" className="min-h-11 cursor-pointer font-bold text-primary underline underline-offset-4" onClick={() => setDraft({ caption: memory.caption, day: memory.occurred_on ?? "", sharing: { visibility: memory.visibility, digital_consent: memory.digital_consent, print_consent: memory.print_consent } })}>수정하기</button>
        <button type="button" className="min-h-11 cursor-pointer underline underline-offset-4" onClick={() => dialogRef.current?.showModal()}>삭제</button>
      </div>
      {problem}
      <dialog ref={dialogRef} aria-labelledby="delete-title" className="w-[min(400px,calc(100vw-40px))] rounded-[20px] bg-card p-6 text-foreground backdrop:bg-black/45">
        <h2 id="delete-title" className="text-xl font-bold">이 기록을 지울까요?</h2>
        <p className="mt-2 break-keep leading-relaxed text-muted-foreground">{memory.photos.length ? "사진과 글이 함께 지워지고 되돌릴 수 없어요." : "글이 지워지고 되돌릴 수 없어요."} 이 기록을 담은 책에서도 빠져요. 이미 받은 PDF와 신청한 인쇄 주문에서는 빠지지 않아요.</p>
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="outline" className="h-12 px-6" disabled={pending} onClick={() => dialogRef.current?.close()}>돌아가기</Button>
          <Button type="button" variant="destructive" className="h-12 px-6 font-bold" disabled={pending} onClick={remove}>{pending ? "지우는 중…" : "지우기"}</Button>
        </div>
      </dialog>
    </>
  );
}

export function MemoryText({ memory }: { memory: Memory }) {
  return (
    <>
      <h1 className="text-lg font-bold">{formatDay(memory.occurred_on)}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{memory.author_name ?? "알 수 없음"}{memory.visibility === "private" ? " · 나만 보기" : " · 함께 보기"}</p>
      {memory.caption && <p className="mt-6 whitespace-pre-line break-keep text-lg leading-relaxed [overflow-wrap:anywhere]">{memory.caption}</p>}
    </>
  );
}
