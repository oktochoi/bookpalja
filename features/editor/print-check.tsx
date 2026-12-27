import { type BookDocument, bookSpreads, hasShortBleed, textOnFold } from "@/lib/print/book";
import type { PageElement } from "@/lib/print/page-schema";
import { type PageWarning, imageWarnings, textWarnings } from "@/lib/print/warnings";
import { type Assets, KIND_LABEL } from "./element-ops";
import { spreadName } from "./spread-strip";

const WARNING_TEXT: Record<PageWarning["code"], string> = {
  "low-resolution": "인쇄하면 흐릴 수 있어요",
  "image-stretched": "사진 비율이 달라요",
  "text-overflow": "글이 상자를 넘쳐요",
  "text-on-fold": "글자가 접는 선에 걸려요",
  "missing-glyph": "인쇄할 수 없는 글자가 있어요",
  "no-print-consent": "친구가 인쇄에는 동의하지 않은 사진이에요",
  "short-bleed": "가장자리에 흰 선이 남을 수 있어요. 종이 밖까지 넓혀 주세요",
};
export type BookWarning = PageWarning & { spread: number; type: PageElement["type"] };

/** What would not come out well on paper. `consent`: also tell which photos may not be printed. */
export const bookWarnings = (book: BookDocument, assets: Assets, consent: boolean): BookWarning[] =>
  book.spreads.flatMap((spread, i) =>
    spread.elements.flatMap((el): BookWarning[] => {
      const found: PageWarning[] =
        el.type === "text" ? textWarnings(el)
        : el.type === "image" && assets[el.assetId] ? imageWarnings(el, assets[el.assetId])
        : [];
      if (hasShortBleed(el)) found.push({ elementId: el.id, code: "short-bleed", detail: "" });
      if (el.type === "image" && consent && assets[el.assetId]?.printOk === false) found.push({ elementId: el.id, code: "no-print-consent", detail: "" });
      if (textOnFold(el)) found.push({ elementId: el.id, code: "text-on-fold", detail: "" });
      return found.map((warning) => ({ ...warning, spread: i, type: el.type }));
    }),
  );

/** What to look at once more, shown only when the book is about to be ordered. */
export function PrintCheck({ pageCount, warnings, onOpen }: { pageCount: number; warnings: BookWarning[]; onOpen: (warning: BookWarning) => void }) {
  const spreads = bookSpreads(pageCount);
  return (
    <section aria-label="인쇄 확인" className="mx-auto h-full max-w-xl overflow-y-auto px-5 py-8 md:py-14">
      <h2 className="break-keep text-2xl font-bold">주문하기 전에 확인해 주세요</h2>
      <ul className="mt-6 divide-y border-y">
        {warnings.map((warning) => (
          <li key={`${warning.elementId}-${warning.code}`}>
            <button type="button" className="flex min-h-14 w-full cursor-pointer items-center gap-4 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => onOpen(warning)}>
              <span className="min-w-0 flex-1 break-keep">
                <span className="block text-sm text-muted-foreground">{spreadName(spreads[warning.spread])} · {KIND_LABEL[warning.type]}</span>
                {WARNING_TEXT[warning.code]}{warning.code === "missing-glyph" && ` (${warning.detail})`}
              </span>
              <span className="shrink-0 text-sm font-bold text-primary">고치기</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
