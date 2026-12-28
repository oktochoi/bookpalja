import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InfoPage, InfoSection } from "@/components/info-page";
import { readPolicies } from "@/lib/site";

export const metadata: Metadata = { title: "개인정보 처리방침" };

export default function PrivacyPage() {
  const site = readPolicies();
  if (!site) notFound();
  return (
    <InfoPage title="개인정보 처리방침" draft={site.draft}>
      <p className="mt-4 text-muted-foreground">시행일 {site.since} · {site.operator}</p>
      <InfoSection title="1. 모으는 정보와 쓰는 곳">
        <ul>
          <li><b>가입할 때:</b> 이메일, 비밀번호, 이름. 로그인하고 앨범을 함께 쓰는 사람에게 누구인지 알리는 데 써요. 비밀번호는 알아볼 수 없게 바꿔 저장해요.</li>
          <li><b>가입 없이 참여할 때:</b> 이름. 앨범을 함께 쓰는 사람에게 누구인지 알리는 데 써요.</li>
          <li><b>앨범을 쓸 때:</b> 사진, 글, 날짜, 앨범과 책의 내용. 앨범과 책을 보여 주는 데 써요. 사진에 들어 있던 촬영 위치와 기기 정보는 저장하기 전에 지워요.</li>
          <li><b>인쇄를 주문할 때:</b> 받는 사람, 연락처, 우편번호, 주소, 요청 사항, 인쇄용 파일. 책을 만들어 보내는 데 써요.</li>
          <li><b>사이트를 둘러볼 때:</b> 본 화면의 종류, 들어오기 전 사이트, 대략의 지역, 기기와 브라우저, 화면이 뜨는 데 걸린 시간. 이용 통계를 내고 속도를 고치는 데 써요. 쿠키를 쓰지 않고, 앨범이나 초대 링크의 주소는 지우고 보내요.</li>
        </ul>
      </InfoSection>
      <InfoSection title="2. 보관하는 기간">
        <ul>
          <li>기록과 책은 만든 사람이 지울 때까지 보관하고, 지우면 바로 삭제해요.</li>
          <li>주문의 받는 사람, 연락처, 주소와 인쇄용 파일: {site.orderRetention}</li>
          <li>‘내 계정’에서 탈퇴하면 계정, 내가 올린 사진과 글, 나만 쓰던 앨범을 바로 삭제해요. 주문 기록과 인쇄용 파일은 위에 적은 기간 동안 남아요.</li>
        </ul>
      </InfoSection>
      <InfoSection title="3. 볼 수 있는 사람">
        <ul>
          <li>앨범의 사진과 글은 앨범을 만든 사람이 승인한 사람만 봐요. 앨범에 올린 기록은 그 사람들이 책에 담을 수 있어요. 예전에 ‘나만 보기’로 올린 기록은 쓴 사람이 공유할 때까지 쓴 사람만 봐요.</li>
          <li>책을 링크로 선물하면 링크를 연 사람도 그 책을 봐요. 예전에 선물에 보이는 것을 허락하지 않은 기록은 올린 사람이 바꿀 때까지 빠져요.</li>
          <li>앨범에 올린 기록은 그 앨범의 멤버가 주문하는 종이책에 들어갈 수 있고, 이때 인쇄에 필요한 곳에 전달돼요. 원하지 않으면 기록을 지울 수 있어요. 예전에 인쇄를 허락하지 않은 기록은 올린 사람이 바꿀 때까지 들어가지 않아요.</li>
          <li>모아의 관리자는 서비스 화면에서 인쇄 주문과 그 인쇄용 파일만 볼 수 있고, 파일을 받은 기록이 남아요.</li>
        </ul>
      </InfoSection>
      <InfoSection title="4. 맡기거나 전달하는 곳">
        <ul>
          {site.processors.map(({ name, work, country }) => <li key={name}>{name}: {work} ({country})</li>)}
          <li>종이책을 만들고 보낼 때는 인쇄용 파일을 인쇄 업체에, 받는 사람의 정보를 배송 업체에 전달해요.</li>
        </ul>
      </InfoSection>
      <InfoSection title="5. 쿠키와 브라우저 저장소"><p>로그인을 유지하는 쿠키와, 편집 화면의 설정을 기억하는 브라우저 저장소를 써요. 쿠키를 지우면 로그아웃되고, 가입 없이 참여한 사람은 다시 들어오지 못할 수 있어요.</p></InfoSection>
      <InfoSection title="6. 이용자의 권리"><p>자신의 정보를 보거나 고치고, 지우거나 처리를 멈춰 달라고 요청할 수 있어요. 기록과 책은 직접 고치고 지울 수 있고, 탈퇴는 ‘내 계정’에서 할 수 있어요. 그 밖의 요청은 {site.email}로 보내 주세요.</p></InfoSection>
      <InfoSection title="7. 개인정보 보호책임자"><p>{site.privacyOfficer} · {site.email}</p></InfoSection>
    </InfoPage>
  );
}
