import { cn } from "@/lib/utils";

/** One of several to choose from, with a border: on a <button aria-pressed> or the <label> of a radio button. */
export const chip = (on: boolean, className?: string) =>
  cn("min-h-11 cursor-pointer rounded-[10px] border px-3.5 text-sm", on ? "border-primary bg-secondary font-bold text-primary" : "bg-card hover:border-foreground/30", className);

/** What is shown below or beside it. Pages of their own have underlined links instead, as in an album. */
export function Tabs<T extends string | boolean>({ label, options, value, onChange, className }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex gap-1", className)}>
      {options.map(([one, name]) => (
        <button key={name} type="button" aria-pressed={value === one} onClick={() => onChange(one)} className={cn("min-h-11 shrink-0 cursor-pointer rounded-lg px-3 text-sm focus-visible:-outline-offset-2 sm:px-4", value === one ? "bg-secondary font-bold text-primary" : "hover:bg-black/5")}>{name}</button>
      ))}
    </div>
  );
}
