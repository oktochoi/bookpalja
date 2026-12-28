import { Check, ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import { FAMILIES, type FontFamily, type FontId, familyOf, inFamily } from "@/lib/print/fonts";
import { cn } from "@/lib/utils";
import names from "./font-names.generated.json";

const KINDS = [...new Set(FAMILIES.map(({ kind }) => kind))];
const drawn: Record<string, { width: number; d: string }> = names;

/** The name in its own letters, as a drawing: the fonts themselves load once they are used. */
function Name({ family }: { family: FontFamily }) {
  const { width, d } = drawn[family.regular];
  return <svg aria-hidden viewBox={`0 -90 ${width} 120`} className="h-6 w-auto max-w-full shrink" fill="currentColor"><path d={d} /></svg>;
}

export function FontPicker({ value, onChange }: { value: FontId; onChange: (fontId: FontId) => void }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const now = familyOf(value);
  return (
    <div>
      <button ref={buttonRef} type="button" aria-label={`글꼴 ${now.name}`} aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-[10px] border bg-card px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <Name family={now} />
        <ChevronDown aria-hidden className={cn("size-5 shrink-0", open && "rotate-180")} />
      </button>
      {open && (
        <div role="group" aria-label="글꼴 고르기" className="mt-1 rounded-[10px] border bg-card p-1">
          {KINDS.map((kind) => (
            <div key={kind} role="group" aria-label={kind}>
              <p className="px-2 pt-2 text-xs text-muted-foreground">{kind}</p>
              {FAMILIES.filter((family) => family.kind === kind).map((family) => (
                <button key={family.name} type="button" aria-label={family.name} aria-pressed={family === now} onClick={() => { onChange(inFamily(family, value)); setOpen(false); buttonRef.current?.focus(); }} className={cn("flex h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary", family === now ? "bg-secondary text-primary" : "hover:bg-muted")}>
                  <Name family={family} />
                  {family === now && <Check aria-hidden className="size-4 shrink-0" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
