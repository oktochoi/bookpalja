"use client";

import { ArrowLeft, BookOpen, LayoutGrid, Eraser, Eye, ZoomIn, ZoomOut, ImagePlus, MousePointer2, PenLine, Redo2, SlidersHorizontal, Type, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type MouseEvent, type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { BookMenu } from "@/features/books/book-tools";
import { type BookDocument, addSheet, bookSpreads, bounds, canAddSheet, canMoveSpread, canRemoveSheet, fillFrame, hasShortBleed, isOneSheet, moveSpread, pageOffset, removeSheet, spreadOfPage, takeOutSpread, textOnFold } from "@/lib/print/book";
import { newId } from "@/lib/new-id";
import { roundMm } from "@/lib/print/frame";
import { coverCrop } from "@/lib/print/image-fit";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, type TextElement } from "@/lib/print/page-schema";
import { type PageLayout, photoFrames } from "@/lib/print/page-layouts";
import { type PageWarning, imageWarnings, textWarnings } from "@/lib/print/warnings";
import { cn } from "@/lib/utils";
import { AlbumPicker, type AlbumWords } from "./album-picker";
import { BookCanvas } from "./book-canvas";
import { BookPreview } from "./book-preview";
import { type AssetInfo, type Assets, KIND_LABEL, type Tool, withFrame, withText } from "./element-ops";
import { ElementPanel } from "./element-panel";
import { albumPhoto, albumThumb, labPhoto } from "./element-view";
import { LayoutPicker } from "./layout-picker";
import { OpenBook, type Turn } from "./open-book";
import { PaperTextEditor, SelectionBar, TextStrip } from "./on-paper";
import type { AlbumPhoto } from "./photo-grid";
import { PeerAvatars, PeerMarks } from "./peers";
import { SpreadThumbnails, pageName, spreadName } from "./spread-thumbnails";
import { useBookHistory } from "./use-book-history";
import { useRoom } from "./use-room";
import { useTextHold } from "./use-text-hold";
import { useSharedBook } from "./use-shared-book";
import { WIDE, useMedia } from "./use-media";

type Message = { tone: "info" | "error"; text: string };
const PEN_COLORS = [["#22241f", "먹색"], ["#3248be", "파랑"], ["#b42318", "빨강"], ["#ffffff", "흰색"]] as const;
const UPLOAD_ERRORS: Record<string, string> = {
  "too-large": "사진이 너무 커요. 25MB 이하 사진을 골라 주세요.",
  heic: "HEIC 사진은 아직 지원하지 않아요. JPEG로 바꿔서 올려 주세요.",
  unsupported: "JPEG, PNG, WebP 사진만 올릴 수 있어요.",
  unreadable: "사진 파일이 손상되어 열 수 없어요.",
};
const PDF_ERRORS: Record<string, string> = {
  "missing-asset": "사진 파일을 찾을 수 없어요. 사진을 지우고 다시 올려 주세요.",
};
const WARNING_TEXT: Record<PageWarning["code"], string> = {
  "low-resolution": "인쇄하면 흐릴 수 있어요",
  "image-stretched": "사진 비율이 달라요",
  "text-overflow": "글이 상자를 넘쳐요",
  "text-on-fold": "글자가 접는 선에 걸려요",
  "missing-glyph": "인쇄할 수 없는 글자가 있어요",
  "no-print-consent": "친구가 인쇄에는 동의하지 않은 사진이에요",
  "short-bleed": "가장자리에 흰 선이 남을 수 있어요. 종이 밖까지 넓혀 주세요",
};

/** Enough room to type on the paper, and no on-screen keyboard covering it. */
const TYPE_ON_PAPER = "(min-width: 768px) and (pointer: fine)";

/** `name` is null when it is one's own other window. */
const busyText = (name: string | null): Message => ({ tone: "info", text: name ? `${name}님이 이 글을 쓰고 있어요. 다른 사진이나 글은 고칠 수 있어요.` : "다른 창에서 이 글을 쓰고 있어요." });

function ToolButton({ active, icon, label, onClick }: { active?: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={toolClass(active)}>
      {icon}
      {label}
    </button>
  );
}
const toolClass = (active?: boolean) =>
  cn(
    "flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] text-xs lg:min-h-11 lg:flex-none lg:flex-row lg:gap-2 lg:px-4 lg:text-sm [&_svg]:size-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
    active ? "bg-secondary font-bold text-primary" : "hover:bg-muted",
  );

export function BookEditor({
  initialBook,
  initialRevision,
  initialAssets,
  initialNotice,
  bookId,
  pdfUrl,
  album,
}: {
  initialBook: BookDocument;
  initialRevision: number;
  initialAssets: Assets;
  /** Parts were left out on opening. */
  initialNotice?: string;
  /** A real book, which saves by itself and is edited by everyone in the album; without it, the lab book. */
  bookId?: string;
  /** Only the lab makes PDFs here, to compare them with the screen. In the service an order makes one, for admins. */
  pdfUrl?: string;
  /** Where photos come from. `maker` is null for friends, who only edit. */
  album?: { href: string; title: string; photos: AlbumPhoto[]; words: AlbumWords[]; maker: { albumId: string; orderHref: string; shareHref: string } | null };
}) {
  const router = useRouter();
  const { book, stored, setStored, moved, lost, change, undo, redo, canUndo, canRedo } = useBookHistory(initialBook);
  const [labRevision, setLabRevision] = useState(initialRevision);
  const [title, setTitle] = useState(album?.title ?? "우리 책 만들기");
  const [assets, setAssets] = useState(initialAssets);
  const [page, setPage] = useState(3);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [pen, setPen] = useState<{ color: string; widthMm: number }>({ color: PEN_COLORS[1][0], widthMm: 0.8 });
  const [showGuides, setShowGuides] = useState(false);
  const [sheet, setSheet] = useState<"pages" | "settings" | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [turn, setTurn] = useState<Turn>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(initialNotice ? { tone: "info", text: initialNotice } : null);
  const [editingId, setEditingId] = useState<string | null>(null);
  /** The text whose words are being changed in the settings. */
  const [panelId, setPanelId] = useState<string | null>(null);
  const [picking, setPicking] = useState<"add" | "swap" | "layout" | null>(null);
  const [seenTitle, setSeenTitle] = useState(album?.title);
  if (album && album.title !== seenTitle) {
    setSeenTitle(album.title);
    setTitle(album.title);
  }
  /** The lab book was saved in another window. */
  const [conflict, setConflict] = useState(false);
  const [session] = useState(newId);
  const renameRef = useRef<HTMLDialogElement>(null);
  const shared = useSharedBook({
    bookId: bookId ?? null,
    session,
    revision: initialRevision,
    clean: !!initialNotice,
    book, stored, setStored,
    onState: (state) => {
      setTitle(state.title);
      setAssets((all) => ({ ...state.assets, ...all }));
      if (state.refused) setMessage({ tone: "error", text: `책에 담기 동의가 없는 사진이나 글 ${state.refused}개는 넣거나 뺄 수 없었어요.` });
      if (state.shut) setMessage({ tone: "info", text: "친구가 쓰고 있는 글은 바꾸지 않았어요." });
    },
    onAgain: () => void room.refresh(),
  });
  const wide = useMedia(WIDE);
  const typeOnPaper = useMedia(TYPE_ON_PAPER);

  // A friend moved or took out spreads: stay with the one on screen.
  const [seenMove, setSeenMove] = useState(moved);
  if (moved !== seenMove) {
    setSeenMove(moved);
    const here = moved!.from[spreadOfPage(Math.min(page, moved!.from.length * 2), moved!.from.length * 2)];
    const now = moved!.to.indexOf(here);
    if (now > 0) setPage(now * 2 + (page % 2));
    else if (now === 0 && page !== 1) setPage(moved!.to.length * 2); // the back cover
    else if (now < 0) {
      setPage(Math.min(page, moved!.to.length * 2 - 1));
      setMessage({ tone: "info", text: "보고 있던 면을 친구가 뺐어요." });
    }
  }
  const [seenLost, setSeenLost] = useState(lost);
  if (lost !== seenLost) {
    setSeenLost(lost);
    setMessage({ tone: "info", text: "그사이 친구가 바꾸거나 지운 부분은 그대로 두었어요." });
  }

  const spreads = bookSpreads(book.pageCount);
  // Undoing "add pages" can leave the current page beyond the end.
  const current = Math.min(page, book.pageCount);
  const index = spreadOfPage(current, book.pageCount);
  const spread = spreads[index];
  const { elements } = book.spreads[index];
  // Phones start with the whole sheet and can zoom in on one half to write.
  const onlyPage = zoomed && !wide ? current : null;
  const selected = elements.find((el) => el.id === selectedId) ?? null;
  const editing = tool === "select" && selected?.type === "text" && selected.id === editingId ? selected : null;
  const dirty = book !== stored;
  const typingIn = editing?.id ?? (panelId !== null && selected?.id === panelId ? panelId : null);
  const room = useRoom(shared.gone ? null : (bookId ?? null), session, { spread: book.spreads[index].id, part: selected?.id ?? null, typing: !!typingIn });
  useTextHold({
    bookId: shared.gone ? null : (bookId ?? null), session, part: typingIn,
    onHeld: shared.hear,
    onRefused: (user) => { setEditingId(null); setPanelId(null); setMessage(busyText(room.nameOf(user))); },
    save: shared.save,
  });
  /** Tells when somebody else is typing in it; the database refuses such changes in any case. */
  const isTaken = (id: string) => {
    const writer = room.peers.find((peer) => peer.typing && peer.part === id);
    if (writer) setMessage(busyText(writer.name));
    return !!writer;
  };
  const usedPhotos = new Set(book.spreads.flatMap((s) => s.elements.flatMap((el) => (el.type === "image" ? [el.assetId] : []))));
  const isBlank = (shown: number) =>
    !elements.some((el) => {
      const box = bounds(el);
      const left = pageOffset(shown);
      return box.right > left && box.left < left + PAGE_WIDTH_MM;
    });

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setElements = (update: (elements: PageElement[]) => PageElement[], key?: string) =>
    change((b) => ({ ...b, spreads: b.spreads.map((s, i) => (i === index ? { ...s, elements: update(s.elements) } : s)) }), key);
  const replace = (next: PageElement, key: string) =>
    !isTaken(next.id) && setElements((all) => all.map((el) => (el.id === next.id ? next : el)), key);
  const remove = (id: string, key?: string) => {
    if (isTaken(id)) return;
    setElements((all) => (all.some((el) => el.id === id) ? all.filter((el) => el.id !== id) : all), key);
    if (id === selectedId) setSelectedId(null);
    if (id === editingId) setEditingId(null);
  };
  /** An empty text would be invisible, so it does not stay behind. */
  const endEditing = () => {
    if (editing && !editing.text.trim()) remove(editing.id);
    setEditingId(null);
  };
  const select = (id: string | null) => {
    if (id !== editingId) endEditing();
    if (id !== panelId) setPanelId(null);
    setSelectedId(id);
  };
  const startEditing = (id: string) => {
    select(id);
    if (!isTaken(id)) setEditingId(id);
  };
  const nextElement = (after = 0) => ({ id: newId(), zIndex: Math.max(0, ...elements.map((el) => el.zIndex)) + 1 + after });
  const addAndSelect = (added: PageElement) => {
    // Step aside, so a second photo or text does not hide the first.
    let { x, y } = added;
    while (elements.some((el) => el.x === x && el.y === y) && y + 6 < PAGE_HEIGHT_MM) [x, y] = [roundMm(x + 6), roundMm(y + 6)];
    const element = { ...added, x, y };
    endEditing();
    setElements((all) => [...all, element]);
    setSelectedId(element.id);
    setTool("select");
    return element.id;
  };
  const goToPage = (next: number) => {
    const target = spreadOfPage(next, book.pageCount);
    if (target !== index) {
      setTurn((last) => ({ id: (last?.id ?? 0) + 1, direction: target > index ? 1 : -1 }));
      select(null);
    }
    setPage(next);
  };
  const goToSpread = (next: number) => goToPage(spreads[next][next === 0 ? 1 : 0]);
  const pickTool = (next: Tool) => {
    setTool(next);
    if (next !== "select") select(null);
  };

  const warnings = book.spreads.flatMap((s, i) =>
    s.elements.flatMap((el): (PageWarning & { spread: number; type: PageElement["type"] })[] => {
      const found: PageWarning[] =
        el.type === "text" ? textWarnings(el)
        : el.type === "image" && assets[el.assetId] ? imageWarnings(el, assets[el.assetId])
        : [];
      if (hasShortBleed(el)) found.push({ elementId: el.id, code: "short-bleed", detail: "" });
      if (el.type === "image" && album?.maker && assets[el.assetId]?.printOk === false) found.push({ elementId: el.id, code: "no-print-consent", detail: "" });
      if (textOnFold(el)) found.push({ elementId: el.id, code: "text-on-fold", detail: "" });
      return found.map((warning) => ({ ...warning, spread: i, type: el.type }));
    }),
  );

  async function run(label: string, task: () => Promise<Message | null>) {
    setBusy(label);
    setMessage(null);
    try {
      const result = await task();
      setMessage(result);
      return !result;
    } catch {
      setMessage({ tone: "error", text: "연결하지 못했어요. 잠시 후 다시 시도해 주세요." });
      return false;
    } finally {
      setBusy(null);
    }
  }

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void run("사진 올리는 중…", async () => {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/lab/assets", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) return { tone: "error", text: UPLOAD_ERRORS[result.error] ?? "사진을 올리지 못했어요." };
      addPhoto(result.assetId, { width: result.width, height: result.height });
      return null;
    });
  }
  function addPhoto(assetId: string, size: AssetInfo) {
    const scale = Math.min(110 / size.width, 110 / size.height);
    const frame = { w: roundMm(size.width * scale), h: roundMm(size.height * scale) };
    setAssets((all) => ({ ...all, [assetId]: size }));
    addAndSelect({
      type: "image",
      ...nextElement(),
      assetId,
      x: roundMm(pageOffset(current) + (PAGE_WIDTH_MM - frame.w) / 2),
      y: 20,
      ...frame,
      rotation: 0,
      crop: coverCrop(size, frame),
    });
  }

  function addText(words: Partial<TextElement> = {}) {
    const text = withText({
      type: "text",
      ...nextElement(),
      x: pageOffset(current) + 14,
      y: 145,
      w: 120,
      h: 10,
      rotation: 0,
      text: "",
      fontId: "pretendard-regular",
      sizePt: 12,
      lineHeight: 1.6,
      color: "#22241f",
      align: "left",
    }, words);
    // Goes under whatever is already there, as long as the page has room.
    const boxes = elements.filter((el) => el.type !== "stroke").map(bounds).sort((a, b) => a.top - b.top);
    let y = text.y;
    for (const box of boxes) {
      const beside = box.right <= text.x || box.left >= text.x + text.w;
      if (!beside && box.top < y + text.h && box.bottom > y) y = roundMm(box.bottom + 2);
    }
    return addAndSelect(y + text.h <= PAGE_HEIGHT_MM - 8 ? { ...text, y } : text);
  }
  function placeLayout(layout: PageLayout, onto: number, photos: AlbumPhoto[]) {
    setPicking(null);
    setPage(onto);
    if (layout === "letter") return setEditingId(addText({ x: pageOffset(onto) + 14, y: 30, lineHeight: 1.9 }));
    endEditing();
    setAssets((all) => ({ ...all, ...Object.fromEntries(photos.map(({ id, ...size }) => [id, size])) }));
    const frames = photoFrames(layout, photos);
    const added = frames.map((frame, i): PageElement => ({
      type: "image", ...nextElement(i), ...frame, x: roundMm(frame.x + pageOffset(onto)), assetId: photos[i].id, crop: coverCrop(photos[i], frame),
    }));
    setElements((all) => [...all, ...added]);
    setSelectedId(null);
    setTool("select");
  }
  function shiftSpread(by: 1 | -1) {
    select(null);
    change((b) => moveSpread(b, index, by));
    setPage(current + by * 2);
  }
  function dropSpread() {
    select(null);
    const blank = newId();
    change((b) => takeOutSpread(b, index, blank));
    setMessage({ tone: "info", text: "이 면을 빼고 맨 뒤에 빈 면을 채웠어요. 되돌리려면 실행 취소를 누르세요." });
  }
  function swapPhoto(assetId: string, size: AssetInfo) {
    if (selected?.type !== "image") return;
    setAssets((all) => ({ ...all, [assetId]: size }));
    replace({ ...selected, assetId, crop: coverCrop(size, selected) }, `swap-${selected.id}`);
  }

  const onKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.defaultPrevented || picking || previewing || target.closest("input, textarea, select, dialog")) return;
    if ((event.key === "Delete" || event.key === "Backspace") && selected) {
      event.preventDefault();
      remove(selected.id);
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const saveLab = () => {
    const document = book;
    return run("저장 중…", async () => {
      const response = await fetch("/api/lab/book", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: labRevision, document }),
      });
      if (response.status === 409) {
        setConflict(true);
        return { tone: "error", text: "다른 창에서 먼저 저장했어요. 새로고침하면 그 내용을 불러오고, 지금 변경은 사라져요." };
      }
      if (!response.ok) return { tone: "error", text: "저장하지 못했어요. 다시 시도해 주세요." };
      setLabRevision((await response.json()).revision);
      setStored(document, document);
      return null;
    });
  };
  const save = () => (bookId ? shared.save() : saveLab());

  /** Saves first; a second press leaves even when that failed. */
  async function leave(event: MouseEvent, href: string) {
    if (!bookId || (!dirty && !shared.saving) || shared.gone || shared.problem || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (await save()) router.push(href);
  }

  const download = (format: "digital" | "print") =>
    run("PDF 만드는 중…", async () => {
      const response = await fetch(pdfUrl!, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, document: book }),
      });
      if (!response.ok) {
        const { error } = await response.json().catch(() => ({ error: "" }));
        return { tone: "error", text: PDF_ERRORS[error] ?? "PDF를 만들지 못했어요. 다시 시도해 주세요." };
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `book-${format}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return null;
    });

  const fill = (area: "left" | "right" | "both") => () =>
    selected && replace(withFrame(selected, fillFrame(area), assets), `fill-${selected.id}-${area}`);
  const fillOptions = selected?.type === "image"
    ? [
        { label: "양쪽 가득", apply: fill("both") },
        { label: "왼쪽 가득", apply: fill("left") },
        { label: "오른쪽 가득", apply: fill("right") },
      ]
    : [];

  const status = busy ?? (!bookId ? (dirty ? "저장하지 않은 변경이 있어요" : labRevision ? "저장됨" : "새 책")
    : shared.gone ? "접근 권한이 변경되었어요"
    : shared.problem ? "저장하지 못한 변경사항이 있어요"
    : shared.saving || dirty ? "저장 중…"
    : shared.live === false ? "연결이 끊어졌어요. 다시 연결하는 중…" : "모든 변경사항 저장됨");
  const whereIs = (id: string | null) => {
    const at = book.spreads.findIndex((s) => s.id === id);
    return at < 0 ? null : spreadName(spreads[at]);
  };
  const avatars = (className: string) => <PeerAvatars className={className} peers={room.peers} where={whereIs} onGo={(id) => { const at = book.spreads.findIndex((s) => s.id === id); if (at >= 0) goToSpread(at); }} />;
  const shown: Message | null = shared.problem ? { tone: "error", text: shared.problem } : message;

  const thumbnails = (
    <>
      <SpreadThumbnails photoUrl={album ? albumThumb : labPhoto} spreads={book.spreads} peers={room.peers} current={index} onSelect={(next) => { goToSpread(next); setSheet(null); }} />
      {index > 0 && (
        <div role="group" aria-label={`${spreadName(spread)} 옮기기`} className="mt-4 rounded-[10px] bg-card p-2">
          <p className="px-1 text-xs font-bold">{spreadName(spread)}</p>
          <div className="mt-1 grid grid-cols-2 gap-1">
            <Button className="h-11 px-1" variant="ghost" disabled={!canMoveSpread(book, index, -1)} onClick={() => shiftSpread(-1)}>↑ 앞으로</Button>
            <Button className="h-11 px-1" variant="ghost" disabled={!canMoveSpread(book, index, 1)} onClick={() => shiftSpread(1)}>↓ 뒤로</Button>
          </div>
          <Button className="h-11 w-full text-destructive hover:text-destructive" variant="ghost" onClick={dropSpread}>이 면 빼기</Button>
        </div>
      )}
      <Button className="mt-4 h-11 w-full" variant="outline" disabled={!canAddSheet(book)} onClick={() => { const ids = [newId(), newId()]; change((b) => addSheet(b, ids)); }}>4쪽 추가</Button>
      {canRemoveSheet(book) && <Button className="mt-2 h-11 w-full" variant="ghost" onClick={() => { select(null); change(removeSheet); }}>빈 4쪽 빼기</Button>}
      <p className="mt-2 break-keep text-xs leading-relaxed text-muted-foreground">A4 한 장을 접어 끼우면 앞뒤로 펼친 면이 두 개 늘어나요.</p>
    </>
  );

  const settings = (
    <div className="space-y-6 text-sm">
      {tool === "pen" && (
        <fieldset className="space-y-3">
          <legend className="font-bold">펜</legend>
          <div className="flex items-center gap-2">
            {PEN_COLORS.map(([color, name]) => (
              <button key={color} type="button" aria-label={name} aria-pressed={pen.color === color} onClick={() => setPen({ ...pen, color })} className={cn("size-11 rounded-full border-4 border-card", pen.color === color ? "ring-2 ring-primary" : "ring-1 ring-border")} style={{ backgroundColor: color }} />
            ))}
            <input type="color" aria-label="다른 색" className="h-11 w-11" value={pen.color} onChange={(e) => setPen({ ...pen, color: e.target.value })} />
          </div>
          <label className="block">
            굵기 {pen.widthMm}mm
            <input type="range" className="block h-11 w-full accent-primary" min={0.3} max={5} step={0.1} value={pen.widthMm} onChange={(e) => setPen({ ...pen, widthMm: Number(e.target.value) })} />
          </label>
        </fieldset>
      )}
      {tool === "eraser" && <p>지울 손글씨 위를 문지르세요. 한 획씩 지워져요.</p>}
      {tool === "select" && !selected && <p className="break-keep text-muted-foreground">사진이나 글을 끌어서 옮겨 보세요. 글은 한 번 더 누르면 바로 고칠 수 있어요.</p>}
      {selected && (
        <ElementPanel
          key={selected.id}
          element={selected}
          asset={selected.type === "image" ? assets[selected.assetId] : undefined}
          onTyping={(typing) => setPanelId(typing && !isTaken(selected.id) ? selected.id : null)}
          onChange={(next) => replace(next, `edit-${next.id}`)}
          onFrame={(frame) => replace(withFrame(selected, frame, assets), `edit-${selected.id}`)}
          onFill={fillOptions}
          onRemove={() => remove(selected.id)}
          onLayer={(direction) => {
            const levels = elements.map((el) => el.zIndex);
            replace({ ...selected, zIndex: direction > 0 ? Math.max(...levels) + 1 : Math.min(...levels) - 1 }, `layer-${selected.id}-${direction}`);
          }}
        />
      )}

      <section aria-label="인쇄 확인" className="border-t pt-5">
        <h2 className="font-bold">인쇄 확인</h2>
        {warnings.length === 0 && <p className="mt-1 text-muted-foreground">확인할 문제가 없어요.</p>}
        <ul>
          {warnings.map((warning) => (
            <li key={`${warning.elementId}-${warning.code}`}>
              <button type="button" className="min-h-11 break-keep py-2 text-left underline underline-offset-4" onClick={() => { if (warning.spread !== index) goToSpread(warning.spread); setTool("select"); select(warning.elementId); }}>
                {spreadName(spreads[warning.spread])} {KIND_LABEL[warning.type]}: {WARNING_TEXT[warning.code]}{warning.detail && ` (${warning.detail})`}
              </button>
            </li>
          ))}
        </ul>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-4 accent-primary" checked={showGuides} onChange={(e) => setShowGuides(e.target.checked)} />
          안전선 보기
        </label>
      </section>

      {pdfUrl && <section aria-label="PDF" className="border-t pt-5">
        <h2 className="font-bold">PDF ({book.pageCount}쪽)</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button className="h-11" variant="outline" disabled={!!busy} onClick={() => download("digital")}>디지털 PDF</Button>
          <Button className="h-11" variant="outline" disabled={!!busy} onClick={() => download("print")}>인쇄용 PDF</Button>
        </div>
      </section>}
    </div>
  );

  return (
    <div className="flex h-dvh min-h-[560px] flex-col">
      <header className="flex h-[60px] lg:order-1 shrink-0 items-center gap-1 border-b bg-background px-4 lg:h-16">
        {album && <Button asChild variant="ghost" size="icon" className="-ml-2 size-11 shrink-0"><Link href={album.href} aria-label="앨범으로" onClick={(event) => leave(event, album.href)}><ArrowLeft /></Link></Button>}
        <div className="mr-auto min-w-0">
          <h1 className="truncate font-bold">
            {album?.maker ? <button type="button" title="제목 바꾸기" className="max-w-full cursor-pointer truncate rounded underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => renameRef.current?.showModal()}>{title}</button> : title}
          </h1>
          <p role="status" className="truncate text-xs text-muted-foreground">{status}</p>
        </div>
        {avatars("hidden md:flex")}
        <Button variant="ghost" size="icon" className="size-11" aria-label="실행 취소" disabled={!canUndo} onClick={undo}><Undo2 /></Button>
        <Button variant="ghost" size="icon" className="size-11" aria-label="다시 실행" disabled={!canRedo} onClick={redo}><Redo2 /></Button>
        <Button variant="outline" className="ml-1 h-11 px-3 md:px-4" aria-label="미리보기" onClick={() => setPreviewing(true)}><Eye /><span className="hidden md:inline">미리보기</span></Button>
        {/* Books of an album save themselves, so saving by hand is only offered when that failed. */}
        {(!bookId || shared.problem) && <Button className="ml-1 h-11 px-5" onClick={() => save()} disabled={!!busy || !dirty || conflict || shared.gone || shared.saving}>저장</Button>}
        {bookId && album?.maker && <BookMenu book={{ id: bookId, albumId: album.maker.albumId, title }} editor={{ onLeave: leave, renameRef }} />}
      </header>
      {picking === "layout" && album && (
        <LayoutPicker
          photos={album.photos}
          used={usedPhotos}
          pages={spread.map((shown) => ({ page: shown, name: pageName(shown, book.pageCount), blank: isBlank(shown) }))}
          firstPage={isBlank(current) ? current : (spread.find(isBlank) ?? current)}
          onPlace={placeLayout}
          onClose={() => setPicking(null)}
        />
      )}
      {picking && picking !== "layout" && album && (
        <AlbumPicker
          photos={album.photos}
          words={picking === "swap" ? null : album.words}
          used={usedPhotos}
          onPhoto={({ id, ...size }) => { (picking === "swap" ? swapPhoto : addPhoto)(id, size); setPicking(null); }}
          onWords={(text, memoryId, small) => { addText({ text, memoryId, ...(small && { sizePt: 9, color: "#686a63" }) }); setPicking(null); }}
          onClose={() => setPicking(null)}
        />
      )}
      {previewing && <BookPreview photoUrl={album ? albumPhoto : labPhoto} book={book} onClose={() => setPreviewing(false)}
        action={album?.maker && (
          <div className="flex gap-2">
            <Button asChild variant="outline" className="h-11 px-5"><Link href={album.maker.orderHref} onClick={(event) => leave(event, album.maker!.orderHref)}>인쇄 주문하기</Link></Button>
            <Button asChild className="h-11 px-5 font-bold"><Link href={album.maker.shareHref} onClick={(event) => leave(event, album.maker!.shareHref)}>공유하기</Link></Button>
          </div>
        )}
      />}
      {shown && (
        <p role="alert" className={cn("shrink-0 break-keep border-b lg:order-3 bg-card px-4 py-3 text-sm", shown.tone === "error" && "font-bold text-destructive")}>{shown.text}</p>
      )}

      {editing && !typeOnPaper && <TextStrip key={editing.id} element={editing} onText={(text) => replace(withText(editing, { text }), `edit-${editing.id}`)} onDone={endEditing} />}

      <div className="flex min-h-0 flex-1 lg:order-4">
        <nav aria-label="쪽 목록" className="hidden w-[200px] shrink-0 overflow-y-auto border-r p-4 lg:block">{thumbnails}</nav>

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#e4dfd2]">
          <div className="flex shrink-0 items-center justify-center gap-2 px-3 pt-3">
            {avatars("md:hidden")}
            <p className={cn("break-keep text-center text-xs leading-relaxed md:text-sm", room.peers.length > 0 && "max-md:hidden")}>
              가운데 점선이 접는 선이에요.{" "}
              {isOneSheet(spread, book.pageCount)
                ? "이 면은 종이 한 장이라 사진이 끊김 없이 이어져요."
                : "양쪽이 서로 다른 종이라, 걸친 사진은 조금 어긋날 수 있어요."}
            </p>
            <Button variant="ghost" size="icon" className="size-11 md:hidden" aria-label={zoomed ? "펼친 책 전체 보기" : "한쪽 크게 보기"} onClick={() => setZoomed(!zoomed)}>{zoomed ? <ZoomOut /> : <ZoomIn />}</Button>
          </div>
          <div className="min-h-0 flex-1 p-3 md:p-10 md:pt-6">
            <div className="grid h-full place-items-center [container-type:size]">
              <div
                className={onlyPage ? "w-[min(100cqw,calc(100cqh*148/210))]" : "w-[min(100cqw,calc(100cqh*296/210))]"}
                style={{ aspectRatio: onlyPage ? "148 / 210" : "296 / 210" }}
                onPointerMove={(event) => {
                  // A finger has no place to show between touches; what it selects is shown instead.
                  if (!bookId || event.pointerType === "touch") return;
                  const box = event.currentTarget.getBoundingClientRect();
                  const x = (event.clientX - box.left) / box.width;
                  const y = (event.clientY - box.top) / box.height;
                  const across = onlyPage ? (x + (onlyPage % 2)) / 2 : x;
                  room.point(x >= 0 && x <= 1 && y >= 0 && y <= 1 ? [Math.round(across * 1000) / 1000, Math.round(y * 1000) / 1000] : null);
                }}
                onPointerLeave={() => room.point(null)}
              >
                <OpenBook spread={spread} pageCount={book.pageCount} onlyPage={onlyPage} turn={turn}>
                  <BookCanvas
                    spread={spread}
                    onlyPage={onlyPage}
                    handleScale={wide || onlyPage ? 1 : 2}
                    elements={elements}
                    assets={assets}
                    photoUrl={album ? albumPhoto : labPhoto}
                    tool={tool}
                    pen={pen}
                    selectedId={selectedId}
                    hiddenId={typeOnPaper && editing ? editing.id : null}
                    showGuides={showGuides}
                    nextElement={nextElement}
                    onSelect={select}
                    onEdit={startEditing}
                    onPage={setPage}
                    onReplace={replace}
                    onAdd={(element) => setElements((all) => [...all, element])}
                    onRemove={remove}
                  />
                  {bookId && <PeerMarks peers={room.peers.filter((peer) => peer.spread === book.spreads[index].id)} elements={elements} onlyPage={onlyPage} />}
                  {elements.length === 0 && (
                    <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 break-keep text-center text-xs text-muted-foreground md:text-base">
                      <span className="rounded-full bg-white px-4 py-2">빈 종이예요. 사진이나 글을 넣어 보세요.</span>
                    </p>
                  )}
                  {typeOnPaper && editing && <PaperTextEditor key={editing.id} element={editing} onlyPage={onlyPage} onText={(text) => replace(withText(editing, { text }), `edit-${editing.id}`)} onDone={endEditing} />}
                  {tool === "select" && selected && (
                    <SelectionBar
                      element={selected}
                      onlyPage={onlyPage}
                      editing={!!editing}
                      onEdit={() => (editing ? endEditing() : startEditing(selected.id))}
                      onStyle={(patch) => selected.type === "text" && replace(withText(selected, patch), `style-${selected.id}`)}
                      onSwap={album && (() => setPicking("swap"))}
                      onRemove={() => remove(selected.id)}
                    />
                  )}
                </OpenBook>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center justify-center gap-1 pb-3 text-sm">
            <Button variant="ghost" className="h-11 lg:hidden" aria-expanded={sheet === "pages"} onClick={() => setSheet(sheet === "pages" ? null : "pages")}><BookOpen />쪽</Button>
            <Button variant="ghost" size="icon" className="size-11" aria-label="앞으로 넘기기" disabled={onlyPage ? current === 1 : index === 0} onClick={() => (onlyPage ? goToPage(current - 1) : goToSpread(index - 1))}>←</Button>
            <span aria-live="polite" className="min-w-20 text-center">{onlyPage ? pageName(current, book.pageCount) : spreadName(spread)}</span>
            <Button variant="ghost" size="icon" className="size-11" aria-label="뒤로 넘기기" disabled={onlyPage ? current === book.pageCount : index === spreads.length - 1} onClick={() => (onlyPage ? goToPage(current + 1) : goToSpread(index + 1))}>→</Button>
            <Button variant="ghost" className="h-11 lg:hidden" aria-expanded={sheet === "settings"} onClick={() => setSheet(sheet === "settings" ? null : "settings")}><SlidersHorizontal />설정</Button>
          </div>
        </main>

        <aside aria-label="설정" className="hidden w-[300px] shrink-0 overflow-y-auto border-l p-5 lg:block">{settings}</aside>
      </div>

      {sheet && (
        <section aria-label={sheet === "pages" ? "쪽 목록" : "설정"} className="max-h-[42dvh] shrink-0 overflow-y-auto rounded-t-[20px] border-t bg-background p-5 lg:hidden">
          <div className="mb-2 flex justify-end"><Button variant="ghost" className="h-11" onClick={() => setSheet(null)}>닫기</Button></div>
          {sheet === "pages" ? thumbnails : settings}
        </section>
      )}

      <div role="toolbar" aria-label="편집 도구" className="flex shrink-0 gap-1 border-t bg-background p-1 [padding-bottom:max(4px,env(safe-area-inset-bottom))] lg:order-2 lg:justify-center lg:border-b lg:border-t-0">
        <ToolButton icon={<MousePointer2 />} label="선택" active={tool === "select"} onClick={() => pickTool("select")} />
        {album ? <ToolButton icon={<ImagePlus />} label="사진" onClick={() => setPicking("add")} /> : (
          <label className={cn(toolClass(), "focus-within:outline focus-within:outline-2 focus-within:outline-primary")}>
            <ImagePlus />사진
            <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={!!busy} />
          </label>
        )}
        {album && <ToolButton icon={<LayoutGrid />} label="배치" onClick={() => setPicking("layout")} />}
        <ToolButton icon={<Type />} label="글" onClick={() => setEditingId(addText())} />
        <ToolButton icon={<PenLine />} label="펜" active={tool === "pen"} onClick={() => pickTool("pen")} />
        <ToolButton icon={<Eraser />} label="지우개" active={tool === "eraser"} onClick={() => pickTool("eraser")} />
      </div>
    </div>
  );
}
