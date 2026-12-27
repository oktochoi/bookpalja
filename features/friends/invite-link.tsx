"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ActionButton } from "./action-button";
import { closeInvite, createInvite } from "./actions";

/** `until` is when the current link stops working; null when there is none. */
export function InviteLink({ albumId, albumTitle, until }: { albumId: string; albumTitle: string; until: string | null }) {
  const [link, setLink] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const fieldRef = useRef<HTMLInputElement>(null);
  const shown = until ? link : null; // closed elsewhere: do not offer a dead link

  const make = () =>
    start(async () => {
      setNote(null);
      const result = await createInvite(albumId).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요.", token: undefined }));
      if (!result.token) return setNote({ text: result.error ?? "", error: true });
      setLink(`${window.location.origin}/invite/${result.token}`);
    });
  async function copy() {
    try {
      await navigator.clipboard.writeText(link!);
      setNote({ text: "링크를 복사했어요. 친구에게 보내 주세요." });
    } catch {
      // Not available on plain-http addresses and in some in-app browsers.
      fieldRef.current?.select();
      setNote({ text: "자동으로 복사하지 못했어요. 선택된 링크를 길게 눌러 복사해 주세요." });
    }
  }
  async function share() {
    try {
      await navigator.share({ title: albumTitle, text: `'${albumTitle}' 앨범에 초대할게요.`, url: link! });
    } catch {
      // Closing the share sheet also lands here; there is nothing to report.
    }
  }

  return (
    <section aria-labelledby="invite" className="rounded-[20px] bg-card p-5 md:p-7">
      <h2 id="invite" className="text-lg font-bold">친구 초대</h2>
      {shown ? (
        <>
          <p className="mt-1 break-keep text-sm text-muted-foreground">이 링크는 지금만 보여요. {until}까지 쓸 수 있고, 들어온 친구는 내가 승인해야 앨범을 봐요.</p>
          <input ref={fieldRef} readOnly value={shown} aria-label="초대 링크" onFocus={(event) => event.target.select()} className="mt-4 h-12 w-full rounded-md border bg-background px-3 text-sm" />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" className="h-12 px-6 font-bold" onClick={copy}>링크 복사</Button>
            {typeof navigator !== "undefined" && "share" in navigator && <Button type="button" variant="outline" className="h-12 px-6" onClick={share}>공유하기</Button>}
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 break-keep text-sm text-muted-foreground">
            {until ? `보낸 링크를 ${until}까지 쓸 수 있어요. 링크를 잃어버렸다면 새로 만들어 주세요. 그러면 이전 링크는 멈춰요.` : "링크를 만들어 카카오톡이나 문자로 보내세요. 친구는 가입하지 않고 이름만 적어도 돼요. 들어온 친구는 내가 승인해야 앨범을 봐요."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" className="h-12 px-6 font-bold" disabled={pending} onClick={make}>{pending ? "만드는 중…" : until ? "새 링크 만들기" : "초대 링크 만들기"}</Button>
            {until && <ActionButton label="링크 끄기" className="h-12 px-6" run={() => closeInvite(albumId)} />}
          </div>
        </>
      )}
      {note?.text && <p role={note.error ? "alert" : "status"} className={note.error ? "mt-3 break-keep font-bold text-destructive" : "mt-3 break-keep text-sm"}>{note.text}</p>}
    </section>
  );
}
