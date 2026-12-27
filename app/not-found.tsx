import type { Metadata } from "next";
import Link from "next/link";
import { NoticePage } from "@/components/notice-page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "없는 페이지" };

export default function NotFound() {
  return (
    <NoticePage title="찾는 페이지가 없어요.">
      <p className="break-keep leading-relaxed text-muted-foreground">주소가 바뀌었거나 지워졌을 수 있어요.</p>
      <Button asChild size="lg" className="mt-2 self-start"><Link href="/library">내 책장으로</Link></Button>
    </NoticePage>
  );
}
