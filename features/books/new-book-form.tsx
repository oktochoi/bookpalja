"use client";

import { ArrowLeft, Check, LayoutTemplate, PencilRuler } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { PrivatePhoto } from "@/components/private-photo";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { albumThumb } from "@/features/editor/element-view";
import { type AlbumPhoto, Unprinted } from "@/features/editor/photo-grid";
import { SpreadPicture } from "@/features/editor/spread-picture";
import { BOOK_TITLE_MAX, type NewBook } from "@/lib/books";
import { newId } from "@/lib/new-id";
import { bookSpreads, createBook as createDocument, spreadName } from "@/lib/print/book";
import { withCover } from "@/lib/print/draft";
import { type AlbumLook, type Cover, coverPlaces, isOwnLook } from "@/lib/print/covers";
import { firstBook, frontCover } from "@/lib/print/new-book";
import { THEMES, THEME_IDS, type ThemeId } from "@/lib/print/themes";
import { cn } from "@/lib/utils";
import { createBook } from "./actions";
import { FrontCover, PAPER_FONTS } from "./book-shelf";
import { SAMPLES } from "./theme-samples";

/** A memory that may go into a book, in the order of the album. */
export type Choice = { id: string; from: string; author: string; caption: string; date: string | null; photos: (AlbumPhoto & { width: number; height: number })[]; printOk: boolean };
type Props = { albumId: string; albumTitle: string; look: AlbumLook; memories: Choice[]; /** Whether the database can hold decorated pages. */ decorated: boolean };
type Step = "start" | "free" | "style" | "photos" | "preview";
type CoverKind = NewBook["cover"];

/** Next keeps a visited form alive when you leave; a new visit has to start over. */
export function NewBookForm(props: Props) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

const NO_PHOTO = "";

function Form({ albumId, albumTitle, look, memories, decorated }: Props) {
  const idRef = useRef<string | null>(null);
  const asked = useSearchParams().get("step") as Step | null;
  const [title, setTitle] = useState(albumTitle);
  const [theme, setTheme] = useState<ThemeId | null>(null);
  const [photoIds, setPhotoIds] = useState<ReadonlySet<string>>(new Set());
  const [memoryIds, setMemoryIds] = useState<ReadonlySet<string>>(new Set());
  const [cover, setCover] = useState<CoverKind | null>(null);
  /** Null: the first one there is. */
  const [picked, setPicked] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);

  const chosen = useMemo(
    () => memories.flatMap(({ id, caption, date, photos }) => {
      const shown = photos.filter((photo) => photoIds.has(photo.id));
      return shown.length || memoryIds.has(id) ? [{ id, caption, date, photos: shown }] : [];
    }),
    [memories, photoIds, memoryIds],
  );
  // The address keeps the step, so that going back is one step back. What was chosen is gone after a reload, and so are the steps after it.
  const step: Step = asked === "free" ? "free" : !decorated || !asked || asked === "start" ? "start" : asked === "style" || !theme ? "style" : asked === "photos" || !chosen.length ? "photos" : "preview";
  const go = (next: Step) => {
    setError(null);
    window.history.pushState(null, "", next === "start" ? "?" : `?step=${next}`);
  };
  const seen = useRef(step);
  useEffect(() => {
    if (seen.current === step) return;
    seen.current = step;
    topRef.current?.scrollIntoView({ block: "start" });
    topRef.current?.focus({ preventScroll: true });
  }, [step]);

  const refusing = whoMustAllow(memories.filter(({ id }) => chosen.some((one) => one.id === id)));
  const free = step === "free";
  const all = useMemo(() => memories.flatMap((memory) => memory.photos), [memories]);
  const offeredCovers = free ? all : chosen.flatMap((memory) => memory.photos);
  // In a free book no photo is taken without being asked for.
  const coverId = picked === NO_PHOTO ? null : (offeredCovers.find(({ id }) => id === picked) ?? (free ? null : offeredCovers.find(({ printOk }) => printOk) ?? offeredCovers[0]))?.id ?? null;
  // The cover somebody made for the album goes on; an album without one leaves it to the style.
  const kind: CoverKind = !decorated ? "plain" : free ? (cover === "plain" ? "plain" : "album") : cover === "album" || (cover !== "theme" && isOwnLook(look)) ? "album" : "theme";
  const wanted: Pick<NewBook, "title" | "cover" | "coverId" | "template"> = {
    title: title.trim() || albumTitle, cover: kind, coverId,
    template: free || !theme ? null : { theme, photoIds: [...photoIds], memoryIds: [...memoryIds] },
  };
  const draft = step === "free" || step === "preview" ? firstBook(wanted, look, all, chosen) : null;

  const coverOf = (one: CoverKind) => frontCover({ ...wanted, cover: one }, look, all, chosen);

  function submit() {
    setError(null);
    start(async () => {
      const result = await createBook({ id: (idRef.current ??= newId()), albumId, ...wanted, title, ask: ask && refusing.length > 0 }).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      if (result?.error) setError(result.error);
    });
  }
  const failed = error && <p role="alert" className="break-keep font-bold text-destructive">{error}</p>;
  const make = <Button size="lg" className="w-full px-10 md:w-auto" disabled={pending} onClick={submit}>{pending ? "만드는 중…" : free ? "책 만들기" : "이대로 책 만들기"}</Button>;
  const name = <TextField className="max-w-[520px]" label="책 제목" value={title} onChange={(event) => setTitle(event.target.value)} autoComplete="off" hint={`${[...title].length}/${BOOK_TITLE_MAX}자`} />;
  const needsPhoto = kind !== "album" || coverPlaces(look) > 0;

  return (
    <div ref={topRef} tabIndex={-1} className="scroll-mt-4 outline-none">
      {step !== "start" && <Button variant="ghost" className="-ml-4 mb-4" onClick={() => window.history.back()}><ArrowLeft />이전</Button>}

      {step === "start" && (
        <div className="grid max-w-[760px] gap-4 md:grid-cols-2">
            {decorated && memories.length > 0 && (
              <Way icon={<LayoutTemplate aria-hidden />} name="템플릿으로 시작하기" onClick={() => { if (cover === "plain") setCover(null); go("style"); }}>스타일과 기록을 고르면 날짜순으로 놓아 드려요. 다 고칠 수 있어요.</Way>
            )}
            {decorated && !memories.length && (
              <div className="rounded-xl border-2 border-dashed border-input p-6">
                <p className="text-lg font-bold text-muted-foreground">템플릿으로 시작하기</p>
                <p className="mt-2 break-keep">사진을 먼저 추가해 주세요.</p>
                <Button asChild size="lg" className="mt-4"><Link href={`/albums/${albumId}/memories/new`}>사진 추가</Link></Button>
              </div>
            )}
            <Way icon={<PencilRuler aria-hidden />} name="자유롭게 만들기" onClick={() => go("free")}>표지만 있는 빈 책에 사진과 글을 직접 놓아요.</Way>
        </div>
      )}

      {step === "style" && (
        <section aria-label="스타일 고르기">
          <h2 className="mb-6 text-xl font-bold">어떤 스타일로 할까요?</h2>
          <ul className="grid gap-x-8 gap-y-10 md:grid-cols-2">
            {THEME_IDS.map((id) => (
              <li key={id}>
                <button type="button" aria-pressed={theme === id} onClick={() => { setTheme(id); go("photos"); }} className="group block w-full cursor-pointer rounded-xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                  <span aria-hidden className="flex items-center gap-3 rounded-xl bg-desk p-4 md:gap-5 md:p-5">
                    <Image src={SAMPLES[id].cover} alt="" sizes="180px" className="w-[28%] shrink-0 shadow-md" />
                    <span className="grid min-w-0 flex-1 gap-3">
                      {SAMPLES[id].spreads.map((spread, i) => <Image key={i} src={spread} alt="" sizes="(min-width: 768px) 360px, 70vw" className={cn("w-full shadow-md", i > 0 && "max-md:hidden")} />)}
                    </span>
                  </span>
                  <span className="mt-3 flex items-baseline gap-2">
                    <span className="text-lg font-bold group-hover:text-primary">{THEMES[id].name}</span>
                    <span className="break-keep text-muted-foreground">{THEMES[id].hint}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {step === "photos" && <Pick {...{ memories, photoIds, memoryIds, setPhotoIds, setMemoryIds }} count={chosen.length} onDone={() => go("preview")} />}

      {step === "free" && draft && (
        <div className="grid gap-8 md:grid-cols-[240px_minmax(0,1fr)] md:gap-12">
          <FrontCover cover={draft.book.spreads[0].elements} className="w-40 md:w-full" />
          <div className="space-y-8">
            {name}
            <CoverChoice kinds={decorated ? ["album", "plain"] : []} draw={coverOf} value={kind} onChange={setCover} />
            {needsPhoto && offeredCovers.length > 0 && <CoverPhoto photos={offeredCovers} value={coverId} onChange={setPicked} />}
            {failed}{make}
          </div>
        </div>
      )}

      {step === "preview" && draft && theme && (
        <div className="space-y-8">
          <div>
            <h2 className="text-xl font-bold">{THEMES[theme].name}, {draft.book.pageCount}쪽</h2>
            <p className="mt-1 break-keep text-muted-foreground">만든 다음에도 사진과 글을 옮기고, 바꾸고, 뺄 수 있어요.</p>
          </div>
          {draft.left.length > 0 && (
            <div role="note" className="rounded-xl bg-secondary px-5 py-4">
              <p className="break-keep font-bold">책 한 권에 다 들어가지 않아 기록 {draft.left.length}개가 빠졌어요.</p>
              <p className="mt-1 break-keep text-sm">{memories.filter(({ id }) => draft.left.includes(id)).slice(0, 5).map(({ from }) => from).join(", ")}{draft.left.length > 5 && " 등"}. 사진을 줄이거나 두 권으로 나눠 주세요.</p>
            </div>
          )}
          <div className="grid gap-8 md:grid-cols-[200px_minmax(0,1fr)] md:gap-12">
            <FrontCover cover={draft.book.spreads[0].elements} className="w-40 md:w-full" />
            <div className="space-y-8">
              {name}
              <CoverChoice kinds={["theme", "album"]} draw={coverOf} value={kind} onChange={setCover} />
              {needsPhoto && offeredCovers.length > 0 && <CoverPhoto photos={offeredCovers} value={coverId} onChange={setPicked} />}
            </div>
          </div>
          <ol {...PAPER_FONTS} aria-label="책 안쪽" className={cn(PAPER_FONTS.className, "grid gap-x-8 gap-y-6 rounded-xl bg-desk p-4 md:grid-cols-2 md:p-8")}>
            {draft.book.spreads.slice(1).map((spread, i) => (
              <li key={i}>
                <div className="shadow-md"><SpreadPicture elements={spread.elements} photoUrl={albumThumb} /></div>
                <p className="mt-2 text-center text-sm">{spreadName(bookSpreads(draft.book.pageCount)[i + 1])}</p>
              </li>
            ))}
          </ol>
          {refusing.length > 0 && (
            <div role="note" className="rounded-xl bg-secondary px-5 py-4">
              <p className="break-keep font-bold [overflow-wrap:anywhere]">종이책으로 주문하려면 {refusing.join(", ")}님의 허락이 필요해요.</p>
              <label className="mt-1 flex min-h-11 w-fit cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={ask} onChange={(event) => setAsk(event.target.checked)} />
                <span className="break-keep">책을 만들면서 허락 부탁하기</span>
              </label>
            </div>
          )}
          {failed}
          <div className="sticky bottom-0 -mx-5 border-t bg-background px-5 py-3 md:static md:mx-0 md:border-0 md:p-0">{make}</div>
        </div>
      )}
    </div>
  );
}

/** Names of those whose memories may not be printed yet. */
const whoMustAllow = (memories: Choice[]) => [...new Set(memories.filter(({ printOk }) => !printOk).map(({ author }) => author))];

const Way = ({ icon, name, onClick, children }: { icon: React.ReactNode; name: string; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="flex cursor-pointer flex-col items-start rounded-2xl border bg-card p-6 text-left transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&>svg]:size-6 [&>svg]:text-primary">
    {icon}
    <span className="mt-4 text-lg font-bold">{name}</span>
    <span className="mt-1 break-keep leading-relaxed text-muted-foreground">{children}</span>
  </button>
);

const KINDS: Record<CoverKind, string> = { album: "앨범 표지처럼", theme: "스타일에 맞춰", plain: "흰 표지" };
function CoverChoice({ kinds, draw, value, onChange }: { kinds: CoverKind[]; draw: (kind: CoverKind) => Cover; value: CoverKind; onChange: (kind: CoverKind) => void }) {
  if (!kinds.length) return null;
  return (
    <fieldset>
      <legend className="mb-3 font-bold">표지</legend>
      <div className="flex flex-wrap gap-2">
        {kinds.map((kind) => (
          <label key={kind} className={cn("w-32 cursor-pointer rounded-[10px] border p-3 text-center text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary", value === kind ? "border-primary bg-secondary font-bold text-primary" : "bg-card")}>
            <input type="radio" name="cover" className="sr-only" checked={value === kind} onChange={() => onChange(kind)} />
            <span aria-hidden className="mx-auto mb-2 block w-20"><FrontCover cover={withCover(createDocument(4), draw(kind)).spreads[0].elements} /></span>
            {KINDS[kind]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CoverPhoto({ photos, value, onChange }: { photos: AlbumPhoto[]; value: string | null; onChange: (id: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-3 font-bold">표지 사진 <span className="font-normal text-muted-foreground">(선택)</span></legend>
      <ul className="grid max-h-[300px] grid-cols-4 gap-2 overflow-y-auto p-1 md:grid-cols-6">
        {photos.map((photo, i) => (
          <li key={photo.id}>
            <button type="button" aria-pressed={photo.id === value} aria-label={`표지 사진 ${i + 1}`} onClick={() => onChange(photo.id === value ? NO_PHOTO : photo.id)} className={cn("block w-full cursor-pointer rounded-[2px] focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", photo.id === value && "ring-4 ring-primary")}>
              <PrivatePhoto src={albumThumb(photo.id)} alt="" loading="lazy" className="aspect-square w-full rounded-[2px] bg-muted object-cover" />
            </button>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

type Ids = ReadonlySet<string>;
function Pick({ memories, photoIds, memoryIds, setPhotoIds, setMemoryIds, count, onDone }: { memories: Choice[]; photoIds: Ids; memoryIds: Ids; setPhotoIds: (ids: Ids) => void; setMemoryIds: (ids: Ids) => void; count: number; onDone: () => void }) {
  const photos = memories.flatMap((memory) => memory.photos);
  const refusing = whoMustAllow(memories);
  const alone = memories.filter((memory) => !memory.photos.length);
  const everything = photoIds.size === photos.length && memoryIds.size === alone.length;
  const set = (ids: Ids, some: string[], on: boolean) => new Set(on ? [...ids, ...some] : [...ids].filter((id) => !some.includes(id)));
  return (
    <section aria-label="기록 고르기">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">책에 넣을 기록을 골라 주세요</h2>
        <Button variant="outline" onClick={() => { setPhotoIds(new Set(everything ? [] : photos.map(({ id }) => id))); setMemoryIds(new Set(everything ? [] : alone.map(({ id }) => id))); }}>{everything ? "모두 빼기" : "모두 고르기"}</Button>
      </div>
      {refusing.length > 0 && <p className="mt-3 flex items-center gap-2 break-keep text-sm text-muted-foreground"><Unprinted />종이책으로 주문하려면 {refusing.join(", ")}님의 허락이 필요한 기록이에요.</p>}
      <ul className="mt-4 divide-y border-y">
        {memories.map(({ id, from, caption, photos: some, printOk }) => {
          const ids = some.map((photo) => photo.id);
          const on = some.length ? ids.every((one) => photoIds.has(one)) : memoryIds.has(id);
          return (
            <li key={id} className="py-5">
              <label className={cn("flex min-h-11 cursor-pointer gap-3", !caption && "items-center")}>
                <input type="checkbox" className={cn("size-5 shrink-0 accent-primary", caption && "mt-0.5")} checked={on} onChange={() => (some.length ? setPhotoIds(set(photoIds, ids, !on)) : setMemoryIds(set(memoryIds, [id], !on)))} />
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">{from}{!printOk && <><Unprinted /><span className="sr-only">인쇄 허락 필요</span></>}</span>
                  {caption && <span className="line-clamp-2 break-keep leading-relaxed [overflow-wrap:anywhere]">{caption}</span>}
                </span>
              </label>
              {some.length > 0 && (
                <ul className="mt-3 grid grid-cols-4 gap-3 pl-8 md:grid-cols-8">
                  {some.map((photo, i) => {
                    const chosen = photoIds.has(photo.id);
                    return (
                      <li key={photo.id}>
                        <button type="button" aria-pressed={chosen} aria-label={`${from} 사진 ${i + 1}`} onClick={() => setPhotoIds(set(photoIds, [photo.id], !chosen))} className={cn("relative block w-full cursor-pointer rounded-[2px] focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", chosen && "ring-2 ring-primary ring-offset-2")}>
                          <PrivatePhoto src={albumThumb(photo.id)} alt="" loading="lazy" className="aspect-square w-full rounded-[2px] bg-muted object-cover" />
                          {chosen && <span className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground"><Check aria-hidden className="size-4" /></span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-0 -mx-5 flex items-center justify-between gap-4 border-t bg-background px-5 py-3 md:mx-0 md:px-0">
        <p role="status" className="text-sm">{count ? `기록 ${count}개, 사진 ${photoIds.size}장` : "아직 고르지 않았어요"}</p>
        <Button size="lg" className="px-8" disabled={!count} onClick={onDone}>미리보기</Button>
      </div>
    </section>
  );
}
