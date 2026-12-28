"use client";

import { useState, useTransition } from "react";
import { ShareLink } from "@/components/share-link";
import { Button } from "@/components/ui/button";
import { invitedTo } from "@/lib/sharing";
import { ActionButton } from "./action-button";
import { closeInvite, createInvite } from "./actions";

const CLOSING = { title: "초대 링크를 끌까요?", text: "보낸 링크가 더 이상 열리지 않아요. 이미 들어온 멤버는 그대로예요.", label: "링크 끄기", tone: "default" as const };

/** `until` is when the current link stops working, null when there is none; `link` is unknown for old ones. */
export function InviteLink({ albumId, albumTitle, myName, until, link }: { albumId: string; albumTitle: string; myName: string; until: string | null; link: string | null }) {
  // Only until the SQL that keeps links is applied: then the page itself knows it.
  const [made, setMade] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const shown = until ? (link ?? made) : null; // closed elsewhere: do not offer a dead link

  const make = async () => {
    const result = await createInvite(albumId);
    if (result.token) setMade(`${window.location.origin}/invite/${result.token}`);
    return result;
  };
  const makeFirst = () =>
    start(async () => {
      setError(undefined);
      setError((await make().catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }))).error);
    });

  return (
    <section aria-labelledby="invite" className="border-t pt-6">
      <h2 id="invite" className="text-lg font-bold">멤버 초대</h2>
      {shown ? (
        <>
          <p className="mt-1 break-keep text-sm text-muted-foreground">{until}까지 쓸 수 있어요. 여러 사람에게 같은 링크를 보내도 돼요. 내가 승인해야 앨범을 볼 수 있어요.</p>
          <ShareLink link={shown} label="초대 링크" title={albumTitle} text={invitedTo(myName, albumTitle)} />
          <div className="mt-2 flex flex-wrap gap-2">
            <ActionButton label="새 링크로 바꾸기" variant="ghost" className="-ml-4" run={make} confirm={{ title: "새 링크로 바꿀까요?", text: "전에 보낸 링크는 더 이상 열리지 않아요. 이미 들어온 멤버는 그대로예요.", label: "바꾸기", tone: "default" }} />
            <ActionButton label="링크 끄기" variant="ghost" run={() => closeInvite(albumId)} done="초대 링크를 껐어요." confirm={CLOSING} />
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 break-keep text-sm text-muted-foreground">
            {until ? `보낸 링크를 ${until}까지 쓸 수 있어요. 새로 만들면 이전 링크는 멈춰요.` : "가입하지 않고 이름만 적어도 돼요. 내가 승인해야 앨범을 볼 수 있어요."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" size="lg" disabled={pending} onClick={makeFirst}>{pending ? "만드는 중…" : until ? "새 링크 만들기" : "초대 링크 만들기"}</Button>
            {until && <ActionButton label="링크 끄기" size="lg" run={() => closeInvite(albumId)} done="초대 링크를 껐어요." confirm={CLOSING} />}
          </div>
        </>
      )}
      {error && <p role="alert" className="mt-3 break-keep font-bold text-destructive">{error}</p>}
    </section>
  );
}
