"use client";

import { useRouter } from "next/navigation";
import { Fragment, type FormEvent, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { type Memory, type Sharing, formatDay } from "@/lib/memories";
import { deleteMemory, editMemory } from "./actions";
import { MemoryFields } from "./memory-fields";
import { SharingFields } from "./sharing-fields";

/** The author's own words, with ways to change or delete them. */
export function OwnMemoryText({ memory, gift }: { memory: Memory; /** May it be seen in gifts? Undefined while the database cannot keep it. */ gift?: boolean }) {
  const { id, album_id: albumId, revision } = memory;
  const sharing: Sharing = { visibility: memory.visibility, digital_consent: memory.digital_consent, print_consent: memory.print_consent, ...(gift !== undefined && { gift_consent: gift }) };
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
        <SharingFields kept={sharing} value={draft.sharing} onChange={(sharing) => setDraft({ ...draft, sharing })} disabled={pending} />
        {problem}
        <div className="flex gap-3">
          <Button size="lg" className="px-8" disabled={pending}>{pending ? "저장하는 중…" : "저장"}</Button>
          <Button type="button" variant="outline" size="lg" disabled={pending} onClick={() => { setDraft(null); setError(null); }}>취소</Button>
        </div>
      </form>
    );
  }
  return (
    <>
      <MemoryText memory={memory} />
      {memory.digital_consent ? (
        <dl className="mt-6 grid w-fit grid-cols-[auto_auto] gap-x-5 gap-y-1 text-sm">
          {([["종이책에 담기", memory.print_consent], ["링크로 선물하기", gift]] as const).map(([what, on]) => on !== undefined && <Fragment key={what}><dt className="text-muted-foreground">{what}</dt><dd>{on ? "허락함" : "허락 안 함"}</dd></Fragment>)}
        </dl>
      ) : <p className="mt-6 break-keep text-sm text-muted-foreground">다른 멤버는 책에 담을 수 없는 기록이에요.</p>}
      <div className="mt-6 flex gap-5 text-sm">
        <button type="button" className="min-h-11 cursor-pointer font-bold text-primary underline underline-offset-4" onClick={() => setDraft({ caption: memory.caption, day: memory.occurred_on ?? "", sharing })}>수정하기</button>
        <button type="button" className="min-h-11 cursor-pointer underline underline-offset-4" onClick={() => dialogRef.current?.showModal()}>삭제</button>
      </div>
      {problem}
      <ConfirmDialog
        dialogRef={dialogRef}
        title="이 기록을 지울까요?"
        text={`${memory.photos.length ? "사진과 글이 함께 지워지고 되돌릴 수 없어요." : "글이 지워지고 되돌릴 수 없어요."} 이 기록을 담은 책에서도 빠져요. 이미 받은 PDF와 신청한 인쇄 주문에서는 빠지지 않아요.`}
        label="지우기"
        busyLabel="지우는 중…"
        busy={pending}
        onConfirm={remove}
      />
    </>
  );
}

export function MemoryText({ memory }: { memory: Memory }) {
  return (
    <>
      <h1 className="text-lg font-bold">{formatDay(memory.occurred_on)}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{memory.author_name ?? "알 수 없음"}{memory.visibility === "private" && " · 나만 보기"}</p>
      {memory.caption && <p className="mt-6 whitespace-pre-line break-keep text-lg leading-relaxed [overflow-wrap:anywhere]">{memory.caption}</p>}
    </>
  );
}
