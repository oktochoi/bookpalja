import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogHead } from "@/components/ui/dialog";
import { BINDING_MARGIN_MM, SAFE_MARGIN_MM } from "@/lib/print/booklet";
import { BLEED_MM } from "@/lib/print/page-schema";
import { useKept } from "./use-kept";

const Topic = ({ title, children }: { title: string; children: ReactNode }) => (
  <details name="help" className="group border-b">
    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
      {title}<Plus aria-hidden className="size-5 text-muted-foreground group-open:rotate-45" />
    </summary>
    <div className="space-y-3 break-keep pb-5 leading-relaxed text-muted-foreground">{children}</div>
  </details>
);
const KEYS = [["⌘Z", "실행 취소"], ["⇧⌘Z", "다시 실행"], ["⌘D", "복제"], ["⌘G", "묶기, 풀기"], ["⌘A", "모두 고르기"], ["방향키", "1mm씩 옮기기"], ["⇧방향키", "5mm씩 옮기기"], ["Alt", "끌 때 자석 끄기"], ["Esc", "고른 것 놓기"]];

/** How things are done, for when someone wants to know. */
export function HelpPanel({ oneSheet, onClose }: { /** The open pages are a single piece of paper. */ oneSheet: boolean; onClose: () => void }) {
  return (
    <Dialog kind="side" label="편집 도움말" onClose={onClose}>
      <DialogHead onClose={onClose}><h2 className="text-lg font-bold">도움말</h2></DialogHead>
      <div className="min-h-0 overflow-y-auto px-5 pb-8 text-sm">
        <Topic title="옮기고 고르기">
          <p>끌어서 옮기고, 모서리를 끌어 크기를 바꿔요. 위쪽 동그라미를 끌면 돌아가요.</p>
          <p>빈 곳에서 끌면 그 안의 것을 한꺼번에 골라요.</p>
        </Topic>
        <Topic title="사진과 글">
          <p>사진은 두 번 누르면 자를 수 있어요. 글은 두 번 누르면 고칠 수 있어요.</p>
        </Topic>
        <Topic title="펜과 지우개">
          <p>태블릿 펜은 누르는 힘에 따라 굵기가 달라져요. 지우개는 한 획씩 지워요.</p>
        </Topic>
        <Topic title="쪽 추가">
          <p>책은 A5 크기예요. A4 한 장을 접어 끼우기 때문에 4쪽씩 늘고 줄어요.</p>
        </Topic>
        <Topic title="인쇄 가이드">
          <p><b className="text-foreground">접는 선</b> 펼친 책의 가운데예요. 얼굴과 글자는 피해 주세요. {oneSheet ? "지금 펼친 면은 종이 한 장이라 사진이 끊김 없이 이어져요." : "지금 펼친 면은 양쪽이 서로 다른 종이라, 걸친 사진이 조금 어긋날 수 있어요."}</p>
          <p><b className="text-foreground">안전 여백</b> 가장자리에서 {SAFE_MARGIN_MM}mm예요. 글자를 이 안에 두면 잘릴 걱정이 적어요.</p>
          <p><b className="text-foreground">제본 영역</b> 가운데에서 양쪽으로 {BINDING_MARGIN_MM}mm예요. 책을 엮으면 안쪽으로 말려 잘 안 보일 수 있어요.</p>
          <p><b className="text-foreground">재단선</b> 종이를 자르는 자리예요. 가장자리까지 채우는 사진은 {BLEED_MM}mm 바깥까지 넓혀 주세요. ‘가득’ 단추는 알아서 맞춰요.</p>
          <p>아무것도 고르지 않았을 때 설정의 ‘보기’에서 켜고 꺼요. 인쇄되지 않아요. 치수는 인쇄소를 정하면 바뀔 수 있어요.</p>
        </Topic>
        <div className="hidden md:block">
          <Topic title="단축키">
            <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2">
              {KEYS.map(([key, does]) => <div key={key} className="contents"><dt className="font-bold text-foreground">{key}</dt><dd>{does}</dd></div>)}
            </dl>
            <p>Windows에서는 ⌘ 대신 Ctrl을 눌러요.</p>
          </Topic>
        </div>
      </div>
    </Dialog>
  );
}

/** Said once in a browser, then never again. */
export function FirstTime() {
  const [seen, setSeen] = useKept("editor-seen");
  if (seen !== null) return null;
  return (
    <section aria-label="처음 안내" className="flex shrink-0 items-center justify-center gap-3 border-b bg-background py-1.5 pl-4 pr-2 text-sm">
      <p className="break-keep">넣은 것은 끌어서 옮기고, 두 번 눌러 고쳐요.</p>
      <Button variant="ghost" className="px-3 font-bold text-primary" onClick={() => setSeen("yes")}>알겠어요</Button>
    </section>
  );
}
