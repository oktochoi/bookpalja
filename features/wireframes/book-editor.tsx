"use client";

import { Redo2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { bookletSpreads, safeArea } from "@/lib/print/booklet";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from "@/lib/print/page-schema";
import { cn } from "@/lib/utils";
import { album, bookPages, memoryById } from "./data";
import { wireframeHref } from "./screens";
import { PageMock, PhotoBox, primaryButton, secondaryButton, textButton } from "./ui";

const spreads = bookletSpreads(bookPages.length);
const TOOLS = ["템플릿", "사진", "글", "꾸미기", "펜"] as const;
type Tool = (typeof TOOLS)[number];
const pageName = (page: number) =>
  page === 1 ? "앞표지" : page === bookPages.length ? "뒤표지" : `${page}쪽`;
const spreadName = ([left, right]: (typeof spreads)[number]) =>
  left && right ? `${left}–${right}쪽` : pageName((left ?? right)!);

function ToolOptions({ tool, page }: { tool: Tool; page: number }) {
  const memory = memoryById(bookPages[page - 1].memoryId);
  const mine = !memory || memory.author === album.owner;
  if (tool === "템플릿") {
    return (
      <ul className="grid grid-cols-3 gap-3">
        {([["인생샷", "photo", "m12"], ["추억 네 컷", "grid", "m6"], ["그때 못했던 말", "letter", "m10"]] as const).map(([name, kind, memoryId]) => (
          <li key={name}>
            <button type="button" className="w-full text-left text-xs">
              <span className="block border border-neutral-400" style={{ aspectRatio: 148 / 210 }}><PageMock page={{ kind, memoryId }} small /></span>
              <span className="mt-1 block break-keep">{name}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  }
  if (tool === "사진") {
    return (
      <>
        <p className="mb-3 text-sm text-neutral-700">책에 담기로 한 사진만 보여요.</p>
        <div className="grid grid-cols-3 gap-1">
          {(memory?.photos.length ? memory.photos : [{ label: "사진", ratio: 1 }]).map((photo) => <PhotoBox key={photo.label} label={photo.label} ratio={1} />)}
        </div>
        <label className="mt-3 block text-sm">확대<input type="range" className="block h-11 w-full accent-neutral-900" /></label>
      </>
    );
  }
  if (tool === "글") {
    return (
      <>
        {!mine && (
          <div className="mb-3 rounded-[10px] bg-neutral-100 p-3 text-sm">
            <p className="break-keep">{memory!.author} 님이 쓴 글이라 내용은 바꿀 수 없어요. 글꼴과 배치만 바꿀 수 있어요.</p>
            <button type="button" className={textButton}>수정 요청하기</button>
          </div>
        )}
        <label className="block text-sm">글자 크기<input type="range" className="block h-11 w-full accent-neutral-900" /></label>
        <div className="flex gap-2">{["왼쪽", "가운데", "오른쪽"].map((name) => <button key={name} type="button" className="min-h-11 flex-1 rounded-[10px] border border-neutral-400 text-sm">{name}</button>)}</div>
      </>
    );
  }
  if (tool === "펜") {
    return <label className="block text-sm">펜 굵기<input type="range" className="block h-11 w-full accent-neutral-900" /></label>;
  }
  return <div className="grid grid-cols-4 gap-2">{["배경", "스티커 1", "스티커 2", "스티커 3"].map((label) => <PhotoBox key={label} label={label} ratio={1} />)}</div>;
}

export function BookEditorWireframe({ state }: { state: string }) {
  const [page, setPage] = useState(6);
  const [tool, setTool] = useState<Tool>("템플릿");
  const [sheet, setSheet] = useState<"tool" | "pages" | null>(null);
  const [guides, setGuides] = useState(true);

  const spreadIndex = spreads.findIndex((spread) => spread.includes(page));
  const spread = spreads[spreadIndex];
  const goToSpread = (index: number) => setPage((spreads[index][0] ?? spreads[index][1])!);
  const blocked = state !== "default";
  const status = { default: "저장됨", "save-error": "저장하지 못함", conflict: "저장 멈춤", consent: "저장됨" }[state];
  const alert = {
    "save-error": ["마지막 변경을 저장하지 못했어요.", "다시 저장하기"],
    conflict: ["다른 창에서 이 책을 수정했어요. 최신 내용을 확인한 뒤 이어서 편집해 주세요.", "최신 내용 보기"],
    consent: ["민서 님이 7쪽 기록의 인쇄 동의를 취소했어요. 실물 책을 만들려면 그 기록을 빼야 해요.", "7쪽으로 가기"],
  }[state];

  const pageView = (n: number | null, className?: string) =>
    n === null ? (
      <div className={cn("hidden w-1/2 md:block", className)} aria-hidden />
    ) : (
      <div className={cn("relative w-full md:w-1/2", n !== page && "hidden md:block", className)} style={{ aspectRatio: `${PAGE_WIDTH_MM} / ${PAGE_HEIGHT_MM}` }}>
        <button type="button" onClick={() => setPage(n)} aria-label={`${pageName(n)} 선택`} aria-pressed={n === page} className={cn("block h-full w-full text-left shadow-md", n === page ? "relative z-[1] ring-2 ring-neutral-900" : "")}>
          <PageMock page={bookPages[n - 1]} />
        </button>
        {guides && (
          <svg aria-hidden viewBox={`0 0 ${PAGE_WIDTH_MM} ${PAGE_HEIGHT_MM}`} className="pointer-events-none absolute inset-0 z-[2] h-full w-full">
            {(({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} fill="none" stroke="#737373" strokeWidth={0.5} strokeDasharray="2 1.5" />)(safeArea(n))}
          </svg>
        )}
      </div>
    );

  const thumbnails = (
    <ol className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-1">
      {spreads.map((item, index) => (
        <li key={index}>
          <button type="button" aria-current={index === spreadIndex ? "true" : undefined} onClick={() => { goToSpread(index); setSheet(null); }} className="w-full text-left text-xs">
            <span className={cn("flex", index === spreadIndex && "ring-2 ring-neutral-900 ring-offset-2")}>
              {item.map((n, side) => (
                <span key={side} className={cn("block w-1/2", n && "border border-neutral-300")} style={{ aspectRatio: 148 / 210 }}>{n && <PageMock page={bookPages[n - 1]} small />}</span>
              ))}
            </span>
            <span className="mt-1 block">{spreadName(item)}</span>
          </button>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="flex h-[calc(100dvh-49px)] min-h-[560px] flex-col">
      <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-neutral-300 px-4 lg:h-16">
        <Link href={wireframeHref("album")} aria-label="앨범으로 돌아가기" className="grid min-h-11 min-w-11 place-items-center text-xl">←</Link>
        <div className="mr-auto min-w-0">
          <h1 className="truncate font-bold">{album.title}</h1>
          <p role="status" className="text-xs text-neutral-600">{status}</p>
        </div>
        <button type="button" aria-label="실행 취소" className="hidden min-h-11 min-w-11 place-items-center sm:grid"><Undo2 aria-hidden className="size-5" /></button>
        <button type="button" aria-label="다시 실행" className="hidden min-h-11 min-w-11 place-items-center sm:grid"><Redo2 aria-hidden className="size-5" /></button>
        <button type="button" disabled={blocked && state !== "consent"} className={`${primaryButton} !min-h-11 !px-4`}>미리보기</button>
      </header>

      {alert && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-x-4 border-b-2 border-neutral-900 bg-neutral-100 px-4 py-2 text-sm">
          <p className="break-keep font-bold">{alert[0]}</p>
          <button type="button" className={textButton} onClick={() => state === "consent" && setPage(7)}>{alert[1]}</button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <nav aria-label="쪽 목록" className="hidden w-[200px] shrink-0 overflow-y-auto border-r border-neutral-300 p-4 lg:block">
          {thumbnails}
          <p className="mt-4 break-keep text-xs leading-relaxed text-neutral-600">표지를 포함해 {bookPages.length}쪽이에요. 종이를 접어 만드는 책이라 4쪽씩 늘어나요.</p>
        </nav>

        <main className="relative flex min-w-0 flex-1 flex-col bg-neutral-200">
          <div role="toolbar" aria-label="편집 도구" className="hidden shrink-0 justify-center gap-2 border-b border-neutral-300 bg-white py-2 lg:flex">
            {TOOLS.map((name) => <button key={name} type="button" aria-pressed={tool === name} onClick={() => setTool(name)} className={cn("min-h-11 rounded-[10px] px-4 text-sm", tool === name ? "bg-neutral-900 font-bold text-white" : "hover:bg-neutral-100")}>{name}</button>)}
          </div>
          <div className="min-h-0 flex-1 p-4 md:p-8">
            {/* Fits the whole page into whatever space the open panels leave. */}
            <div className="grid h-full place-items-center [container-type:size]">
              <div className="flex w-[min(100cqw,calc(100cqh*148/210))] md:w-[min(100cqw,calc(100cqh*296/210))]">
                {pageView(spread[0])}
                {pageView(spread[1])}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center justify-center gap-2 pb-3 text-sm">
            <button type="button" aria-label="이전 쪽" disabled={page === 1} onClick={() => setPage(page - 1)} className="min-h-11 min-w-11 disabled:text-neutral-400 md:hidden">←</button>
            <button type="button" aria-label="이전 펼침" disabled={spreadIndex === 0} onClick={() => goToSpread(spreadIndex - 1)} className="hidden min-h-11 min-w-11 disabled:text-neutral-400 md:block">←</button>
            <span aria-live="polite"><span className="md:hidden">{pageName(page)}</span><span className="hidden md:inline">{spreadName(spread)}</span> / {bookPages.length}쪽</span>
            <button type="button" aria-label="다음 쪽" disabled={page === bookPages.length} onClick={() => setPage(page + 1)} className="min-h-11 min-w-11 disabled:text-neutral-400 md:hidden">→</button>
            <button type="button" aria-label="다음 펼침" disabled={spreadIndex === spreads.length - 1} onClick={() => goToSpread(spreadIndex + 1)} className="hidden min-h-11 min-w-11 disabled:text-neutral-400 md:block">→</button>
            <label className="ml-2 flex min-h-11 items-center gap-2"><input type="checkbox" className="size-4 accent-neutral-900" checked={guides} onChange={(e) => setGuides(e.target.checked)} />안전선</label>
          </div>
        </main>

        <aside aria-label="속성" className="hidden w-[280px] shrink-0 space-y-4 overflow-y-auto border-l border-neutral-300 p-5 lg:block">
          <h2 className="font-bold">{pageName(page)} · {tool}</h2>
          <ToolOptions tool={tool} page={page} />
          <div className="border-t border-neutral-300 pt-4">
            <button type="button" className={`${secondaryButton} w-full`}>이 기록을 책에서 빼기</button>
          </div>
        </aside>
      </div>

      {sheet && (
        <section aria-label={sheet === "pages" ? "쪽 목록" : `${tool} 설정`} className="max-h-[45dvh] shrink-0 overflow-y-auto rounded-t-[20px] border-t border-neutral-400 bg-white p-5 lg:hidden">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">{sheet === "pages" ? "쪽 목록" : `${pageName(page)} · ${tool}`}</h2>
            <button type="button" className={textButton} onClick={() => setSheet(null)}>닫기</button>
          </div>
          {sheet === "pages" ? thumbnails : <div className="mx-auto max-w-md"><ToolOptions tool={tool} page={page} /></div>}
        </section>
      )}
      <div role="toolbar" aria-label="편집 도구" className="flex shrink-0 border-t border-neutral-300 bg-white [padding-bottom:env(safe-area-inset-bottom)] lg:hidden">
        <button type="button" aria-expanded={sheet === "pages"} onClick={() => setSheet(sheet === "pages" ? null : "pages")} className={cn("min-h-14 flex-1 text-sm", sheet === "pages" && "font-bold underline underline-offset-4")}>쪽</button>
        {TOOLS.map((name) => {
          const open = sheet === "tool" && tool === name;
          return <button key={name} type="button" aria-expanded={open} onClick={() => { setTool(name); setSheet(open ? null : "tool"); }} className={cn("min-h-14 flex-1 text-sm", open && "font-bold underline underline-offset-4")}>{name}</button>;
        })}
      </div>
    </div>
  );
}
