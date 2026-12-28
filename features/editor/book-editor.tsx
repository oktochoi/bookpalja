"use client";

import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, CircleHelp, Eye, Package, Redo2, SlidersHorizontal, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type MouseEvent, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { TooltipLayer } from "@/components/ui/tooltip";
import { BookMenu } from "@/features/books/book-tools";
import { type BookDocument, SPREAD_WIDTH_MM, addSheet, bookSpreads, bounds, canAddSheet, canCopySpread, canRemoveSheet, copySpread, fillFrame, isOneSheet, moveSpread, pageName, pageOffset, removeSheet, spreadName, spreadOfPage, takeOutSpread } from "@/lib/print/book";
import { newId } from "@/lib/new-id";
import { type Frame, roundMm } from "@/lib/print/frame";
import { coverCrop } from "@/lib/print/image-fit";
import { type ImageElement, PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement, type TextElement } from "@/lib/print/page-schema";
import { PAGE_LAYOUTS, type PageLayout, arrange, clearArea, onLines, rearranged } from "@/lib/print/page-layouts";
import { THEMES, themeUsed } from "@/lib/print/themes";
import { cn } from "@/lib/utils";
import { align, copies, findSpot, freeSpot, restack, spotAround } from "./arrange";
import { AlbumPicker, type AlbumWords } from "./album-picker";
import { BookCanvas } from "./book-canvas";
import { BookPreview } from "./book-preview";
import { type AssetInfo, type Assets, type Pen, type Tool, withFrame, withText } from "./element-ops";
import { EditorTools } from "./editor-tools";
import { ElementPanel } from "./element-panel";
import { albumPhoto, albumThumb, labPhoto } from "./element-view";
import { HelpPanel } from "./help";
import { LayoutPicker } from "./layout-picker";
import { type Paper, type Side, isBackground, paperOf, withPaper, withUsualPaper } from "./background";
import { type Material, MaterialPicker, type Stamp } from "./material-picker";
import { Palette } from "./palette";
import { PaperSettings } from "./paper-settings";
import { OpenBook, type Turn } from "./open-book";
import { PaperTextEditor, SelectionBar, TextStrip } from "./on-paper";
import type { AlbumPhoto } from "./photo-grid";
import { PeerAvatars, PeerMarks } from "./peers";
import { SpreadStrip } from "./spread-strip";
import { GUIDES, useGuides } from "./use-kept";
import { useBookHistory } from "./use-book-history";
import { movingOf, withMoving } from "./moving";
import { useRoom } from "./use-room";
import { useTextHold } from "./use-text-hold";
import { useSharedBook } from "./use-shared-book";
import { WIDE, useHeightLeft, useMedia } from "./use-media";

/** Something without a free place, until a place is pressed. */
type Placing = { w: number; h: number; make: (frame: Frame) => PageElement; typed: boolean };
type Message = { tone: "info" | "error"; text: string };
const PENS: { name: string; pen: Pen }[] = [
  { name: "사인펜", pen: { color: "#3248be", widthMm: 0.8 } },
  { name: "붓펜", pen: { color: "#22241f", widthMm: 2 } },
  { name: "형광펜", pen: { color: "#f4c95d", widthMm: 5, opacity: 0.45 } },
];
const UPLOAD_ERRORS: Record<string, string> = {
  "too-large": "사진이 너무 커요. 25MB 이하 사진을 골라 주세요.",
  heic: "HEIC 사진은 아직 지원하지 않아요. JPEG로 바꿔서 올려 주세요.",
  unsupported: "JPEG, PNG, WebP 사진만 올릴 수 있어요.",
  unreadable: "사진 파일이 손상되어 열 수 없어요.",
};
const PDF_ERRORS: Record<string, string> = {
  "missing-asset": "사진 파일을 찾을 수 없어요. 사진을 지우고 다시 올려 주세요.",
};
const ROOMY = "(min-width: 1024px)";
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const MOVED_MS = 1500;
/** Where words start on an empty page: under a photo. */
const TEXT_TOP_MM = 145;
const ZOOMS = [1, 1.25, 1.5, 2, 3];
/** Enough room to type on the paper, and no on-screen keyboard covering it. */
const TYPE_ON_PAPER = "(min-width: 768px) and (pointer: fine)";

/** Also told when it happens while the book is open. */
const PARTS_LEFT = "앨범에서 지워졌거나 책에 담을 수 없게 된 사진과 글이 빠졌어요.";

/** `name` is null when it is one's own other window. */
const busyText = (name: string | null): Message => ({ tone: "info", text: name ? `${name}님이 이 글을 쓰고 있어요. 다른 사진이나 글은 고칠 수 있어요.` : "다른 창에서 이 글을 쓰고 있어요." });

export function BookEditor({
  initialBook,
  initialRevision,
  initialAssets,
  partsLeft = false,
  bookId,
  materials = false,
  pdfUrl,
  album,
  startAt,
}: {
  initialBook: BookDocument;
  initialRevision: number;
  initialAssets: Assets;
  /** Parts were left out on opening. */
  partsLeft?: boolean;
  /** A real book, which saves by itself and is edited by everyone in the album; without it, the lab book. */
  bookId?: string;
  /** Whether the database can hold decorations. */
  materials?: boolean;
  /** Only the lab makes PDFs here, to compare them with the screen. In the service an order makes one, for admins. */
  pdfUrl?: string;
  /** The part to begin with, when it is still there. */
  startAt?: string;
  /** Where photos come from. `maker` is null for friends, who only edit. */
  album?: { href: string; title: string; photos: AlbumPhoto[]; words: AlbumWords[]; maker: { albumId: string; orderHref: string; shareHref: string } | null };
}) {
  const router = useRouter();
  const { book, stored, setStored, moved, lost, change, undo, redo, canUndo, canRedo } = useBookHistory(initialBook);
  const [labRevision, setLabRevision] = useState(initialRevision);
  const [title, setTitle] = useState(album?.title ?? "우리 책 만들기");
  const [assets, setAssets] = useState(initialAssets);
  const [start] = useState(() => {
    const at = initialBook.spreads.findIndex((s) => s.elements.some((el) => el.id === startAt && !isBackground(el)));
    if (at < 0) return null;
    const part = initialBook.spreads[at].elements.find((el) => el.id === startAt)!;
    return { id: part.id, page: bookSpreads(initialBook.pageCount)[at][part.x + part.w / 2 < PAGE_WIDTH_MM ? 0 : 1] };
  });
  const [turnedTo, setPage] = useState(start?.page ?? null);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>(start ? [start.id] : []);
  /** Presses add to the selection. */
  const [several, setSeveral] = useState(false);
  const [croppingId, setCroppingId] = useState<string | null>(null);
  /** What is being dragged here, or was and is not stored yet: others see it meanwhile. */
  const [movingIds, setMovingIds] = useState<readonly string[]>([]);
  const [tool, setTool] = useState<Tool>("select");
  const [{ name: penName, pen }, choosePen] = useState(PENS[0]);
  const setPen = (next: Pen) => choosePen({ name: penName, pen: next });
  const guides = useGuides();
  const [helping, setHelping] = useState(false);
  const [sheet, setSheet] = useState<"pages" | "settings" | null>(null);
  /** Phones show one page, large enough to read, until the whole spread is asked for. */
  const [zoomed, setZoomed] = useState(true);
  /** Made larger only for typing. */
  const [lent, setLent] = useState(false);
  /** How much larger than fitting the paper is drawn; phones show one page instead. */
  const [zoom, setScale] = useState(1);
  /** Settings at the side: null until chosen, then as wide screens have room for it. */
  const [panel, setPanel] = useState<boolean | null>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const [previewing, setPreviewing] = useState(false);
  const [turn, setTurn] = useState<Turn>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** Errors stay over the paper until closed; the rest passes by, so the paper keeps its place. */
  const [message, setMessage] = useState<Message | null>(null);
  useEffect(() => { if (message?.tone === "info") toast(message.text); }, [message]);
  const [notice, setNotice] = useState(partsLeft ? PARTS_LEFT : undefined);
  const [editingId, setEditingId] = useState<string | null>(null);
  /** The text whose words are being changed in the settings. */
  const [panelId, setPanelId] = useState<string | null>(null);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [picking, setPicking] = useState<"add" | "swap" | "layout" | "material" | null>(null);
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
    clean: partsLeft,
    book, stored, setStored,
    onState: (state) => {
      setTitle(state.title);
      setAssets((all) => ({ ...state.assets, ...all }));
      if (state.lost) setNotice(PARTS_LEFT);
      if (state.refused) setMessage({ tone: "error", text: `책에 담기 동의가 없는 사진이나 글 ${state.refused}개는 넣거나 뺄 수 없었어요.` });
      if (state.shut) setMessage({ tone: "info", text: "다른 멤버가 쓰고 있는 글은 바꾸지 않았어요." });
    },
    onAgain: () => void room.refresh(),
  });
  const wide = useMedia(WIDE);
  const typeOnPaper = useMedia(TYPE_ON_PAPER);
  /** The first page inside where there is one at a time, or else the right one. */
  const page = turnedTo ?? (wide || !zoomed ? 3 : 2);
  const roomy = useMedia(ROOMY);
  const fingers = useMedia("(pointer: coarse)");
  const scale = wide ? zoom : 1;
  const zoomBy = (by: 1 | -1) => setScale(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.findIndex((step) => step >= zoom) + by))]);
  const onWheel = useEffectEvent((event: WheelEvent) => {
    // Pinching on a trackpad arrives as a wheel with Ctrl held.
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    setScale((now) => Math.min(ZOOMS.at(-1)!, Math.max(1, Math.round(now * Math.exp(-event.deltaY / 200) * 100) / 100)));
  });
  useEffect(() => {
    const desk = deskRef.current!;
    desk.addEventListener("wheel", onWheel, { passive: false });
    return () => desk.removeEventListener("wheel", onWheel);
  }, []);
  // The middle of the view stays the middle when the paper grows.
  const shownScale = useRef(1);
  useLayoutEffect(() => {
    const view = viewRef.current!;
    const grown = scale / shownScale.current;
    const [x, y] = shownScale.current > 1 ? [view.scrollLeft, view.scrollTop] : [0, 0];
    shownScale.current = scale;
    // Nothing is returned: some browsers answer scrollTo with a promise, which is no clean-up.
    if (scale === 1) view.scrollTo(0, 0);
    else if (!x && !y) view.scrollTo((view.scrollWidth - view.clientWidth) / 2, (view.scrollHeight - view.clientHeight) / 2);
    else view.scrollTo((x + view.clientWidth / 2) * grown - view.clientWidth / 2, (y + view.clientHeight / 2) * grown - view.clientHeight / 2);
  }, [scale]);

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
      setMessage({ tone: "info", text: "보고 있던 면을 다른 멤버가 뺐어요." });
    }
  }
  const [seenLost, setSeenLost] = useState(lost);
  if (lost !== seenLost) {
    setSeenLost(lost);
    setMessage({ tone: "info", text: "그사이 다른 멤버가 바꾸거나 지운 부분은 그대로 두었어요." });
  }

  const spreads = bookSpreads(book.pageCount);
  // Undoing "add pages" can leave the current page beyond the end.
  const current = Math.min(page, book.pageCount);
  const index = spreadOfPage(current, book.pageCount);
  const spread = spreads[index];
  /** All of the spread, and what can be selected on it. */
  const { elements: everything } = book.spreads[index];
  const elements = everything.filter((el) => !isBackground(el));
  const onlyPage = zoomed && !wide ? current : null;
  const chosen = elements.filter((el) => selectedIds.includes(el.id));
  const chosenIds = chosen.map((el) => el.id);
  /** The one thing that is selected, when it is just one. */
  const selected = chosen.length === 1 ? chosen[0] : null;
  const cropping = tool === "select" && selected?.type === "image" && !selected.locked && selected.id === croppingId;
  const editing = tool === "select" && selected?.type === "text" && selected.id === editingId ? selected : null;
  /** Typing on a phone: the keyboard needs the room of the tools. */
  const cramped = !!editing && !wide;
  const heightLeft = useHeightLeft(cramped);
  const dirty = book !== stored;
  const typingIn = editing?.id ?? (panelId !== null && selected?.id === panelId ? panelId : null);
  const room = useRoom(shared.gone ? null : (bookId ?? null), session, { spread: book.spreads[index].id, part: chosenIds[0] ?? null, typing: !!typingIn, moving: movingIds.length ? movingOf(elements.filter((el) => movingIds.includes(el.id))) : undefined });
  const peersHere = room.peers.filter((peer) => peer.spread === book.spreads[index].id);
  const live = withMoving(everything, peersHere.flatMap((peer) => peer.moving ?? []).filter(({ id }) => !movingIds.includes(id)), assets);
  // Others need a moment to fetch what was stored; without it things would jump back and forth.
  useEffect(() => {
    if (dirty || !movingIds.length) return;
    const timer = setTimeout(() => setMovingIds([]), MOVED_MS);
    return () => clearTimeout(timer);
  }, [dirty, movingIds]);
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
      if (isBackground(el)) return false;
      const box = bounds(el);
      const left = pageOffset(shown);
      return box.right > left && box.left < left + PAGE_WIDTH_MM;
    });

  /** The photos of a page, from the top down. */
  const photosOn = (shown: number) => [...new Set(elements.filter((el): el is ImageElement => el.type === "image" && el.x + el.w / 2 >= pageOffset(shown) && el.x + el.w / 2 < pageOffset(shown) + PAGE_WIDTH_MM).sort((a, b) => a.y - b.y || a.x - b.x).map((el) => el.assetId))];

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setElements = (update: (elements: PageElement[]) => PageElement[], key?: string) =>
    change((b) => ({ ...b, spreads: b.spreads.map((s, i) => (i === index ? { ...s, elements: update(s.elements) } : s)) }), key);
  /** Changes parts, unless somebody is typing in one of them. */
  const replaceAll = (next: PageElement[], key?: string) => {
    if (!next.length || next.some((el) => isTaken(el.id))) return;
    const byId = new Map(next.map((el) => [el.id, el]));
    setElements((all) => all.map((el) => byId.get(el.id) ?? el), key);
  };
  const replace = (next: PageElement, key: string) => replaceAll([next], key);
  const removeAll = (ids: readonly string[], key?: string) => {
    const gone = elements.filter((el) => ids.includes(el.id) && !el.locked).map((el) => el.id);
    if (!gone.length || gone.some(isTaken)) return;
    setElements((all) => all.filter((el) => !gone.includes(el.id)), key);
    setSelectedIds((now) => now.filter((id) => !gone.includes(id)));
    if (editingId && gone.includes(editingId)) setEditingId(null);
  };
  const remove = (id: string, key?: string) => removeAll([id], key);
  /** An empty text would be invisible, so it does not stay behind. */
  const endEditing = () => {
    if (editing && !editing.text.trim()) remove(editing.id);
    setEditingId(null);
    if (lent) { setZoomed(false); setLent(false); }
  };
  const selectAll = (ids: readonly string[]) => {
    const id = ids.length === 1 ? ids[0] : null;
    if (id !== editingId) endEditing();
    if (id !== panelId) setPanelId(null);
    if (id !== croppingId) setCroppingId(null);
    if (!ids.length) setSeveral(false);
    setSelectedIds(ids);
  };
  const select = (id: string | null) => selectAll(id ? [id] : []);
  const startEditing = (id: string) => {
    const element = elements.find((el) => el.id === id);
    if (!element || element.locked) return;
    select(id);
    if (element.type === "image") setCroppingId(id);
    else if (element.type === "text" && !isTaken(id)) startTyping(id, element);
  };
  /** Phones show the page that is written on, and the whole book again afterwards. */
  const startTyping = (id: string, { x, w }: PageElement) => {
    setEditingId(id);
    setSheet(null);
    if (wide || (zoomed && !lent)) return;
    setPage(spread[x + w / 2 < PAGE_WIDTH_MM ? 0 : 1]);
    setZoomed(true);
    setLent(true);
  };
  const copy = () => {
    if (!chosen.length) return;
    endEditing();
    const added = copies(chosen, elements, newId);
    setElements((all) => [...all, ...added]);
    setSelectedIds(added.map((el) => el.id));
  };
  const group = () => {
    const [{ groupId }] = chosen;
    const together = !!groupId && chosen.every((el) => el.groupId === groupId);
    const name = newId();
    replaceAll(chosen.map((el) => ({ ...el, groupId: together ? null : name })));
  };
  const lock = (locked: boolean) => {
    endEditing();
    setCroppingId(null);
    replaceAll(chosen.map((el) => ({ ...el, locked })));
  };
  const nextElement = (after = 0) => ({ id: newId(), zIndex: Math.max(0, ...elements.map((el) => el.zIndex)) + 1 + after });
  const addAndSelect = (added: PageElement) => {
    // Step aside, so a second photo or text does not hide the first.
    let { x, y } = added;
    while (elements.some((el) => el.x === x && el.y === y) && y + 6 < PAGE_HEIGHT_MM) [x, y] = [roundMm(x + 6), roundMm(y + 6)];
    const element = { ...added, x, y };
    endEditing();
    setElements((all) => [...all, element]);
    setSelectedIds([element.id]);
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
    setPlacing(null);
    setTool(next);
    // A phone has room for one thing at a time.
    setSheet(null);
    if (next !== "select") select(null);
  };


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
    const sizes = [1, 0.8, 0.6].map((share) => ({ w: roundMm(size.width * scale * share), h: roundMm(size.height * scale * share) }));
    setAssets((all) => ({ ...all, [assetId]: size }));
    putInRoom(sizes, 20, (frame) => ({ type: "image", ...nextElement(), assetId, ...frame, crop: coverCrop(size, frame) }));
  }
  /** Where nothing is covered: on this page, a little smaller if need be, or on the one beside it. Otherwise the place is asked for. */
  function putInRoom(sizes: { w: number; h: number }[], top: number, make: Placing["make"], typed = false) {
    // The back of a book is not simply more room for its front.
    const pages = index === 0 ? [current] : [current, ...spread.filter((shown) => shown !== current)];
    for (const onto of pages) for (const { w, h } of sizes) {
      const spot = findSpot(elements, pageOffset(onto), w, h, { x: (PAGE_WIDTH_MM - w) / 2, y: top });
      if (!spot) continue;
      setPage(onto);
      return place(make({ ...spot, w, h, rotation: 0 }), typed);
    }
    endEditing();
    select(null);
    setTool("select");
    setPlacing({ ...sizes.at(-1)!, make, typed });
  }
  function place(element: PageElement, typed: boolean) {
    setPlacing(null);
    // Another spread may be open by now.
    const id = addAndSelect({ ...element, zIndex: nextElement().zIndex });
    if (typed) startTyping(id, element);
  }

  /** The style the pages inside have, told by their letters; the cover may be that of the album. */
  const theme = themeUsed(book.spreads.slice(1).flatMap((s) => s.elements.flatMap((el) => (el.type === "text" ? [el.fontId] : []))));
  const styled = theme !== THEMES.minimal;
  const textFrom = (words: Partial<TextElement>) =>
    withText({
      type: "text",
      ...nextElement(),
      x: pageOffset(current) + 14,
      y: TEXT_TOP_MM,
      w: 120,
      h: 10,
      rotation: 0,
      text: "",
      fontId: "pretendard-regular",
      sizePt: 12,
      lineHeight: 1.6,
      color: "#22241f",
      align: "left",
      ...(styled && { ...theme.body, color: theme.ink, align: theme.align }),
    }, words);
  /** Under what is already there, as long as this page has room. */
  function putText(words: Partial<TextElement> = {}, typed = false) {
    const make = (frame: Partial<Frame>) => textFrom({ ...frame, ...words });
    const boxes = elements.filter((el) => el.type !== "stroke").map(bounds).sort((a, b) => a.top - b.top);
    const { h, w } = make({});
    const x = pageOffset(current) + (PAGE_WIDTH_MM - w) / 2;
    let y = TEXT_TOP_MM;
    for (const box of boxes) if (box.right > x && box.left < x + w && box.top < y + h && box.bottom > y) y = roundMm(box.bottom + 2);
    putInRoom([w, 90, 60].map((width) => ({ w: width, h: make({ w: width }).h })), y + h <= PAGE_HEIGHT_MM - 8 ? y : TEXT_TOP_MM, make, typed);
  }
  const free = (w: number, h: number) => ({ ...freeSpot(elements, pageOffset(current), w, h), w, h, rotation: 0 });
  function addMaterial(material: Material) {
    addAndSelect({ type: "shape", ...nextElement(), ...free(material.w, material.h), ...material });
  }
  /** Ink around a date that stays ordinary text; the two move together. */
  function addStamp({ material, text, sizePt, bold, color }: Stamp) {
    const w = material?.w ?? 44;
    const words = withText({
      type: "text", ...nextElement(1), x: 0, y: 0, w, h: 0.1, rotation: 0, text, sizePt, color, lineHeight: 1.3, align: "center", fontId: bold ? "pretendard-bold" : "pretendard-regular",
    }, {});
    if (!material) return addAndSelect({ ...words, ...free(w, words.h) });
    const ink = free(material.w, material.h);
    const date = { ...words, x: ink.x, y: roundMm(ink.y + (ink.h - words.h) / 2) };
    const groupId = newId();
    const added: PageElement[] = [{ type: "shape", ...nextElement(), ...ink, ...material, groupId }, { ...date, groupId }];
    endEditing();
    setElements((all) => [...all, ...added]);
    setSelectedIds(added.map((el) => el.id));
    setTool("select");
  }
  const setPaper = (side: Side, paper: Paper | null) => setElements((all) => withPaper(all, side, paper, newId), `paper-${index}-${side}`);
  function placeLayout(layout: PageLayout, onto: number, photos: AlbumPhoto[], again: boolean) {
    setPicking(null);
    setPage(onto);
    if (layout === "spread") setZoomed(false);
    if (layout === "letter") {
      const side = onto % 2 ? "right" : "left";
      const lined = theme.letterPaper;
      const under = paperOf(elements, side);
      if (lined && isBlank(onto) && (!under || under.design === theme.paper?.design)) setPaper(side, lined);
      const area = clearArea(theme, onto);
      return place(textFrom(styled ? { x: area.x, w: area.w, y: lined ? onLines(30, theme.body) : 30 } : { x: pageOffset(onto) + 14, y: 30, lineHeight: 1.9 }), true);
    }
    endEditing();
    setAssets((all) => ({ ...all, ...Object.fromEntries(photos.map(({ id, width, height, printOk }) => [id, { width, height, printOk }])) }));
    if (again) {
      const known = new Set(album?.photos.map(({ id }) => id));
      setElements((all) => rearranged(all, layout, theme, onto, photos, known));
      setSelectedIds([]);
      return setTool("select");
    }
    // In the letters of the rest of the book, with the words that belong to the photo.
    const memory = PAGE_LAYOUTS[layout].words ? album?.words.find((entry) => entry.memoryId === photos[0].memoryId) : undefined;
    const words = memory && (memory.caption || memory.date) ? { memoryId: memory.memoryId, text: memory.caption, date: memory.date } : null;
    const added = arrange(layout, theme, onto, photos, words, onto).map((el, i) => ({ ...el, zIndex: nextElement(i).zIndex }));
    setElements((all) => [...all, ...added]);
    setSelectedIds([]);
    setTool("select");
  }
  function shiftSpread(from: number, to: number) {
    select(null);
    change((b) => moveSpread(b, from, to));
    setPage(to * 2 + (current % 2));
  }
  function doubleSpread() {
    endEditing();
    const names = new Map(elements.map((el) => [el.id, newId()]));
    const ids = { spread: newId(), blank: newId(), element: (id: string) => names.get(id)! };
    const paper = newId();
    change((b) => withUsualPaper(copySpread(b, index, ids), [[ids.blank, paper]]));
    setSelectedIds([]);
    setPage((index + 1) * 2 + (current % 2));
  }
  function dropSpread() {
    select(null);
    const [blank, paper] = [newId(), newId()];
    change((b) => withUsualPaper(takeOutSpread(b, index, blank), [[blank, paper]]));
    setMessage({ tone: "info", text: "이 면을 뺐어요. 실행 취소로 되돌릴 수 있어요." });
  }
  function swapPhoto(assetId: string, size: AssetInfo) {
    if (selected?.type !== "image") return;
    setAssets((all) => ({ ...all, [assetId]: size }));
    replace({ ...selected, assetId, crop: coverCrop(size, selected) }, `swap-${selected.id}`);
  }

  const onKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (placing && event.key === "Escape") return setPlacing(null);
    if (event.defaultPrevented || picking || previewing || target.closest("input, textarea, select, dialog")) return;
    const command = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    const arrow = ARROWS[event.key];
    if (arrow && !command && chosen.length) {
      event.preventDefault();
      const step = event.shiftKey ? 5 : 1;
      replaceAll(chosen.filter((el) => !el.locked).map((el) => ({ ...el, x: roundMm(el.x + arrow[0] * step), y: roundMm(el.y + arrow[1] * step) })), `keys-${chosenIds.join()}`);
    } else if (event.key === "Enter" && selected && !target.closest("button, a, [role=menuitem]")) {
      event.preventDefault();
      if (cropping) setCroppingId(null);
      else startEditing(selected.id);
    } else if ((event.key === "Delete" || event.key === "Backspace") && chosen.length) {
      event.preventDefault();
      removeAll(chosenIds);
    } else if (event.key === "Escape") {
      if (cropping) return setCroppingId(null);
      select(null);
      setTool("select");
    } else if (command && key === "d" && chosen.length) {
      event.preventDefault();
      copy();
    } else if (command && key === "g" && chosen.length > 1) {
      event.preventDefault();
      group();
    } else if (command && key === "a") {
      event.preventDefault();
      setTool("select");
      selectAll(elements.filter((el) => !el.locked).map((el) => el.id));
    } else if (command && key === "z") {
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

  const fill = (area: "left" | "right" | "both") => () => {
    if (!selected) return;
    if (area === "both") setZoomed(false);
    else setPage(spread[area === "left" ? 0 : 1]);
    replace(withFrame(selected, fillFrame(area), assets), `fill-${selected.id}-${area}`);
  };
  const fillOptions = selected?.type === "image"
    ? [
        { label: "양쪽 가득", apply: fill("both") },
        { label: "왼쪽 가득", apply: fill("left") },
        { label: "오른쪽 가득", apply: fill("right") },
      ]
    : [];

  const status = busy ?? (!bookId ? (dirty ? "저장하지 않은 변경이 있어요" : labRevision ? "저장됨" : "새 책")
    // Short, for phones; what went wrong is told in full under it.
    : shared.gone ? "권한 없음"
    : shared.problem ? "저장 안 됨"
    : shared.saving || dirty ? "저장 중"
    : shared.live === false ? "연결 끊김" : "저장됨");
  const whereIs = (id: string | null) => {
    const at = book.spreads.findIndex((s) => s.id === id);
    return at < 0 ? null : spreadName(spreads[at]);
  };
  const avatars = (className: string) => <PeerAvatars className={className} peers={room.peers} where={whereIs} onGo={(id) => { const at = book.spreads.findIndex((s) => s.id === id); if (at >= 0) goToSpread(at); }} />;
  const failed = message?.tone === "error" ? message.text : null;
  const shown = shared.problem ?? failed ?? notice;

  const strip = (inSheet: boolean) => (
    <SpreadStrip
      sheet={inSheet}
      photoUrl={album ? albumThumb : labPhoto}
      spreads={book.spreads}
      peers={room.peers}
      current={index}
      onSelect={(next) => { goToSpread(next); setSheet(null); }}
      onMove={shiftSpread}
      onCopy={canCopySpread(book) ? doubleSpread : null}
      onTakeOut={dropSpread}
      onAddSheet={canAddSheet(book) ? () => { const ids = [newId(), newId()]; const papers = ids.map((id): [string, string] => [id, newId()]); change((b) => withUsualPaper(addSheet(b, ids), papers)); } : null}
      onRemoveSheet={canRemoveSheet(book) ? () => { select(null); change(removeSheet); } : null}
    />
  );

  /** On phones it lies under the book, in the place of the page turner, and covers nothing. */
  const docked = !wide && tool === "select" && chosen.length > 0;
  const selectionBar = tool === "select" && chosen.length > 0 && (
    <SelectionBar
      elements={chosen}
      docked={docked}
      onlyPage={onlyPage}
      editing={!!editing}
      cropping={cropping}
      several={several}
      onEdit={() => (editing ? endEditing() : selected && startEditing(selected.id))}
      onStyle={(patch) => selected?.type === "text" && replace(withText(selected, patch), `style-${selected.id}`)}
      onSwap={album && (() => setPicking("swap"))}
      onCrop={() => setCroppingId(cropping || !selected ? null : selected.id)}
      onCopy={copy}
      onGroup={group}
      onSeveral={fingers ? () => setSeveral(!several) : undefined}
      onSettings={docked && !editing ? { open: sheet === "settings", toggle: () => setSheet(sheet === "settings" ? null : "settings") } : undefined}
      onUnlock={() => lock(false)}
      onRemove={() => removeAll(chosenIds)}
    />
  );

  const settings = (
    <div className="space-y-6 text-sm">
      {tool === "pen" && (
        <fieldset className="space-y-3">
          <legend className="font-bold">펜</legend>
          <div role="group" aria-label="펜 종류" className="flex gap-2">
            {PENS.map((kind) => <Button key={kind.name} className="px-3" variant={kind.name === penName ? "default" : "outline"} aria-pressed={kind.name === penName} onClick={() => choosePen(kind)}>{kind.name}</Button>)}
          </div>
          <Palette label="펜 색" value={pen.color} onChange={(color) => setPen({ ...pen, color })} />
          <label className="block">
            굵기 {pen.widthMm}mm
            <input type="range" className="block h-11 w-full accent-primary" min={0.3} max={10} step={0.1} value={pen.widthMm} onChange={(e) => setPen({ ...pen, widthMm: Number(e.target.value) })} />
          </label>
        </fieldset>
      )}
      {tool === "eraser" && <p>지울 손글씨 위를 문지르세요. 한 획씩 지워져요.</p>}
      {chosen.length > 0 && (
        <ElementPanel
          key={chosenIds.join()}
          elements={chosen}
          asset={selected?.type === "image" ? assets[selected.assetId] : undefined}
          fill={fillOptions}
          paper={(selected && paperOf(everything, selected.x + selected.w / 2 < PAGE_WIDTH_MM ? "left" : "right")?.color) ?? "#ffffff"}
          onTyping={(typing) => setPanelId(typing && selected && !isTaken(selected.id) ? selected.id : null)}
          onChange={(next) => replaceAll(next.filter((el) => !el.locked), `edit-${chosenIds.join()}`)}
          onFrame={(frame) => selected && replace(withFrame(selected, frame, assets), `edit-${selected.id}`)}
          onSwap={album && (() => setPicking("swap"))}
          onCrop={() => setCroppingId(cropping || !selected ? null : selected.id)}
          onAlign={(edge) => replaceAll(align(chosen.filter((el) => !el.locked), edge))}
          onLayer={(to) => replaceAll(restack(elements, chosenIds, to))}
          onCopy={copy}
          onGroup={group}
          onLock={lock}
          onRemove={() => removeAll(chosenIds)}
        />
      )}

      {!chosen.length && tool === "select" && (
        <section aria-label="이 면">
          <h2 className="font-bold">{spreadName(spread)}</h2>
          {album && <Button className="mt-3 w-full" variant="outline" onClick={() => setPicking("layout")}>템플릿으로 채우기</Button>}
        </section>
      )}
      {materials && !chosen.length && tool === "select" && <PaperSettings elements={everything} onPaper={setPaper} />}
      {!chosen.length && tool === "select" && (
        <fieldset className="border-t pt-5">
          <legend className="float-left mb-1 w-full font-bold">보기</legend>
          <div className="clear-both grid grid-cols-2">
            {GUIDES.map(([guide, name]) => (
              <label key={guide} className="flex min-h-11 cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-4 accent-primary" checked={guides.shown.includes(guide)} onChange={() => guides.toggle(guide)} />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {pdfUrl && !chosen.length && <section aria-label="PDF" className="border-t pt-5">
        <h2 className="font-bold">PDF ({book.pageCount}쪽)</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="outline" disabled={!!busy} onClick={() => download("digital")}>디지털 PDF</Button>
          <Button variant="outline" disabled={!!busy} onClick={() => download("print")}>인쇄용 PDF</Button>
        </div>
      </section>}
    </div>
  );

  return (
    <div className="flex h-dvh min-h-[560px] flex-col" style={heightLeft === null ? undefined : { height: heightLeft, minHeight: 0 }}>
      <header className="flex h-[60px] shrink-0 items-center gap-1 border-b bg-background px-4 lg:h-16">
        {album && <Button asChild variant="ghost" size="icon" className="-ml-2 shrink-0"><Link href={album.href} aria-label="앨범으로" onClick={(event) => leave(event, album.href)}><ArrowLeft /></Link></Button>}
        <div className="mr-auto min-w-0">
          <h1 className="truncate font-bold">
            {album?.maker ? <button type="button" data-tip="제목 바꾸기" className="max-w-full cursor-pointer truncate rounded underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => renameRef.current?.showModal()}>{title}</button> : title}
          </h1>
          <p role="status" className="truncate text-xs text-muted-foreground">{status}</p>
        </div>
        {avatars("hidden md:flex")}
        <IconButton label="실행 취소" keys="⌘Z" disabled={!canUndo} onClick={undo}><Undo2 /></IconButton>
        <IconButton label="다시 실행" keys="⇧⌘Z" disabled={!canRedo} onClick={redo}><Redo2 /></IconButton>
        <IconButton label="도움말" className="max-md:hidden" onClick={() => setHelping(true)}><CircleHelp /></IconButton>
        <Button variant="outline" className="ml-1 px-3 md:px-4" aria-label="미리보기" onClick={() => setPreviewing(true)}><Eye className="max-md:hidden" /><span className="md:hidden">보기</span><span className="max-md:hidden">미리보기</span></Button>
        {album?.maker && <Button asChild className="ml-1 px-3 md:px-4"><Link href={album.maker.orderHref} aria-label="종이책 주문" onClick={(event) => leave(event, album.maker!.orderHref)}><Package className="max-md:hidden" /><span className="md:hidden">주문</span><span className="max-md:hidden">종이책 주문</span></Link></Button>}
        {/* Books of an album save themselves, so saving by hand is only offered when that failed. */}
        {(!bookId || shared.problem) && <Button className="ml-1 px-5" onClick={() => save()} disabled={!!busy || !dirty || conflict || shared.gone || shared.saving}>저장</Button>}
        {bookId && album?.maker && <BookMenu book={{ id: bookId, albumId: album.maker.albumId, title }} editor={{ onLeave: leave, renameRef }} />}
      </header>
      {helping && <HelpPanel oneSheet={isOneSheet(spread, book.pageCount)} onClose={() => setHelping(false)} />}
      <TooltipLayer />
      {picking === "layout" && album && (
        <LayoutPicker
          photos={album.photos}
          used={usedPhotos}
          pages={spread.map((shown) => ({ page: shown, name: pageName(shown, book.pageCount), blank: isBlank(shown), photos: photosOn(shown) }))}
          firstPage={isBlank(current) ? current : (spread.find(isBlank) ?? current)}
          onPlace={placeLayout}
          onClose={() => setPicking(null)}
        />
      )}
      {picking === "material" && <MaterialPicker onAdd={(material) => { addMaterial(material); setPicking(null); }} onStamp={(stamp) => { addStamp(stamp); setPicking(null); }} onClose={() => setPicking(null)} />}
      {picking && picking !== "layout" && picking !== "material" && album && (
        <AlbumPicker
          photos={album.photos}
          words={picking === "swap" ? null : album.words}
          used={usedPhotos}
          onPhoto={({ id, width, height, printOk }) => { (picking === "swap" ? swapPhoto : addPhoto)(id, { width, height, printOk }); setPicking(null); }}
          onWords={(text, memoryId, small) => { putText({ text, memoryId, ...(small && { sizePt: 9, color: "#686a63" }) }); setPicking(null); }}
          onClose={() => setPicking(null)}
        />
      )}
      {previewing && <BookPreview photoUrl={album ? albumPhoto : labPhoto} book={book} onClose={() => setPreviewing(false)}
        action={album?.maker && (
          <div className="flex gap-2">
            <Button asChild variant="outline" className="px-5"><Link href={album.maker.shareHref} onClick={(event) => leave(event, album.maker!.shareHref)}>공유하기</Link></Button>
            <Button asChild className="px-5"><Link href={album.maker.orderHref} onClick={(event) => leave(event, album.maker!.orderHref)}>종이책 주문</Link></Button>
          </div>
        )}
      />}
      {shown && (
        <div className="flex shrink-0 items-center gap-2 border-b bg-card py-0.5 pl-4 pr-2 text-sm">
          <p role="alert" className={cn("mr-auto break-keep py-2", shown !== notice && "font-bold text-destructive")}>{shown}</p>
          {/* What could not be saved stays until it is. */}
          {!shared.problem && <IconButton label="알림 닫기" onClick={() => (failed ? setMessage(null) : setNotice(undefined))}><X /></IconButton>}
        </div>
      )}

      {placing && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-2 border-b bg-secondary py-1 pl-4 pr-2 text-sm">
          <p role="status" className="mr-auto break-keep py-2 font-bold text-primary">빈자리가 없어요. 놓을 곳을 눌러 주세요.</p>
          <Button variant="ghost" onClick={() => setPlacing(null)}>취소</Button>
        </div>
      )}
      {editing && !typeOnPaper && <TextStrip key={editing.id} element={editing} onText={(text) => replace(withText(editing, { text }), `edit-${editing.id}`)} onDone={endEditing} />}

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        {!cramped && <EditorTools
          tool={tool}
          onTool={pickTool}
          onTemplate={album && (() => setPicking("layout"))}
          onPhoto={album ? () => setPicking("add") : { upload, disabled: !!busy }}
          onText={() => putText({}, true)}
          onMaterial={materials ? () => setPicking("material") : undefined}
        />}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-desk">
          <div className="flex shrink-0 items-center px-2 pt-1 md:hidden">
            {avatars("")}
            <div role="group" aria-label="보는 방법" className="ml-auto flex">
              {([[true, "한 쪽"], [false, "펼침"]] as const).map(([one, name]) => (
                <button key={name} type="button" aria-pressed={zoomed === one} onClick={() => { setZoomed(one); setLent(false); }} className={cn("min-h-11 cursor-pointer rounded-lg px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary", zoomed === one ? "font-bold text-primary underline underline-offset-4" : "hover:bg-black/5")}>{name}</button>
              ))}
            </div>
            <IconButton label="도움말" onClick={() => setHelping(true)}><CircleHelp /></IconButton>
          </div>
          <div ref={deskRef} className={cn("min-h-0 flex-1 p-3 md:px-5 md:pb-2 md:pt-4", scale > 1 && "overflow-hidden !p-0")}>
            <div ref={viewRef} className={cn("grid h-full [container-type:size] [place-content:safe_center]", scale > 1 && "overflow-auto px-5 pb-2 pt-4")}>
              <div
                className="shrink-0"
                style={{ aspectRatio: onlyPage ? "148 / 210" : "296 / 210", width: `calc(min(100cqw, 100cqh * ${onlyPage ? "148 / 210" : "296 / 210"}) * ${scale})` }}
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
                    shown={live}
                    assets={assets}
                    photoUrl={album ? albumPhoto : labPhoto}
                    tool={tool}
                    pen={pen}
                    selectedIds={selectedIds}
                    several={several}
                    croppingId={cropping ? croppingId : null}
                    hiddenId={typeOnPaper && editing ? editing.id : null}
                    scrolls={scale > 1}
                    lines={guides.shown}
                    nextElement={nextElement}
                    onSelect={selectAll}
                    onEdit={startEditing}
                    onPage={setPage}
                    onReplace={(next, key) => { replaceAll(next, key); setMovingIds(next.map((el) => el.id)); }}
                    onAdd={(element) => setElements((all) => [...all, element])}
                    onRemove={remove}
                  />
                  {bookId && <PeerMarks peers={peersHere} elements={live} onlyPage={onlyPage} />}
                  {everything.length === 0 && (
                    <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 break-keep text-center text-xs text-muted-foreground md:text-base">
                      <span className="rounded-full bg-white px-4 py-2">사진이나 글을 넣어 보세요.</span>
                    </p>
                  )}
                  {typeOnPaper && editing && <PaperTextEditor key={editing.id} element={editing} onlyPage={onlyPage} onText={(text) => replace(withText(editing, { text }), `edit-${editing.id}`)} onDone={endEditing} />}
                  {placing && (
                    <button type="button" aria-label="여기에 놓기" className="absolute inset-0 z-20 cursor-copy focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={(event) => {
                      const box = event.currentTarget.getBoundingClientRect();
                      const shownFrom = onlyPage ? pageOffset(onlyPage) : 0;
                      // Pressed with a key there is no point: the middle of the page.
                      const point = event.detail === 0 ? { x: pageOffset(current) + PAGE_WIDTH_MM / 2, y: PAGE_HEIGHT_MM / 2 }
                        : { x: shownFrom + ((event.clientX - box.left) / box.width) * (onlyPage ? PAGE_WIDTH_MM : SPREAD_WIDTH_MM), y: ((event.clientY - box.top) / box.height) * PAGE_HEIGHT_MM };
                      setPage(spread[point.x < PAGE_WIDTH_MM ? 0 : 1]);
                      place(placing.make({ ...spotAround(point, placing.w, placing.h), w: placing.w, h: placing.h, rotation: 0 }), placing.typed);
                    }} />
                  )}
                  {!docked && selectionBar}
                </OpenBook>
              </div>
            </div>
          </div>
          {docked && <div className="flex shrink-0 justify-center overflow-x-auto pb-2">{selectionBar}</div>}
          <div className={cn("flex shrink-0 items-center justify-center gap-1 text-sm max-md:pb-2", (cramped || docked) && "hidden")}>
            <Button variant="ghost" className="md:hidden" aria-expanded={sheet === "pages"} onClick={() => setSheet(sheet === "pages" ? null : "pages")}><BookOpen />쪽</Button>
            <IconButton label="앞으로 넘기기" disabled={onlyPage ? current === 1 : index === 0} onClick={() => (onlyPage ? goToPage(current - 1) : goToSpread(index - 1))}><ChevronLeft /></IconButton>
            <span aria-live="polite" className="min-w-20 text-center">{onlyPage ? pageName(current, book.pageCount) : spreadName(spread)}</span>
            <IconButton label="뒤로 넘기기" disabled={onlyPage ? current === book.pageCount : index === spreads.length - 1} onClick={() => (onlyPage ? goToPage(current + 1) : goToSpread(index + 1))}><ChevronRight /></IconButton>
            <Button variant="ghost" className="md:hidden" aria-expanded={sheet === "settings"} onClick={() => setSheet(sheet === "settings" ? null : "settings")}><SlidersHorizontal />설정</Button>
            <div role="group" aria-label="화면 크기" className="ml-4 hidden items-center md:flex">
              <IconButton label="작게 보기" disabled={scale <= ZOOMS[0]} onClick={() => zoomBy(-1)}><ZoomOut /></IconButton>
              <button type="button" aria-label="화면에 맞추기" data-tip="화면에 맞추기" onClick={() => setScale(1)} className="min-h-11 min-w-14 cursor-pointer rounded-lg text-center tabular-nums hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{Math.round(scale * 100)}%</button>
              <IconButton label="크게 보기" disabled={scale >= ZOOMS.at(-1)!} onClick={() => zoomBy(1)}><ZoomIn /></IconButton>
            </div>
            <Button variant="ghost" className="ml-2 hidden md:inline-flex" aria-expanded={panel ?? roomy} onClick={() => setPanel(!(panel ?? roomy))}><SlidersHorizontal />설정</Button>
          </div>
        </main>

        <aside aria-label="설정" className={cn("hidden w-[280px] shrink-0 overflow-y-auto border-l p-5", panel === null ? "lg:block" : panel && "md:block")}>{settings}</aside>
        {sheet && (
          <Sheet key={sheet} label={sheet === "pages" ? "쪽 목록" : "설정"} className="md:hidden" onClose={() => setSheet(null)}>
            {sheet === "pages" ? strip(true) : settings}
          </Sheet>
        )}
      </div>

      <nav aria-label="쪽 목록" className="hidden shrink-0 border-t bg-background md:block">{strip(false)}</nav>
    </div>
  );
}
