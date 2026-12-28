"use client";

import { useState, useTransition } from "react";
import { PrivatePhoto } from "@/components/private-photo";
import { albumThumb } from "@/features/editor/element-view";
import { GiftCheck } from "@/features/memories/sharing-fields";
import type { Defaults } from "@/lib/consent";
import type { PrintAsk } from "@/lib/supabase/database.types";
import { ActionButton } from "./action-button";
import { answerAsk, setDefaults } from "./actions";

/** Saved as soon as it is changed. */
export function MyDefaults({ albumId, answers }: { albumId: string; answers: Defaults }) {
  const [value, setValue] = useState(answers);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const change = (next: Defaults) => {
    const before = value;
    setValue(next);
    start(async () => {
      const result = await setDefaults(albumId, next).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      setError(result.error);
      if (result.error) setValue(before);
    });
  };
  return (
    <fieldset disabled={pending} className="mt-1">
      <legend className="sr-only">앞으로 올리는 사진</legend>
      <GiftCheck checked={!!value.gift} onChange={(gift) => change({ print: true, gift })} />
      {error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{error}</p>}
    </fieldset>
  );
}

const KINDS = {
  print: {
    list: "인쇄 허락 요청", button: "", done: "인쇄를 허락했어요.",
    wish: (ask: PrintAsk) => `${ask.asked_by}님이 ‘${ask.title}’ 종이책에 내 기록 ${ask.memories}개를 담고 싶어 해요.`,
    note: "인쇄한 책에서는 뺄 수 없어요.",
  },
  gift: {
    list: "선물 허락 요청", button: "선물 ", done: "선물에 보이는 것을 허락했어요.",
    wish: (ask: PrintAsk) => `${ask.asked_by}님이 ‘${ask.title}’ 책을 선물할 때 내 기록 ${ask.memories}개도 보여 주고 싶어 해요.`,
    note: "허락하면 선물 링크를 받은 앨범 밖의 사람도 볼 수 있어요. 기록의 ‘수정하기’에서 다시 바꿀 수 있어요.",
  },
};
/** Others want to print books with your photos in them, or to give them away. */
export const Asks = ({ kind, albumId, asks }: { kind: keyof typeof KINDS; albumId: string; asks: PrintAsk[] }) => (
  <ul aria-label={KINDS[kind].list} className="mt-6 divide-y rounded-2xl bg-secondary px-5">
    {asks.map((ask) => (
      <li key={ask.book_id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
        <div className="min-w-0 flex-1 basis-64">
          <p className="break-keep font-bold [overflow-wrap:anywhere]">{KINDS[kind].wish(ask)}</p>
          <p className="mt-1 break-keep text-sm text-muted-foreground">{KINDS[kind].note}</p>
          {ask.photos.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {ask.photos.slice(0, 6).map((id) => <PrivatePhoto key={id} src={albumThumb(id)} alt="" className="size-14 rounded-[2px] object-cover" />)}
              {ask.photos.length > 6 && <span className="self-end text-sm text-muted-foreground">외 {ask.photos.length - 6}장</span>}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <ActionButton label="허락하기" name={`${ask.title} ${KINDS[kind].button}허락하기`} variant="default" className="px-5" done={KINDS[kind].done} run={() => answerAsk(kind, albumId, ask.book_id, true)} />
          <ActionButton label="거절" name={`${ask.title} ${KINDS[kind].button}거절`} className="bg-card" run={() => answerAsk(kind, albumId, ask.book_id, false)} />
        </div>
      </li>
    ))}
  </ul>
);
