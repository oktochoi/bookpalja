"use client";

import { useState, useTransition } from "react";
import { ShareLink } from "@/components/share-link";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/features/friends/action-button";
import { GIFT_MESSAGE_MAX } from "@/lib/sharing";
import { createGift, sendAgain, shareWithFriends, takeBackGift } from "./actions";

export const ShareWithFriends = ({ bookId, on }: { bookId: string; on: boolean }) => (
  <ActionButton label={on ? "그만 보여주기" : "친구들에게 보여주기"} className="h-12 px-6" run={() => shareWithFriends(bookId, !on)} />
);

export const SendAgain = ({ bookId }: { bookId: string }) => <ActionButton label="바뀐 내용 보내기" variant="default" className="h-11 px-5 font-bold" run={() => sendAgain(bookId)} />;

type GiftProps = { bookId: string; title: string; /** Null when no link works now. */ until: string | null; readers: number; given: boolean };

export function GiftLink({ bookId, title, until, readers, given }: GiftProps) {
  const [link, setLink] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const shown = until ? link : null; // taken back elsewhere: do not offer a dead link
  const make = () =>
    start(async () => {
      setError(undefined);
      const result = await createGift(bookId, message).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요.", token: undefined }));
      if (!result.token) return setError(result.error);
      setLink(`${window.location.origin}/gift/${result.token}`);
    });
  return (
    <section aria-labelledby="gift" className="rounded-[20px] bg-card p-5 md:p-7">
      <h2 id="gift" className="text-lg font-bold">링크로 선물하기</h2>
      {shown ? (
        <>
          <p className="mt-1 break-keep text-sm leading-relaxed text-muted-foreground">이 링크는 지금만 보여요. {until}까지 열 수 있고, 링크를 가진 사람은 누구나 책을 볼 수 있어요. 앨범은 보이지 않아요.</p>
          <ShareLink link={shown} label="선물 링크" title={title} text={`'${title}' 책을 선물할게요.`} />
        </>
      ) : (
        <>
          <p className="mt-1 break-keep text-sm leading-relaxed text-muted-foreground">
            {until ? `보낸 링크를 ${until}까지 열 수 있어요. 새로 만들면 이전 링크는 멈추지만, 이미 연 사람은 계속 볼 수 있어요.` : "링크를 받은 사람은 가입하지 않아도 책을 볼 수 있어요. 앨범은 보이지 않아요."}
          </p>
          <label className="mt-4 block text-sm font-bold">
            함께 보낼 한마디 <span className="font-normal text-muted-foreground">(선택)</span>
            <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={GIFT_MESSAGE_MAX} rows={3} disabled={pending} className="mt-2 block w-full rounded-md border bg-background p-3 text-base font-normal" />
          </label>
          <Button type="button" className="mt-3 h-12 px-6 font-bold" disabled={pending} onClick={make}>{pending ? "만드는 중…" : until ? "새 선물 링크 만들기" : "선물 링크 만들기"}</Button>
        </>
      )}
      {error && <p role="alert" className="mt-3 break-keep font-bold text-destructive">{error}</p>}
      {given && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-sm">{readers ? `지금까지 ${readers}명이 열었어요.` : "아직 아무도 열지 않았어요."}</p>
          <ActionButton
            label="선물 거두기"
            run={() => takeBackGift(bookId)}
            confirm={{ title: "선물을 거둘까요?", text: "링크가 멈추고, 이미 연 사람도 더 이상 책을 볼 수 없어요.", label: "거두기" }}
          />
        </div>
      )}
    </section>
  );
}
