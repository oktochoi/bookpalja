"use client";

import { ImagePlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PHOTOS_MAX, type Sharing } from "@/lib/memories";
import { newId } from "@/lib/new-id";
import { cn } from "@/lib/utils";
import { saveMemory } from "./actions";
import { MemoryFields } from "./memory-fields";
import { preparePhoto } from "./prepare-photo";
import { SharingFields } from "./sharing-fields";

type Item = { key: string; name: string; blob: Blob; url: string; assetId?: string; error?: string };
class SignedOut extends Error {}

const UPLOAD_ERRORS: Record<string, string> = {
  "too-large": "너무 큰 사진이에요",
  heic: "HEIC 사진은 아직 올릴 수 없어요",
  unsupported: "JPEG, PNG, WebP만 올릴 수 있어요",
  unreadable: "열 수 없는 사진이에요",
};

async function upload(albumId: string, blob: Blob): Promise<{ assetId?: string; error?: string }> {
  try {
    const response = await fetch(`/api/albums/${albumId}/photos`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: blob });
    if (response.status === 401) throw new SignedOut();
    const result = await response.json();
    return response.ok ? { assetId: result.id } : { error: UPLOAD_ERRORS[result.error] ?? "올리지 못했어요" };
  } catch (error) {
    if (error instanceof SignedOut) throw error;
    return { error: "연결이 끊겼어요" };
  }
}

type Props = { albumId: string; today: string; hasFriends: boolean; askConsent: boolean };

/** Next keeps a visited form alive when you leave; a new visit has to start empty. */
export function NewMemoryForm(props: Props) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

function Form({ albumId, today, hasFriends, askConsent }: Props) {
  const router = useRouter();
  // Kept across retries, so a lost answer cannot create the memory twice.
  const idRef = useRef<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [caption, setCaption] = useState("");
  const [day, setDay] = useState(today);
  // With friends in the album the choice is asked, so nothing is shared or hidden by accident.
  const [sharing, setSharing] = useState<Partial<Sharing>>(hasFriends ? {} : { visibility: "private" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const itemsRef = useRef(items);
  useEffect(() => { itemsRef.current = items; }, [items]);
  useEffect(() => () => itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url)), []);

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
    const problems: string[] = [];
    if (files.length > room) problems.push(`사진은 한 기록에 ${PHOTOS_MAX}장까지예요. 앞의 ${room}장만 담았어요.`);
    setBusy("사진 여는 중…");
    const added: Item[] = [];
    for (const file of files.slice(0, room)) {
      try {
        const blob = await preparePhoto(file); // one at a time: phones run out of memory
        added.push({ key: newId(), name: file.name, blob, url: URL.createObjectURL(blob) });
      } catch {
        problems.push(
          /hei[cf]/i.test(file.type + file.name)
            ? `${file.name}: 이 브라우저에서는 HEIC 사진을 열 수 없어요. JPEG로 바꿔 주세요.`
            : `${file.name}: 열 수 없는 파일이에요. JPEG, PNG, WebP 사진을 골라 주세요.`,
        );
      }
    }
    setItems((all) => [...all, ...added]);
    setError(problems.join("\n") || null);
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
    const { visibility, digital_consent = false, print_consent = false } = sharing;
    if (!visibility) return setError("누가 볼 수 있는지 골라 주세요.");
    setError(null);
    try {
      const ids: string[] = [];
      let failed = 0;
      for (const [i, item] of items.entries()) {
        setBusy(`사진 올리는 중 ${i + 1}/${items.length}`);
        // Photos that already arrived are not sent again after a retry.
        const result = item.assetId ? { assetId: item.assetId } : await upload(albumId, item.blob);
        if (result.assetId) ids.push(result.assetId);
        else failed++;
        setItems((all) => all.map((other) => (other.key === item.key ? { ...other, assetId: undefined, error: undefined, ...result } : other)));
      }
      if (failed) return setError(`사진 ${failed}장을 올리지 못했어요. 다시 시도하거나 그 사진을 빼고 저장해 주세요.`);
      setBusy("저장하는 중…");
      const result = await saveMemory({ id: (idRef.current ??= newId()), albumId, caption, occurred_on: day || null, visibility, digital_consent, print_consent, assetIds: ids });
      if (result.error) return setError(result.error);
      setDone(true);
      router.push(`/albums/${albumId}`);
    } catch (problem) {
      setError(problem instanceof SignedOut ? "로그인이 풀렸어요. 새 탭에서 로그인한 다음 여기에서 다시 눌러 주세요." : "연결이 끊겼어요. 입력한 내용은 그대로 있으니 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  const locked = !!busy || done;
  return (
    <form onSubmit={submit} className="grid gap-8 md:grid-cols-[1fr_minmax(0,400px)] md:gap-14">
      <fieldset disabled={locked} className="min-w-0">
        <legend className="sr-only">사진</legend>
        {items.length > 0 && (
          <ol className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
            {items.map((item, i) => (
              <li key={item.key}>
                <div className={cn("relative aspect-square overflow-hidden rounded-[2px] bg-muted", item.error && "ring-2 ring-destructive")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
                  <img src={item.url} alt={`고른 사진 ${i + 1}`} className="h-full w-full object-cover" />
                  <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => remove(item)} className="absolute right-1 top-1 grid size-11 cursor-pointer place-items-center"><span className="grid size-8 place-items-center rounded-full bg-black/65 text-white"><X className="size-4" /></span></button>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <button type="button" aria-label={`사진 ${i + 1} 앞으로`} disabled={i === 0} onClick={() => move(i, -1)} className="size-11 cursor-pointer disabled:opacity-25">←</button>
                  <span className={cn("break-keep text-center", item.error && "font-bold text-destructive")}>{item.error ?? (i === 0 ? "대표 사진" : i + 1)}</span>
                  <button type="button" aria-label={`사진 ${i + 1} 뒤로`} disabled={i === items.length - 1} onClick={() => move(i, 1)} className="size-11 cursor-pointer disabled:opacity-25">→</button>
                </div>
              </li>
            ))}
          </ol>
        )}
        {items.length < PHOTOS_MAX && (
          <label className={cn("flex cursor-pointer items-center justify-center gap-3 rounded-[10px] border-2 border-dashed border-[#c9c5b8] bg-card font-bold text-primary focus-within:ring-2 focus-within:ring-primary hover:border-primary", items.length ? "h-14" : "h-60 flex-col md:h-80", locked && "pointer-events-none opacity-50")}>
            <ImagePlus className={items.length ? "size-5" : "size-8"} />
            {items.length ? "사진 더 추가하기" : "사진 고르기"}
            {!items.length && <span className="text-sm font-normal text-muted-foreground">한 번에 {PHOTOS_MAX}장까지</span>}
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif" ref={inputRef} onChange={(event) => pick(event.target)} className="sr-only" />
          </label>
        )}
      </fieldset>

      <div className="space-y-6">
        <MemoryFields caption={caption} onCaption={setCaption} day={day} onDay={setDay} disabled={locked} />
        <SharingFields value={sharing} onChange={setSharing} askConsent={askConsent} disabled={locked} />
        {error && <p role="alert" className="whitespace-pre-line break-keep font-bold text-destructive [overflow-wrap:anywhere]">{error}</p>}
        <div className="sticky bottom-0 -mx-5 bg-background px-5 py-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] md:static md:mx-0 md:p-0">
          <Button className="h-12 w-full text-base font-bold" disabled={locked}><span aria-live="polite">{busy ?? "기록 남기기"}</span></Button>
        </div>
      </div>
    </form>
  );
}
