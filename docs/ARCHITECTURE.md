# ARCHITECTURE — 기술 설계
2026-12-27 | 후보/설계안, 실제 저장소 확인 후 적용

## 기술 후보
Next.js App Router + TypeScript, Tailwind CSS, Radix/shadcn UI 커스텀, Supabase Auth/Postgres/Storage, @supabase/ssr, Zod, React Konva/Perfect Freehand/Pointer Events, Zustand(에디터 UI 상태만), PDF renderer 후보 pdf-lib/fontkit 또는 다른 서버 렌더러, PDF.js, Vercel, 필요 시 Supabase Realtime. 테스트 Vitest/Playwright 및 DB RLS SQL 테스트 후보. 기존 스타터의 폴더/버전/패키지 매니저 확인 후 호환되는 것만 설치. R2는 규모 증가 후 비용/복잡성 비교. Sentry/PostHog는 개인정보 전송 제한 후 도입. 결제 자동 연동은 필요 시 토스페이먼츠 검토.

## 디렉터리 (기존 스타터 존중)
```text
app/ 또는 src/app/
  (marketing)/page.tsx
  (auth)/login/page.tsx
  (app)/albums/...
  (app)/books/...
  (app)/library/...
  (app)/orders/...
  invite/[token]/page.tsx
  finished/[finishedId]/page.tsx
  gift/[token]/page.tsx
  admin/orders/page.tsx
  api/...
  layout.tsx
  globals.css
components/ui/          공통 UI
features/albums/       공동 공간/초대
features/memories/     기록/사진
features/editor/       캔버스/템플릿/UI 상태
features/books/        책 생성/선택/버전
features/orders/       주문
lib/supabase/          브라우저/서버 클라이언트
lib/auth/              권한 및 세션 유틸
lib/storage/           asset 업로드/읽기 경계
lib/print/             renderer/좌표/품질 검증
lib/validation/        공유 입력 스키마
types/                 DB generated types/도메인 타입
supabase/migrations/   SQL, RLS
supabase/tests/        DB 권한 테스트
tests/                 unit/integration/e2e
public/                승인된 공용 자산
docs/
```
라우트 그룹/폴더 명은 후보, 기존 App Router 구조를 유지. 최신 Next.js 버전에 따른 proxy/middleware 명칭은 공식 문서 확인 후 적용.

## 데이터 흐름
1. 서버 인증 확인 → album membership 확인 → 공개 memory 목록/권한 반환.
2. 사진 업로드: 서버 소유권/한도 검사 → private storage 경로/인가된 업로드 → 이미지 실제 타입 검증/회전 보정/압축/EXIF 제거 → assets 메타데이터 ready → memory references → 필요할 때 썸네일.
3. 기록 추가와 책 만들기 분리. 책 초안은 선택한 기억의 revision과 asset 참조를 페이지 레이아웃으로 연결. 소유자의 의도와 동의 확인.
4. 페이지 모델: schemaVersion, page width/height(mm), template/style/font version, elements(텍스트, 이미지, stroke, sticker), 위치/크기/회전/crop/zIndex. 사진 binary는 넣지 않는다. UI 화면 zoom과 논리 좌표 분리. 글꼴 fallback/줄바꿈 재현을 검증.
5. 저장: debounce + revision CAS(서버에서 충돌 검증), 포인터 이동 중 매 요청 금지. 저장 상태 표시 및 네트워크 복구 후 재시도. 다른 탭 충돌 시 즉시 덮어쓰지 않는다.
6. 확정: 트랜잭션에서 권한/기록 동의/버전·asset 검사 → immutable snapshot → 출력 job. 렌더러는 DB/권한 검증과 분리하되 승인된 자산만 읽는다. PDF는 versionId+format+specVersion 조합으로 캐시, 동시 중복 생성 방지. 주문은 versionId 및 생성된 파일에 연결.
7. 웹북은 확정본을 권한 확인 후 제공; 모바일에서 전체 고해상도 이미지를 일괄 다운로드하지 않는다.

## API 경계 (실제 방식은 상세 구현 계획 고정)
- Server Actions 또는 Route Handler 중 기능에 적합한 한 방식을 선택하고 중복 구현하지 않는다.
- createAlbum, createInvite/revokeInvite, requestJoin, approveMember/rejectMember, createMemory/updateMemory(expectedRevision), changeConsent, createBook, updatePage(expectedRevision), finalizeBook, requestExport, createOrder, adminUpdateOrder로 역할 구분.
- 파일 업로드/다운로드·PDF·인증 callback·결제 webhook(추후)은 Route Handler 또는 제한된 서버 API.
- 성공과 실패 모두 명시적인 응답 타입. 서버에서 인증, 권한, 유효성, 멱등성, 동시 수정 확인. 인증된 사용자 응답의 공유 캐시 금지.
- 비밀키는 서버 환경변수, .env.example에는 변수명·예시값만. 서비스 역할 키를 브라우저 코드에 노출하지 않는다.
- 빠른 이미지 목록/초안 작성 경험이 우선. 고품질 PDF 작업은 초기 소규모 저부하부터 검증; 시간 제한이나 메모리 초과 시 비동기 job/worker로 분리.
- 도입 공식 문서: https://nextjs.org/docs , https://supabase.com/docs , https://konvajs.org/ , https://pdf-lib.js.org/ . 실제 사양/버전은 구현 시 재검증.
