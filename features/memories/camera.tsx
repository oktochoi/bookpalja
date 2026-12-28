"use client";

import { Camera } from "lucide-react";
import { type ChangeEvent, useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { todayInKorea } from "@/lib/albums";
import type { Defaults } from "@/lib/consent";
import { newId } from "@/lib/new-id";
import { cn } from "@/lib/utils";
import { saveMemory } from "./actions";
import { preparePhoto } from "./prepare-photo";
import { shared, whereItGoes } from "./sharing-fields";
import { FILE_OVER, SIGNED_OUT, SignedOut, unopened, uploadPhoto } from "./upload-photo";

const EVENT = "moa-shot";
type Look = { variant?: "default" | "outline"; size?: "default" | "lg"; className?: string };

/**
 * Opens the phone's own camera, whose pictures are sharp enough to print, unlike frames of a
 * video in the page. Only on touch screens: elsewhere the same input opens a list of files.
 */
export function Shutter({ label = "사진 찍기", picture = false, onChange, variant = "outline", size = "lg", className }: Look & { label?: string; picture?: boolean; onChange?: (event: ChangeEvent<HTMLInputElement>) => void }) {
  const send = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) window.dispatchEvent(new CustomEvent(EVENT, { detail: file }));
  };
  return (
    <Button asChild variant={variant} size={size} className={cn("relative hidden [@media(pointer:coarse)]:inline-flex", className)}>
      <label>
        <Camera aria-hidden /><span className={cn(picture && "sr-only")}>{label}</span>
        <input type="file" accept="image/*" capture="environment" onChange={onChange ?? send} className={FILE_OVER} />
      </label>
    </Button>
  );
}

type Shot = { id: string; day: string; blob: Blob; url: string; assetId?: string };

/** Puts what a Shutter took straight into the album. One per page, where it stays while the page around it changes. */
export function ShotLayer({ albumId, answers }: { albumId: string; answers: Defaults | null }) {
  const [shot, setShot] = useState<Shot | null>(null);
  const [state, setState] = useState<"sending" | "done" | { error: string }>("sending");
  const waiting = !!shot && state !== "done";

  async function send(taken: Shot) {
    setState("sending");
    try {
      // Neither a photo that arrived nor a memory that was saved is made twice by a retry.
      const sent = taken.assetId ? { assetId: taken.assetId } : await uploadPhoto(albumId, taken.blob);
      if (!sent.assetId) return setState({ error: `${"error" in sent && sent.error ? sent.error : "올리지 못했어요"}.` });
      setShot({ ...taken, assetId: sent.assetId });
      const saved = await saveMemory({ id: taken.id, albumId, caption: "", occurred_on: taken.day, ...shared(answers), assetIds: [sent.assetId] });
      setState(saved.error ? { error: "사진을 앨범에 넣지 못했어요." } : "done");
    } catch (problem) {
      setState({ error: problem instanceof SignedOut ? SIGNED_OUT : "연결이 끊겼어요." });
    }
  }
  const take = useEffectEvent(async (event: Event) => {
    const file = (event as CustomEvent<File>).detail;
    let blob: Blob;
    try {
      blob = await preparePhoto(file);
    } catch {
      return window.alert(unopened(file));
    }
    if (shot) URL.revokeObjectURL(shot.url);
    const taken = { id: newId(), day: todayInKorea(), blob, url: URL.createObjectURL(blob) };
    setShot(taken);
    await send(taken);
  });
  useEffect(() => {
    const hear = (event: Event) => void take(event);
    window.addEventListener(EVENT, hear);
    return () => window.removeEventListener(EVENT, hear);
  }, []);
  // The phone may keep no copy of its own.
  useEffect(() => {
    if (!waiting) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [waiting]);

  if (!shot) return null;
  const close = () => { URL.revokeObjectURL(shot.url); setShot(null); };
  const failed = typeof state === "object";
  return (
    <Dialog label="찍은 사진" onClose={() => { if (state === "done") close(); }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
      <img src={shot.url} alt="찍은 사진" className={cn("max-h-[50dvh] w-full rounded-[2px] object-contain", state === "sending" && "opacity-60")} />
      <p role={failed ? "alert" : "status"} className={cn("mt-4 break-keep text-center font-bold", failed && "text-destructive")}>{failed ? state.error : state === "done" ? "앨범에 넣었어요." : "앨범에 넣는 중…"}</p>
      <p className="mt-1 break-keep text-center text-sm text-muted-foreground">{whereItGoes(shared(answers))}</p>
      {state !== "sending" && (
        <div className="mt-5 flex gap-2">
          <Button type="button" variant="outline" size="lg" className="flex-1 px-3" onClick={close}>{failed ? "사진 버리기" : "완료"}</Button>
          {failed ? <Button type="button" size="lg" className="flex-1 px-3" onClick={() => send(shot)}>다시 올리기</Button> : <Shutter label="한 장 더" variant="default" className="flex-1 px-3" />}
        </div>
      )}
    </Dialog>
  );
}
