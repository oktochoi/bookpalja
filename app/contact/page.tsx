import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InfoPage, InfoSection } from "@/components/info-page";
import { readContact } from "@/lib/site";

export const metadata: Metadata = { title: "문의하기" };

export default function ContactPage() {
  const contact = readContact();
  if (!contact) notFound();
  return (
    <InfoPage title="문의하기" draft={contact.draft}>
      <InfoSection title="이메일">
        <p>{contact.draft ? contact.email : <a href={`mailto:${contact.email}`} className="text-lg font-bold">{contact.email}</a>}</p>
        <p className="text-muted-foreground">가입한 이메일로 보내 주시면 확인이 빨라요. 비밀번호나 초대 링크는 적지 마세요. 묻지 않아요.</p>
      </InfoSection>
      <InfoSection title="보내기 전에"><p><Link href="/help#faq">자주 묻는 질문</Link>에서 바로 답을 찾을 수도 있어요. 주문한 책의 진행 상황은 <Link href="/orders">내 주문</Link>에서 볼 수 있어요.</p></InfoSection>
    </InfoPage>
  );
}
