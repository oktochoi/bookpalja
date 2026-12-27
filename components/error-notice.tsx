import { NoticePage } from "./notice-page";
import { Button } from "./ui/button";

export function ErrorNotice({ error, retry }: { error: unknown; retry: () => void }) {
  // Only errors on the server have one; the same number is in its log.
  const number = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <NoticePage title="화면을 불러오지 못했어요.">
      <p className="break-keep leading-relaxed text-muted-foreground">저장된 기록과 책은 그대로 있어요. 다시 시도해도 같으면 잠시 후 들어와 주세요.</p>
      <Button size="lg" className="mt-2 self-start" onClick={retry}>다시 시도</Button>
      {number && <p className="mt-2 text-sm text-muted-foreground">오류 번호 <span className="select-all">{number}</span></p>}
    </NoticePage>
  );
}
