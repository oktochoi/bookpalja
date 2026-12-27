"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { ExamplePhoto } from "./data";
import { wireframeHref } from "./screens";
import { PhotoBox, field, primaryButton, secondaryButton, textButton } from "./ui";

type Item = ExamplePhoto & { id: number; status: "ready" | "uploading" | "failed" };
const SAMPLE: ExamplePhoto[] = [
  { label: "동아리 단체사진", ratio: 4 / 3 },
  { label: "웃는 친구들", ratio: 3 / 4 },
  { label: "산책길", ratio: 1 },
];
const CAPTION_MAX = 500; // example limit; not decided yet

export function MemoryNewWireframe({ state }: { state: string }) {
  const hasPhotos = state !== "default";
  const [photos, setPhotos] = useState<Item[]>(
    hasPhotos ? SAMPLE.map((photo, id) => ({ ...photo, id, status: state === "upload-error" && id === 1 ? "failed" : "ready" })) : [],
  );
  const [textOnly, setTextOnly] = useState(false);
  const [caption, setCaption] = useState(state === "save-error" ? "마지막 모임. 다들 집에 안 가려고 했다." : "");
  const [visibility, setVisibility] = useState<"private" | "members">("private");
  const [digital, setDigital] = useState(false);
  const [print, setPrint] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(state === "saved");

  const move = (index: number, step: number) =>
    setPhotos((all) => {
      const next = [...all];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return next;
    });
  const failed = photos.some((photo) => photo.status === "failed");
  const reason = textOnly
    ? caption.trim() ? null : "글을 적으면 남길 수 있어요."
    : photos.length === 0 ? "사진을 고르거나 글을 적으면 남길 수 있어요."
    : failed ? "올리지 못한 사진을 다시 올리거나 빼 주세요." : null;

  return (
    <>
      <header className="mx-auto flex h-14 max-w-[1120px] items-center gap-4 px-5 lg:h-16">
        <Link href={wireframeHref("album")} className={`${textButton} no-underline`}>← 앨범으로</Link>
        <h1 className="text-lg font-bold">추억 남기기</h1>
      </header>
      <main className="mx-auto grid max-w-[1120px] gap-8 px-5 pb-40 pt-4 lg:grid-cols-[7fr_5fr] lg:gap-12 lg:pb-16">
        {!textOnly && (
          <section aria-label="사진">
            {photos.length === 0 ? (
              <div className="grid min-h-[280px] place-content-center justify-items-center gap-4 rounded-xl border border-dashed border-neutral-500 p-6 text-center lg:min-h-[480px]">
                <p className="text-xl font-bold">어떤 순간을 기억하고 싶나요?</p>
                <button type="button" className={secondaryButton} onClick={() => setPhotos(SAMPLE.map((photo, id) => ({ ...photo, id, status: "ready" })))}>사진 선택하기</button>
                <p className="text-sm text-neutral-600">JPEG, PNG, WebP · 한 장에 25MB까지</p>
              </div>
            ) : (
              <>
                <ul className="grid grid-cols-2 gap-x-3 gap-y-5 lg:grid-cols-3">
                  {photos.map((photo, index) => (
                    <li key={photo.id}>
                      <PhotoBox label={photo.label} ratio={1} />
                      {photo.status === "failed" && (
                        <p role="alert" className="mt-1 text-sm font-bold">! 올리지 못했어요.{" "}
                          <button type="button" className="min-h-11 underline" onClick={() => setPhotos((all) => all.map((p) => (p.id === photo.id ? { ...p, status: "ready" } : p)))}>다시 올리기</button>
                        </p>
                      )}
                      <div className="flex text-sm">
                        <button type="button" aria-label={`${photo.label} 앞으로`} disabled={index === 0} onClick={() => move(index, -1)} className="min-h-11 min-w-11 disabled:text-neutral-400">←</button>
                        <button type="button" aria-label={`${photo.label} 뒤로`} disabled={index === photos.length - 1} onClick={() => move(index, 1)} className="min-h-11 min-w-11 disabled:text-neutral-400">→</button>
                        <button type="button" aria-label={`${photo.label} 빼기`} onClick={() => setPhotos((all) => all.filter((p) => p.id !== photo.id))} className="ml-auto min-h-11 px-2 underline">빼기</button>
                      </div>
                    </li>
                  ))}
                </ul>
                <button type="button" className={`${secondaryButton} mt-4`} onClick={() => setPhotos((all) => [...all, { label: "추가한 사진", ratio: 1, id: Math.max(...all.map((p) => p.id)) + 1, status: "ready" }])}>사진 더 추가</button>
              </>
            )}
          </section>
        )}

        <form className={cn("space-y-7", textOnly && "lg:col-span-2 lg:mx-auto lg:w-full lg:max-w-[640px]")} onSubmit={(event) => { event.preventDefault(); setSheetOpen(true); }}>
          {state === "save-error" && (
            <p role="alert" className="rounded-[10px] border-2 border-neutral-900 p-4"><b>기록을 저장하지 못했어요.</b><br />쓴 글과 사진은 그대로 있어요. 연결을 확인하고 다시 눌러 주세요.</p>
          )}
          <button type="button" className={textButton} onClick={() => setTextOnly(!textOnly)}>{textOnly ? "사진도 함께 남기기" : "사진 없이 글 남기기"}</button>
          <div>
            <label htmlFor="caption" className="font-bold">그때 어떤 일이 있었나요?{!textOnly && <span className="font-normal text-neutral-600"> (선택)</span>}</label>
            <textarea id="caption" rows={textOnly ? 9 : 4} maxLength={CAPTION_MAX} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="늘 밤늦게까지 함께 만들었던 우리…" className={`${field} mt-2 py-3 leading-relaxed`} />
            <p className="mt-1 text-right text-sm text-neutral-600">{caption.length}/{CAPTION_MAX}</p>
          </div>
          <div>
            <label htmlFor="date" className="font-bold">언제였나요? <span className="font-normal text-neutral-600">(선택)</span></label>
            <input id="date" type="date" className={`${field} mt-2 h-12`} />
          </div>
          <fieldset>
            <legend className="font-bold">누가 볼 수 있나요?</legend>
            {([["private", "나만 보기"], ["members", "함께 보기 (승인된 멤버)"]] as const).map(([value, label]) => (
              <label key={value} className="flex min-h-12 items-center gap-3">
                <input type="radio" name="visibility" className="size-5 accent-neutral-900" checked={visibility === value} onChange={() => { setVisibility(value); if (value === "private") { setDigital(false); setPrint(false); } }} />
                {label}
              </label>
            ))}
          </fieldset>
          <fieldset disabled={visibility === "private"} className="disabled:text-neutral-500">
            <legend className="font-bold">포토북에 담아도 될까요?</legend>
            {visibility === "private" && <p className="mt-1 text-sm">함께 보기를 고르면 선택할 수 있어요.</p>}
            <label className="flex min-h-12 items-start gap-3 py-3">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-neutral-900" checked={digital} onChange={(e) => { setDigital(e.target.checked); if (!e.target.checked) setPrint(false); }} />
              <span className="break-keep">멤버와 승인된 수신자가 볼 디지털 포토북에 포함해도 좋아요.</span>
            </label>
            <label className={cn("flex min-h-12 items-start gap-3 py-3", !digital && "text-neutral-500")}>
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-neutral-900" disabled={!digital} checked={print} onChange={(e) => setPrint(e.target.checked)} />
              <span className="break-keep">실물 인쇄에 포함해도 좋아요. <span className="block text-sm">제작을 위해 운영자와 인쇄 업체가 파일을 볼 수 있어요. 디지털 포함을 먼저 골라 주세요.</span></span>
            </label>
          </fieldset>
          <div className="fixed inset-x-0 bottom-0 border-t border-neutral-300 bg-white px-5 pt-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] lg:static lg:border-0 lg:p-0">
            {reason && <p id="reason" className="mb-2 text-sm text-neutral-700">{reason}</p>}
            <button type="submit" disabled={!!reason} aria-describedby={reason ? "reason" : undefined} className={`${primaryButton} w-full`}>기록 남기기</button>
          </div>
        </form>
      </main>

      {sheetOpen && (
        <div className="fixed inset-0 z-10 flex items-end bg-neutral-900/40 md:items-center md:justify-center" onKeyDown={(e) => e.key === "Escape" && setSheetOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="saved-title" className="w-full rounded-t-[20px] bg-white p-6 md:max-w-md md:rounded-[20px]">
            <p role="status" className="text-sm text-neutral-700">✓ 우리의 추억이 한 장 더 늘었어요. (예시, 실제로 저장되지 않아요)</p>
            <h2 id="saved-title" className="mt-4 text-xl font-bold">소중한 순간을 오래 간직하세요.</h2>
            <p className="mt-2 break-keep leading-relaxed">계정을 연결하면 다른 기기에서도 기록을 이어볼 수 있어요. 연결하지 않으면 브라우저 기록을 지웠을 때 다시 찾기 어려워요.</p>
            <div className="mt-6 grid gap-2">
              <button type="button" className={primaryButton} onClick={() => setSheetOpen(false)}>계정 연결하기</button>
              <Link href={wireframeHref("album", "member")} autoFocus className={`${textButton} justify-center`}>나중에</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
