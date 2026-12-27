import { cn } from "@/lib/utils";

/** Colours that go together and print safely; any other can be mixed. */
export const PALETTE = [
  ["#22241f", "먹색"], ["#8a8c84", "회색"], ["#ffffff", "흰색"], ["#f3ecdd", "아이보리"], ["#3248be", "파랑"], ["#9db8e8", "하늘색"],
  ["#4f8a5b", "초록"], ["#b9cf9a", "연두"], ["#f4c95d", "노랑"], ["#e58a4e", "주황"], ["#b42318", "빨강"], ["#f0b7b5", "분홍"],
] as const;

export function Palette({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center justify-between gap-3">
        {label}
        <input type="color" className="h-11 w-16 cursor-pointer" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <div className="-mx-1 grid grid-cols-6">
        {PALETTE.map(([color, name]) => (
          <button key={color} type="button" aria-label={name} data-tip={name} aria-pressed={value.toLowerCase() === color} onClick={() => onChange(color)} className="grid h-11 cursor-pointer place-items-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <span className={cn("size-8 rounded-full border-[3px] border-card", value.toLowerCase() === color ? "ring-2 ring-primary" : "ring-1 ring-border")} style={{ backgroundColor: color }} />
          </button>
        ))}
      </div>
    </div>
  );
}
