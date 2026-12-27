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

const said = (warning: BookWarning) => `${WARNING_TEXT[warning.code]}${warning.detail && ` (${warning.detail})`}`;

/** The whole book, or only the parts that are selected. */
export function PrintCheck({ pageCount, warnings, only, onOpen }: { pageCount: number; warnings: BookWarning[]; only?: readonly string[]; onOpen: (warning: BookWarning) => void }) {
  const shown = only ? warnings.filter(({ elementId }) => only.includes(elementId)) : warnings;
  if (only && !shown.length) return null;
  const spreads = bookSpreads(pageCount);
  return (
    <section aria-label="인쇄 확인">
      <h2 className="font-bold">인쇄 확인</h2>
      {!shown.length && <p className="mt-1 text-muted-foreground">확인할 문제가 없어요.</p>}
      <ul>
        {shown.map((warning) => (
          <li key={`${warning.elementId}-${warning.code}`}>
            {only ? <p className="break-keep py-1">{said(warning)}</p> : (
              <button type="button" className="min-h-11 cursor-pointer break-keep py-2 text-left underline underline-offset-4" onClick={() => onOpen(warning)}>
                {spreadName(spreads[warning.spread])} {KIND_LABEL[warning.type]}: {said(warning)}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
