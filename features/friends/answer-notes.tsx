"use client";

import { X } from "lucide-react";
import { useState, useTransition } from "react";
import { IconButton } from "@/components/ui/button";
import { forgetAnswer } from "./actions";

type Answer = { album_id: string; title: string; answer: "rejected" | "removed" };

/** Why an album is not on the shelf, until it is put away. */
export function AnswerNotes({ answers }: { answers: Answer[] }) {
  const [gone, setGone] = useState<string[]>([]);
  const [, start] = useTransition();
  const shown = answers.filter((one) => !gone.includes(one.album_id + one.answer));
  if (!shown.length) return null;
  const away = ({ album_id, answer }: Answer) => {
    setGone((before) => [...before, album_id + answer]);
    // Not put away after all: it is there again on the next visit.
    start(async () => { await forgetAnswer(album_id).catch(() => {}); });
  };
  return (
    <ul aria-label="앨범에서 온 답" className="mt-6 divide-y rounded-2xl bg-secondary px-5">
      {shown.map((one) => (
        <li key={one.album_id} className="flex items-start justify-between gap-3 py-3">
          <p className="break-keep py-2 leading-relaxed [overflow-wrap:anywhere]">{one.answer === "rejected"
            ? `‘${one.title}’ 앨범 참여 요청이 승인되지 않았어요. 잘못된 것 같으면 초대한 사람에게 물어봐 주세요.`
            : `‘${one.title}’ 앨범의 멤버에서 빠져서 더 이상 볼 수 없어요. 잘못된 것 같으면 방장에게 물어봐 주세요.`}</p>
          <IconButton label={`${one.title} 알림 닫기`} className="-mr-2" onClick={() => away(one)}><X /></IconButton>
        </li>
      ))}
    </ul>
  );
}
