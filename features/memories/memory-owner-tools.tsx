"use client";

import { useRouter } from "next/navigation";
import { Fragment, type FormEvent, useRef, useState, useTransition } from "react";
import { LeaveGuard } from "@/components/leave-guard";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { type Memory, type Sharing, formatDay } from "@/lib/memories";
import { deleteMemory, editMemory } from "./actions";
import { MemoryFields } from "./memory-fields";
import { type EditPhoto, MemoryPhotos, kept } from "./memory-photos";
import { SharingFields } from "./sharing-fields";
import { SIGNED_OUT, SignedOut, uploadPhoto } from "./upload-photo";

/** The author's own words, with ways to change or delete them. */
export function OwnMemoryText({ memory, gift }: { memory: Memory; /** May it be seen in gifts? Undefined while the database cannot keep it. */ gift?: boolean }) {
  const { id, album_id: albumId, revision } = memory;
  const sharing: Sharing = { visibility: memory.visibility, digital_consent: memory.digital_consent, print_consent: memory.print_consent, ...(gift !== undefined && { gift_consent: gift }) };
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<{ caption: string; day: string; sharing: Sharing; photos: EditPhoto[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [sent, setSent] = useState<string | null>(null);
  const samePhotos = !draft || (draft.photos.length === memory.photos.length && draft.photos.every((one, i) => one.key === memory.photos[i].id));
  const changed = !!draft && (!samePhotos || draft.caption !== memory.caption || draft.day !== (memory.occurred_on ?? "") || JSON.stringify(draft.sharing) !== JSON.stringify(sharing));
  const OFFLINE = "연결이 끊겼어요. 다시 시도해 주세요.";

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError(null);
    start(async () => {
      let assetIds: string[] | undefined;
      try {
        if (!samePhotos) {
          assetIds = [];
          const fresh = draft.photos.filter((one) => "blob" in one && !one.assetId).length;
          let count = 0;
          for (const one of draft.photos) {
            if ("photo" in one) { assetIds.push(one.photo.id); continue; }
            if (!one.assetId) setSent(`사진 올리는 중 ${++count}/${fresh}`);
            // Photos that already arrived are not sent again after a retry.
            const result = one.assetId ? { assetId: one.assetId } : await uploadPhoto(albumId, one.blob);
            if (!result.assetId) return setError(`${"error" in result && result.error ? result.error : "사진을 올리지 못했어요"}. 다시 시도하거나 그 사진을 빼고 저장해 주세요.`);
            const { assetId } = result;
            assetIds.push(assetId);
            setDraft((now) => now && { ...now, photos: now.photos.map((other) => (other.key === one.key ? { ...other, assetId } : other)) });
          }
        }
      } catch (problem) {
        return setError(problem instanceof SignedOut ? SIGNED_OUT : OFFLINE);
      } finally {
        setSent(null);
      }
      const result = await editMemory({ id, albumId, revision, caption: draft.caption, occurred_on: draft.day || null, ...draft.sharing, assetIds }).catch(() => ({ error: OFFLINE }));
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
        <MemoryPhotos photos={draft.photos} onChange={(change) => setDraft((now) => now && { ...now, photos: change(now.photos) })} disabled={pending} />
        <MemoryFields caption={draft.caption} onCaption={(caption) => setDraft({ ...draft, caption })} day={draft.day} onDay={(day) => setDraft({ ...draft, day })} disabled={pending} />
        <SharingFields kept={sharing} value={draft.sharing} onChange={(sharing) => setDraft({ ...draft, sharing })} disabled={pending} />
        {problem}
        <div className="flex gap-3">
          <Button size="lg" className="px-8" busy={pending}>{pending ? sent ?? "저장하는 중…" : "저장"}</Button>
          <Button type="button" variant="outline" size="lg" disabled={pending} onClick={() => { setDraft(null); setError(null); }}>취소</Button>
        </div>
        <LeaveGuard when={changed} title="고치던 기록을 두고 나갈까요?" text="바꾼 내용은 저장되지 않아요." />
      </form>
    );
  }
  return (
    <>
      <MemoryText memory={memory} />
      {memory.digital_consent ? (
        <>
        <p className="mt-6 break-keep text-sm font-bold">다른 멤버가 만든 책에 쓰기</p>
        <dl className="mt-1 grid w-fit grid-cols-[auto_auto] gap-x-5 gap-y-1 text-sm">
          {([["종이책 인쇄", memory.print_consent], ["선물 링크", gift]] as const).map(([what, on]) => on !== undefined && <Fragment key={what}><dt className="text-muted-foreground">{what}</dt><dd>{on ? "허락함" : "허락 안 함"}</dd></Fragment>)}
        </dl>
        {(!memory.print_consent || gift === false) && <p className="mt-2 break-keep text-sm text-muted-foreground">내가 만든 책에는 들어가요.</p>}
        </>
      ) : <p className="mt-6 break-keep text-sm text-muted-foreground">다른 멤버는 책에 담을 수 없는 기록이에요.</p>}
      <div className="mt-6 flex gap-5 text-sm">
        <button type="button" className="min-h-11 cursor-pointer font-bold text-primary underline underline-offset-4" onClick={() => setDraft({ caption: memory.caption, day: memory.occurred_on ?? "", sharing, photos: kept(memory.photos) })}>수정하기</button>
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
