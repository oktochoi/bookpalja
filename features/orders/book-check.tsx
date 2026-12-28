"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { PrivatePhoto } from "@/components/private-photo";
import { Button } from "@/components/ui/button";
import { albumThumb } from "@/features/editor/element-view";
import { ActionButton } from "@/features/friends/action-button";
import { type Found, type PrintProblems, canPrint, worthALook } from "@/lib/print/check";
import { askToPrint } from "./actions";

export type Refused = {
  name: string;
  parts: Found[];
  /** How many memories the parts come from: what the person is asked about. */
  memories: number;
  /** Null: not asked yet, or this database cannot ask. */
  answer: "waiting" | "declined" | null;
  /** Someone who left the album cannot be asked. */
  here: boolean;
};
type Props = {
  bookId: string;
  /** A changed book is looked at again. */
  revision: number;
  /** For the page a part is on. */
  pageNames: Record<number, string>;
  problems: PrintProblems;
  refused: Refused[];
  /** Whether permission can be asked for here. */
  canAsk: boolean;
  /** The order itself, once the book is fine. */
  children: ReactNode;
};

/** Kinds of trouble, each told once however many parts have it. */
const LOOKS: Record<Exclude<Found["code"], "gone" | "no-print-consent">, string> = {
  "empty-frame": "사진이 빠지고 빈 액자만 남았어요",
  "text-outside": "글자가 종이 밖에서 잘려요",
  "text-overflow": "글이 상자를 넘쳐요",
  "missing-glyph": "인쇄할 수 없는 글자가 있어요",
  "text-on-fold": "글자가 접는 선에 걸려요",
  "low-resolution": "인쇄하면 흐릴 수 있어요",
  "image-stretched": "사진 비율이 달라요",
  "short-bleed": "가장자리에 흰 선이 남을 수 있어요. 종이 밖까지 넓혀 주세요",
};

export function BookCheck(props: Props) {
  const { problems, revision, children } = props;
  const [accepted, setAccepted] = useState<number | null>(null);
  const [opened, setOpened] = useState(false);
  const open = canPrint(problems) && (accepted === revision || !worthALook(problems));
  if (open && !opened) setOpened(true);
  return (
    <>
      {!open && <Findings {...props} onAccept={() => setAccepted(revision)} />}
      {/* An address typed before something came up is still there afterwards. */}
      {(open || opened) && <div hidden={!open}>{children}</div>}
    </>
  );
}

function Findings({ bookId, pageNames, problems, refused, canAsk, onAccept }: Props & { onAccept: () => void }) {
  const ready = canPrint(problems);
  const href = (part: Found) => `/books/${bookId}/edit?part=${encodeURIComponent(part.id)}`;
  const Parts = ({ parts }: { parts: Found[] }) => (
    <ul className="mt-3 flex flex-wrap gap-2">
      {parts.map((part, i) => (
        <li key={`${part.id}-${i}`}>
          <Link href={href(part)} aria-label={`${pageNames[part.page]} ${part.assetId ? "사진" : part.code === "empty-frame" ? "빈 액자" : "글"} 고치기`} className="group flex min-h-11 max-w-60 items-center gap-2 rounded-lg border bg-card py-1 pl-1 pr-3 text-sm hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {part.assetId ? <PrivatePhoto src={albumThumb(part.assetId)} alt="" className="size-10 rounded-[2px] bg-muted object-cover" /> : <span className="min-w-0 truncate pl-2">{part.words || (part.code === "empty-frame" ? "빈 액자" : "글")}{part.code === "missing-glyph" && ` (${part.detail})`}</span>}
            <span className="shrink-0 text-muted-foreground group-hover:text-primary">{pageNames[part.page]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
  const gone = problems.stops.filter((part) => part.code === "gone");
  const looks = Object.entries(LOOKS).flatMap(([code, text]) => {
    const parts = problems.looks.filter((part) => part.code === code);
    return parts.length ? [{ code, text, parts }] : [];
  });
  const asked = refused.some((person) => person.here && person.answer === null);
  const editHref = `/books/${bookId}/edit`;
  return (
    <section aria-label="인쇄 확인">
      {!ready && (
        <div className="rounded-2xl bg-secondary px-5 py-5 md:px-6">
          <h2 className="break-keep text-lg font-bold">{problems.empty ? "아직 빈 책이에요" : "먼저 해결해야 주문할 수 있어요"}</h2>
          {problems.empty && <p className="mt-1 break-keep text-sm">사진이나 글을 넣은 다음 주문해 주세요.</p>}
          {gone.length > 0 && (
            <div className="mt-4">
              <p className="break-keep font-bold">더 이상 쓸 수 없는 사진이나 글 {gone.length}개</p>
              <p className="mt-1 break-keep text-sm">앨범에서 지워졌거나 공유가 거두어졌어요. 책을 열면 저절로 빠져요.</p>
            </div>
          )}
          {refused.map(({ name, parts, memories, answer, here }) => (
            <div key={name} className="mt-4">
              <p className="break-keep font-bold [overflow-wrap:anywhere]">{name}님의 허락이 필요한 기록 {memories}개</p>
              {(answer || !here) && <p className="mt-1 break-keep text-sm">{!here ? "앨범을 나가서 허락을 받을 수 없어요. 책에서 빼 주세요." : answer === "waiting" ? "허락을 기다리고 있어요. 답하면 이 화면이 바뀌어요." : "허락하지 않았어요. 책에서 빼 주세요."}</p>}
              <Parts parts={parts} />
            </div>
          ))}
          <div className="mt-5 flex flex-wrap gap-2">
            {canAsk && asked && <ActionButton label="인쇄 허락 부탁하기" variant="default" size="lg" className="px-6" run={() => askToPrint(bookId)} />}
            <Button asChild size="lg" variant={canAsk && asked ? "outline" : "default"} className="px-6"><Link href={editHref}>책 열기</Link></Button>
          </div>
        </div>
      )}
      {worthALook(problems) && !problems.empty && (
        <div className={ready ? "" : "mt-8"}>
          <h2 className="break-keep text-lg font-bold">{ready ? "이대로 인쇄해도 되는지 봐 주세요" : "이것도 봐 주세요"}</h2>
          <ul className="mt-3 divide-y border-y">
            {problems.blankCover && <li className="py-4 font-bold">앞표지가 비어 있어요</li>}
            {looks.map(({ code, text, parts }) => <li key={code} className="py-4"><p className="break-keep font-bold">{text}</p><Parts parts={parts} /></li>)}
            {problems.blankPages.length > 0 && (
              <li className="py-4">
                <p className="font-bold">빈 쪽이 {problems.blankPages.length}쪽 있어요</p>
                <p className="mt-1 break-keep text-sm text-muted-foreground">{problems.blankPages.map((page) => pageNames[page]).join(", ")}</p>
              </li>
            )}
          </ul>
        </div>
      )}
      {ready && (
        <div className="mt-6 flex flex-wrap gap-2">
          <Button size="lg" className="px-6" onClick={onAccept}>주소 적기</Button>
          <Button asChild size="lg" variant="outline" className="bg-card px-6"><Link href={editHref}>책 고치기</Link></Button>
        </div>
      )}
    </section>
  );
}
