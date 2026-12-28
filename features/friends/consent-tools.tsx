"use client";

import { useState, useTransition } from "react";
import { albumThumb } from "@/features/editor/element-view";
import { PermissionChecks } from "@/features/memories/sharing-fields";
import type { Defaults } from "@/lib/consent";
import type { PrintAsk } from "@/lib/supabase/database.types";
import { ActionButton } from "./action-button";
import { answerPrintAsk, setDefaults } from "./actions";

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
      <PermissionChecks all value={value} onChange={change} />
      {error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{error}</p>}
    </fieldset>
  );
}

/** Others want to print books with your photos in them. */
export const PrintAsks = ({ albumId, asks }: { albumId: string; asks: PrintAsk[] }) => (
  <ul aria-label="인쇄 허락 요청" className="mt-6 divide-y rounded-2xl bg-secondary px-5">
    {asks.map((ask) => (
      <li key={ask.book_id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
        <div className="min-w-0 flex-1 basis-64">
          <p className="break-keep font-bold [overflow-wrap:anywhere]">{ask.asked_by}님이 ‘{ask.title}’ 종이책에 내 기록 {ask.memories}개를 담고 싶어 해요.</p>
          <p className="mt-1 break-keep text-sm text-muted-foreground">인쇄한 책에서는 뺄 수 없어요.</p>
          {ask.photos.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- private photos */}
              {ask.photos.slice(0, 6).map((id) => <img key={id} src={albumThumb(id)} alt="" className="size-14 rounded-[2px] object-cover" />)}
              {ask.photos.length > 6 && <span className="self-end text-sm text-muted-foreground">외 {ask.photos.length - 6}장</span>}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <ActionButton label="허락하기" name={`${ask.title} 허락하기`} variant="default" className="px-5" done="인쇄를 허락했어요." run={() => answerPrintAsk(albumId, ask.book_id, true)} />
          <ActionButton label="거절" name={`${ask.title} 거절`} className="bg-card" run={() => answerPrintAsk(albumId, ask.book_id, false)} />
        </div>
      </li>
    ))}
  </ul>
);
