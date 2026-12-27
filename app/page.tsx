import Link from "next/link";
import clubCover from "@/assets/landing/club-cover.webp";
import clubOpen from "@/assets/landing/club-open.webp";
import friendsOpen from "@/assets/landing/friends-open.webp";
import makingOpen from "@/assets/landing/making-open.webp";
import travelCover from "@/assets/landing/travel-cover.webp";
import travelOpen from "@/assets/landing/travel-open.webp";
import twoCover from "@/assets/landing/two-cover.webp";
import twoOpen from "@/assets/landing/two-open.webp";
import { displayFont } from "@/components/display-font";
import { Button } from "@/components/ui/button";
import { CoverSample, OpenSample } from "@/features/landing/sample-book";
import { cn } from "@/lib/utils";

const container = "mx-auto w-full max-w-[1200px] px-5 lg:px-10";
const heading = `${displayFont.className} break-keep text-[30px] leading-[1.3] lg:text-[44px]`;
const lead = "break-keep leading-relaxed text-muted-foreground lg:text-lg";
const Start = ({ className }: { className?: string }) => <Button asChild className={cn("h-14 px-10 text-base font-bold", className)}><Link href="/albums/new">시작하기</Link></Button>;

const BOOKS = [
  { name: "여행", cover: travelCover, open: travelOpen, title: "바다까지 세 시간", inside: "차창 밖을 보는 사진과, 노을 앞에 나란히 선 친구들 사진" },
  { name: "모임", cover: clubCover, open: clubOpen, title: "산악부 스물한 번째 가을", inside: "산 정상에 둘러앉아 노을을 보는 사람들 사진이 두 쪽에 가득 찬 모습" },
  { name: "둘이서", cover: twoCover, open: twoOpen, title: "둘의 토요일", inside: "카페의 커피 사진과, 불꽃놀이를 든 손 사진" },
];
/** Where friends are on the page being made, in percent of the opening. */
const FRIENDS = [
  { name: "민서", color: "#397451", box: "left-[58.6%] top-[10.4%] h-[36.4%] w-[32.6%] rotate-[2.5deg]" },
  { name: "하린", color: "#b4541c", box: "left-[5.8%] top-[54.6%] h-[12.5%] w-[34%]" },
];

export default function LandingPage() {
  return (
    <>
      <header className={cn(container, "flex h-16 items-center justify-between lg:h-20")}>
        <span className="text-xl font-bold">책팔자.</span>
        <Link href="/library" className="inline-flex min-h-11 items-center">내 책장</Link>
      </header>

      <main>
        <section className={cn(container, "pt-8 lg:pt-12")}>
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <h1 className={cn(displayFont.className, "break-keep text-[42px] leading-[1.22] tracking-[-0.02em] lg:text-[76px]")}>함께한 순간을,<br />한 권으로.</h1>
            <div className="lg:w-[300px] lg:pb-3">
              <p className={lead}>친구들과 사진을 모으고 함께 꾸며서 만드는 포토북.</p>
              <Start className="mt-6 w-full" />
            </div>
          </div>
          <figure className="mt-12 lg:mt-16">
            <OpenSample first src={friendsOpen} sizes="(min-width: 1200px) 1120px, 100vw" alt="펼친 포토북. 왼쪽에는 파도 옆을 걷는 두 친구, 오른쪽에는 함께 먹은 아침 사진과 손글씨가 있다" />
            <figcaption className="mt-6 text-right text-sm text-muted-foreground">예시 책</figcaption>
          </figure>
        </section>

        <section aria-label="예시 책" className={cn(container, "space-y-24 py-24 lg:space-y-40 lg:py-40")}>
          {BOOKS.map(({ name, cover, open, title, inside }, i) => (
            <article key={name} className={cn("grid grid-cols-[2fr_3fr] items-end gap-x-6 gap-y-7 lg:items-center lg:gap-x-16", i % 2 ? "lg:grid-cols-[2.6fr_1fr]" : "lg:grid-cols-[1fr_2.6fr]")}>
              <div className={cn("contents lg:block", i % 2 === 1 && "lg:order-2")}>
                <CoverSample src={cover} sizes="(min-width: 1024px) 290px, 40vw" alt={`‘${title}’ 표지`} />
                <h2 className={cn(heading, "lg:mt-8 lg:text-[32px]")}>{name}</h2>
              </div>
              <OpenSample src={open} sizes="(min-width: 1200px) 770px, 100vw" alt={`‘${title}’을 펼친 모습. ${inside}`} className="col-span-2 lg:col-span-1" />
            </article>
          ))}
        </section>

        <section className="bg-card py-24 lg:py-36">
          <div className={container}>
            <div className="gap-16 lg:flex lg:items-end lg:justify-between">
              <h2 className={heading}>같은 페이지를<br />같이 꾸며요.</h2>
              <p className={cn(lead, "mt-5 max-w-md")}>초대받은 친구는 가입하지 않아도 돼요. 앨범은 내가 승인한 사람만 볼 수 있어요.</p>
            </div>
            <OpenSample src={makingOpen} sizes="(min-width: 1200px) 1120px, 100vw" alt="두 친구가 같은 페이지에서 각자 사진과 글을 고치는 모습" className="mt-12 lg:mt-16">
              {FRIENDS.map(({ name, color, box }) => (
                <span key={name} aria-hidden className={cn("absolute border-2", box)} style={{ borderColor: color }}>
                  <span className="absolute -left-0.5 bottom-full rounded-t-[3px] px-1.5 py-0.5 text-[11px] font-bold text-white lg:px-2 lg:text-sm" style={{ backgroundColor: color }}>{name}</span>
                </span>
              ))}
            </OpenSample>
          </div>
        </section>

        <section className={cn(container, "grid items-center gap-14 py-24 lg:grid-cols-2 lg:gap-20 lg:py-40")}>
          <div className="lg:order-2">
            <h2 className={heading}>손에 쥐는 A5,<br />넘겨 보는 종이책.</h2>
            <p className={cn(lead, "mt-5 max-w-md")}>완성한 책은 인쇄를 신청할 수 있어요. 금액은 제작 전에 먼저 알려 드려요.</p>
          </div>
          <div aria-hidden className="relative mx-auto aspect-[5/4] w-full max-w-[520px]">
            <CoverSample src={twoCover} alt="" sizes="220px" className="absolute left-[2%] top-[14%] w-[42%] -rotate-6" />
            <CoverSample src={clubCover} alt="" sizes="220px" className="absolute left-[54%] top-[4%] w-[42%] rotate-[5deg]" />
            <CoverSample src={travelCover} alt="" sizes="220px" className="absolute left-[28%] top-[22%] w-[44%] -rotate-1" />
          </div>
        </section>

        <section className={cn(container, "border-t py-24 text-center lg:py-36")}>
          <h2 className={heading}>첫 사진 한 장이면 충분해요.</h2>
          <Start className="mt-9" />
        </section>
      </main>
      <footer className={cn(container, "flex flex-wrap justify-between gap-x-8 gap-y-2 border-t py-8 text-sm text-muted-foreground")}>
        <span>책팔자.</span>
        <span className="break-keep">이용약관과 개인정보 처리방침은 준비하고 있어요. 예시 사진은 Wikimedia Commons(CC0).</span>
      </footer>
    </>
  );
}
