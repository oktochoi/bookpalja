import { useId } from "react";
import type { Sharing } from "@/lib/memories";
import { cn } from "@/lib/utils";

const CHOICES = [
  ["private", "나만 보기", "나 말고는 아무도 볼 수 없어요."],
  ["members", "함께 보기", "이 앨범에 승인된 친구들이 볼 수 있어요."],
] as const;

export function SharingFields<T extends Partial<Sharing>>({ value, onChange, askConsent, disabled }: { value: T; onChange: (value: T) => void; /** The album's owner makes the book, so only others are asked. */ askConsent: boolean; disabled: boolean }) {
  const name = useId();
  const { visibility, digital_consent = false, print_consent = false } = value;
  return (
    <fieldset disabled={disabled} className="disabled:opacity-50">
      <legend className="text-sm font-bold">누가 볼 수 있나요?</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {CHOICES.map(([choice, label, hint]) => (
          <label key={choice} className={cn("cursor-pointer rounded-[10px] border p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary", visibility === choice ? "border-primary bg-secondary" : "bg-card")}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={visibility === choice}
              onChange={() => onChange({ ...value, visibility: choice, ...(choice === "private" && { digital_consent: false, print_consent: false }) })}
            />
            <span className={cn("block font-bold", visibility === choice && "text-primary")}>{label}</span>
            <span className="mt-1 block break-keep text-xs leading-relaxed text-muted-foreground">{hint}</span>
          </label>
        ))}
      </div>
      {askConsent && visibility === "members" && (
        <div className="mt-4 text-sm">
          <p className="font-bold">책에 담아도 될까요? <span className="font-normal text-muted-foreground">(선택)</span></p>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={digital_consent} onChange={(event) => onChange({ ...value, digital_consent: event.target.checked, print_consent: event.target.checked && print_consent })} />
            <span className="break-keep">디지털 책에 담아도 좋아요.</span>
          </label>
          <label className={cn("flex min-h-11 items-start gap-3 py-2", digital_consent ? "cursor-pointer" : "text-muted-foreground")}>
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" disabled={!digital_consent} checked={print_consent} onChange={(event) => onChange({ ...value, print_consent: event.target.checked })} />
            <span className="break-keep">종이책으로 인쇄해도 좋아요.</span>
          </label>
          <p className="break-keep text-xs leading-relaxed text-muted-foreground">완성한 책은 앨범 친구들과 책을 선물 받은 사람도 볼 수 있어요. 동의는 언제든 거둘 수 있고, 그러면 화면으로 보는 책에서 바로 빠져요. 이미 받은 PDF나 인쇄한 책에서는 뺄 수 없어요.</p>
        </div>
      )}
    </fieldset>
  );
}
