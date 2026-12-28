import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage, InfoSection } from "@/components/info-page";
import { PHOTOS_MAX } from "@/lib/memories";
import { published } from "@/lib/site";

export const metadata: Metadata = { title: "이용 안내", description: "모아에서 앨범을 만들고, 함께할 사람을 초대하고, 책을 만드는 방법과 자주 묻는 질문." };

const STEPS = [
  ["앨범 만들기", "이름을 정하고 표지를 꾸며요. 앨범을 만들려면 계정이 필요해요."],
  ["멤버 초대하기", "앨범에서 초대 링크를 만들어 보내요. 받은 사람이 참여를 요청하면 앨범을 만든 사람이 승인해요."],
  ["사진과 글 남기기", `사진을 한 번에 ${PHOTOS_MAX}장까지 고르고, 그날의 이야기를 짧게 적어요. 휴대폰에서는 바로 찍어 넣을 수도 있어요.`],
  ["책 만들기", "앨범에서 사진과 글을 골라 책에 넣고 옮기거나 꾸며요. 고친 내용은 저절로 저장돼요."],
  ["종이책 주문하기", "책 아래나 편집 화면의 ‘종이책 주문’을 눌러요. 적어 준 주소로 보내 드려요. 금액, 결제 방법, 진행 상태는 ‘내 주문’에서 볼 수 있어요."],
];
const FAQ = [
  ["초대받은 사람도 꼭 가입해야 하나요?", "아니요. 초대 링크를 열고 이름만 적으면 참여를 요청할 수 있어요. 다만 그 브라우저에서만 다시 들어올 수 있으니, 다른 기기에서도 보려면 계정을 만들어 두세요. 그동안 남긴 기록은 그대로 이어져요."],
  ["내 사진은 누가 볼 수 있나요?", "앨범에 승인된 사람이 모두 보고 책에 담을 수 있어요. 앨범 밖의 사람은 주소를 알아도 열 수 없어요. 책을 선물하면 받은 사람은 그 책에 담긴 사진을 볼 수 있어요."],
  ["내 사진이 다른 멤버의 책에 들어가는 것을 막을 수 있나요?", "앨범의 사진은 멤버 누구나 책에 담을 수 있어요. 종이책으로 인쇄하거나 링크로 선물할 때 보여도 되는지는 기록마다 정하고 언제든 바꿀 수 있어요. 사진을 지우면 화면으로 보는 책에서도 바로 빠져요. 이미 신청한 인쇄 주문과 인쇄한 책에서는 뺄 수 없어요."],
  ["초대 링크가 열리지 않아요.", "초대 링크는 만든 지 7일이 지나거나 새 링크를 만들면 쓸 수 없어요. 앨범을 만든 사람에게 새 링크를 부탁해 주세요."],
  ["올릴 수 없는 사진이 있나요?", "JPEG, PNG, WebP 사진을 올릴 수 있어요. 아이폰의 HEIC 사진은 브라우저가 열 수 있을 때만 올라가고, 열 수 없으면 JPEG로 바꿔 달라고 알려 드려요."],
  ["사진을 원본 그대로 보관해 주나요?", "아니요. 인쇄에 알맞은 크기로 줄여서 보관하고, 사진에 들어 있던 촬영 위치 정보는 지워요. 원본은 따로 보관해 주세요."],
  ["지운 기록이나 책을 되살릴 수 있나요?", "아니요. 지우면 되돌릴 수 없어요."],
  ["탈퇴하려면 어떻게 하나요?", "오른쪽 위 메뉴의 ‘내 계정’에서 할 수 있어요. 내가 올린 사진과 글은 지워지고, 함께 쓰던 앨범은 먼저 들어온 멤버가 이어받아요."],
  ["종이책은 어떤 책인가요?", "A5 크기의 중철 책이에요. 종이를 접어 가운데를 철심으로 묶는 방식이에요."],
  ["인쇄 주문을 취소할 수 있나요?", "주문을 확인하기 전에는 ‘내 주문’에서 직접 취소할 수 있고, 카드로 결제했다면 바로 환불돼요. 확인한 뒤에는 취소를 요청할 수 있고, 제작을 시작한 뒤에는 취소할 수 없어요. 주문한 뒤에 책을 고쳐도 그 주문에는 반영되지 않아요."],
] as const;

export default function HelpPage() {
  return (
    <InfoPage title="이용 안내">
      <ol className="mt-10 max-w-[720px] space-y-7">
        {STEPS.map(([name, text], i) => (
          <li key={name} className="grid grid-cols-[2rem_1fr] gap-x-3">
            <span aria-hidden className="text-xl font-bold text-primary">{i + 1}</span>
            <div><h2 className="text-lg font-bold">{name}</h2><p className="mt-1 break-keep leading-relaxed text-muted-foreground">{text}</p></div>
          </li>
        ))}
      </ol>
      <InfoSection title="자주 묻는 질문" id="faq">
        <div className="!mt-2 border-t">
          {FAQ.map(([question, answer]) => (
            <details key={question} className="group border-b">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-bold [&::-webkit-details-marker]:hidden">{question}<ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" /></summary>
              <p className="pb-5 pr-9 text-muted-foreground">{answer}</p>
            </details>
          ))}
        </div>
        {published().contact && <p className="pt-4">찾는 답이 없다면 <Link href="/contact">문의해 주세요</Link>.</p>}
      </InfoSection>
    </InfoPage>
  );
}
