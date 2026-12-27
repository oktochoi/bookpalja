"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useRef, useState } from "react";
import { BookCover, COVERS, type CoverColor } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { PURPOSES, TITLE_MAX } from "@/lib/albums";
import { newId } from "@/lib/new-id";
import { cn } from "@/lib/utils";
import { type AlbumState, createAlbum } from "./actions";

const choice = "cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background";

/** Next keeps a visited form alive when you leave; a new visit has to start empty. */
export function NewAlbumForm({ today }: { today: string }) {
  return <Form key={useRouter().bfcacheId} today={today} />;
}

function Form({ today }: { today: string }) {
  // Kept across retries, so sending the same album twice creates it once.
  const idRef = useRef<string | null>(null);
  const [state, run, pending] = useActionState<AlbumState, FormData>(createAlbum, {});
  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [color, setColor] = useState<CoverColor>("cobalt");
  const [closesOn, setClosesOn] = useState("");

  return (
    <form
      action={run}
      // React resets a form after its action, which would silently put the
      // radios back to their first choice. Submitting by hand keeps them.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        data.set("id", (idRef.current ??= newId()));
        startTransition(() => run(data));
      }}
      noValidate
      className="grid gap-10 md:grid-cols-[minmax(0,480px)_1fr] md:gap-16">
      <div className="space-y-8">
        <TextField
          label="앨범 이름"
          name="title"
          autoFocus
          autoComplete="off"
          placeholder="예: 우리의 슬기로운 순간들"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          error={state.fields?.title}
          hint={`${[...title].length}/${TITLE_MAX}자`}
        />

        <fieldset>
          <legend className="text-sm font-bold">표지 색</legend>
          <div className="mt-3 flex gap-4">
            {(Object.keys(COVERS) as CoverColor[]).map((value) => (
              <label key={value} className={cn("rounded-md text-center text-xs", choice)}>
                <input type="radio" name="cover_color" value={value} checked={color === value} onChange={() => setColor(value)} className="sr-only" />
                <span className={cn("block h-16 w-12 rounded-l-[2px] rounded-r-[4px]", COVERS[value].className, color === value && "ring-2 ring-foreground ring-offset-4 ring-offset-background")} />
                <span className={cn("mt-3 block", color === value && "font-bold")}>{COVERS[value].name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-bold">어떤 추억인가요? <span className="font-normal text-muted-foreground">(선택)</span></legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(PURPOSES).map(([value, name]) => (
              <label key={value} className={cn("flex min-h-11 items-center rounded-[10px] border px-4 text-sm", choice, purpose === value ? "border-primary bg-secondary font-bold text-primary" : "bg-card")}>
                <input type="radio" name="purpose" value={value} checked={purpose === value} onChange={() => setPurpose(value)} onClick={() => purpose === value && setPurpose("")} className="sr-only" />
                {name}
              </label>
            ))}
          </div>
        </fieldset>

        <TextField label="기록 마감일 (선택)" name="closes_on" type="date" min={today} value={closesOn} onChange={(event) => setClosesOn(event.target.value)} error={state.fields?.closes_on} className="max-w-60" />

        <p className="break-keep text-sm leading-relaxed text-muted-foreground">앨범은 비공개예요. 내가 승인한 사람만 볼 수 있어요.</p>
        {state.error && <p role="alert" className="break-keep font-bold text-destructive">{state.error}</p>}
        <Button className="h-12 w-full text-base font-bold md:w-auto md:px-10" disabled={pending}>{pending ? "만드는 중…" : "앨범 만들기"}</Button>
      </div>
      <div aria-hidden className="hidden justify-center pt-4 md:flex">
        <BookCover title={title.trim() || "앨범 이름"} color={color} className="w-full max-w-72 self-start" />
      </div>
    </form>
  );
}
