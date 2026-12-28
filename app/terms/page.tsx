import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InfoPage, InfoSection } from "@/components/info-page";
import { readPolicies } from "@/lib/site";

export const metadata: Metadata = { title: "이용약관" };

export default function TermsPage() {
  const site = readPolicies();
  if (!site) notFound();
  return (
    <InfoPage title="이용약관" draft={site.draft}>
      <p className="mt-4 text-muted-foreground">시행일 {site.since}</p>
      <InfoSection title="1. 이 약관은"><p>{site.operator}(이하 ‘모아’)이 제공하는 비공개 공동 앨범과 포토북 서비스를 이용할 때 모아와 이용자가 지킬 내용을 정해요.</p></InfoSection>
      <InfoSection title="2. 계정과 참여">
        <ul>
          <li>앨범을 만들고 인쇄를 신청하려면 이메일로 가입해야 해요.</li>
          <li>초대받은 사람은 이름만 적고 참여할 수 있어요. 이때는 참여한 브라우저에서만 다시 들어올 수 있고, 브라우저의 쿠키를 지우면 다시 들어오지 못할 수 있어요.</li>
          <li>앨범에 들어올 사람은 앨범을 만든 사람이 승인하고, 내보낼 수도 있어요.</li>
          <li>탈퇴는 ‘내 계정’에서 언제든 할 수 있어요. 진행 중인 주문이 있으면 주문이 끝난 다음 할 수 있어요.</li>
        </ul>
      </InfoSection>
      <InfoSection title="3. 사진과 글의 권리">
        <ul>
          <li>올린 사진과 글의 권리는 올린 사람에게 있어요. 모아는 앨범과 책을 보여 주고, 신청한 책을 인쇄하는 데에만 써요. 광고나 홍보에 쓰지 않아요.</li>
          <li>앨범에 올린 사진과 글은 앨범에 들어온 사람이 모두 보고 책에 담을 수 있어요. 종이책으로 인쇄하거나 링크로 선물할 때 보여도 되는지는 올린 사람이 정하고 언제든 바꿀 수 있어요. 지우거나 허락을 거두어도 이미 신청한 주문과 인쇄한 책에서는 뺄 수 없어요.</li>
          <li>자신에게 올릴 권리가 있고, 사진에 나온 사람의 권리를 해치지 않는 것만 올려 주세요.</li>
        </ul>
      </InfoSection>
      <InfoSection title="4. 하지 말아야 할 일"><ul><li>법을 어기거나 다른 사람의 권리를 해치는 내용을 올리는 일</li><li>다른 사람의 계정이나 초대 링크를 허락 없이 쓰는 일</li><li>서비스의 운영을 방해하거나 허락되지 않은 자료에 접근하려는 일</li></ul></InfoSection>
      <InfoSection title="5. 종이책 신청">
        <ul>
          <li>주문하면 그때의 책으로 인쇄용 파일을 만들어요. 그 뒤에 고친 내용은 주문에 반영되지 않아요.</li>
          <li>금액은 주문하기 전에 보여 드려요. 가격을 정하기 전의 신청은 확인한 다음 ‘내 주문’에서 알려 드려요. 결제를 확인한 뒤에 제작해요.</li>
          <li>모아가 주문을 확인하기 전에는 ‘내 주문’에서 직접 취소할 수 있어요. 확인한 뒤에는 취소를 요청할 수 있고, 주문에 맞춰 만드는 책이라 제작을 시작한 뒤에는 취소할 수 없어요.</li>
          <li>{site.refunds}</li>
        </ul>
      </InfoSection>
      <InfoSection title="6. 보관과 삭제"><p>모아는 원본 사진을 보관하는 서비스가 아니에요. 올린 사진은 인쇄에 알맞은 크기로 줄여서 저장하니 원본은 따로 보관해 주세요. 이용자가 지운 기록과 책은 되살릴 수 없어요.</p></InfoSection>
      <InfoSection title="7. 문의"><p><Link href="/contact">문의하기</Link> · {site.email}</p></InfoSection>
    </InfoPage>
  );
}
