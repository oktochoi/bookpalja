"use client";

import { useState, useTransition } from "react";
import { ShareLink } from "@/components/share-link";
import { Button } from "@/components/ui/button";
import { ActionButton } from "./action-button";
import { closeInvite, createInvite } from "./actions";

/** `until` is when the current link stops working; null when there is none. */
export function InviteLink({ albumId, albumTitle, until }: { albumId: string; albumTitle: string; until: string | null }) {
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const shown = until ? link : null; // closed elsewhere: do not offer a dead link

  const make = () =>
    start(async () => {
      setError(undefined);
      const result = await createInvite(albumId).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요.", token: undefined }));
      if (!result.token) return setError(result.error);
      setLink(`${window.location.origin}/invite/${result.token}`);
    });

  return (
    <section aria-labelledby="invite" className="rounded-[20px] bg-card p-5 md:p-7">
      <h2 id="invite" className="text-lg font-bold">친구 초대</h2>
      {shown ? (
        <>
          <p className="mt-1 break-keep text-sm text-muted-foreground">이 링크는 지금만 보여요. {until}까지 쓸 수 있고, 들어온 친구는 내가 승인해야 앨범을 봐요.</p>
          <ShareLink link={shown} label="초대 링크" title={albumTitle} text={`'${albumTitle}' 앨범에 초대할게요.`} />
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
      {error && <p role="alert" className="mt-3 break-keep font-bold text-destructive">{error}</p>}
    </section>
  );
}
