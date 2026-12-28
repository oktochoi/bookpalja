import type { ReactNode } from "react";
import { TextArea, TextField } from "@/components/ui/text-field";
import { CAPTION_MAX } from "@/lib/memories";

export function MemoryFields({ caption, onCaption, day, onDay, disabled, children, dated = true }: { caption: string; onCaption: (value: string) => void; day: string; onDay: (value: string) => void; disabled: boolean; /** About the day. */ children?: ReactNode; /** Whether there is one day to be written. */ dated?: boolean }) {
  const length = [...caption].length;
  return (
    <>
      <TextArea
        label="그때 어떤 일이 있었나요?"
        rows={4}
        value={caption}
        disabled={disabled}
        onChange={(event) => onCaption(event.target.value)}
        note={length > CAPTION_MAX * 0.8 && <p className={length > CAPTION_MAX ? "mt-1.5 text-sm font-bold text-destructive" : "mt-1.5 text-sm text-muted-foreground"}>{length}/{CAPTION_MAX}자</p>}
      />
      <div>
      {dated && <TextField label="날짜 (선택)" type="date" value={day} disabled={disabled} onChange={(event) => onDay(event.target.value)} className="max-w-60" />}
      {children}
      </div>
    </>
  );
}
