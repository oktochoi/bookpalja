"use client";

import { ImagePlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { LeaveGuard } from "@/components/leave-guard";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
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

type Props = { albumId: string; today: string; /** Of the memory that was added last. */ lastDay: string | null; /** Null while the database cannot keep them. */ answers: Defaults | null };

/** Next keeps a visited form alive when you leave; a new visit has to start empty. */
export function NewMemoryForm(props: Props) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

function Form({ albumId, today, lastDay, answers }: Props) {
  /** Without the year when it is this one. */
  const shortDay = (day: string) => formatDay(day || null).replace(/^\d+년 /, day.startsWith(today.slice(0, 4)) ? "" : "$&");
  const router = useRouter();
  // Kept across retries, so a lost answer cannot create the memory twice.
  const idsRef = useRef(new Map<string, string>());
  const detailsRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [caption, setCaption] = useState("");
  /** Null until someone chooses: then it is the day the photos were taken, or else today. */
  const [chosenDay, setDay] = useState<string | null>(null);
  /** Photos of several days: a memory for each, or one. Null until someone chooses. */
  const [apart, setApart] = useState<boolean | null>(null);
  /** For the photos among them that do not say. */
  const [undatedDay, setUndatedDay] = useState("");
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
  const undated = items.filter((item) => !item.day);
  // Photos that do not say when they were taken are asked about, not taken for today's.
  const unknown = items.length > 0 && !taken.length;
  const day = chosenDay ?? taken[0] ?? (unknown ? "" : today);
  /** One memory for each day, unless they are wanted together or a day was written for all of them. */
  const split = taken.length > 1 && (apart ?? chosenDay === null);
  const parts = split
    ? [...new Set([...taken, ...(undated.length ? [undatedDay] : [])])].sort((a, b) => (a || "9").localeCompare(b || "9")).map((one) => ({ day: one, items: items.filter((item) => (item.day ?? undatedDay) === one) }))
    : [{ day, items }];

  const dirty = !done && (items.length > 0 || caption.trim() !== "");

  async function pick(input: HTMLInputElement, justTaken = false) {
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
        const item: Item = { key: newId(), name: file.name, blob, day: day && day <= today ? day : justTaken ? today : null, url: URL.createObjectURL(blob) };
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
    let saved = 0;
    try {
      const ids = new Map<string, string>();
      let failed = 0;
      for (const [i, item] of items.entries()) {
        setBusy(`사진 올리는 중 ${i + 1}/${items.length}`);
        setSent(i);
        // Photos that already arrived are not sent again after a retry.
        const result = item.assetId ? { assetId: item.assetId } : await uploadPhoto(albumId, item.blob);
        if (result.assetId) ids.set(item.key, result.assetId);
        else failed++;
        setItems((all) => all.map((other) => (other.key === item.key ? { ...other, assetId: undefined, error: undefined, ...result } : other)));
      }
      if (failed) return setError(`사진 ${failed}장을 올리지 못했어요. 다시 시도하거나 그 사진을 빼고 저장해 주세요.`);
      setSent(null);
      for (const [i, part] of parts.entries()) {
        setBusy(parts.length > 1 ? `저장하는 중 ${i + 1}/${parts.length}` : "저장하는 중…");
        const key = split ? part.day : "all";
        const id = idsRef.current.get(key) ?? newId();
        idsRef.current.set(key, id);
        const result = await saveMemory({ id, albumId, caption: i ? "" : caption, occurred_on: part.day || null, ...sharing, assetIds: part.items.map(({ key }) => ids.get(key)!) });
        if (result.error) return setError(saved ? `${saved}개의 기록은 남겼어요. 나머지를 다시 저장해 주세요.` : result.error);
        saved++;
        if (parts.length > 1 && i < parts.length - 1) {
          // What is in the album already leaves the form, so that a retry starts with the rest.
          idsRef.current.delete(key);
          part.items.forEach(({ url }) => URL.revokeObjectURL(url));
          setItems((all) => all.filter(({ key }) => !part.items.some((item) => item.key === key)));
          if (!i) setCaption("");
          const rest = parts.slice(i + 1);
          setDay(rest.length === 1 ? rest[0].day : null);
        }
      }
      setDone(true);
      router.push(`/albums/${albumId}`);
    } catch (problem) {
      setError(problem instanceof SignedOut ? SIGNED_OUT : `${saved ? `${saved}개의 기록은 남겼어요. ` : ""}연결이 끊겼어요. 입력한 내용은 그대로 있으니 다시 시도해 주세요.`);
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
        {items.length < PHOTOS_MAX && <Shutter className={cn("mt-2 w-full bg-card", locked && "pointer-events-none opacity-50")} onChange={(event) => pick(event.target, true)} />}
      </fieldset>

      <div className="space-y-6">
        <MemoryFields caption={caption} onCaption={setCaption} day={day} onDay={setDay} disabled={locked} dated={!split}>
          {taken.length > 1 && (
            <fieldset className={cn(!split && "mt-3")} disabled={locked}>
              <legend className="break-keep text-sm font-bold">{taken.length}일 동안 찍은 사진이에요</legend>
              {([[true, "찍은 날별로 나눠 남기기"], [false, "하루의 기록으로 묶기"]] as const).map(([value, name]) => (
                <label key={name} className="flex min-h-11 w-fit cursor-pointer items-center gap-3">
                  <input type="radio" name="days" className="size-5 shrink-0 accent-primary" checked={split === value} onChange={() => setApart(value)} />{name}
                </label>
              ))}
              {split ? (
                <ul className="mt-1 divide-y rounded-[10px] border bg-card px-4 text-sm">
                  {parts.map((part) => <li key={part.day} className="flex min-h-11 items-center justify-between gap-4 py-1.5"><span>{shortDay(part.day)}</span><span className="text-muted-foreground">{part.items.length}장</span></li>)}
                </ul>
              ) : <Days days={taken.map((one) => ({ day: one, label: `${shortDay(one)} · ${items.filter((item) => item.day === one).length}장` }))} value={day} onChange={setDay} />}
              {split && undated.length > 0 && (
                <div className="mt-4">
                  <TextField label={`찍은 날을 알 수 없는 사진 ${undated.length}장의 날짜`} type="date" value={undatedDay} onChange={(event) => setUndatedDay(event.target.value)} className="max-w-72" />
                </div>
              )}
              {split && caption.trim() && <p className="mt-3 break-keep text-sm text-muted-foreground">글은 {shortDay(parts[0].day)} 기록에 들어가요.</p>}
            </fieldset>
          )}
          {taken.length === 1 && day === taken[0] && <p className="mt-1.5 text-sm text-muted-foreground">사진을 찍은 날이에요.</p>}
          {unknown && (
            <fieldset className="mt-3" disabled={locked}>
              <legend className="break-keep text-sm">찍은 날을 알 수 없는 사진이에요. 언제 찍었나요?</legend>
              <Days days={[...(lastDay && lastDay !== today ? [{ day: lastDay, label: `${shortDay(lastDay)} · 앨범의 최근 기록` }] : []), { day: today, label: "오늘" }]} value={day} onChange={setDay} />
            </fieldset>
          )}
        </MemoryFields>
        <div ref={detailsRef} className="scroll-mb-44"><SharingFields value={sharing} onChange={setSharing} disabled={locked} /></div>
        <div className="sticky bottom-0 -mx-5 border-t bg-background px-5 py-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] md:static md:mx-0 md:border-0 md:p-0">
          {error && <p role="alert" className="mb-3 whitespace-pre-line break-keep font-bold text-destructive [overflow-wrap:anywhere]">{error}</p>}
          {sent !== null && <progress aria-label="사진 올리기" value={sent} max={items.length} className="mb-3 block h-1.5 w-full overflow-hidden rounded-full bg-border accent-primary [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-primary" />}
          {/* On phones the fields themselves are below this bar. */}
          {!busy && (
            <button type="button" onClick={() => detailsRef.current?.scrollIntoView({ block: "end", behavior: "smooth" })} className="mb-2 flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary md:hidden">
              <span className="min-w-0 break-keep"><b>{split ? `기록 ${parts.length}개, ${shortDay(taken[0])}부터` : shortDay(day)}</b><span className="block text-muted-foreground">인쇄 {sharing.print_consent ? "허락함" : "허락 안 함"}{sharing.gift_consent !== undefined && ` · 선물 ${sharing.gift_consent ? "허락함" : "허락 안 함"}`}</span></span>
              <span className="shrink-0 font-bold text-primary">바꾸기</span>
            </button>
          )}
          <Button size="lg" className="w-full" busy={!!busy} disabled={locked}><span aria-live="polite">{busy ?? (split ? `기록 ${parts.length}개 남기기` : "기록 남기기")}</span></Button>
        </div>
      </div>
      <LeaveGuard when={dirty} title="쓰던 기록을 두고 나갈까요?" text="적은 글과 고른 사진은 저장되지 않아요." />
    </form>
  );
}

/** Days to choose from; another one can be written in the field above. */
const Days = ({ days, value, onChange }: { days: { day: string; label: string }[]; value: string; onChange: (day: string) => void }) => (
  <div className="mt-2 flex flex-wrap gap-2">
    {days.map(({ day, label }) => (
      <button key={day} type="button" aria-pressed={value === day} onClick={() => onChange(day)} className={cn("min-h-11 cursor-pointer rounded-[10px] border px-3.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", value === day ? "border-primary bg-secondary font-bold text-primary" : "bg-card")}>{label}</button>
    ))}
  </div>
);
