import { type ReactNode, useId } from "react";
import { TextField } from "@/components/ui/text-field";
import { CAPTION_MAX } from "@/lib/memories";

export function MemoryFields({ caption, onCaption, day, onDay, disabled, children, dated = true }: { caption: string; onCaption: (value: string) => void; day: string; onDay: (value: string) => void; disabled: boolean; /** About the day. */ children?: ReactNode; /** Whether there is one day to be written. */ dated?: boolean }) {
  const id = useId();
  const length = [...caption].length;
  return (
    <>
      <div>
        <label htmlFor={id} className="text-sm font-bold">그때 어떤 일이 있었나요?</label>
        <textarea
          id={id}
          rows={4}
          value={caption}
          disabled={disabled}
          onChange={(event) => onCaption(event.target.value)}
          className="mt-2 block w-full resize-y rounded-[10px] border border-input bg-card px-3 py-3 text-base leading-relaxed shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
        />
        {length > CAPTION_MAX * 0.8 && <p className={length > CAPTION_MAX ? "mt-1.5 text-sm font-bold text-destructive" : "mt-1.5 text-sm text-muted-foreground"}>{length}/{CAPTION_MAX}자</p>}
      </div>
      <div>
      {dated && <TextField label="날짜 (선택)" type="date" value={day} disabled={disabled} onChange={(event) => onDay(event.target.value)} className="max-w-60" />}
      {children}
      </div>
    </>
  );
}
