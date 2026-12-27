import Link from "next/link";
import { published } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Logo } from "./brand";

type Item = [label: string, href: string];
const link = "inline-flex min-h-11 items-center rounded-sm hover:text-foreground hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary md:min-h-9";

const Group = ({ title, items }: { title: string; items: Item[] }) => (
  <nav aria-label={title}>
    <h2 className="text-sm font-bold text-foreground">{title}</h2>
    <ul className="mt-1.5 md:mt-2.5">{items.map(([label, href]) => <li key={href}><Link href={href} className={link}>{label}</Link></li>)}</ul>
  </nav>
);

/** At the end of the pages people read; never under an editor or a book. `className`: the width of the page's header. */
export function SiteFooter({ className = "max-w-[1120px] px-5" }: { className?: string }) {
  const { contact, policies } = published();
  const help: Item[] = [["자주 묻는 질문", "/help#faq"], ...(contact ? [["문의하기", "/contact"] as Item] : []), ["라이선스", "/licenses"]];
  return (
    <footer className="bg-footer text-sm text-footer-muted">
      <div className={cn("mx-auto w-full py-9 md:py-14", className)}>
        <div className="flex flex-col gap-8 md:flex-row md:justify-between">
          <div>
            <Link href="/" aria-label="모아 첫 화면" className="inline-flex min-h-11 items-center text-primary md:-mt-2"><Logo className="h-8" /></Link>
            <p className="mt-1 text-base text-foreground">따로 찍고, 같이 모아.</p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 md:gap-x-20 lg:gap-x-28">
            <Group title="서비스" items={[["모아 소개", "/about"], ["내 책장", "/library"], ["이용 안내", "/help"]]} />
            <Group title="고객지원" items={help} />
          </div>
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 border-t border-footer-line pt-4 md:mt-10">
          {policies && (
            <nav aria-label="약관과 정책" className="flex flex-wrap gap-x-6">
              <Link href="/terms" className={link}>이용약관</Link>
              <Link href="/privacy" className={cn(link, "font-bold text-foreground")}>개인정보 처리방침</Link>
            </nav>
          )}
          <p className="inline-flex min-h-11 items-center md:min-h-9">© 2026 MOA.</p>
        </div>
      </div>
    </footer>
  );
}
