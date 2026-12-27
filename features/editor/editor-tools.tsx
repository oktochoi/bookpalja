import { Eraser, ImagePlus, Sticker, LayoutTemplate, MousePointer2, PenLine, Type } from "lucide-react";
import type { ChangeEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Tool } from "./element-ops";

const toolClass = (active?: boolean) =>
  cn(
    "flex min-h-14 min-w-12 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] text-xs md:w-full md:flex-none [&_svg]:size-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
    active ? "bg-secondary font-bold text-primary" : "hover:bg-muted",
  );
const ToolButton = ({ active, icon, label, onClick }: { active?: boolean; icon: ReactNode; label: string; onClick: () => void }) => (
  <button type="button" aria-pressed={active} onClick={onClick} className={toolClass(active)}>{icon}{label}</button>
);

/** Everything that puts something on the paper. Beside it from tablets up, below it on phones. */
export function EditorTools({ tool, onTool, onTemplate, onPhoto, onText, onMaterial }: {
  tool: Tool;
  onTool: (tool: Tool) => void;
  /** Without an album there is nothing to choose photos from. */
  onTemplate?: () => void;
  /** Opens the album, or takes a file in the lab. */
  onPhoto: (() => void) | { upload: (event: ChangeEvent<HTMLInputElement>) => void; disabled: boolean };
  onText: () => void;
  /** Missing while the database cannot hold them. */
  onMaterial?: () => void;
}) {
  return (
    <div role="toolbar" aria-label="편집 도구" className="flex shrink-0 gap-1 overflow-x-auto border-t bg-background p-1 [padding-bottom:max(4px,env(safe-area-inset-bottom))] max-md:order-last md:w-[76px] md:flex-col md:overflow-y-auto md:border-r md:border-t-0 md:p-1.5">
      <ToolButton icon={<MousePointer2 />} label="선택" active={tool === "select"} onClick={() => onTool("select")} />
      {onTemplate && <ToolButton icon={<LayoutTemplate />} label="템플릿" onClick={onTemplate} />}
      {typeof onPhoto === "function" ? <ToolButton icon={<ImagePlus />} label="사진" onClick={onPhoto} /> : (
        <label className={cn(toolClass(), "focus-within:outline focus-within:outline-2 focus-within:outline-primary")}>
          <ImagePlus />사진
          <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={onPhoto.upload} disabled={onPhoto.disabled} />
        </label>
      )}
      <ToolButton icon={<Type />} label="텍스트" onClick={onText} />
      {onMaterial && <ToolButton icon={<Sticker />} label="꾸미기" onClick={onMaterial} />}
      <ToolButton icon={<PenLine />} label="펜" active={tool === "pen"} onClick={() => onTool("pen")} />
      <ToolButton icon={<Eraser />} label="지우개" active={tool === "eraser"} onClick={() => onTool("eraser")} />
    </div>
  );
}
