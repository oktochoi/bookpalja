"use client";

import { X } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/button";
import { COVER_STYLES } from "@/components/book-cover";

const HELP = [
  [COVER_STYLES.classic, "색과 이름만으로 만들어요."],
  [COVER_STYLES.photo, "이름 아래에 사진 한 장을 넣어요."],
  [COVER_STYLES.polaroid, "즉석 사진처럼 한 장을 붙여요."],
  [COVER_STYLES.full, "사진 한 장이 표지를 채우고, 고른 색은 책등에 남아요."],
  [COVER_STYLES.collage, "사진 2~4장을 함께 놓아요."],
  [COVER_STYLES.custom, "사진 모양과 이름의 자리를 직접 정해요."],
  ["표지 사진을 보는 사람", "내가 승인한 사람만 볼 수 있어요. 초대 링크에는 앨범 이름과 표지 색, 초대한 사람의 이름만 보여요."],
  ["책 표지와 달라요", "여기서 만드는 것은 책장에 놓일 앨범 표지예요. 인쇄할 책의 표지는 책을 만들 때 따로 꾸며요."],
] as const;

export function CoverHelp({ onClose }: { onClose: () => void }) {
  return (
    <Dialog label="표지 도움말" onClose={onClose}>
      <div className="-mr-3 -mt-3 flex items-center justify-between"><h2 className="text-xl font-bold">표지 도움말</h2><IconButton label="닫기" onClick={onClose}><X /></IconButton></div>
      <dl className="mt-2 space-y-3">
        {HELP.map(([term, text]) => <div key={term}><dt className="font-bold">{term}</dt><dd className="break-keep text-sm leading-relaxed text-muted-foreground">{text}</dd></div>)}
      </dl>
    </Dialog>
  );
}
