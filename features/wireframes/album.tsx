"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { type ExampleMemory, album, bookPages, memories } from "./data";
import { wireframeHref } from "./screens";
import { Notice, PageMock, PhotoBox, primaryButton, secondaryButton, textButton } from "./ui";

const formatDay = (date: string) =>
  new Intl.DateTimeFormat("ko", { month: "long", day: "numeric", weekday: "long", timeZone: "UTC" }).format(new Date(date));

function groupByDate(items: ExampleMemory[], newestFirst: boolean) {
  const groups = new Map<string, ExampleMemory[]>();
  for (const memory of items) {
    const key = memory.date ?? "";
    groups.set(key, [...(groups.get(key) ?? []), memory]);
  }
  // Undated memories always come last.
  return [...groups].sort(([a], [b]) => (!a ? 1 : !b ? -1 : newestFirst ? b.localeCompare(a) : a.localeCompare(b)));
}

function MemoryItem({ memory, mine }: { memory: ExampleMemory; mine: boolean }) {
  const { photos } = memory;
  const extra = photos.length - 4;
  return (
    <article>
      {photos.length === 1 && <PhotoBox {...photos[0]} />}
      {photos.length > 1 && (
        <div className="grid grid-cols-2 gap-1">
          {photos.slice(0, 4).map((photo, i) => (
            <div key={photo.label} className="relative">
              <PhotoBox label={photo.label} ratio={1} />
              {i === 3 && extra > 0 && <span className="absolute inset-0 grid place-items-center bg-neutral-900/70 text-xl font-bold text-white">+{extra}</span>}
            </div>
          ))}
        </div>
      )}
      {memory.caption && (
        <p className={cn("break-keep leading-relaxed", photos.length ? "mt-3 line-clamp-2" : "border-l-2 border-neutral-900 py-1 pl-4 text-lg")}>{memory.caption}</p>
      )}
      <div className="flex min-h-11 items-center justify-between text-sm text-neutral-600">
        <span>{memory.author}</span>
        {mine && <button type="button" aria-label="내 기록 수정·삭제" className="min-h-11 min-w-11 text-lg">⋯</button>}
      </div>
    </article>
  );
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="mx-auto flex h-14 max-w-[1120px] items-center gap-3 px-5 lg:h-16">
      <span className={`${textButton} mr-auto no-underline`}>← 내 책장</span>
      {children}
    </header>
  );
}

export function AlbumWireframe({ state }: { state: string }) {
  const isOwner = state !== "member";
  const me = isOwner ? album.owner : "민서";
  const [tab, setTab] = useState<"memories" | "books">("memories");
  const [view, setView] = useState<"records" | "photos">("records");
  const [newestFirst, setNewestFirst] = useState(true);

  if (state === "denied") {
    return (
      <>
        <Header />
        <main><h1 className="sr-only">앨범을 볼 수 없음</h1><Notice title="이 앨범을 볼 수 없어요." action={<span className={secondaryButton}>내 책장으로</span>}>초대받은 앨범이라면 방장에게 확인해 주세요.</Notice></main>
      </>
    );
  }

  const isEmpty = state === "empty";
  const canAdd = state !== "loading" && state !== "error" && !isEmpty;
  const addHref = wireframeHref("memory-new");
  const shown = groupByDate(memories, newestFirst);
  const segment = (active: boolean) => cn("min-h-11 px-1", active ? "font-bold underline underline-offset-8" : "text-neutral-600");

  return (
    <>
      <Header><button type="button" className={textButton}>더보기</button></Header>
      <main className={cn("mx-auto max-w-[1120px] px-5", canAdd && tab === "memories" ? "pb-28 md:pb-16" : "pb-16")}>
        <div className="grid gap-5 md:grid-cols-[200px_1fr] md:items-end md:gap-8">
          <PhotoBox label="앨범 커버" className="h-[180px] md:h-auto md:[aspect-ratio:148/210]" />
          <div>
            <h1 className="break-keep text-[28px] font-bold leading-tight lg:text-4xl">{album.title}</h1>
            <p className="mt-2 text-neutral-700">{album.period} · {isEmpty ? "아직 나만 있어요" : `함께한 사람 ${album.members.length}명 (예시)`}</p>
            {isOwner && state === "default" && <button type="button" className={`${textButton} text-sm`}>참여 요청 1건 확인하기</button>}
            <div className="mt-4 flex flex-wrap gap-3">
              {canAdd && <Link href={addHref} className={`${primaryButton} hidden md:inline-flex`}>사진 추가</Link>}
              {canAdd && isOwner && <Link href={wireframeHref("book-editor")} className={secondaryButton}>포토북 만들기</Link>}
              {isOwner && !isEmpty && <button type="button" className={secondaryButton}>초대</button>}
            </div>
          </div>
        </div>

        {isEmpty && (
          <Notice title="아직 첫 장면이 없어요." action={<><Link href={addHref} className={primaryButton}>첫 사진 추가하기</Link><button type="button" className={secondaryButton}>친구 초대하기</button></>}>
            친구들과 사진 한 장부터 남겨 보세요.
          </Notice>
        )}
        {state === "error" && (
          <Notice title="기록을 불러오지 못했어요." action={<Link href={wireframeHref("album")} className={primaryButton}>다시 불러오기</Link>}>
            남긴 기록은 그대로 있어요. 연결을 확인하고 다시 시도해 주세요.
          </Notice>
        )}
        {state === "loading" && (
          <div role="status" className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <span className="sr-only">기록을 불러오는 중이에요</span>
            {[1, 2, 3].map((n) => <div key={n} className="aspect-[4/3] rounded-[2px] bg-neutral-200 motion-safe:animate-pulse" />)}
          </div>
        )}

        {canAdd && (
          <>
            <div role="tablist" aria-label="앨범 보기" className="mt-10 flex gap-6 border-b border-neutral-300 text-lg">
              {([["memories", "추억"], ["books", "포토북"]] as const).map(([id, label]) => (
                <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="album-panel" onClick={() => setTab(id)} className={cn("min-h-12", tab === id ? "-mb-px border-b-2 border-neutral-900 font-bold" : "text-neutral-600")}>{label}</button>
              ))}
            </div>
            <div role="tabpanel" id="album-panel" aria-labelledby={`tab-${tab}`}>
              {tab === "memories" ? (
                <>
                  <div className="flex flex-wrap items-center gap-x-4 text-sm">
                    <button type="button" aria-pressed={view === "records"} onClick={() => setView("records")} className={segment(view === "records")}>기록 보기</button>
                    <button type="button" aria-pressed={view === "photos"} onClick={() => setView("photos")} className={segment(view === "photos")}>사진 모아보기</button>
                    <button type="button" onClick={() => setNewestFirst(!newestFirst)} className="ml-auto min-h-11">{newestFirst ? "최신순" : "오래된순"} ↕</button>
                  </div>
                  {shown.map(([date, items]) => (
                    <section key={date} className="mt-6">
                      <h2 className="mb-4 text-xl font-bold">{date ? formatDay(date) : "날짜를 적지 않은 기록"}</h2>
                      {view === "records" ? (
                        <div className="grid items-start gap-x-6 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
                          {items.map((memory) => <MemoryItem key={memory.id} memory={memory} mine={memory.author === me} />)}
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-1 lg:grid-cols-5">
                          {items.flatMap((memory) => memory.photos.map((photo) => <PhotoBox key={memory.id + photo.label} label={photo.label} ratio={1} />))}
                        </div>
                      )}
                    </section>
                  ))}
                </>
              ) : (
                <ul className="mt-8 grid grid-cols-2 gap-6 md:grid-cols-4">
                  <li>
                    <Link href={wireframeHref("book-editor")} className="block">
                      <div className="border border-neutral-300 shadow-md" style={{ aspectRatio: 148 / 210 }}><PageMock page={bookPages[0]} small /></div>
                      <p className="mt-3 break-keep font-bold">{album.title}</p>
                      <p className="text-sm text-neutral-600">만드는 중 · {bookPages.length}쪽</p>
                    </Link>
                  </li>
                </ul>
              )}
            </div>
          </>
        )}
      </main>
      {canAdd && tab === "memories" && (
        <div className="fixed inset-x-0 bottom-0 border-t border-neutral-300 bg-white px-5 pt-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] md:hidden">
          <Link href={addHref} className={`${primaryButton} w-full`}>사진 추가</Link>
        </div>
      )}
    </>
  );
}
