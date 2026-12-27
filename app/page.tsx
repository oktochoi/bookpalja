import Link from "next/link";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { LunchTable, NightField, Picnic, WinterDusk } from "@/features/landing/scenes";

const container = "mx-auto w-full max-w-[1280px] px-5 lg:px-10";
const cta = "h-14 px-8 text-base font-bold";
const FAQ = [
  ["꼭 회원가입을 해야 하나요?", "앨범을 만들 때는 이메일로 가입해요. 초대받은 친구는 가입하지 않고 이름만 적어도 참여할 수 있어요."],
  ["다른 사람이 우리 사진을 볼 수 있나요?", "앨범은 비공개예요. 앨범을 만든 사람이 승인한 사람만 볼 수 있어요."],
  ["실물 책은 얼마이고 언제 받나요?", "아직 제작 방식과 가격을 정하고 있어요. 확정되면 주문 전에 알려 드릴게요."],
];

/** An A4 sheet folded in the middle, like the book the editor makes. */
function SampleBook() {
  return (
    <div className="relative flex shadow-[0_30px_60px_-24px_rgb(34_36_31/0.5)] [aspect-ratio:296/210] [container-type:inline-size]">
      <div className="relative w-1/2 overflow-hidden rounded-l-[3px] bg-white"><NightField /></div>
      <div className="relative w-1/2 rounded-r-[3px] bg-white">
        <div className="absolute left-[14%] top-[9%] h-[40%] w-[66%] rotate-2 shadow-md"><WinterDusk /></div>
        <p className="absolute left-[14%] right-[10%] top-[58%] break-keep text-[2.15cqw] leading-[1.7]">그날 운동장 불이 꺼지고도 우리는 한참을 서 있었다. 아무도 먼저 가자고 하지 않았다.</p>
        <svg aria-hidden viewBox="0 0 120 40" className="absolute bottom-[8%] right-[10%] w-[34%]" fill="none" stroke="#3248BE" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 33C8 25 5 17 9 12C13 8 18 10 20 15C22 10 28 8 31 12C35 18 30 26 20 33ZM44 30C56 24 60 14 55 11C50 10 49 24 58 28C68 31 74 14 69 11C64 10 63 24 72 28C82 31 92 26 112 18" />
        </svg>
      </div>
      <div aria-hidden className="absolute inset-y-0 left-[44%] w-[6%] bg-gradient-to-l from-black/30 to-transparent" />
      <div aria-hidden className="absolute inset-y-0 left-1/2 w-[6%] bg-gradient-to-r from-black/20 to-transparent" />
    </div>
  );
}

export default function LandingPage() {
  return (
    <>
      <header className={`${container} flex h-16 items-center gap-6 lg:h-20`}>
        <span className="mr-auto text-xl font-bold">책팔자.</span>
        <a href="#how" className="hidden min-h-11 items-center md:inline-flex">어떻게 만들어요?</a>
        <Link href="/library" className="inline-flex min-h-11 items-center font-bold">내 책장</Link>
      </header>

      <main>
        <section className={`${container} grid items-center gap-12 pb-20 pt-8 lg:grid-cols-12 lg:gap-10 lg:pb-32 lg:pt-14`}>
          <div className="lg:col-span-5">
            <h1 className="break-keep text-[38px] font-bold leading-[1.18] tracking-tight lg:text-[60px]">함께한 시간이 사라지지 않도록.</h1>
            <p className="mt-6 max-w-md break-keep text-base leading-relaxed text-muted-foreground lg:text-lg">친구들과 사진 한 장, 짧은 이야기를 모아 우리만의 포토북을 만들어요.</p>
            <Button asChild className={`${cta} mt-8 w-full sm:w-auto`}><Link href="/albums/new">우리의 추억 모으기</Link></Button>
          </div>
          <figure className="lg:col-span-7">
            <SampleBook />
            <figcaption className="mt-5 text-sm text-muted-foreground">책 모양을 보여 주는 예시 그림이에요.</figcaption>
          </figure>
        </section>

        <section id="how" className="scroll-mt-6 bg-card py-16 lg:py-28">
          <ol className={`${container} grid gap-14 md:grid-cols-3 md:gap-8 lg:gap-14`}>
            <li>
              <div className="grid h-60 grid-cols-2 gap-1.5 lg:h-72">
                <div className="row-span-2 overflow-hidden"><Picnic /></div>
                <div className="overflow-hidden"><LunchTable /></div>
                <div className="overflow-hidden"><WinterDusk /></div>
              </div>
              <h2 className="mt-6 text-2xl font-bold">사진을 모으고</h2>
              <p className="mt-2 break-keep leading-relaxed text-muted-foreground">각자 휴대폰에 흩어진 사진을 한 앨범에 담아요.</p>
            </li>
            <li>
              <div className="flex h-60 flex-col justify-center bg-background px-7 lg:h-72 lg:px-9">
                <p className="break-keep text-lg leading-relaxed lg:text-xl">시험 끝나고 먹은 떡볶이. 별거 아닌데 제일 자주 생각난다.</p>
                <p className="mt-4 text-sm text-muted-foreground">12월 18일 · 민서</p>
              </div>
              <h2 className="mt-6 text-2xl font-bold">이야기를 더하고</h2>
              <p className="mt-2 break-keep leading-relaxed text-muted-foreground">그때의 마음을 한두 줄만 적어도 충분해요.</p>
            </li>
            <li>
              <div className="flex h-60 items-center justify-center bg-secondary lg:h-72">
                <BookCover title="우리의 슬기로운 순간들" color="cobalt" className="w-32 -rotate-6 lg:w-36" />
                <BookCover title="여름, 바다" color="butter" className="-ml-10 mt-10 w-32 rotate-6 lg:w-36" />
              </div>
              <h2 className="mt-6 text-2xl font-bold">한 권으로 남겨요.</h2>
              <p className="mt-2 break-keep leading-relaxed text-muted-foreground">손에 쥐고 넘겨 보는 A5 포토북이 돼요.</p>
            </li>
          </ol>
        </section>

        <section className={`${container} grid gap-8 py-16 lg:grid-cols-12 lg:gap-10 lg:py-28`}>
          <h2 className="text-2xl font-bold lg:col-span-4 lg:text-[32px]">자주 묻는 질문</h2>
          <div className="divide-y border-y lg:col-span-8">
            {FAQ.map(([question, answer]) => (
              <details key={question} className="py-2">
                <summary className="flex min-h-12 cursor-pointer items-center font-bold">{question}</summary>
                <p className="break-keep pb-5 leading-relaxed text-muted-foreground">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="bg-primary py-20 text-center text-primary-foreground lg:py-28">
          <h2 className="break-keep px-5 text-[28px] font-bold leading-tight lg:text-[40px]">첫 사진 한 장이면 충분해요.</h2>
          <Button asChild variant="outline" className={`${cta} mt-8 border-0 text-foreground`}><Link href="/albums/new">앨범 만들기</Link></Button>
        </section>
      </main>
      <footer className={`${container} py-10 text-sm text-muted-foreground`}>책팔자. 이용약관과 개인정보 처리방침은 준비하고 있어요.</footer>
    </>
  );
}
