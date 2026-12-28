"use client";

import { ImagePlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Defaults } from "@/lib/consent";
import { PHOTOS_MAX, type Sharing, formatDay } from "@/lib/memories";
import { newId } from "@/lib/new-id";
import { dayOfPhoto } from "@/lib/photo-date";
import { cn } from "@/lib/utils";
import { saveMemory } from "./actions";
import { Shutter } from "./camera";
import { MemoryFields } from "./memory-fields";
import { preparePhoto } from "./prepare-photo";
import { SharingFields, shared } from "./sharing-fields";
import { PHOTO_TYPES, SIGNED_OUT, SignedOut, unopened, uploadPhoto } from "./upload-photo";

type Item = { key: string; name: string; blob: Blob; url: string; /** When its camera says it was taken. */ day: string | null; assetId?: string; error?: string };

type Props = { albumId: string; today: string; /** Null while the database cannot keep them. */ answers: Defaults | null };

/** Next keeps a visited form alive when you leave; a new visit has to start empty. */
export function NewMemoryForm(props: Props) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

function Form({ albumId, today, answers }: Props) {
  const router = useRouter();
  // Kept across retries, so a lost answer cannot create the memory twice.
  const idRef = useRef<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [caption, setCaption] = useState("");
  /** Null until someone chooses: then it is the day the photos were taken, or else today. */
  const [chosenDay, setDay] = useState<string | null>(null);
  const [sharing, setSharing] = useState<Sharing>(() => shared(answers));
  const [busy, setBusy] = useState<string | null>(null);
  /** How many of the photos have been sent. */
  const [sent, setSent] = useState<number | null>(null);
  /** What happened to the photos just chosen, told right above them. */
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const itemsRef = useRef(items);
  useEffect(() => { itemsRef.current = items; }, [items]);
  useEffect(() => () => itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url)), []);

  const taken = [...new Set(items.flatMap((item) => item.day ?? []))].sort();
  const day = chosenDay ?? taken[0] ?? today;

  const dirty = !done && (items.length > 0 || caption.trim() !== "");
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function pick(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (!files.length) return;
    const room = PHOTOS_MAX - items.length;
    const over = files.slice(room);
    const limit = over.length ? `사진은 한 기록에 ${PHOTOS_MAX}장까지예요. ${over.length}장은 담지 않았어요: ${over.slice(0, 3).map(({ name }) => name).join(", ")}${over.length > 3 ? ` 외 ${over.length - 3}장` : ""}` : null;
    const problems = limit ? [limit] : [];
    // Told before the photos are opened, which takes a while.
    setNotice(limit);
    const wanted = files.slice(0, room);
    for (const [i, file] of wanted.entries()) {
      setBusy(wanted.length > 1 ? `사진 여는 중 ${i + 1}/${wanted.length}` : "사진 여는 중…");
      try {
        // The day is read first: a photo that has to be made smaller loses it.
        const day = await dayOfPhoto(file).catch(() => null);
        const blob = await preparePhoto(file); // one at a time: phones run out of memory
        const item: Item = { key: newId(), name: file.name, blob, day: day && day <= today ? day : null, url: URL.createObjectURL(blob) };
        setItems((all) => [...all, item]);
      } catch {
        problems.push(unopened(file));
      }
    }
    setNotice(problems.join("\n") || null);
    setError(null);
    setBusy(null);
  }

  // Photos chosen on a slow connection before this code was running.
  const inputRef = useRef<HTMLInputElement>(null);
  const pickEarly = useEffectEvent(() => { if (inputRef.current?.files?.length) void pick(inputRef.current); });
  useEffect(() => pickEarly(), []);

  const move = (index: number, by: 1 | -1) =>
    setItems((all) => {
      const next = [...all];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  function remove(item: Item) {
    URL.revokeObjectURL(item.url);
    setItems((all) => all.filter((other) => other.key !== item.key));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!items.length && !caption.trim()) return setError("사진을 고르거나 글을 적어 주세요.");
    setError(null);
    try {
      const ids: string[] = [];
      let failed = 0;
      for (const [i, item] of items.entries()) {
        setBusy(`사진 올리는 중 ${i + 1}/${items.length}`);
        setSent(i);
        // Photos that already arrived are not sent again after a retry.
        const result = item.assetId ? { assetId: item.assetId } : await uploadPhoto(albumId, item.blob);
        if (result.assetId) ids.push(result.assetId);
        else failed++;
        setItems((all) => all.map((other) => (other.key === item.key ? { ...other, assetId: undefined, error: undefined, ...result } : other)));
      }
      if (failed) return setError(`사진 ${failed}장을 올리지 못했어요. 다시 시도하거나 그 사진을 빼고 저장해 주세요.`);
      setSent(null);
      setBusy("저장하는 중…");
      const result = await saveMemory({ id: (idRef.current ??= newId()), albumId, caption, occurred_on: day || null, ...sharing, assetIds: ids });
      if (result.error) return setError(result.error);
      setDone(true);
      router.push(`/albums/${albumId}`);
    } catch (problem) {
      setError(problem instanceof SignedOut ? SIGNED_OUT : "연결이 끊겼어요. 입력한 내용은 그대로 있으니 다시 시도해 주세요.");
    } finally {
      setSent(null);
      setBusy(null);
    }
  }

  const locked = !!busy || done;
  return (
    <form onSubmit={submit} className="grid gap-8 md:grid-cols-[1fr_minmax(0,400px)] md:gap-14">
      <fieldset disabled={locked} className="min-w-0">
        <legend className="sr-only">사진</legend>
        {notice && <p role="alert" className="mb-3 whitespace-pre-line break-keep rounded-[10px] bg-secondary px-4 py-3 text-sm leading-relaxed [overflow-wrap:anywhere]">{notice}</p>}
        {items.length > 0 && (
          <ol className={cn("mb-3 grid gap-3", items.length > 1 && "md:grid-cols-2", items.length > 2 && "lg:grid-cols-3", items.length > 1 && "max-md:-mx-5 max-md:auto-cols-[42vw] max-md:grid-flow-col max-md:overflow-x-auto max-md:px-5")}>
            {items.map((item, i) => (
              <li key={item.key}>
                <div className={cn("relative overflow-hidden rounded-[2px] bg-muted", items.length > 1 && "aspect-square", item.error && "ring-2 ring-destructive")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
                  <img src={item.url} alt={`고른 사진 ${i + 1}`} className={items.length > 1 ? "h-full w-full object-cover" : "max-h-[480px] w-full object-contain"} />
                  <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => remove(item)} className="absolute right-1 top-1 grid size-11 cursor-pointer place-items-center"><span className="grid size-8 place-items-center rounded-full bg-black/65 text-white"><X className="size-4" /></span></button>
                </div>
                {(items.length > 1 || item.error) && (
                  <div className="flex items-center justify-between text-sm">
                    <button type="button" aria-label={`사진 ${i + 1} 앞으로`} disabled={i === 0} onClick={() => move(i, -1)} className="size-11 cursor-pointer disabled:opacity-25">←</button>
                    <span className={cn("break-keep text-center", item.error && "font-bold text-destructive")}>{item.error ?? (i === 0 ? "대표" : i + 1)}</span>
                    <button type="button" aria-label={`사진 ${i + 1} 뒤로`} disabled={i === items.length - 1} onClick={() => move(i, 1)} className="size-11 cursor-pointer disabled:opacity-25">→</button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
        {items.length < PHOTOS_MAX && (
          <label className={cn("flex cursor-pointer items-center justify-center gap-3 rounded-[10px] border-2 border-dashed border-input bg-card font-bold text-primary focus-within:ring-2 focus-within:ring-primary hover:border-primary", items.length ? "h-14" : "h-60 flex-col md:h-80", locked && "pointer-events-none opacity-50")}>
            <ImagePlus className={items.length ? "size-5" : "size-8"} />
            {items.length ? "사진 더 추가하기" : "사진 고르기"}
            {!items.length && <span className="text-sm font-normal text-muted-foreground">한 번에 {PHOTOS_MAX}장까지</span>}
            <input type="file" multiple accept={PHOTO_TYPES} ref={inputRef} onChange={(event) => pick(event.target)} className="sr-only" />
          </label>
        )}
        {items.length < PHOTOS_MAX && <Shutter className={cn("mt-2 w-full bg-card", locked && "pointer-events-none opacity-50")} onChange={(event) => pick(event.target)} />}
      </fieldset>

      <div className="space-y-6">
        <MemoryFields caption={caption} onCaption={setCaption} day={day} onDay={setDay} disabled={locked}>
          {taken.length > 1 ? (
            <fieldset className="mt-3" disabled={locked}>
              <legend className="break-keep text-sm">찍은 날이 서로 다른 사진이에요. 어느 날의 기록인가요?</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {taken.map((one) => (
                  <button key={one} type="button" aria-pressed={day === one} onClick={() => setDay(one)} className={cn("min-h-11 cursor-pointer rounded-[10px] border px-3.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", day === one ? "border-primary bg-secondary font-bold text-primary" : "bg-card")}>
                    {formatDay(one).replace(/^\d+년 /, one.startsWith(today.slice(0, 4)) ? "" : "$&")} · {items.filter((item) => item.day === one).length}장
                  </button>
                ))}
              </div>
            </fieldset>
          ) : taken.length === 1 && day === taken[0] && <p className="mt-1.5 text-sm text-muted-foreground">사진을 찍은 날이에요.</p>}
        </MemoryFields>
        <SharingFields value={sharing} onChange={setSharing} disabled={locked} />
        {error && <p role="alert" className="whitespace-pre-line break-keep font-bold text-destructive [overflow-wrap:anywhere]">{error}</p>}
        <div className="sticky bottom-0 -mx-5 bg-background px-5 py-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] md:static md:mx-0 md:p-0">
          {sent !== null && <progress aria-label="사진 올리기" value={sent} max={items.length} className="mb-3 block h-1.5 w-full overflow-hidden rounded-full bg-border accent-primary [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-primary" />}
          <Button size="lg" className="w-full" disabled={locked}><span aria-live="polite">{busy ?? "기록 남기기"}</span></Button>
        </div>
      </div>
    </form>
  );
}
