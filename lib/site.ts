/**
 * Who runs the service and what they decided. Nothing here may be made up: what is null
 * is not decided yet, and the pages that need it are neither linked nor public.
 */
export type Policies = {
  /** 운영자 또는 사업자 이름 */
  operator: string;
  /** 시행일, YYYY-MM-DD */
  since: string;
  /** 개인정보 보호책임자의 이름과 직책 */
  privacyOfficer: string;
  /** 서버와 데이터를 맡긴 곳: 회사, 맡긴 일, 데이터가 있는 나라 */
  processors: { name: string; work: string; country: string }[];
  /** 주문의 받는 사람, 연락처, 주소를 언제까지 두는지 */
  orderRetention: string;
  /** 탈퇴를 요청받은 뒤 지우기까지 걸리는 시간 */
  deletionPeriod: string;
  /** 취소, 교환, 환불 기준 */
  refunds: string;
};
type Site = { contactEmail: string | null; policies: Policies | null };

export const SITE: Site = { contactEmail: null, policies: null };

const DRAFT: { contactEmail: string; policies: Policies } = {
  contactEmail: "[문의 이메일]",
  policies: {
    operator: "[운영자 이름]", since: "[시행일]", privacyOfficer: "[이름과 직책]",
    processors: [{ name: "Supabase", work: "로그인, 데이터와 사진 보관", country: "[프로젝트의 리전]" }, { name: "토스페이먼츠", work: "카드 결제와 환불", country: "대한민국" }, { name: "[웹 호스팅 회사]", work: "웹사이트 운영, 이용 통계", country: "[나라]" }],
    orderRetention: "[보관 기간]", deletionPeriod: "[처리 기간]", refunds: "[취소, 교환, 환불 기준]",
  },
};

export const published = (site: Site = SITE) => ({ contact: !!site.contactEmail, policies: !!site.contactEmail && !!site.policies });

/** What a page shows; on a developer's own machine an undecided one opens as a draft. Null: no such page. */
export function readContact(site: Site = SITE, dev = process.env.NODE_ENV === "development") {
  if (site.contactEmail) return { email: site.contactEmail, draft: false };
  return dev ? { email: DRAFT.contactEmail, draft: true } : null;
}
export function readPolicies(site: Site = SITE, dev = process.env.NODE_ENV === "development") {
  if (site.contactEmail && site.policies) return { ...site.policies, email: site.contactEmail, draft: false };
  return dev ? { ...DRAFT.policies, ...site.policies, email: site.contactEmail ?? DRAFT.contactEmail, draft: true } : null;
}
