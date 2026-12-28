"use client";

import { Cake, Check, ChevronDown, Church, CircleHelp, Gamepad2, Gift, GraduationCap, Heart, ImagePlus, type LucideIcon, NotebookPen, Pencil, Plane, Sun, Tent, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ComponentProps, type FormEvent, type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { BookCover, COVERS, COVER_STYLES, type CoverColor } from "@/components/book-cover";
import { Button, IconButton } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { preparePhoto } from "@/features/memories/prepare-photo";
import { PHOTO_TYPES, SIGNED_OUT, SignedOut, unopened, uploadPhoto } from "@/features/memories/upload-photo";
import { CATEGORY_MAX, COVER_PHOTOS_MAX, type Cover, type CoverStyle, DEFAULT_LAYOUT, FIRST_COLORS, FIRST_PURPOSES, PURPOSES, type Purpose, TITLE_MAX, coverPhotos } from "@/lib/albums";
import { newId } from "@/lib/new-id";
import { WHO_SEES } from "@/lib/sharing";
import type { CoverLayout } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";
import { type AlbumState, changeAlbum, createAlbum, setAlbumCover } from "./actions";
import { photoAddresses } from "./photo-addresses";
import { CoverHelp } from "./cover-help";

const ICONS: Record<Purpose, LucideIcon> = {
  daily: Sun, travel: Plane, couple: Heart, friends: Users, school: GraduationCap, club: Tent,
  gift: Gift, faith: Church, game: Gamepad2, anniversary: Cake, diary: NotebookPen, other: Pencil,
};
const LAYOUTS = {
  photo: ["사진", { window: "네모", circle: "동그라미", full: "가득", none: "없음" }],
  title: ["이름 위치", { top: "위", middle: "가운데", bottom: "아래" }],
  align: ["이름 정렬", { left: "왼쪽", center: "가운데" }],
} as const;

/** `blob` until it is sent; one that is on the cover already has only its asset. */
type Item = { key: string; name: string; blob?: Blob; url: string; assetId?: string };
export type SavedAlbum = { id: string; title: string; purpose: Purpose | null; custom: string | null; color: CoverColor; closesOn: string | null; cover: Cover };
type Props = { today: string; /** Designs the database can hold; none before its SQL was run. */ styles: CoverStyle[]; /** The album to change; a new one without it. */ album?: SavedAlbum };

/** Next keeps a visited form alive when you leave; a new visit has to start empty. */
export function AlbumForm(props: Props) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

const Group = ({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) => (
  <fieldset className="min-w-0">
    <legend className="flex w-full items-center gap-2 text-sm font-bold">{title}{note && <span className="font-normal text-muted-foreground">{note}</span>}</legend>
    <div className="mt-3">{children}</div>
  </fieldset>
);
/** Settings that appear when they are asked for, and come onto the screen by themselves. */
function Opened({ show, className, children }: { show: boolean; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const bring = useEffectEvent(() => { if (show) ref.current?.scrollIntoView({ block: "nearest" }); });
  useEffect(() => bring(), []);
  return <div ref={ref} className={cn("scroll-my-6", className)}>{children}</div>;
}
/** One of several, chosen by what it looks like. */
const Choice = ({ className, children, ...input }: ComponentProps<"input">) => (
  <label className={cn("relative cursor-pointer has-[:focus-visible]:[outline:2px_solid_hsl(var(--foreground))] has-[:focus-visible]:outline-offset-2", className)}>
    <input type="radio" className="sr-only" {...input} />
    {children}
  </label>
);
const chip = (on: boolean) => cn("flex min-h-11 items-center gap-2 rounded-[10px] border px-3.5 text-sm [&_svg]:size-[18px]", on ? "border-primary bg-secondary font-bold text-primary" : "bg-card hover:border-foreground/30");
const Chosen = ({ className }: { className?: string }) => <span aria-hidden className={cn("grid size-6 place-items-center rounded-full bg-primary text-white ring-2 ring-background", className)}><Check className="size-3.5" strokeWidth={3} /></span>;

function Form({ today, styles, album }: Props) {
  const router = useRouter();
  // Kept across retries, so sending the same album twice creates it once.
  const idRef = useRef<string | null>(album?.id ?? null);
  /** Everything sent from here, so that what is not on the cover in the end can be deleted. */
  const sentRef = useRef<string[]>([]);
  const [title, setTitle] = useState(album?.title ?? "");
  const [purpose, setPurpose] = useState<Purpose | null>(album?.purpose ?? null);
  const [custom, setCustom] = useState(album?.custom ?? "");
  const [closesOn, setClosesOn] = useState(album?.closesOn ?? "");
  const [more, setMore] = useState(!!album?.closesOn);
  const [color, setColor] = useState<CoverColor>(album?.color ?? "cobalt");
  const [style, setStyle] = useState<CoverStyle>(album?.cover.style ?? "classic");
  /** A design was chosen here, not only opened with the album. */
  const [asked, setAsked] = useState(false);
  const [layout, setLayout] = useState<CoverLayout>(album?.cover.layout ?? DEFAULT_LAYOUT);
  const [items, setItems] = useState<Item[]>(() => photoAddresses(album?.cover.photos ?? []).map((url, i) => ({ key: url, name: `사진 ${i + 1}`, url, assetId: album!.cover.photos[i] })));
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [state, setState] = useState<AlbumState>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [help, setHelp] = useState(false);

  const itemsRef = useRef(items);
  useEffect(() => { itemsRef.current = items; }, [items]);
  useEffect(() => () => itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url)), []);

  // What went wrong may be above what is on the screen.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const problem = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    problem?.focus({ preventScroll: true });
    problem?.scrollIntoView({ block: "center" });
  }, [state, photoError]);

  const full = styles.length > 0;
  const locked = !!busy || done;
  const [least, most] = coverPhotos(style, layout);
  // Photos stay chosen when another design shows fewer of them.
  const shown = items.slice(0, most);
  const room = Math.max(most, 1);
  const cover = { title: title.trim() || "앨범 이름", color, layout: style === "custom" ? layout : null };

  async function pick(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (!files.length) return;
    const free = room > 1 ? room - shown.length : 1;
    const problems = files.length > free ? [`사진은 ${room}장까지예요. 앞의 ${free}장만 담았어요.`] : [];
    setBusy("사진 여는 중…");
    const added: Item[] = [];
    for (const file of files.slice(0, free)) {
      try {
        const blob = await preparePhoto(file); // one at a time: phones run out of memory
        added.push({ key: newId(), name: file.name, blob, url: URL.createObjectURL(blob) });
      } catch {
        problems.push(unopened(file));
      }
    }
    setPhotoError(problems.join("\n") || null);
    setBusy(null);
    if (!added.length) return;
    if (room > 1) setItems([...items, ...added].slice(0, COVER_PHOTOS_MAX));
    else {
      if (items[0]) URL.revokeObjectURL(items[0].url);
      setItems([...added, ...items.slice(1)]);
    }
    // A design without a photo would hide the one just chosen.
    if (style === "classic") setStyle("photo");
    if (style === "custom" && layout.photo === "none") setLayout({ ...layout, photo: "window" });
  }
  // A photo chosen on a slow connection before this code was running.
  const inputRef = useRef<HTMLInputElement>(null);
  const pickEarly = useEffectEvent(() => { if (inputRef.current?.files?.length) void pick(inputRef.current); });
  useEffect(() => pickEarly(), []);

  function remove(item: Item) {
    URL.revokeObjectURL(item.url);
    setItems(items.filter((other) => other.key !== item.key));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (locked) return;
    setState({});
    setPhotoError(null);
    if (full && title.trim() && shown.length < least) {
      return setPhotoError(style === "collage" ? "콜라주에는 사진이 2장 이상 필요해요. 사진을 더 넣거나 다른 디자인을 골라 주세요." : `${COVER_STYLES[style]} 표지에는 사진이 필요해요. 사진을 넣거나 클래식을 골라 주세요.`);
    }
    const id = (idRef.current ??= newId());
    try {
      setBusy(album ? "저장하는 중…" : "만드는 중…");
      const result = await (album ? changeAlbum : createAlbum)({ id, title, purpose, ...(full && { custom_category: custom }), cover_color: color, closes_on: closesOn || null });
      if (result.fields?.closes_on) setMore(true);
      if (result.error || result.fields) return setState(result);
      if (full) {
        const photos: string[] = [];
        for (const [i, item] of shown.entries()) {
          setBusy(shown.length > 1 ? `사진 올리는 중 ${i + 1}/${shown.length}` : "사진 올리는 중…");
          // Photos that already arrived are not sent again after a retry.
          const sent = item.assetId ? { assetId: item.assetId } : await uploadPhoto(id, item.blob!);
          if (!sent.assetId) return setPhotoError(`${item.name}: ${sent.error}. 다시 시도하거나 다른 사진을 골라 주세요.`);
          photos.push(sent.assetId);
          sentRef.current.push(sent.assetId);
          setItems((all) => all.map((other) => (other.key === item.key ? { ...other, assetId: sent.assetId } : other)));
        }
        setBusy("표지 저장하는 중…");
        const dressed = await setAlbumCover({ albumId: id, style, layout: cover.layout, photos, unused: sentRef.current.filter((asset) => !photos.includes(asset)) });
        if (dressed.error) return setState(dressed);
      }
      setDone(true);
      router.push(`/albums/${id}`);
    } catch (problem) {
      setState({ error: problem instanceof SignedOut ? SIGNED_OUT : "연결이 끊겼어요. 입력한 내용은 그대로 있으니 다시 시도해 주세요." });
    } finally {
      setBusy(null);
    }
  }

  const photoField = full && (
    <Group title="대표 사진" note={style === "collage" ? `${shown.length}/${COVER_PHOTOS_MAX}` : "(선택)"}>
      <div className="flex flex-wrap items-center gap-3">
        {shown.map((item, i) => (
          <span key={item.key} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
            <img src={item.url} alt={`대표 사진 ${i + 1}`} className="size-20 rounded-[10px] object-cover" />
            <button type="button" aria-label={`대표 사진 ${i + 1} 빼기`} onClick={() => remove(item)} className="absolute -right-3 -top-3 grid size-11 cursor-pointer place-items-center rounded-full"><span className="grid size-7 place-items-center rounded-full bg-foreground text-white ring-2 ring-background"><X className="size-4" /></span></button>
          </span>
        ))}
        {(room === 1 || shown.length < room) && (
          <label className={cn("flex cursor-pointer items-center justify-center gap-2 rounded-[10px] border bg-card px-4 text-sm font-bold text-primary focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 focus-within:ring-offset-background hover:border-primary", shown.length ? "h-11" : "h-20 border-dashed border-input px-7", locked && "pointer-events-none opacity-50")}>
            <ImagePlus className="size-5" />{room === 1 && shown.length ? "사진 바꾸기" : shown.length ? "더 넣기" : "사진 추가"}
            <input ref={inputRef} type="file" multiple={room > 1} accept={PHOTO_TYPES} onChange={(event) => pick(event.target)} className="sr-only" />
          </label>
        )}
      </div>
      {photoError && <p role="alert" className="mt-3 whitespace-pre-line break-keep text-sm font-bold text-destructive [overflow-wrap:anywhere]">{photoError}</p>}
    </Group>
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-8 md:grid-cols-[minmax(0,1fr)_260px] md:gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16">
      <div aria-hidden className="md:order-last">
        <div className="grid place-items-center rounded-2xl bg-secondary px-6 py-7 md:sticky md:top-6 md:py-12 lg:py-16">
          <BookCover {...cover} style={style} photos={shown.map((item) => item.url)} className="w-36 md:w-full md:max-w-[270px]" />
        </div>
      </div>

      <fieldset disabled={locked} aria-label={album ? "앨범 꾸미기" : "앨범 만들기"} className="min-w-0 space-y-9">
        <TextField
          label="앨범 이름"
          autoComplete="off"
          placeholder="예: 우리의 슬기로운 순간들"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          error={state.fields?.title}
          hint={`${[...title].length}/${TITLE_MAX}자`}
        />

        <Group title="어떤 추억인가요?" note="(선택)">
          <div className="flex flex-wrap gap-2">
            {(full ? (Object.keys(PURPOSES) as Purpose[]) : FIRST_PURPOSES).map((value) => {
              const Icon = ICONS[value];
              return (
                <Choice key={value} name="purpose" value={value} checked={purpose === value} onChange={() => setPurpose(value)} onClick={() => purpose === value && setPurpose(null)} className={chip(purpose === value)}>
                  <Icon aria-hidden />{PURPOSES[value]}
                </Choice>
              );
            })}
          </div>
          {purpose === "other" && <TextField label="직접 입력" autoComplete="off" placeholder="예: 캠핑" value={custom} onChange={(event) => setCustom(event.target.value)} error={state.fields?.custom_category} hint={`${[...custom].length}/${CATEGORY_MAX}자`} className="mt-4 max-w-xs" />}
        </Group>

        {photoField}

        {full && (
          <div className="relative border-t pt-8">
            <Group title="표지 디자인">
              <div className="grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-6 md:grid-cols-3 md:gap-x-6 lg:grid-cols-6 lg:gap-x-4">
                {styles.map((value) => (
                  <Choice key={value} name="cover_style" value={value} aria-label={COVER_STYLES[value]} checked={style === value} onChange={() => { setStyle(value); setAsked(true); }} className="rounded text-center text-sm">
                    <span aria-hidden className={cn("relative block rounded", style === value && "ring-2 ring-primary ring-offset-4 ring-offset-background")}>
                      <BookCover {...cover} style={value} layout={value === "custom" ? layout : null} photos={items.slice(0, coverPhotos(value, layout)[1]).map((item) => item.url)} className="w-full" />
                      {style === value && <Chosen className="absolute -right-3 -top-3" />}
                    </span>
                    <span className={cn("mt-3 block", style === value && "font-bold text-primary")}>{COVER_STYLES[value]}</span>
                  </Choice>
                ))}
              </div>
            </Group>
            <IconButton label="표지 도움말" onClick={() => setHelp(true)} className="absolute right-0 top-[18px] text-muted-foreground"><CircleHelp /></IconButton>
            {style === "custom" && (
              <Opened show={asked} className="mt-5 grid gap-5 rounded-xl bg-card p-5 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-x-6 sm:gap-y-3">
                {(Object.keys(LAYOUTS) as (keyof typeof LAYOUTS)[]).map((part) => (
                  <div key={part} role="radiogroup" aria-label={LAYOUTS[part][0]} className="gap-x-6 sm:col-span-2 sm:grid sm:grid-cols-subgrid sm:items-center">
                    <span aria-hidden className="text-sm">{LAYOUTS[part][0]}</span>
                    <div className="mt-2 flex flex-wrap gap-2 sm:mt-0">
                      {Object.entries(LAYOUTS[part][1]).map(([value, name]) => <Choice key={value} name={`layout_${part}`} value={value} checked={layout[part] === value} onChange={() => setLayout({ ...layout, [part]: value })} className={chip(layout[part] === value)}>{name}</Choice>)}
                    </div>
                  </div>
                ))}
              </Opened>
            )}
          </div>
        )}

        <Group title="표지 색" note={COVERS[color].name}>
          <div className="grid max-w-[380px] grid-cols-6 gap-y-2 md:max-w-[440px]">
            {(full ? (Object.keys(COVERS) as CoverColor[]) : FIRST_COLORS).map((value) => (
              <Choice key={value} name="cover_color" value={value} aria-label={COVERS[value].name} checked={color === value} onChange={() => setColor(value)} className="grid h-12 w-11 place-items-center rounded-full">
                <span className={cn("grid size-9 place-items-center rounded-full border border-black/10", COVERS[value].className, color === value && "ring-2 ring-primary ring-offset-2 ring-offset-background")}>{color === value && <Check aria-hidden className="size-5" strokeWidth={3} />}</span>
              </Choice>
            ))}
          </div>
        </Group>

        <div className="border-t pt-3">
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold">추가 설정<ChevronDown aria-hidden className={cn("size-4 transition-transform motion-reduce:transition-none", more && "rotate-180")} /></button>
          {more && <TextField label="기록 마감일 (선택)" type="date" min={today} value={closesOn} onChange={(event) => setClosesOn(event.target.value)} error={state.fields?.closes_on} className="mt-3 max-w-60" />}
        </div>

        <div className="space-y-4">
          <p className="break-keep text-sm leading-relaxed text-muted-foreground">{WHO_SEES}</p>
          {state.error && <p role="alert" className="break-keep font-bold text-destructive">{state.error}</p>}
          <Button size="lg" className="w-full md:w-auto md:px-10"><span aria-live="polite">{busy ?? (album ? "저장하기" : "앨범 만들기")}</span></Button>
        </div>
      </fieldset>
      {help && <CoverHelp onClose={() => setHelp(false)} />}
    </form>
  );
}
