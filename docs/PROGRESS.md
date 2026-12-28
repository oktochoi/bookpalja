# PROGRESS — 실제 진행 기록
2026-12-28

## 현재 상태
- 완료: v2.0 제품 방향, 디자인 기준, 기술·DB·UX·보안·인쇄 계획, 개발 로드맵 문서화.
- 완료: 단계 0 중 저장소 조사·개발 도구 정리, 단계 1의 1-1~1-6(스키마, 줄바꿈, PDF, 사진 업로드, 편집 화면, 저장/복원/PDF 내려받기).
- 미완료: 1-7 실기기·실물 인쇄·카카오톡 외부 브라우저, 고해상도 실제 사진, Supabase dev 연결. 서비스 화면은 가입·앨범·사진 기록·앨범으로 책 만들기(빈 책에 사진·글·날짜를 골라 넣기, 편집, 자동 저장, PDF)·친구 초대와 함께 보기까지. 사진 기록까지는 사용자가 실제 Supabase에서 동작을 확인했고(2026-12-27), 세 번째 migration(20261227150000)은 적용 전. `/lab/book-editor`는 개발 전용, 로컬 파일 저장이며 인증 없음.
- 진행 중: 단계 2. S01/S05/S06/S10 회색조 와이어프레임(`/lab/wireframes`, 개발 전용, 예시 데이터) 작성, 사용자 1차 확인. 사용자 요청으로 실제 편집되는 펼친 책자 에디터(`/lab/book-editor`)를 코발트·아이보리로 먼저 제작.
- 다음: DEPLOY.md 순서대로 사용자가 Vercel에 배포하고, 열세 번째 migration(20261229000000, 하루 제한)을 적용하고, 휴대폰에서 7번 목록을 확인. 열두 번째 migration(20261228090000, 앨범 표지)은 실제 Supabase에 적용됨(2026-12-28, 새 칸과 함수가 있는 것을 읽기 요청으로 확인). 표지 저장은 사용자가 화면에서 확인할 차례. 실제 Supabase에서 두 사람이 동시에 고치고 서로의 커서가 보이는지 확인. 이후 PHOTOBOOK_EDITOR_REDESIGN.md 5단계(펜과 실기기), COEDIT_DESIGN.md Phase 5(끊김 복구). 이후 순서는 MVP_ROADMAP.md "지금부터의 순서". 1-7 실기기 확인과 인쇄 업체 문의는 병행.
- 차단/결정: 인쇄 업체 2곳 규격(출혈, CMYK, PDF/X), 휴대폰 원본 사진, 실기기 목록, 이모지와 HEIC 지원 방법.

## 기록 템플릿
### YYYY-MM-DD | 단계/작업
- 목표:
- 실제 변경 파일:
- 확인된 결과:
- 실행한 명령과 결과:
- 실기기/실물 검사(해당 시):
- 미해결 및 다음 작업:
- 관련 결정 문서:

## 기록
### 2026-12-27 | 단계 0 일부, 단계 1의 1-1~1-3
- 목표: 개발 환경 정리, 사진·텍스트·손글씨 고정 JSON을 A5 디지털/인쇄 후보 PDF로 출력.
- 실제 변경 파일: package.json, lockfile, .nvmrc, ESLint/Next/Tailwind/Vitest 설정, CI, theme-switcher, lib/print/, tests/print/, scripts/generate-font-metrics.mjs, assets/fonts/.
- 버전: Node 26.15.1, Next 16.5.3, React 19.3.1, TypeScript 5.9.3, PDFKit 0.21.0, sharp 0.35.6, Pretendard 1.3.9.
- 실행한 명령과 결과: `npm run lint`, `npm run typecheck`, `npm run build` 통과. `npm test` 43개 통과. CI는 작성만 했고 GitHub에서 실행한 적 없음.
- 확인된 결과: MediaBox 148×210 / 154×216mm와 TrimBox, 글꼴 서브셋 포함, 한글 추출, 줄 시작 위치 오차 0.05mm 미만, 손글씨 벡터 path. 일회성 검사로 현대 한글 11,172자를 Regular/Bold로 출력해 macOS Quartz에서 빈 글자·중복 모양 0건.
- 실기기/실물 검사: 없음. 사진은 합성 이미지이며 실제 휴대폰 사진(HEIC, EXIF 회전)은 미검증.
- 미해결: 화면과 PDF 비교(화면이 아직 없음), 이모지 미지원(경고만), RGB 출력만 지원.
- 관련 결정 문서: DECISIONS.md ADR-007.

### 2026-12-27 | 단계 1의 1-4~1-6
- 목표: 사진 업로드 → A5 화면 편집 → 저장/복원 → PDF, 화면과 PDF 일치 확인.
- 실제 변경 파일: app/lab/, app/api/lab/, features/editor/, lib/lab/, lib/storage/, lib/print/(crop·크기 조절·경고), e2e/, tests/, Tailwind/Next/Playwright 설정, lib/supabase/proxy.ts(개발 중 lab 경로만 로그인 예외).
- 확인된 결과(Chrome): 화면과 PDF의 위치 차이 사진·글 0mm, 손글씨 0.1mm(0.1mm 단위 측정). 390/768/1440px에서 같은 조작의 좌표 차이 0.3mm 이하, 저장 파일은 화면 크기를 바꿔도 동일. EXIF 회전 적용, EXIF/GPS 제거, 저장 충돌 차단, 프로덕션에서 lab 화면·API 404.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 58개, `npm run test:e2e` 6개 통과. e2e는 같은 폴더에서 `next dev`가 실행 중이면 시작되지 않는다.
- 실기기/실물 검사: 없음. 펜 필압은 모의 이벤트로만 확인. 사용자 제공 사진 3장(380~471px 캡처본)으로 저해상도 경고와 출력을 확인했고, 사진은 Git에서 제외.
- 미해결: HEIC는 안내 후 거절, 이모지 미지원, undo/redo와 자동 저장 없음(단계 5), 업로드 후 안 쓰는 임시 사진은 자동 삭제되지 않음.
- 관련 결정 문서: DECISIONS.md ADR-007.

### 2026-12-27 | 단계 2 와이어프레임 1차
- 목표: 핵심 네 화면의 배치·순서와 빈/실패/권한 상태 확정용 회색조 화면.
- 실제 변경 파일: app/lab/wireframes/, features/wireframes/, lib/print/booklet.ts, e2e/wireframes.spec.ts, 관련 문서.
- 확인된 결과(Chrome): 네 화면의 16개 상태가 390/768/1440px에서 가로 넘침과 콘솔 오류 없음. 책 포함 동의는 함께 보기일 때만, 인쇄 동의는 디지털 동의 후에만 선택 가능.
- 한계: 모두 예시 데이터이며 저장·업로드·로그인은 동작하지 않음. 에디터의 속성 조절과 실행 취소는 모양만 있음. 1-5의 편집 기능은 아직 합치지 않음. 1-5 편집 화면의 안내선은 아직 사방 8mm.
- 관련 결정 문서: DECISIONS.md ADR-008.

### 2026-12-27 | 펼친 책자 에디터
- 목표: A4를 가로로 눕혀 접은 책자처럼 보고 넘기며 사진 위치 조절, 글, 손글씨를 하는 편집 화면. 1쪽짜리 PoC 편집기를 대체.
- 실제 변경 파일: lib/print/book.ts, render-pdf.ts, warnings.ts, lib/lab/store.ts, app/lab/book-editor/, app/api/lab/book/, app/api/lab/pdf/, features/editor/, app/globals.css, features/wireframes/album.tsx(날짜별 묶음 대신 이어지는 격자), e2e/book-editor.spec.ts, tests/. 삭제: app/lab/page-editor, app/api/lab/page, features/editor/page-editor.tsx, e2e/page-editor.spec.ts.
- 동작: 표지~뒤표지 넘기기, 4쪽 추가, 두 쪽에 걸친 배치, 한쪽/두 쪽 가득 채우기, 펜·지우개(획 단위), 실행 취소·다시 실행, 저장·복원, 전체 쪽 PDF. PC·태블릿은 두 쪽, 모바일은 한 쪽씩.
- 확인된 결과(Chrome): 접는 선을 넘는 사진·손글씨가 PDF 2쪽과 3쪽에 이어짐. 화면과 PDF 위치 차이는 사진 0mm, 글 0.2mm, 손글씨 0.14mm 이하(기준 0.3mm). 390/768/1440px에서 같은 조작의 좌표 차이 0.3mm 이하.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 77개, `npm run test:e2e` 15개 통과. 프로덕션 빌드에서 로그인하지 않은 lab 요청은 로그인 화면으로 이동(307), 인증을 뺀 빌드로 확인한 lab 화면·API 자체는 404. 로그인한 상태의 프로덕션 접근은 실행해 보지 않음.
- 실기기/실물 검사: 없음. 펜 필압과 손바닥 무시는 모의 이벤트로만 확인.
- 미해결: 자동 저장·쪽 삭제·쪽 순서 변경·템플릿 없음, HEIC와 이모지 미지원, 로컬 파일 저장(인증 없음).
- 관련 결정 문서: DECISIONS.md ADR-009.

### 2026-12-27 | 책자 에디터: 가로 A4 한 장을 한 페이지로
- 목표: 사용자 의견 반영. 모든 면을 가로 A4 한 장으로 보여주고, 한 장을 한 페이지처럼 쓸 수 있게 한다.
- 실제 변경 파일: lib/print/book.ts(schemaVersion 2, 겉장 합치기, 이전 저장본 변환), lib/lab/store.ts, features/editor/, tests/print/book.test.ts, e2e/book-editor.spec.ts, DECISIONS.md ADR-009.
- 동작: 면마다 한 장/두 쪽 선택, 표지를 감싸는 사진·손글씨, 휴대폰에서 펼친 책 전체 보기와 한쪽 확대, 새 사진·글이 같은 자리에 겹치지 않게 조금 옮겨 넣기.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 79개, `npm run test:e2e` 17개 통과. 이전 구조로 저장된 로컬 책이 그대로 열림을 확인.
- 실기기/실물 검사: 없음. 한 장을 가로지르는 글이 접는 선에서 잘 읽히는지는 인쇄 샘플로 확인 필요.
- 관련 결정 문서: DECISIONS.md ADR-009.

### 2026-12-27 | 책자 에디터: 접는 선과 완성 미리보기
- 목표: 사용자 의견 반영. 의미 없는 한 장/두 쪽 선택을 없애고, 접는 선과 책으로 나왔을 때의 모습을 보여준다.
- 실제 변경 파일: features/editor/book-preview.tsx(신규), features/editor/, lib/print/book.ts(종이 배치, 접는 선에 걸린 글 검사), lib/print/warnings.ts, tests/print/book.test.ts, e2e/book-editor.spec.ts, DECISIONS.md ADR-009.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 82개, `npm run test:e2e` 18개 통과.
- 실기기/실물 검사: 없음. 다른 종이가 맞닿는 면에서 실제로 얼마나 어긋나는지는 인쇄 샘플로 확인 필요.
- 관련 결정 문서: DECISIONS.md ADR-009.

### 2026-12-27 | 단계 3의 첫 조각: 랜딩, 계정, 앨범, 내 책장
- 목표: 예시가 아닌 실제 서비스 화면으로 가입 → 앨범 만들기 → 내 책장까지 연결.
- 실제 변경 파일: app/(page, layout, login, signup, auth, library, albums), features/{auth,albums,landing}/, components/{book-cover,app-shell}.tsx, components/ui/text-field.tsx, lib/{albums.ts,auth,supabase}, supabase/migrations/20261227090000_profiles_albums.sql, tests/{db,auth}, e2e/{accounts.spec.ts,fake-supabase.ts}, 설정 파일.
- 확인된 결과: 로컬 Postgres에서 방장·승인·대기·철회·외부인·비로그인별 조회/수정 권한 확인. 브라우저(Chrome)에서 가입 메일 링크, 로그인, 비밀번호 재설정, 앨범 생성, 타인 접근 차단, DB 장애 시 입력 유지, 360/390/768/1440px 가로 넘침 없음 확인. 로그인 뒤 외부 주소로 보내는 링크 차단.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 102개, `npm run test:e2e` 24개 통과.
- 검증하지 못한 것: 실제 Supabase(migration 미적용, 실제 메일 발송·PostgREST·Auth 동작 미확인), 실기기.
- 미해결: 초대·사진 추가 없음(앨범 화면에 준비 중으로 표시), 앨범 이름 수정·삭제 화면 없음, 랜딩은 예시 그림(실제 인쇄 샘플 사진으로 교체 필요), 공유 미리보기 이미지는 아직 스타터 그림.
- 관련 결정 문서: DECISIONS.md ADR-010.

### 2026-12-27 | 단계 4 일부: 혼자 쓰는 사진 기록
- 목표: 사용자 요청("사진 추가부터, 혼자서 잘되면 그 이후에 멀티로"). 사진 여러 장·짧은 글·날짜를 남기고, 앨범에서 보고, 크게 보고, 고치고, 지운다.
- 실제 변경 파일: supabase/migrations/20261227120000_memories_photos.sql, app/albums/[albumId]/, app/api/albums/, app/api/photos/, features/memories/, features/albums/(앨범 id 생성 시점), components/album-hidden.tsx, lib/memories.ts, lib/new-id.ts, lib/storage/process-photo.ts, lib/supabase/, tests/, e2e/.
- 동작: 한 번에 10장까지 선택·순서 변경·빼기, 실패한 사진만 다시 올리기, 최신순/오래된순, 30개씩 더 보기, 글·날짜 수정(다른 창에서 먼저 고쳤으면 덮어쓰지 않음), 삭제 시 사진 파일도 삭제. 새 기록은 나만 보기.
- 함께 고친 문제: 새로고침 없이 앨범을 두 번 만들면 두 번째가 첫 앨범 id를 재사용하던 오류.
- 확인된 결과(Chrome, 로컬 Postgres에서 실제 migration·RLS, 인증·REST·Storage는 모의 서버): 다른 사람·로그아웃 상태에서 기록과 사진 주소 접근 불가, 390/768/1440px에서 가로 넘침 없음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 113개, `npm run test:e2e` 32개 통과.
- 실기기/실물 검사: 없음. 실제 Supabase(Storage 정책, 업로드 속도, 배포 환경의 요청 크기 제한)와 휴대폰 원본 사진은 미검증.
- 미해결: 저장한 기록의 사진 추가·교체, 앨범 이름 변경·삭제, 마감일 이후 작성 차단, 올린 뒤 저장하지 않은 사진 정리, HEIC(브라우저가 열 수 있을 때만 가능), 수정 이력 보관, 공개·책 포함 동의(초대와 함께).
- 관련 결정 문서: DECISIONS.md ADR-011.

### 2026-12-27 | 앨범으로 책 만들기, 친구 초대와 함께 보기
- 목표: 사용자 요청. 앨범에서 책이 보이지 않던 문제를 해결하고, 친구 추가·삭제 화면을 만든다.
- 실제 변경 파일: supabase/migrations/20261227150000_books_friends.sql, app/albums/[albumId]/(books/new, friends), app/books/, app/api/books/, app/invite/, features/books/, features/friends/, features/editor/(저장 주소·앨범 사진·자동 저장), features/memories/(공개 범위·책 동의), lib/books.ts, lib/friends.ts, lib/print/draft-book.ts, app/library/page.tsx, tests/, e2e/.
- 동작(책): 앨범에서 담을 기록을 고르면 표지와 본문 초안을 날짜순으로 배치. 편집은 기존 책자 에디터를 쓰며 앨범 사진을 골라 넣고 1.2초 뒤 자동 저장. 디지털/인쇄 후보 PDF, 책 지우기. 앨범과 내 책장에 표지가 보임. 책은 방장만 만들고 본인만 본다.
- 동작(친구): 7일짜리 초대 링크 만들기·복사·공유·끄기, 참여 요청 승인·거절, 내보내기, 나가기. 기록마다 나만 보기/함께 보기, 친구에게는 책 담기(디지털·인쇄) 동의를 따로 묻는다. 동의가 없거나 거두어진 사진·글은 책을 열 때 빠지고 PDF에서도 거절한다.
- 확인된 결과(Chrome, 로컬 Postgres에서 실제 migration·RLS, 인증·REST·Storage는 모의 서버): 두 계정으로 초대→가입→요청→승인→함께 보기→책 담기→동의 철회→내보내기 흐름 통과. 다른 계정의 책 열기·저장·PDF 거절. 360/768/1440px에서 가로 넘침 없음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 125개, `npm run test:e2e` 36개 통과.
- 실기기/실물 검사: 없음. 세 번째 migration과 이 기능은 실제 Supabase에서 아직 확인하지 않음. 카카오톡 인앱 브라우저에서 초대 링크 열기도 미확인.
- 미해결: 책 확정본과 친구에게 완성본 보여주기, 책 제목 바꾸기, 쪽 삭제·순서 변경, 가입 없는 게스트 참여, 새 요청 알림(앨범을 열어야 보임), 동의 변경 이력, 초대·업로드 요청 횟수 제한, 저장한 기록의 사진 교체, 앨범 이름 변경·삭제.
- 관련 결정 문서: DECISIONS.md ADR-012.

### 2026-12-27 | 책 편집: 종이 위에서 글 고치기, 자동 배치 제거
- 목표: 사용자 의견 반영. 넣은 글을 바로 고칠 수 있게 하고, 사진·글·날짜를 모두 따로 고치고 지울 수 있게 하며, 사진이 자동으로 들어가지 않게 한다.
- 실제 변경 파일: features/editor/(on-paper.tsx 신규, album-photos.tsx → album-picker.tsx, book-editor, book-canvas, element-ops, element-panel), lib/print/(draft-book.ts → new-book.ts, book.ts), lib/books.ts, features/books/, app/albums/[albumId]/, app/books/[bookId]/edit/, tests/print/, e2e/, DECISIONS.md, MVP_ROADMAP.md, PRODUCT.md.
- 동작: 새 책은 표지 제목만 있는 빈 8쪽. '사진'에서 앨범 사진·글·날짜를 하나씩 골라 넣는다. 글은 선택한 뒤 한 번 더 누르면 PC에서는 종이 위에서, 휴대폰·태블릿에서는 위쪽 입력칸에서 고친다. 선택한 것 옆에 글자 크기·굵게·사진 바꾸기·지우기 도구가 뜬다. Delete 키로 지우기, 빈 4쪽 빼기. 새 글은 이미 있는 사진·글 아래에 놓인다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 125개, e2e 38개 통과(세 묶음으로 나눠 실행). 새 migration 없음.
- 실기기/실물 검사: 없음. 휴대폰 화면은 Chrome의 모의 환경에서만 확인했고, 실제 키보드가 올라왔을 때의 모습은 미확인.
- 미해결: 이전에 만든 책은 자동 배치된 내용이 그대로 남는다(하나씩 고치거나 지울 수 있음). 쪽 삭제는 빈 4쪽만, 쪽 순서 변경과 책 제목 바꾸기 없음.
- 관련 결정 문서: DECISIONS.md ADR-012.

### 2026-12-27 | 책 정리, 인쇄 주문과 관리자, 가입 없는 참여
- 목표: 사용자 요청. 책 삭제를 책장에서도 하고, 주문을 받고 관리자가 보는 화면을 만들며, 친구는 가입 없이 참여하게 한다. 원할 때만 쓰는 쪽 배치도 넣는다.
- 실제 변경 파일: supabase/migrations/20261227180000_print_orders.sql, app/books/[bookId]/order/, app/orders/, app/admin/, app/api/orders/, app/account/, app/invite/, app/library/, features/orders/, features/books/(book-tools.tsx), features/editor/(layout-picker, photo-grid, book-editor), features/friends/guest-join.tsx, features/auth/, lib/orders.ts, lib/print/(album-pdf, page-layouts, book), tests/, e2e/, docs/ADMIN.md.
- 동작(책): 책장과 앨범의 ⋯에서 제목 바꾸기·주문·지우기. 면 순서 바꾸기와 면 빼기. '배치'에서 사진 한 장·네 컷·편지를 골라 놓기.
- 동작(주문): 신청하면 그 순간의 인쇄용 PDF를 보관. '내 주문'에서 상태·금액·안내 확인, 확인 전 취소. 관리자는 상태별 목록, 배송 정보, PDF, 상태·금액·송장·안내 저장. 결제는 없음.
- 동작(참여): 초대 링크에서 이름만 적고 요청. 나중에 이메일로 계정을 만들면 기록이 그대로 이어짐.
- 확인된 결과(Chrome, 로컬 Postgres에서 실제 migration·RLS, 인증·REST·Storage는 모의 서버): 다른 사람은 주문과 파일에 접근 불가, 관리자도 앨범·책은 못 봄, 책을 지운 뒤에도 주문 PDF 유지, 취소된 주문을 관리자가 모르고 덮어쓰지 못함.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 136개, e2e 43개 통과(묶음으로 나눠 실행. 빌드와 동시에 돌린 첫 실행에서는 2개가 시간 초과로 실패했고, 그 묶음만 부하를 줄여 다시 돌려 통과).
- 실기기/실물 검사: 없음. 네 번째 migration, 익명 로그인, 이메일 연결은 실제 Supabase에서 확인하지 않음.
- 미해결: 새 주문 알림, 배송 정보 보관 기간·삭제, 개인정보 처리방침, 인쇄소 규격에 맞춘 PDF, 신청하다 만 PDF 파일 정리, 책 확정본과 친구에게 보여주기.
- 관련 결정 문서: DECISIONS.md ADR-013, ADMIN.md.

### 2026-12-27 | 책 완성, 친구에게 보여주기, 선물 링크
- 목표: 사용자 승인. 만든 책을 완성본으로 고정하고, 앨범 친구의 책장과 선물 링크로 보여준다. 이후 계획도 정리한다.
- 실제 변경 파일: supabase/migrations/20261227210000_finished_books.sql, app/books/[bookId]/finish/, app/finished/, app/gift/, app/api/finished/, app/api/photos/, app/library/, app/albums/[albumId]/, app/invite/, features/finished/, features/editor/(book-reader, use-media, book-preview, book-editor), features/friends/, features/memories/(안내 문구), components/share-link.tsx, lib/, tests/, e2e/finished.spec.ts, docs/.
- 동작: 편집 화면·미리보기·⋯ 메뉴에서 '책 완성하기' → 마지막 확인 → 책장에 '완성한 책'으로 보관. 펼쳐 보기와 한 쪽씩 보기(휴대폰 기본, 밀어서 넘김). 앨범 친구들에게 보여주기/나만 보기, 한마디를 적은 선물 링크, 연 사람 수, 선물 거두기, PDF 받기. 선물은 가입 없이 열 수 있고 앨범은 보이지 않는다.
- 함께 고친 문제: 동의가 거두어진 부분이 책을 열 때 화면에서만 빠지고 저장되지 않아, 안내대로 책을 다시 열어도 인쇄 주문이 계속 막힐 수 있던 오류.
- 확인된 결과(Chrome, 로컬 Postgres에서 실제 migration·RLS, 인증·REST·Storage는 모의 서버): 외부인·승인 대기자·내보낸 친구는 완성본과 사진에 접근 불가, 선물 받은 사람은 그 책의 화면용 사진만 열람, 거둔 뒤에는 책과 사진 모두 차단, 동의 철회 즉시 반영. 360/768/1440px에서 가로 넘침 없음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 143개 통과(테스트 DB를 복제해 쓰도록 바꿈). e2e 46개는 묶음으로 나눠 모두 통과. 단, 컴퓨터 부하가 큰 상태에서 동시에 돌릴 때 친구 1개와 주문 1개가 시간 초과로 실패했고, 다시 돌려 통과.
- 실기기/실물 검사: 없음. 네 번째·다섯 번째 migration과 익명 로그인은 실제 Supabase에서 확인하지 않음. 카카오톡 안에서 선물 링크 열기도 미확인.
- 미해결: 완성본으로 바로 주문하기, 받은 사람의 PDF 받기, 받은 책을 책장에서 빼기.
- 관련 결정 문서: DECISIONS.md ADR-014, MVP_ROADMAP.md "지금부터의 순서".

### 2026-12-27 | 완성하기를 없애고 공유로 합치기, 사진이 먼저 보이는 책장과 앨범
- 목표: 사용자 의견 반영("친구 초대하기도 없네", "완성하기가 굳이 필요한가", "구색을 갖추지 못한 티가 난다"). 바로 앞 기록의 '책 완성하기'를 대체한다.
- 실제 변경 파일: supabase/migrations/20261227210000_shared_books.sql(적용 전인 finished_books를 대체), app/books/[bookId]/share/, app/read/, app/library/, app/albums/[albumId]/, features/sharing/, features/albums/album-card.tsx, features/books/, features/editor/book-editor.tsx, components/(avatars, app-shell), lib/, tests/, e2e/, docs/.
- 동작(공유): 편집 화면 오른쪽 위 '공유' 하나에서 선물 링크, 앨범 친구에게 보여주기, 종이책 주문. 고친 뒤에는 '바뀐 내용 보내기'. 저장은 자동이므로 저장 단추는 실패했을 때만 보인다.
- 동작(화면): 책장은 앨범을 최근 사진 묶음으로 보여준다. 앨범은 첫 화면부터 사진이 보이고 '사진 추가·친구 초대·책 만들기'가 나란히 있으며 책은 탭으로 나눴다. 혼자인 앨범에는 친구에게 링크 보내기 안내. 새 책의 표지 사진을 고를 수 있다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 143개, e2e 47개 통과(두 묶음씩 실행). 손님 참여 테스트가 특정 순서에서 실패해 원인을 찾아 고침: 테스트용 모의 서버가 장애 흉내를 끈 뒤에도 이메일 없는 손님을 막던 문제로, 앱 코드의 문제는 아님.
- 실기기/실물 검사: 없음. 사용자의 사진 3장으로 390/1440px 화면을 눈으로 확인(Chrome).
- 미해결: 다섯 번째 migration과 익명 로그인은 실제 Supabase에서 미확인. 앨범 이름 바꾸기·삭제 화면 없음.
- 관련 결정 문서: DECISIONS.md ADR-014, ADR-015.

### 2026-12-27 | 앨범에 들어오면 서로의 사진과 책 보기, 함께 편집 설계
- 목표: 사용자 요청. 실제로 두 사람이 한 앨범에 들어왔지만 새로 온 사람에게 사진과 책이 보이지 않았다. 원인: 혼자일 때 쓴 기록은 '나만 보기'로 저장됐고, 책은 만든 사람이 따로 보여줘야 했다.
- 실제 변경 파일: supabase/migrations/20261227230000_album_books.sql, app/books/[bookId]/(page.tsx 신규, share/), app/albums/[albumId]/, app/library/, app/read/, features/(sharing, memories, books)/, lib/supabase/database.types.ts, tests/db/shared-books.test.ts, e2e/, docs/(COEDIT_DESIGN.md 신규, DECISIONS, DATABASE, ADMIN, MVP_ROADMAP).
- 동작: 새 기록은 '함께 보기'가 기본. 앨범 친구는 책장과 '책' 탭에서 모든 책을 지금 모습대로 본다(고치기는 만든 사람만). '나만 보기'로 남은 내 기록은 앨범 화면에서 개수를 알리고 한 번에 바꾼다. 초대·승인·내보내기는 방장만(기존 규칙), 단추 이름과 방장 표시를 더함.
- 함께 고친 문제: 띄어쓰기 없는 긴 앨범 이름이 휴대폰 폭의 책장을 가로로 밀어내던 오류. 테스트가 내용이 뜨기 전에 폭을 재서 놓치고 있었으므로 기다렸다 재도록 바꿈.
- 확인된 결과(Chrome, 로컬 Postgres에서 실제 migration·RLS, 인증·REST·Storage는 모의 서버): 승인된 친구는 책을 바로 봄, 승인 대기자·외부인·내보낸 친구는 못 봄, '나만 보기' 사진은 친구가 보는 책에서도 빠짐, 친구는 책을 고치거나 지울 수 없음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 144개, e2e 47개 통과(묶음으로 나눠 실행. 처음 실행에서 위의 가로 넘침 1개가 실패했고 고친 뒤 통과).
- 실기기/실물 검사: 없음. 여섯 번째 migration은 실제 Supabase에 적용 전.
- 미해결: 친구 화면은 새로고침해야 바뀜(함께 편집 1단계). 함께 편집은 설계만 있고 구현 없음.
- 관련 결정 문서: DECISIONS.md ADR-016, COEDIT_DESIGN.md.

### 2026-12-27 | 함께 편집 Phase 0·1: 멤버의 책 만들기, 새로고침 없이 함께 보기
- 목표: 사용자가 고쳐 확정한 COEDIT_DESIGN.md v2.0의 Phase 0에서 빠진 권한과 Phase 1.
- 실제 변경 파일: supabase/migrations/20261227233000_live_books.sql, features/editor/(live-book.tsx 신규, book-preview, book-reader, album-picker), app/books/[bookId]/, app/albums/[albumId]/, features/(books, friends, memories)/, lib/books.ts, lib/supabase/database.types.ts, tests/db/, e2e/(live.spec.ts 신규, fake-supabase.ts), docs/.
- 동작: 앨범 멤버 누구나 책을 만든다. 만든 사람이 고치면 보고 있던 친구 화면이 읽던 자리 그대로 바뀐다. 강퇴되면 열어 둔 책도 닫히고, 자신이 만든 책도 열 수 없다. 책 담기 동의는 방장에게도 묻고 친구 화면에서 한 번에 허락할 수 있다. '나만 보기' 기록은 새로 책에 넣을 수 없다.
- 확인된 결과(Chrome, 로컬 Postgres에서 실제 migration·RLS, 인증·REST·Storage·Realtime은 모의 서버): 저장 전 1.2초 대기를 포함해 약 1.9초 만에 친구 화면에 반영(한 번 측정, 같은 컴퓨터). 신호가 빠지거나 연결이 끊겨도 따라잡음. 승인 대기자·외부인·강퇴된 사람은 채널을 들을 수 없음. 신호 함수가 고장 나도 저장은 됨.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 145개, e2e 49개 통과(묶음으로 나눠 실행).
- 실기기/실물 검사: 없음. 실제 Supabase Realtime의 연결·지연 시간·한도는 확인하지 않음.
- 미해결: 동시에 고치기(Phase 2), 앨범 사진 목록의 실시간 반영, 만든 사람이 떠난 책의 정리.
- 관련 결정 문서: DECISIONS.md ADR-017, COEDIT_DESIGN.md 27장.

### 2026-12-27 | 함께 편집 Phase 2: 한 책을 동시에 고치기
- 목표: COEDIT_DESIGN.md Phase 2. 승인된 멤버 누구나 같은 책을 동시에 고치고 서로의 작업을 덮어쓰지 않는다.
- 실제 변경 파일: supabase/migrations/20261227235000_shared_editing.sql, supabase/rollback/(신규), lib/print/(book-ops.ts 신규, book, new-book, page-schema), features/editor/(use-shared-book, use-book-signal, book-state 신규, book-editor, live-book, use-book-history), app/api/books/[bookId]/, app/books/[bookId]/, app/read/, features/orders/, lib/, tests/, e2e/, docs/.
- 동작: 친구의 책을 읽는 화면에서 '함께 꾸미기'를 누르면 편집한다. 바뀐 부분만 0.6초마다 저장해 합치고, 친구의 변경은 새로고침 없이 나타난다. 실행 취소는 내 변경만 되돌린다. 앨범을 떠난 사람의 책은 방장이 이어받는다.
- 확인된 결과(Chrome, 로컬 Postgres에서 실제 migration·RLS, 인증·REST·Storage·Realtime은 모의 서버): 같은 글을 한 사람은 옮기고 한 사람은 고쳐도 둘 다 남음, 지워진 것이 되살아나지 않음, 응답을 못 받은 저장을 다시 보내도 한 번만 적용, 끊긴 동안의 작업이 다시 연결된 뒤 합쳐짐, 강퇴되면 열린 편집 화면이 멈춤. 저장 전 0.6초 대기를 포함해 0.9~1.9초 만에 상대 화면에 나타남(같은 컴퓨터).
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 164개, e2e 51개 통과. 공유 테스트 하나가 가끔 실패했는데 책이 열리기 전에 넘어가는 테스트의 문제여서 고친 뒤 8번 연속 통과. 그 반복 실행 중 한 번 앨범 화면이 오래 열리지 않았으나 다시 나타나지 않아 원인은 모름.
- 실기기/실물 검사: 없음. 여덟 번째 migration은 실제 Supabase에 적용 전.
- 미해결: 같은 글상자를 함께 쓰면 나중 것이 남음(Phase 3 잠금), 새로고침하면 보내지 못한 변경이 사라짐(Phase 5).
- 관련 결정 문서: DECISIONS.md ADR-018, COEDIT_DESIGN.md 27장.

### 2026-12-27 | 함께 편집 Phase 3과 커서: 서로를 보면서 고치기
- 목표: 사용자가 COEDIT_DESIGN.md 끝에 추가한 8~11장 가운데 접속자, 커서, 선택 표시, 글상자 잠금, 상태 문구.
- 실제 변경 파일: supabase/migrations/20261228000000_presence.sql, supabase/rollback/, features/editor/(use-room, use-text-hold, peers 신규, book-editor, element-panel, spread-thumbnails, use-shared-book, use-book-signal), app/api/books/[bookId]/, lib/supabase/database.types.ts, tests/, e2e/(presence.spec.ts 신규, fake-supabase.ts), docs/.
- 확인된 결과(Chrome, 로컬 Postgres에서 실제 migration·RLS, 인증·REST·Storage·Realtime은 모의 서버): 화면 크기와 확대가 달라도 커서가 종이의 같은 자리에 보임, 한 사람이 쓰는 글을 다른 사람이 고치거나 지울 수 없고 다른 요소는 고칠 수 있음, 창을 닫으면 표시는 바로 사라지고 잠금은 20초 안에 풀림, 내보낸 사람은 새 방에 들어갈 수 없고 열린 편집 화면이 멈춤, 표시가 화면에 있을 때와 없을 때 PDF 크기가 같음. 1초 동안 커서를 40번 움직여도 메시지는 9개.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 168개 통과. e2e 53개 모두 통과했으나 한 번에 이어서는 아님: 전체 실행 도중 Next 개발 서버(Turbopack)가 스스로 종료되어 주문·공유 5개가 실패했고, 그 두 파일을 다시 실행해 통과. 설정 칸 잠금을 더한 뒤에는 편집 관련 파일과 주문·공유를 다시 실행해 통과.
- 실기기/실물 검사: 없음. 세 사람이 있는 화면을 390/1440px에서 눈으로 확인(Chrome).
- 미해결: 실제 Realtime의 지연·한도, 5명·10명 동시 접속, 휴대폰·카카오톡 확인. 드래그 중 미리보기와 새로고침 뒤 미저장 변경 복구 없음. 개인정보처리방침 등 정책 문서 없음.
- 관련 결정 문서: DECISIONS.md ADR-019, COEDIT_DESIGN.md 27장.

### 2026-12-27 | 편집기 개편 1단계: PDF 권한과 책 관리 자리 옮기기
- 목표: PHOTOBOOK_EDITOR_REDESIGN.md 1단계.
- 실제 변경 파일: supabase/migrations/20261228030000_admin_only_pdf.sql(신규)과 rollback, features/orders/actions.ts, app/api/orders/, app/admin/orders/, features/books/book-tools.tsx, features/editor/book-editor.tsx, lib/, tests/db/orders.test.ts, e2e/, docs/. 삭제: app/api/books/[bookId]/pdf.
- 확인된 결과(Chrome, 로컬 Postgres에서 실제 migration·RLS, 나머지는 모의 서버): 책을 만든 사람과 주문한 사람이 화면·API·Storage 어느 쪽으로도 PDF를 받지 못함. 관리자는 기록이 남은 뒤에만 파일을 읽음. 취소된 주문은 관리자도 받지 못함. SQL을 되돌렸다가 다시 적용해도 오류 없음.
- 실행한 명령과 결과: lint, typecheck 통과. `npm test` 169개 통과. e2e는 책·친구·주문·공유·실시간·접속자·편집·계정 파일을 나눠 실행해 모두 통과.
- 실기기/실물 검사: 없음. 열 번째 migration은 실제 Supabase에 적용 전.
- 미해결: 실패한 주문이 남긴 파일은 관리자가 직접 지워야 함(ADMIN.md). 사용자가 책을 파일로 보관할 방법이 없음.
- 관련 결정 문서: DECISIONS.md ADR-020.

### 2026-12-27 | 편집기 개편 2단계: 화면 배치
- 목표: PHOTOBOOK_EDITOR_REDESIGN.md 2단계.
- 실제 변경 파일: features/editor/(editor-tools·print-check 신규, spread-strip은 spread-thumbnails 대체, book-editor, book-canvas), lib/print/book.ts(면 복제, 원하는 자리로 옮기기), tests/print/page-layouts.test.ts, e2e/, docs/.
- 동작: 왼쪽 도구, 아래쪽 펼침면 목록(끌어서 순서 바꾸기, 복제, 빼기, 4쪽 추가), 고른 것에 맞는 오른쪽 속성, 300%까지 확대, 접히는 속성 패널, 휴대폰 시트. Esc로 선택을 푼다.
- 실행한 명령과 결과: lint, typecheck 통과. `npm test` 170개 통과. e2e는 나눠 실행해 모두 통과했으나, 네 묶음을 동시에 돌렸을 때 두 테스트가 첫 저장을 5초 안에 마치지 못해 실패했고 두 묶음으로 다시 실행해 통과. 원인은 개발 서버의 첫 컴파일로 추정하며 확정하지 않음.
- 실기기/실물 검사: 없음.

### 2026-12-28 | 편집기 개편 3단계: 자유 편집
- 목표: PHOTOBOOK_EDITOR_REDESIGN.md 3단계.
- 실제 변경 파일: features/editor/(arrange·moving 신규, book-canvas, book-editor, element-panel, element-view, on-paper, use-room), lib/print/(page-schema, book-ops, frame, text-layout, render-pdf), tests/editor/(arrange·moving 신규), e2e/(lab·free-editing·moving 신규, book-editor, presence), docs/. 새 SQL 없음.
- 동작: 회전, 변으로 크기 바꾸기, 자르기, 여러 개 고르기와 묶기, 정렬, 자석선, 겹치는 순서, 복제, 잠금, 투명도, 테두리, 둥근 모서리, 자간. 끄는 동안의 모습이 친구 화면에 보이고 저장되지는 않는다.
- 확인된 결과(Chrome, 로컬 Postgres와 모의 서버): 끄는 중에는 DB의 책이 그대로이고 친구 화면만 움직임, 손을 뗀 뒤 되돌아가는 일이 없음, 새 속성이 저장되고 친구와 새로고침한 화면에도 남음, 화면과 PDF의 위치 차이 0.22mm 이하. 커서를 1초에 40번 움직였을 때 메시지 9~10개로 전과 같음.
- 고친 결함: 글이나 손잡이를 누른 직후 다시 누르면 두 번 누른 것으로 잘못 세어 글쓰기가 열리던 문제. 고친 뒤 해당 테스트 10번 연속 통과.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 186개 통과. e2e는 13개 파일을 나눠 실행해 모두 통과. 접속자 테스트 하나는 화면이 준비되기 전에 키를 눌러 한 번 실패해, 선택된 것을 확인하고 누르도록 테스트를 고침.
- 실기기/실물 검사: 없음. 실제 Supabase Realtime에서도 확인하지 않음.
- 미해결: 여러 개를 함께 돌리기, 실제 휴대폰·태블릿에서 손가락으로 자르기와 여러 개 고르기, 투명도의 실물 인쇄.
- 다음: 4단계 소재(도형, 테이프, 스티커, 날짜 스탬프, 배경). `shape` 요소를 받는 새 SQL이 필요하다.
- 관련 결정 문서: DECISIONS.md ADR-021.

### 2026-12-28 | 자동 저장 실패 복구
- 증상: 실제 Supabase에서 "저장하지 못했어요". 로그는 `change_book` PGRST202.
- 원인: 아홉 번째 migration이 적용되지 않은 채 새 코드를 썼다. 이후 여덟 번째의 rollback이 실행되어 `book_state`와 `change_book`이 모두 없어졌다(읽기 확인으로 파악).
- 실제 변경 파일: supabase/repair/restore_editing.sql(신규), supabase/rollback/(실수로 실행하면 멈추게 함), tests/db/(restore-editing 신규, local-db, edit-together), docs/ADMIN.md.
- 확인된 결과(로컬 Postgres): 되돌린 DB에 복구 SQL을 실행하면 책 내용이 그대로 남고 저장이 다시 되며, 함수·권한·정책이 처음부터 적용한 DB와 같다. 다시 실행하면 아무것도 바꾸지 않고 멈춘다.
- 실행한 명령과 결과: lint, typecheck 통과. `npm test` 190개 통과. 앱 코드는 바뀌지 않아 e2e는 실행하지 않음.
- 이후: 사용자가 복구 SQL을 실행했고 저장이 다시 된다고 확인함. 함수 네 개가 실제 DB에 있는 것을 읽기로 확인.

### 2026-12-28 | 편집기 개편 4단계: 소재, 그리고 영역 잡고 옮기기
- 목표: PHOTOBOOK_EDITOR_REDESIGN.md 4단계와, 사용자가 요청한 "드래그로 영역 지정한 것과 그린 것도 이동".
- 실제 변경 파일: supabase/migrations/20261228060000_materials.sql(신규)과 rollback, lib/print/(materials·paper 신규, page-schema, book-ops, render-pdf), features/editor/(background·material-picker·paper-settings·palette 신규, book-canvas, book-editor, arrange, element-panel, element-view, editor-tools, element-ops, use-shared-book), app/books/[bookId]/edit/, tests/, e2e/materials.spec.ts(신규), docs/.
- 동작: 고른 영역 안의 빈 곳을 잡아도 손글씨까지 함께 움직인다. 가는 선은 근처를 눌러도 잡힌다. 여러 개를 함께 돌릴 수 있다. 스티커, 테이프, 도형, 선, 날짜 도장, 배경, 폴라로이드 틀, 색상표, 사인펜·붓펜·형광펜.
- 확인된 결과(Chrome, 로컬 Postgres와 모의 서버): 도안 31종과 폴라로이드 사진의 화면·PDF 위치 차이 최대 0.28mm, 친구 화면에 바로 보임, 새 SQL이 없는 DB에서도 '꾸미기'만 빠지고 저장은 됨.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 236개 통과. e2e 14개 파일을 나눠 실행해 모두 통과.
- 실기기/실물 검사: 없음. 실제 Supabase에는 새 SQL 적용 전.
- 미해결: 배경의 가는 무늬와 투명 테이프의 실물 인쇄, 휴대폰·태블릿 확인.
- 다음: 5단계 펜과 실기기.
- 관련 결정 문서: DECISIONS.md ADR-022.

### 2026-12-28 | 책 글꼴 추가
- 목표: 상업적으로 쓸 수 있는 글꼴을 책에서 고르기(사용자 요청).
- 실제 변경 파일: assets/fonts/google-fonts-d50d12f/(신규), lib/print/(fonts 신규, text-layout, page-schema, render-pdf, font-metrics), features/editor/(font-picker·font-names 신규, fonts, element-panel, element-view, on-paper), features/books/book-shelf.tsx, scripts/generate-font-metrics.mjs, tests/print/, e2e/fonts.spec.ts(신규), docs/. 새 SQL 없음.
- 동작: 글을 고르면 설정에서 10종 중 고른다. 굵은 글꼴이 있는 것만 굵게가 된다. 표지 글꼴은 책장에서도 같다.
- 확인된 결과(Chrome): 글꼴 파일 14개의 화면·PDF 위치 차이 최대 0.22mm, 쓰는 중과 쓴 뒤의 줄 수가 같음, 쓴 글꼴만 받음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 278개 통과. e2e 15개 파일을 나눠 실행해 모두 통과.
- 실기기/실물 검사: 없음. 고운바탕·나눔명조의 가는 획은 작은 크기로 시험 인쇄해 봐야 한다.
- 다음: 5단계 펜과 실기기.
- 관련 결정 문서: DECISIONS.md ADR-023.

### 2026-12-28 | UI 다듬기 1단계: 감사, 랜딩, 인쇄 확인
- 목표: 사용자의 UI/UX REFINEMENT 지침. 감사와 계획은 UI_REFINEMENT.md.
- 실제 변경 파일: app/(page, layout), features/landing/(sample-book 신규, scenes 삭제), components/display-font.ts(신규), assets/landing/(신규), scripts/landing-books.ts(신규), features/editor/(print-check, book-preview, book-editor, fonts), lib/print/fonts.ts, e2e/, docs/.
- 동작: 랜딩을 앱의 렌더러로 만든 예시 책 중심으로 바꿨다. 인쇄 확인은 편집 중에 뜨지 않고 미리보기에서 주문할 때만 뜬다. 글꼴 이름 '프리텐다드'를 원래 이름 'Pretendard'로 바꿨다.
- 고친 결함: 글꼴 추가(8a0c19f) 뒤 책장·앨범·주문·공유 화면이 쓰지 않는 Pretendard TTF 약 5MB를 미리 받게 되어 있었다. Next가 글꼴 CSS를 한 파일로 합치기 때문이며, 책 글꼴의 미리 받기를 모두 껐다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 278개 통과. e2e 15개 파일을 나눠 실행해 모두 통과. 390·768·1440px에서 가로 넘침 없음.
- 실기기/실물 검사: 없음. 랜딩의 책은 실물 사진이 아니라 렌더러 출력이며 '예시 책'으로 표시했다.
- 다음: UI_REFINEMENT.md 2단계(편집기 도움말, 상시 설명문 제거).
- 관련 결정 문서: DECISIONS.md ADR-024.

### 2026-12-28 | UI 다듬기 2단계: 편집기 안내와 공통 컴포넌트
- 목표: UI_REFINEMENT.md 2단계.
- 실제 변경 파일: components/ui/(button, dialog·tooltip 신규), features/editor/(help·use-kept 신규, book-editor, book-canvas 등), 창과 단추를 쓰는 화면 전체, e2e/, docs/. 새 SQL과 패키지 없음.
- 동작: 도움말 창, 첫 안내 한 번, 가이드 네 가지 켜고 끄기, 툴팁. 단추 높이를 44/48/56으로, 창을 Dialog 하나로 합쳤다. 1440px에서 종이가 전보다 약 7% 넓다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 278개 통과. e2e 15개 파일을 나눠 실행했다. 첫 실행에서 6개가 실패했다. 셋은 지우기 창의 이름이 바뀌어 테스트를 고쳤고, 하나는 확대가 125%보다 작게 되는 실제 결함이라 고쳤다. 둘(첫 저장 5초 초과, 글쓰기 칸이 5초 안에 안 열림)은 다시 실행해 통과했으며 원인은 확정하지 않았다.
- 실기기/실물 검사: 없음.
- 이후: 사용자 확인을 받아 쓰이지 않는 스타터 화면과 컴포넌트 26개 파일을 지움. 옛 주소의 이동 규칙은 남김.
- 관련 결정 문서: DECISIONS.md ADR-025.

### 2026-12-28 | 브랜드를 모아(MOA)로 바꿈
- 목표: 사용자의 Brand Identity 지침(BRAND.md). 기능은 바꾸지 않고 브랜드와 디자인 층만.
- 실제 변경 파일: components/(brand 신규, display-font, book-cover, app-shell), scripts/brand.ts(신규), assets/brand/(신규), assets/fonts/(wanted-sans, cafe24-ssurround 신규), app/(page, layout, globals.css, 아이콘과 공유 그림, 제목이 있는 화면), features/, docs/. 새 SQL과 패키지 없음.
- 동작: 이름·로고·파비콘·공유 그림, 새 색과 글꼴, 주요 CTA pill, 랜딩 재구성(흩어진 사진이 책으로 모이는 첫 화면, '따로 찍고, 같이 모아.').
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 278개, e2e 15개 파일 68개 통과. 랜딩은 390·768·1440px, 로그인 뒤 화면 7개는 390·1440px에서 가로 넘침 없음.
- 랜딩 화면: docs/ui/moa-index-1440.webp, moa-index-768.webp, moa-index-390.webp.
- 실기기/실물 검사: 없음. 랜딩의 책은 실물 사진이 아니라 렌더러 출력이며 '예시 책'으로 적었다.
- 미해결: 상표와 도메인은 확인하지 않음.
- 다음: UI_REFINEMENT.md 3단계(편집기·책장·앨범).
- 관련 결정 문서: DECISIONS.md ADR-026.

### 2026-12-28 | 랜딩: 한 화면씩, 등장 효과
- 목표: 첫 화면에 시작하기 구역까지만 보이게, 간단한 fade(사용자 요청). 로고는 이 안으로 확정.
- 실제 변경 파일: app/page.tsx, features/landing/reveal.tsx(신규), docs/. 패키지 추가 없음.
- 확인된 결과(Chrome, 프로덕션 빌드): 1440×900, 1280×680, 768×1024, 390×844, 375×667에서 첫 화면 높이가 창 높이와 같고 가로 넘침 없음. 움직임 줄이기 설정에서 애니메이션 0개, 숨은 요소 0개.
- 실기기 검사: 없음.

### 2026-12-28 | 앨범 만들기 화면 개편
- 목표: 앨범 만들기를 표지를 꾸미는 화면으로 바꾸고, 저장된 표지가 미리보기와 같게 보이게 한다. 헤더의 계정 메뉴를 정리한다.
- 실제 변경 파일: supabase/migrations/20261228090000_album_covers.sql(+rollback), components/(book-cover, app-shell, profile-menu), features/albums/(new-album-form, actions, album-card, covers, cover-help), features/memories/(upload-photo로 업로드 함수 분리), lib/albums.ts, app/(albums/new, albums/[albumId], library, invite), 테스트, docs/ui/album-new-*.webp, library-covers-1440.webp.
- 확인된 결과: 여섯 디자인 모두 저장됨. 미리보기, 썸네일, 책장의 표지가 색·글·요소 위치에서 같음(콜라주, 39자 제목). 승인된 친구는 표지 사진을 보고 모르는 사람은 404. 업로드 실패 뒤 다시 눌러도 앨범은 하나. SQL 적용 전에는 4색·4분류만 나오고 앨범이 만들어짐. 390/768/1440px에서 가로 넘침 없음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 287개 통과. e2e 16개 파일 73개 중 72개 통과, memories 1개 실패(숨은 앨범 폼의 파일 입력을 테스트가 잡음) → 테스트를 고치고 memories 7개 다시 통과.
- 실기기/실물 검사: 없음. 실제 Supabase 적용 전.
- 미해결: 만든 뒤에는 표지와 분류를 바꾸는 화면이 없다. 표지 사진의 보이는 위치를 옮길 수 없고 가운데가 보인다. 업로드 뒤 다른 사진으로 바꾸면 앞서 올린 사진이 저장소에 남는다.
- 관련 결정 문서: DECISIONS.md ADR-027.

### 2026-12-28 | 앨범 꾸미기(만든 뒤 수정)
- 목표: 만든 앨범의 이름, 분류, 표지, 마감일을 방장이 바꾼다. 교체한 사진이 저장소에 남지 않게 한다. 새 SQL은 없다.
- 실제 변경 파일: app/albums/[albumId]/(edit/page, page), features/albums/(album-form ← new-album-form, actions, covers, photo-addresses, album-card), e2e/(covers).
- 확인된 결과: 저장된 값으로 폼이 열리고, 그대로 둔 사진은 다시 올리지 않음. 표지에서 뺀 사진과 올린 뒤 바꾼 사진은 파일과 행이 모두 지워짐. 친구에게는 링크와 폼이 보이지 않음. 화면이 준비되기 전에 고른 사진이 무시되던 문제를 고침. 390/768/1440px에서 가로 넘침 없음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 287개 통과. e2e 75개 중 74개 통과, friends 1개는 책 편집기의 첫 저장이 5초를 넘겨 실패. 다시 세 번 돌려 모두 통과했고 원인은 확인하지 못함(이전에도 한 번 있었음). 사진 선택 수정 뒤 covers, accounts, friends를 다시 돌려 통과.
- 실기기/실물 검사: 없음. 지난 마감일을 그대로 저장하는 경우는 자동 테스트가 없음.
- 미해결: 표지 사진의 보이는 위치는 옮길 수 없다. 만들다가 그만둔 앨범에 먼저 올라간 사진은 남는다.

### 2026-12-28 | 공통 Footer와 안내 페이지
- 목표: 개발 중 안내와 출처 문구를 페이지 하단에서 없애고, 공통 Footer와 소개·이용 안내·라이선스 페이지를 만든다.
- 실제 변경 파일: components/(site-footer, info-page, app-shell), app/(about, help, contact, terms, privacy, licenses), lib/(site, licenses, auth/paths), features/auth/auth-page.tsx, app/page.tsx, 앨범 화면의 휴대폰 '사진 추가' 막대(fixed → sticky).
- 확인된 결과: Footer의 모든 링크가 열림. 짧은 화면에서도 맨 아래에 있고 본문과 겹치지 않음. 사진 11장은 Wikimedia Commons API로 CC0를 다시 확인. 공개 빌드에서 /contact, /terms, /privacy는 404.
- 미해결: 문의, 약관, 처리방침은 사용자의 결정이 필요해 공개하지 않음(ADR-028). 가입 화면의 약관·개인정보 동의도 그 뒤에 붙인다.
- 관련 결정 문서: DECISIONS.md ADR-028.

### 2026-12-28 | 편집기: 첫 저장이 "저장 중…"에 멈추던 문제
- 원인: 책을 열면 최신 상태를 한 번 불러오는데, 그 요청이 끝나기 전에 자동 저장 타이머(0.6초)가 울리면 저장이 나가지 않고 타이머도 다시 걸리지 않았다. 다음 편집이나 60초 주기 확인 때에야 저장됐다. 앞서 두 번 기록한 '첫 저장이 5초를 넘김'과 같은 증상이다.
- 실제 변경 파일: features/editor/use-shared-book.ts, e2e/edit-together.spec.ts.
- 확인된 결과: 불러오기를 4초 늦춘 테스트가 수정 전에는 실패, 수정 후에는 통과. 수정 전 네 번 중 두 번 실패하던 동시 편집 테스트가 수정 후 여덟 번 모두 통과.
- 실기기 검사: 없음. 실제 Supabase에서는 확인하지 않음.

### 2026-12-28 | 랜딩: 예시 책을 탭 갤러리 하나로
- 목표: 화면 세 개를 차지하던 여행·모임·둘이서 예시를 한 자리에서 골라 보게 한다. 기능과 백엔드는 바꾸지 않는다.
- 실제 변경 파일: features/landing/showcase.tsx(신규), app/page.tsx, e2e/landing.spec.ts(신규), docs/(UI_SCREEN_SPEC, BRAND, ui/showcase-*.webp, ui/index-flow-1440.webp). 사진과 패키지 추가 없음.
- 동작: 첫 화면 바로 다음. 표지와 펼친 면을 같은 축척으로 함께 보여 주고, 휴대폰은 펼친 면이 먼저다. 탭은 클릭과 방향키·Home·End로 바꾼다. 자동으로 넘기지 않는다.
- 확인된 결과(Chrome): 탭을 바꿔도 구역 높이가 같음(1440px 883, 768px 629, 390px 726). 세 너비에서 가로 넘침 없음. 전체 스크롤 흐름을 스크린샷으로 확인.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 292개 통과. e2e 전체 80개 중 79개 통과, 1개는 위 저장 문제용 새 테스트가 다른 쪽을 보던 실수로 실패 → 고친 뒤 edit-together 3개를 세 번 돌려 모두 통과.
- 실기기 검사: 없음.
- 미해결: 종이책을 보여 주는 구역은 없다. 실제 제작 사진과 배송 안내가 있어야 만들 수 있다.
- 다음: UI_REFINEMENT.md 3단계(편집기·책장·앨범).

### 2026-12-28 | UI 다듬기 3단계: 편집기·책장·앨범
- 목표: 알림을 한 줄로, 겹치는 단추 정리, 종이를 더 넓게, 커서와 이름표를 작게, Toast, 휴대폰 Bottom Sheet(UI_REFINEMENT.md).
- 실제 변경 파일: components/ui/(toast, sheet 신규, dialog), app/(layout, library, albums/[albumId]), features/editor/(book-editor, peers, spread-strip), features/(friends, orders), components/share-link.tsx, e2e/. 새 SQL과 패키지 없음.
- 동작: 앨범의 색 상자 셋을 없애고 참여 요청은 이름 옆 링크, 나만 보기 안내는 사진 위 한 줄. 편집기의 지나가는 알림은 Toast, 오류는 닫을 수 있는 띠. 친구가 무엇을 고르고 있으면 이름은 한 번만. 휴대폰의 쪽 목록·설정은 끌어내려 닫는 시트, 고르는 창은 아래에서 올라옴.
- 확인된 결과(Chrome): 1440×900에서 종이 너비 847 → 916px, 768px에서 644 → 652px, 390px은 366px 그대로. 알림이 떠도 종이 크기가 변하지 않음(전에는 784px로 줄었음). 세 너비에서 가로 넘침 없음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 292개, e2e 82개 통과.
- 테스트 수정: 화면과 PDF 비교가 스크린샷을 정수 픽셀로 넓혀 잘라 최대 0.3mm 어긋났다. 정확한 자리에서 자르게 고쳤고 허용 기준은 그대로다. 화면이 보이기 전에 찍거나 누르던 간헐적 실패도 고쳤다.
- 실기기 검사: 없음. 시트를 손가락으로 끌어내리는 동작은 마우스로만 확인.
- 다음: UI_REFINEMENT.md 4단계(가입, 초대, 친구, 기록, 공유, 주문, 관리자).

### 2026-12-28 | UI 다듬기 4단계: 가입·초대·친구·기록·공유·주문·관리자
- 목표: 카드 상자와 긴 설명을 줄이고 화면마다 같은 모양을 쓴다(UI_REFINEMENT.md). 기능과 권한은 바꾸지 않는다.
- 실제 변경 파일: app/(admin, albums/[albumId]/friends, books/[bookId]/(order, share), gift, invite, orders), features/(auth, books, friends, memories, orders, sharing), components/avatars.tsx, docs/ui/. 새 SQL과 패키지 없음.
- 동작: 로그인 옆에 렌더러로 만든 예시 책('예시' 표기). 공유·친구·선물은 카드 대신 구분선. 주문 폼은 짝이 되는 칸을 나란히(1440px에서 화면 높이 1695 → 1434px). 고른 사진이 한 장이면 크게, 자르지 않고 보임. 관리자 목록은 휴대폰에서 여섯 줄 → 네 줄.
- 문구: 동의와 공개 범위(선물 받은 사람도 봄, 이미 받은 PDF와 인쇄본에서는 뺄 수 없음, 개인정보 전달 대상)는 내용을 남기고 길이만 줄였다.
- 확인된 결과(Chrome): 16개 화면이 390/768/1440px에서 가로 넘침 없음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 292개 통과. e2e 82개 중 81개 통과, books 1개는 새 안내 문구가 편집기 문구와 겹쳐 실패 → 문구를 바꾼 뒤 books, sharing, orders, friends, memories, accounts 28개 다시 통과.
- 실기기 검사: 없음. 배포 뒤 확인한다.
- 다음: MVP_ROADMAP.md B(앨범 삭제, 저장한 기록의 사진 추가·빼기, 마감일, HEIC)와 C(배포).

### 2026-12-28 | 배포 준비 (Vercel)
- 목표: 휴대폰에서 확인할 수 있도록 Vercel에 올릴 준비를 한다. 실제 배포는 사용자가 한다.
- 실제 변경 파일: vercel.json, lib/(deploy, limits), instrumentation.ts, next.config.ts, app/(error, global-error, not-found, layout), components/(notice-page, error-notice), features/(albums, books, memories, orders), app/api/albums/[albumId]/photos, supabase/(migrations, rollback)/20261229000000_daily_limits.sql, package.json(engines), .env.example, tests/(deploy, db/daily-limits), e2e/deploy.spec.ts, docs/DEPLOY.md(신규).
- 동작: 서울 서버, 환경 변수가 없거나 비밀 키이면 빌드 중단, 한국어 오류·없는 페이지 화면과 오류 번호, 주소와 메시지를 뺀 오류 기록, 보안 헤더, 하루 제한.
- 확인된 결과: VERCEL=1로 만든 프로덕션 빌드에서 변수 누락 시 중단, 오류 화면의 번호와 서버 기록의 번호가 같음, 보안 헤더, 미리보기 그림이 공개 주소를 가리킴. 책 글꼴이 PDF 함수에 포함되고 가장 큰 함수는 약 88MB(Mac, 제한 250MB).
- 실제 Supabase 확인(읽기만): 익명 로그인이 꺼져 있고 가입에는 메일 확인이 필요하다. 기본 메일은 팀원에게만 가므로, 지금 상태로는 다른 사람이 들어올 수 없다. 해결 방법은 DEPLOY.md 5, 6번.
- 실행한 명령과 결과: lint, typecheck, build 통과. e2e 84개 통과. `npm test` 301개 중 1개 실패 → 예전부터 가끔 실패하던 테스트(두 사람의 참여 시각이 같은 밀리초)로, 테스트를 고친 뒤 301개 통과.
- 하지 않은 것: 실제 배포, 새 SQL의 실제 적용, 실기기, Vercel에서 PDF 만드는 시간과 메모리, 백업과 복구, CAPTCHA, 스크립트 CSP.
- 관련 결정 문서: DECISIONS.md ADR-029.

### 2026-12-28 | 확인 메일 꾸미기
- 목표: 가입 확인, 손님의 계정 만들기, 비밀번호 찾기 메일을 브랜드에 맞춘다(사용자 요청).
- 실제 변경 파일: scripts/emails.ts, supabase/templates/, public/email/, app/auth/confirm, lib/auth/paths.ts, e2e/(emails.spec, fake-supabase), tests/auth, docs/DEPLOY.md.
- 동작: 로고, 예시 책, 단추 하나와 짧은 글. 링크가 `token_hash`를 써서 가입한 곳과 다른 브라우저에서도 열린다. 예전 기본 메일의 링크도 계속 동작한다.
- 확인된 결과(Chrome, 모의 Supabase): 세 메일이 320/390/768px에서 넘치지 않고, 다른 브라우저에서 열리고, 두 번째에는 만료 안내가 나옴.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 302개 통과. e2e는 관련된 emails, accounts, friends, deploy, sharing 17개 통과(편집기 쪽은 바꾸지 않아 다시 돌리지 않음).
- 하지 않은 것: 실제 Supabase에 양식 적용, 실제 발송, Gmail·네이버·Outlook·iPhone 메일에서의 모양.
- 첫 Vercel 빌드는 환경 변수가 없어 멈췄다(의도한 검사). 사용자가 값을 넣고 다시 배포한다.

### 2026-12-28 | 필요 없는 문구 지우기
- 목표: 당연하거나 꾸미기만 하는 문구를 없앤다(사용자 요청). 기준은 BRAND.md "문구".
- 실제 변경 파일: app/, features/, components/의 문구, e2e의 같은 문구.
- 동작: 책 보기의 실시간 안내는 연결이 끊겼을 때만 "다시 연결하는 중…"으로 나온다. 로그인·가입의 부제, 빈 화면의 권유, 예시 책 설명, 저장·복사 알림의 덧붙인 말 등을 지웠다. 공개 범위, 동의, 삭제 경고, 오류 안내는 그대로다.

### 2026-12-28 | 메일 말투와 이용 통계
- 메일 세 종류의 문구를 '~해 주세요/~합니다'로 줄였다. Supabase에 다시 붙여 넣어야 적용된다.
- Vercel Analytics 2.0.1과 Speed Insights 2.1.1을 공개 배포에서만 켰다(ADR-030). 주소의 토큰과 번호는 지우고 보낸다.
- 실제 변경 파일: scripts/emails.ts, supabase/templates/, components/measure.tsx, lib/measure.ts, proxy.ts, app/(layout, privacy), lib/(licenses, site), tests/measure.test.ts, package.json.
- 확인된 결과(프로덕션 빌드, Chrome, Vercel의 실제 스크립트, 전송은 가로챔): 첫 화면·이용 안내·로그인·초대·선물에서 전송되고, 주소의 토큰과 `?` 뒤는 한 번도 포함되지 않음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 304개 통과. 문구를 지운 뒤 e2e 전체 87개 통과, 메일 문구와 통계를 넣은 뒤 emails, deploy, footer 8개 다시 통과.
- 하지 않은 것: 실제 Vercel에서 수집 확인(대시보드에서 켜고 배포한 뒤 가능).

### 2026-12-28 | 가입 오류 안내, 책장부터, 책이 먼저인 앨범, 로딩 화면
- 목표: 사용자 요청 네 가지. 공개 주소에서 가입할 때 "처리하지 못했어요"만 나오던 문제, 시작하기의 도착지, 앨범 화면의 주된 일, 로딩 화면.
- 실제 변경 파일: lib/auth/errors.ts, features/auth/actions.ts, components/(loading, app-shell), app/(첫 화면, about, library, albums, books, orders, admin, read, gift, invite, account), globals.css, e2e/, tests/auth/errors.test.ts, 문서.
- 가입 오류: 메일을 못 보낸 것, 서버 연결 실패, 그 밖의 오류를 나눠 알리고 서버 기록에 `auth-error` 한 줄(코드, 상태, 이유. 이메일 주소는 지움)을 남긴다. **공개 주소에서 가입이 안 된 원인은 아직 확정하지 못했다.** 메일 설정이 가장 의심된다. 확인 방법은 DEPLOY.md.
- 화면: 시작하기는 책장으로 간다. 앨범은 탭 없이 책이 위, 사진과 글이 아래(ADR-031). 로딩은 화면 모양을 닮은 자리 표시와 넘어가는 책.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 306개 통과. e2e 전체 88개 통과, 그 뒤 앨범 화면과 로딩 색을 다듬고 관련된 32개 다시 통과. 390/768/1440px 화면을 눈으로 확인.
- 하지 않은 것: 실제 Supabase에서 가입, 실기기.

### 2026-12-28 | 메일 발송 확인과 안내 문구
- 가입이 안 된 원인은 SMTP 인증 실패였다(Supabase Auth 기록: 535 "Authentication credentials invalid"). 사용자가 설정을 고친 뒤 실제 메일이 도착했다.
- 메일을 보낸 뒤의 안내를 짧게 고치고 스팸함 안내를 넣었다(features/auth/auth-form.tsx).
- 받은 메일의 그림이 깨진다. 그림 파일은 공개 주소에서 200으로 열리지만 `//email/logo.png`는 308로 답한다. Site URL 끝의 `/` 때문으로 추정하며, 사용자가 `/`를 지우고 다시 받아 확인해야 한다.
- 실행한 명령과 결과: lint, typecheck, build 통과. e2e는 관련된 accounts, emails, friends 13개 통과.

### 2026-12-28 | 배포, 모두 함께 쓰는 앨범, 사진 찍기
- 앞의 가입 안내, 책이 먼저인 앨범, 로딩 화면을 공개 주소에 배포했다(main 567d5bb). 첫 화면, 가입, 로그인, 이용 안내, 초대 화면이 390px에서 오류 없이 열리는 것을 확인했다.
- 목표: 앨범에 올린 것은 가리지 않고 모두 함께 쓴다(ADR-032). 앨범에서 바로 찍어 넣는다(ADR-033). 사용자 요청.
- 실제 변경 파일: features/memories/(camera, sharing-fields, new-memory-form, memory-owner-tools), features/friends/, app/albums/, 안내·약관·처리방침 문구, e2e/, 문서. 새 SQL 없음.
- 동작: 새 기록은 앨범 친구 모두가 보고 책에 담는다. 인쇄는 따로 허락하고 한 번에 허락할 수 있다. 예전에 가려 둔 기록은 쓴 사람이 눌러야 열린다. 휴대폰에서 찍은 사진은 바로 앨범에 들어가고, 못 올리면 다시 올릴 수 있다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 306개 통과(브라우저 테스트와 동시에 돌렸을 때 DB 준비 시간 초과로 4개 실패, 따로 돌려 통과). e2e 전체 90개 통과. 휴대폰 화면(390px, 터치)을 눈으로 확인.
- 하지 않은 것: 실제 휴대폰의 카메라(iPhone, Android, 카카오톡 안), 실제 Supabase에서 확인, 배포.

### 2026-12-28 | 종이책 판매: 가격표, 카드 결제, 입금, 환불
- 목표: 결제사 키만 넣으면 실제로 살 수 있는 주문 흐름(ADR-034). 사용자 요청.
- 실제 변경 파일: supabase/migrations·rollback/20261230000000_paid_orders.sql, lib/payments/, lib/(prices, shop, orders), features/orders/, app/orders/, app/admin/, app/books/[bookId]/order, app/api/payments/toss, 안내·약관 문구, .env.example, e2e/, tests/(payments, db/paid-orders), 문서(PAYMENTS.md 신설).
- 동작: 금액 확인 → 주문 → 토스 결제창 또는 계좌 입금 → 관리자 확인 → 제작·배송, 취소와 전액 환불. 키나 SQL이 없으면 지금처럼 신청만 받는다. `/admin/settings`가 무엇이 빠졌는지 알려 준다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 324개 통과(브라우저 테스트와 동시에 돌렸을 때는 DB 준비 시간 초과로 실패, 따로 돌려 통과). e2e 전체 92개 통과. 카드와 입금 화면을 390/768/1440px에서 가로 넘침 검사, 390/1440px을 눈으로 확인. 브라우저로 가는 파일에 비밀 키 이름이 없는 것을 확인.
- 하지 않은 것: **실제 토스페이먼츠 결제창·승인·환불·웹훅**(문서대로 흉내 낸 서버로만 확인), 실제 Supabase에 SQL 적용, 배포, 법률 확인.
- 다음: 사용자가 PAYMENTS.md 2번 순서대로 SQL, 가격, 테스트 키를 넣고 테스트 결제를 해 본다.

### 2026-12-28 | 가입·초대에서 막히던 곳, 회원 탈퇴, 종이책 주문을 눈에 띄게
- 목표: 짧은 초대 링크, 요청·승인 자동 갱신, 회원 탈퇴(ADR-035), 종이책 주문 자리와 첫 화면의 실물 배송(ADR-036). 사용자 요청.
- 실제 변경 파일: supabase/migrations·rollback/20261231000000_people.sql, features/auth/, features/friends/, app/auth/, app/account, app/invite, app/library, app/albums, features/books/, features/editor/book-editor.tsx, app/books/[bookId]/share, app/page.tsx, features/landing/mailer.tsx, 안내·약관·처리방침 문구, e2e/, tests/, 문서.
- 동작: 초대 링크 8글자와 다시 복사, 인증 메일 다시 받기, 가입 뒤 초대로 이어서 참여, 카카오톡 안에서 기본 브라우저로 열기 안내, 요청·승인이 새로고침 없이 보임, 이름 바꾸기와 탈퇴. 책 카드와 편집 화면 위의 ‘종이책 주문’. 관리자 PDF 설명 등 필요 없는 문구를 지웠다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 328개 통과. e2e 96개 중 95개 통과. 나머지 1개(books)는 새 버튼과 선택자가 겹쳐 실패했고, 고친 뒤 books 7개와 orders 4개를 다시 돌려 모두 통과(서버를 막 켠 직후의 첫 화면이 5초를 넘겨 한 번 더 돌렸다). 첫 화면·편집·앨범을 390/768/1440px에서 가로 넘침 검사와 눈으로 확인.
- 하지 않은 것: 실제 Supabase에 SQL 적용과 탈퇴·자동 갱신 확인, 휴대폰 카카오톡에서 외부 브라우저 열기, 배포, 법률 확인.
- 다음: 사용자가 ADMIN.md 1번의 13번 SQL을 적용한다.

### 2026-12-28 | AI 역할 여섯의 사용자 테스트 (코드 변경 없음)
- 앞의 가입·초대·탈퇴·주문 작업을 공개 사이트에 배포했다(main 544245c). 20261231000000 SQL이 실제 Supabase에 적용된 것을 읽기 요청으로 확인했다. 탈퇴와 자동 갱신은 실제 사이트에서 아직 확인하지 않았다.
- 결과: docs/research/(USER_TEST_REPORT, UX_FRICTION_POINTS, UI_IMPROVEMENT_PLAN), 역할별 보고서와 스크린샷. 공개 사이트는 보기만 했고, 로그인 이후는 같은 코드의 테스트 서버와 테스트 DB를 썼다.
- 다시 해 보고 확인한 것: 내보낸 친구의 선물 링크가 계속 열림, 새 사진이 글을 덮음, 한 줄 글이 납작해짐. 코드로 확인한 것: 인쇄 허락 없는 사진이 있으면 주소를 적은 뒤에야 주문이 거절됨.
- 하지 않은 것: 실제 사람과 실제 휴대폰의 테스트, 주문 신청.
- 다음: UI_IMPROVEMENT_PLAN.md의 묶음 1. 정할 것 Q1~Q6은 사용자의 답이 필요하다.

### 2026-12-28 | 사용자 테스트 개선 1단계: 선물과 인쇄의 허락
- 목표: IMPLEMENTATION_PLAN.md 1단계(B1, B2, B3).
- 실제 변경 파일: supabase/migrations/20270101000000_consent.sql(신규)과 rollback, lib/consent.ts(신규), features/(memories/sharing-fields, friends/join-form·consent-tools 신규, friends, sharing), app/(albums, books/[bookId]/share, gift, read, library), tests/db/consent.test.ts·e2e/consent.spec.ts(신규), docs/.
- 동작: 앨범에서 보기·선물·인쇄를 따로 허락한다. 나가거나 내보내진 사람의 선물 링크가 꺼진다. 방장이 앨범의 모든 선물 링크를 보고 끈다. 종이책 허락을 부탁하고 답한다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 335개, e2e 전체 통과(materials 1개는 컴퓨터가 잠들어 끊긴 뒤 다시 실행해 통과). 새 SQL이 없는 DB에서 friends·sharing·people 9개 통과.
- 실기기 검사: 없음. 실제 Supabase에는 새 SQL 적용 전.
- 미해결: 이 SQL 전에 나간 사람이 만든 링크를 한꺼번에 끌지는 사용자가 정한다.
- 관련 결정 문서: DECISIONS.md ADR-037.

### 2026-12-28 | 사용자 테스트 개선 2단계: 종이책 주문
- 목표: IMPLEMENTATION_PLAN.md 2단계(A2, B3, B4, C11, C13).
- 실제 변경 파일: lib/print/(check 신규, book), lib/orders.ts, features/orders/(book-check 신규, actions, order-form), features/editor/(print-check 삭제, photo-grid, book-editor, book-preview, book-reader, spread-strip), features/friends/news-about-people.tsx, components/book-hidden.tsx(신규), app/books/[bookId]/(edit, order, share), app/albums/[albumId]/books/new, tests/print/check.test.ts(신규), e2e/. 새 SQL 없음.
- 동작: 어디서 와도 주소를 쓰기 전에 같은 검사를 본다. 막힌 사진은 작은 사진, 올린 사람, 쪽과 함께 보이고, 누르면 편집기에서 그 부분이 골라진다. 사진 고르는 창은 인쇄 허락이 없는 사진에만 점을 찍는다. 가격이 있으면 한 권 값이 처음부터, 수량과 합계가 주소보다 먼저 보인다.
- 고친 결함: 주소를 쓰는 동안 허락이 거두어지면 쓴 주소가 사라졌다. 화면을 열자마자 온 부탁과 답은 최대 1분 늦게 보였다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 338개, e2e 전체 통과. 새 SQL이 없는 DB에서 orders 4개·friends 2개 통과. 주문과 사진 고르기 화면은 390·768·1440px에서 가로 넘침 없음.
- 실기기/실물 검사: 없음. 실제 결제와 주문은 하지 않았다.
- 다음: 3단계 편집기.
- 관련 결정 문서: DECISIONS.md ADR-038.

### 2026-12-28 | 사용자 테스트 개선 3단계: 편집기
- 목표: IMPLEMENTATION_PLAN.md 3단계(B6, B7, C12, D4, D5, D9).
- 실제 변경 파일: features/editor/(arrange, book-canvas, book-editor, element-ops, element-panel, font-picker, on-paper, use-media), lib/print/page-layouts.ts, tests/editor/arrange.test.ts, tests/print/page-layouts.test.ts, e2e/(free-editing, book-editor, fonts, books, edit-together, presence, consent, lab, book-steps). 새 SQL 없음.
- B7의 원인: 손잡이가 눌리는 범위가 낮은 글 상자를 모두 덮어서, 글을 끌면 크기가 바뀌었다.
- 동작: 글과 작은 것의 손잡이는 바깥에 있다. 한 줄 글은 좌우로 너비만 바꾼다. 글 상자는 글보다 낮아지지 않는다. 새 사진과 글은 지금 쪽의 빈자리, 조금 작게, 옆쪽 순서로 놓이고, 자리가 없으면 놓을 곳을 묻는다. 글꼴을 고르면 목록이 닫히고 글자 크기를 숫자로 쓴다. 상태는 저장 중·저장됨·연결 끊김·저장 안 됨. 휴대폰에서는 글을 쓰는 동안 그 쪽이 커지고 아래 도구가 숨는다. "사진 한 장"은 쪽 가운데에 놓인다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 341개, 편집기와 공동 편집을 포함한 e2e 68개 통과. 390·768·1024·1440px 화면 확인.
- 실기기 검사: 없음. 휴대폰 키보드가 올라온 화면은 창 높이를 줄여 흉내만 냈다.
- 다음: 4단계 책 만들기.

### 2026-12-28 | 사용자 테스트 개선 4단계: 책 만들기
- 목표: IMPLEMENTATION_PLAN.md 4단계(B5, D1, C15).
- 실제 변경 파일: lib/print/(themes, covers, draft 신규, page-layouts, new-book), lib/(books, albums), features/books/(new-book-form, theme-samples 신규, actions, book-shelf), features/editor/(spread-picture 신규, layout-picker, photo-grid, album-picker, spread-strip, book-editor), features/albums/album-form.tsx, app/(albums/[albumId]/books/new, books/[bookId]/edit), scripts/template-samples.ts, assets/templates/, tests/print/, e2e/(templates 신규, books, covers, book-steps). 새 SQL 없음.
- 동작: 새 책은 "템플릿으로 시작하기"(스타일 → 기록 → 미리보기 → 만들기)와 "자유롭게 만들기" 중에서 고른다. 확정하기 전에는 아무것도 저장하지 않는다. 스타일 4가지, 배치 10가지. 표지는 앨범의 색·제목·디자인을 이어받는다. 앨범 만들기에서 "커스텀"을 고르면 설정이 화면 안으로 들어온다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 통과. e2e 107개 중 106개 통과, 나머지 1개(memories)는 네 묶음을 동시에 돌리는 동안 5초를 넘겼고 따로 다시 돌려 9개 모두 통과. 2027년 SQL이 없는 DB에서 templates·books 10개 중 9개 통과. 남은 1개는 화면 검사이며 "아직 없는 함수"라는 개발 모드 서버 기록이 콘솔 오류로 잡힌 것이다. 390·768·1024·1440px 화면 확인.
- 실기기/실물 검사: 없음. 스타일이 종이에서 어떻게 보이는지 확인하지 않았다.
- 다음: 5단계 앨범.
- 관련 결정 문서: DECISIONS.md ADR-039.

### 2026-12-28 | 사용자 테스트 개선 5단계: 앨범
- 목표: IMPLEMENTATION_PLAN.md 5단계(B8, C6, C7, C8, C10, D2).
- 실제 변경 파일: supabase/migrations·rollback/20270101010000_album_news.sql(신규), app/albums/[albumId]/(page, memories/[memoryId]), app/library, features/memories/(day-list·photo-viewer 신규, new-memory-form, memory-fields, memory-card 삭제), features/albums/(see-album 신규, actions, album-card), lib/(photo-date 신규, memories), 호칭을 바꾼 화면들, tests/, e2e/(album 신규 외), docs/.
- 동작: 앨범 위에 기록 기간과 사진·기록 수. "추억 모음"과 "우리의 책" 탭. 날짜별 사진, 크게 보기(누르기, 화살표, 손가락, 뒤로 가기). 촬영일로 날짜 채우기, 날짜가 섞이면 고르기. 10장이 넘으면 빠진 사진 이름을 사진 위에 알림. 올리는 동안 진행 막대. 휴대폰에서 고른 사진은 한 줄. 다른 멤버의 새 기록이 저절로 보이고 책장에 "새 기록 N개". 호칭은 멤버.
- 고친 결함: 새 소식을 읽는 순간에 사진을 열면 바로 닫혔다(Next가 주소를 되돌림). 멤버가 인쇄 허락을 거두면 주문 화면에도 바로 보인다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 368개, e2e 111개 통과. 2027년 SQL이 없는 DB에서 album·memories 13개 중 11개 통과. 남은 2개는 새 SQL이 있어야 하는 "저절로 보이기"와, "아직 없는 함수"라는 개발 모드 서버 기록이다. 390·768·1024·1440px 화면 확인.
- 실기기 검사: 없음. 손가락으로 넘기기는 터치 이벤트로 흉내 냈다. 실제 Supabase에는 새 SQL 적용 전. HEIC 사진의 촬영일은 실제 파일로 확인하지 못했다.
- 다음: 6단계 초대·정책.
- 관련 결정 문서: DECISIONS.md ADR-040.

### 2026-12-28 | 사용자 테스트 개선 6단계: 초대와 정책
- 목표: IMPLEMENTATION_PLAN.md 6단계(A1, C1, C2, C3, C4, C5, C9, C14).
- 실제 변경 파일: app/(invite/[token], library, auth/set-password 신규, auth/confirm, about, help, privacy, terms), features/auth/(actions, auth-form), features/albums/(album-card, album-form), features/editor/album-picker.tsx, components/ui/arrival-toast.tsx(신규), lib/sharing.ts, supabase/templates/change-email.html, docs/LAUNCH_CHECKLIST.md(신규), e2e/. 새 SQL 없음.
- 동작: 초대 화면이 앨범 이름, 무엇을 하는 앨범인지, 어떻게 열리는지, 누가 보는지 말한다. 사진은 보여 주지 않는다. 카카오톡 안에서는 "나중에도 이 앨범을 보려면 다른 브라우저에서 참여해 주세요."가 먼저 나온다. 기다리는 앨범은 책장에 표지로 보이고 승인되면 저절로 열린다. 이름만으로 참여한 사람은 "비밀번호를 정해 주세요 → 계정 만들기 → 계정을 만들었어요"를 본다. 공개 범위는 어디서나 같은 문장이다. 있지도 않은 비공개 기록 안내를 지웠다.
- 정책: 처리방침, 약관, 문의의 구조와 문구는 있고 지금의 허락 규칙에 맞췄다. 운영자, 연락처, 보관 기간, 환불 기준이 정해지지 않아 공개 사이트에서는 열리지 않는다. 정할 것은 LAUNCH_CHECKLIST.md에 있다.
- 실행한 명령과 결과: lint, typecheck, build 통과. 관련 e2e(friends, people, emails, accounts, covers, footer, notices, live) 32개 통과.
- 실기기 검사: 없음. 카카오톡은 브라우저 이름만 흉내 냈고, 외부 브라우저 열기는 실제 앱에서 확인하지 못했다.
- 다음: 7단계 화면과 문구.

### 2026-12-28 | 사용자 테스트 개선 7단계: 화면과 문구
- 목표: IMPLEMENTATION_PLAN.md 7단계(D3, D6, D7, D8, D10, D11)와 결과 문서.
- 실제 변경 파일: app/page.tsx, features/landing/mailer.tsx, components/site-footer.tsx, scripts/landing-books.ts, assets/landing/(책 그림 5개), e2e/landing.spec.ts, tests/db/album-news.test.ts, docs/(DESIGN·UX_IMPROVEMENT_LOG·TEST_REPORT 신규, SECURITY_CHECKLIST, IMPLEMENTATION_PLAN, LAUNCH_CHECKLIST), AGENTS.md. 새 SQL 없음.
- 동작: 랜딩의 구역은 1024px부터만 화면 높이를 채운다. 배송과 마지막 구역은 768px부터 두 칸이다. 배송 봉투를 다시 그리고 예시 그림이라고 적었다. 예시 책의 글을 키웠다. 되풀이되던 "모아" 제목과 하단 문구를 바꿨다. 푸터 링크는 어느 넓이에서나 44px 높이다.
- 실행한 명령과 결과: lint, typecheck, build 통과. e2e 111개 통과. `npm test`는 368개 통과. 처음에는 album-news 테스트가 가끔 실패했고, 테스트 DB의 밀리초 시계 때문이어서 테스트를 고쳤다. 390·768·1024·1440px 화면 확인.
- 실기기 검사: 없음.
- 미해결: 예시 책의 긴 글은 390px에서 여전히 작다. 봉투는 실제 인쇄본 사진으로 바꿔야 한다.
- 다음: 사용자가 ADMIN.md 14, 15번 SQL을 적용한 뒤 운영 배포, 실기기 확인. LAUNCH_CHECKLIST.md의 결정.

### 2026-12-28 | 편집기 안내 한 줄 삭제, 초대 링크 문구
- 목표: 사용자 요청 두 가지.
- 실제 변경 파일: features/editor/(book-editor, help), app/invite/[token]/page.tsx, app/albums/[albumId]/friends/page.tsx, features/friends/invite-link.tsx, lib/sharing.ts, e2e/, docs/DESIGN_SYSTEM.md. 새 SQL 없음.
- 동작: 편집기를 처음 열 때 나오던 사용법 한 줄이 없다. 초대 링크의 미리보기가 "○○님이 ‘앨범’ 앨범에 초대했어요."라고 말한다.
- 실기기 검사: 없음. 실제 카카오톡의 미리보기는 배포한 뒤 확인해야 한다.
- 미해결: 아직 배포하지 않았다. 다음 수정과 함께 배포하기로 했다(사용자 결정).

### 2026-12-28 | 2차 사용자 테스트와 디자인 감사 (보고서만)
- 목표: AI 역할 여덟의 독립 테스트와 AI 전문가 역할 여섯의 독립 평가. 서비스 코드는 고치지 않았다.
- 실제 변경 파일: docs/research/round-02/, docs/research/design-audit-02/, .user-test/personas-round-02.json.
- 확인된 결과: 문제 45개. 1차 문제 37개 중 14개 해결 확인, 10개 일부 남음, 3개 사용자 결정 대기, 10개는 다시 확인하지 않음. 새로 찾은 가장 큰 문제는 R2-B1: 멤버를 내보내면 책에 빈 액자가 남는데 주문 화면이 알리지 않는다(lib/print/check.ts).
- 방법: 가입, 수정, 삭제는 모두 시험용 사본(가짜 Supabase)에서 했다. 공개 사이트는 읽기만 했다. 보고서의 문서와 그림 링크를 검사해 깨진 것이 없었다. 코드 변경이 없어 lint와 테스트는 다시 돌리지 않았다.
- 한계: 실제 고객의 의견이 아니다. 실제 휴대폰, Safari, 카카오톡, 인쇄물은 보지 않았다.
- 다음: design-audit-02/DESIGN_IMPROVEMENT_PLAN.md 1단계(잘못된 책이 나가지 않게). 사용자가 고른 뒤 시작한다.

### 2026-12-28 | 디자인 개선 1단계: 잘못된 책이 나가지 않게
- 목표: design-audit-02/DESIGN_IMPROVEMENT_PLAN.md 1단계.
- 실제 변경 파일: supabase/migrations·rollback/20270101020000_empty_frames.sql(신규), components/private-photo.tsx(신규), lib/print/(check, covers), features/editor/(use-shared-book, book-editor, element-view, photo-grid), features/orders/book-check.tsx, features/books/(actions, new-book-form), app/books/[bookId]/(edit, order, share), 문구를 바꾼 화면들, tests/, e2e/(safe-books 신규 외), docs/.
- 동작: 멤버가 나가거나 사진이 지워지면 그 액자와 테이프도 책에서 빠진다. 전에 남은 빈 액자는 주문과 공유 화면이 알린다. 다시 연 편집기가 빠진 사진을 저장에도 반영해 주문이 막히지 않는다. 불러오지 못한 사진은 한 번 저절로 다시 받고, 그래도 안 되면 "다시 불러오기"가 나온다. 책을 만들면서 인쇄 허락을 부탁할 수 있다. 주문 화면은 누구의 허락이 몇 개 필요한지 센다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 370개, e2e 114개 통과.
- 실기기 검사: 없음. 실제 Supabase에는 새 SQL 적용 전(ADMIN.md 16번).
- 다음: 2단계 사진 추가 화면.

### 2026-12-28 | 디자인 개선 2단계: 사진 추가 화면
- 목표: DESIGN_IMPROVEMENT_PLAN.md 2단계.
- 실제 변경 파일: features/memories/(new-memory-form, memory-fields, sharing-fields, memory-owner-tools, actions, memory-photos 신규), components/(leave-guard 신규, ui/button, ui/dialog), features/friends/(join-form, consent-tools, member-actions), app/albums/[albumId]/(friends, memories/new), supabase/migrations·rollback/20270101030000_memory_photos.sql(신규), lib/, tests/, e2e/(adding 신규 외), docs/.
- 동작: 여러 날에 찍은 사진은 날마다 기록 하나로 나눠 남기는 것이 기본이고 하나로 묶을 수도 있다(ADR-041). 찍은 날을 모르는 사진은 오늘로 정하지 않고 묻는다. 휴대폰에서는 저장 단추 위에 날짜와 허락이 한 줄로 보인다. 허락은 "다른 멤버가 만든 책에 내 기록 쓰기"로 묻는다. 기본값은 그대로 꺼짐. 쓰던 글이 있으면 나가기 전에 묻는다. 올린 기록의 사진을 더하고 뺄 수 있다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 373개 통과. e2e는 전체 실행에서 117개 중 116개 통과. 실패한 friends 1개는 주문 화면이 저절로 바뀌기를 5초 기다리는 곳이고, 따로 6번 돌려 모두 통과했다. 390px 화면을 눈으로 확인.
- 한계: 브라우저의 뒤로 가기는 막지 않는다. 쓰던 내용은 앞으로 가면 남아 있다.
- 실기기 검사: 없음. 실제 Supabase에는 새 SQL 적용 전(ADMIN.md 17번). 적용 전에는 사진을 바꾼 저장만 안 된다.
- 다음: 3단계 책의 완성도.

### 2026-12-28 | 디자인 개선 3단계: 책의 완성도
- 목표: DESIGN_IMPROVEMENT_PLAN.md 3단계.
- 실제 변경 파일: lib/print/(page-layouts, draft, covers, new-book, themes, materials, book), features/editor/(book-editor, layout-picker, background), features/books/new-book-form.tsx, scripts/template-samples.ts, assets/templates/, tests/print/, e2e/templates.spec.ts, docs/. 새 SQL 없음.
- 동작: 마주 보는 두 쪽의 사진이 윗선이나 아랫선을 함께 쓴다. 좁은 사진은 바깥 여백에 붙는다. 다이어리의 편지는 글이 줄 위에 앉는다. 매거진은 기록마다 첫 사진을 크게 놓는다. 꾸민 적 없는 앨범이면 책 표지가 스타일을 따르고(ADR-042), 표지는 작은 그림을 보고 고른다. 편집기에서 새로 넣는 쪽, 글, 편지가 책의 종이와 글꼴로 시작한다. 템플릿은 "다시 배치하기"와 "위에 더하기"로 나뉜다. 모두 새로 만드는 책과 새로 하는 편집에만 적용되고 이미 만든 책은 바뀌지 않는다.
- 함께 고친 결함: 빈 책에 템플릿을 놓으면 표지 글꼴 때문에 매거진 글꼴이 나왔다. 종이색이 있는 빈 쪽은 뺄 수 없었다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 382개 통과. e2e는 전체 실행에서 117개 중 116개 통과. 실패한 covers 1개는 참여 요청이 저절로 뜨기를 5초 기다리는 곳이고, 따로 6번 돌려 모두 통과했다. 네 스타일을 PDF 렌더러로 그려 전과 후를 비교했다.
- 알아 둘 것: 매거진은 큰 사진이 늘어 4쪽이 더 나오는 경우가 있다(11가지 구성 중 5가지). 빈 쪽은 늘지 않았다.
- 남은 일: 시험 인쇄 한 권으로 글자 크기 정하기.
- 다음: 4단계 휴대폰의 편집기와 미리보기.

### 2026-12-28 | 디자인 개선 4단계: 휴대폰 편집기
- 목표: DESIGN_IMPROVEMENT_PLAN.md 4단계.
- 실제 변경 파일: features/editor/(book-editor, on-paper, book-preview, book-reader).tsx, e2e/(lab, book-editor, free-editing, presence), docs/DESIGN_SYSTEM.md.
- 확인된 결과: 768px 미만에서 편집기와 미리보기가 한 쪽으로 열리고 "한 쪽 | 펼침"으로 바꾼다. 고른 것의 도구 줄은 책 아래 쪽 넘김 자리에 놓여 책을 가리지 않는다. 도구를 고르거나 글을 쓰면 열린 시트가 닫힌다. 한 쪽 미리보기는 두드리면 두 배로 커지고, 펼친 미리보기는 밀어서 넘긴다. "두 쪽 가득"과 "양쪽 가득"은 펼침으로 바뀐다. 390px와 360px 화면을 눈으로 확인.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 382개, `npm run test:e2e` 117개 모두 통과.
- 실기기/실물 검사: 없음. Chrome의 휴대폰 너비에서만 확인.
- 미해결 및 다음 작업: 가로로 든 휴대폰(D-03)은 계획대로 뒤로 미룸. 다음은 5단계 흐름(가입, 초대, 앨범, 주문, 선물, 책장).
- 관련 결정 문서: DESIGN_IMPROVEMENT_PLAN.md.

### 2026-12-28 | 디자인 개선 5단계: 가입, 초대, 앨범, 주문, 선물
- 목표: DESIGN_IMPROVEMENT_PLAN.md 5단계.
- 실제 변경 파일: supabase/(migrations, rollback)/20270101040000_answers.sql, lib/orders.ts, features/(landing, friends, books, orders, sharing), app/(첫 화면, 소개, 초대, 앨범, 멤버, 책장, 주문, 공유, 선물, 읽기), components/loading.tsx, tests/db, e2e, docs/(ADMIN, DATABASE, DECISIONS, UX_FLOW).
- 확인된 결과: 로그인한 사람은 첫 화면에서 바로 책장으로 간다. 참여 요청이 거절되거나 앨범에서 내보내지면 책장에 알림이 한 번 보인다. 앨범의 파란 단추는 상태마다 하나이고 1024px 미만에서는 아래에 붙는다. 주문은 책장의 "⋯" 메뉴에서 한다. 책을 만든 사람이 다른 멤버에게 선물 허락을 물을 수 있다. 390, 768, 1440px 화면을 눈으로 확인.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 387개, `npm run test:e2e` 119개 모두 통과. 그 전 e2e 실행에서는 개발 서버가 약 45초 멈춰 5개가 실패했고, 다시 돌려 통과했다.
- 실기기/실물 검사: 없음.
- 미해결 및 다음 작업: 새 migration은 실제 Supabase에 적용 전(ADMIN.md 18번). 배포 전에 16, 17, 18번을 먼저 실행해야 한다. 다음은 6단계 공통 모양.
- 관련 결정 문서: DECISIONS.md ADR-043.

### 2026-12-28 | 디자인 개선 6단계: 공통 모양
- 목표: DESIGN_IMPROVEMENT_PLAN.md 6단계. 화면은 크게 바꾸지 않고 같은 것을 한 곳에서 정한다.
- 실제 변경 파일: components/ui/(choice, text-link, input, text-field, button, dialog).tsx, components/page-title.tsx, app/globals.css, tailwind.config.ts, lib/utils.ts, package.json과 lockfile, app과 features의 화면, docs/DESIGN_SYSTEM.md.
- 확인된 결과: 입력칸 테두리가 #8C8679로 또렷해졌다. 키보드 포커스는 전역 하나(파란 선 2px)이고 입력칸은 파란 테두리로 보인다. 8개 화면을 Tab으로 돌며 실제 값을 쟀고, 이때 찾은 날짜 칸의 빠진 표시를 고쳤다. 칩, 탭, 글 링크, 돌아가기, 여러 줄 입력, 선택 상자, 페이지 제목이 각각 하나가 됐다. "새 링크로 바꾸기", "링크 끄기", "입금 확인"의 확인 단추는 파란색이다. 어두운 화면용 색과 차트 색을 지웠다.
- 앞뒤 비교: 16개 화면을 390, 768, 1024, 1440px에서 앞뒤로 찍었다. 그중 로그인, 앨범, 멤버, 책 만들기, 공유, 주문, 책장, 계정, 편집기, 첫 화면 등을 390, 768, 1440px 일부에서 나란히 놓고 보았다. 1024px는 찍기만 했다.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 387개, `npm run test:e2e` 119개 모두 통과.
- 버전: tailwind-merge 3.3 → 2.6.2. 3.x는 Tailwind 4용이라 Tailwind 3.4의 포커스 클래스를 지웠다.
- 실기기/실물 검사: 없음.
- 미해결 및 다음 작업: 다음은 7단계 첫 화면.
- 관련 결정 문서: DESIGN_IMPROVEMENT_PLAN.md, DESIGN_SYSTEM.md.

### 2026-12-28 | 휴대폰에서 사진 추가하기, 아이폰 터치, 종이책 선택 칸 없애기
- 목표: 사용자 의견. 휴대폰에서 사진을 추가할 때 고르기와 확대가 어렵다, 아이폰에서 터치가 잘 안 된다, 종이책 허락 칸은 필요 없다.
- 실제 변경 파일: features/memories/(photo-picks, zoomable 새로 만듦, new-memory-form, memory-photos, photo-viewer, sharing-fields, camera, memory-owner-tools), features/editor/book-canvas.tsx, features/friends/(join-form, consent-tools), app/globals.css, tailwind.config.ts, 처리방침과 약관 문구, e2e/iphone.spec.ts, .github/workflows/ci.yml.
- 확인된 결과: 고른 사진이 한 화면에 모두 보이고, 누르면 크게 열려 확대(두 손가락, 두 번 두드리기, 단추), 순서, 빼기를 한다. 앨범의 크게 보기도 같다. 책에서 고른 것은 두 손가락으로 크기를 바꾼다. 새 기록은 종이책에 바로 쓸 수 있고 선택 칸이 없다(ADR-044).
- 아이폰에서 고친 것: 책 위에서 사진을 잡은 동안 화면이 스크롤되지 않게 함, 손가락이 조금 떨려도 누르기로 봄, 터치에서 hover가 켜지지 않게 함, 사진 고르는 칸 전체가 바로 눌림, 두 번 두드려도 페이지가 확대되지 않음.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 387개 통과. 새 e2e 1개는 Playwright의 WebKit(사파리 엔진)에서 iPhone 13 크기로 통과했다. e2e 전체 실행은 120개 중 119개 통과, 1개는 새 기록도 인쇄 허락을 묻는다고 본 예전 테스트라 고쳐서 따로 통과했다.
- 실기기/실물 검사: 없음. 아이폰에서 터치가 안 되던 원인은 코드와 사파리의 알려진 동작으로 추정한 것이다. 실제 아이폰에서 확인해야 한다.
- 관련 결정 문서: DECISIONS.md ADR-044.

### 2026-12-28 | 디자인 개선 7단계: 첫 화면
- 목표: DESIGN_IMPROVEMENT_PLAN.md 7단계(B-03, B-04, B-06, B-08, C-12)와 D-12.
- 실제 변경 파일: app/page.tsx, features/landing/showcase.tsx, features/auth/auth-page.tsx, features/memories/day-list.tsx, scripts/landing-books.ts, lib/licenses.ts, assets/landing/(예시 책 그림, 새 사진 4장, CREDITS.md), e2e/safe-books.spec.ts.
- 확인된 결과: 예시 책 세 권은 앱이 책을 만들 때 쓰는 코드로 만들고 스타일 이름을 적었다(여행 매거진, 모임 클래식, 둘이서 다이어리). 첫 그림과 "같이 모아" 구역의 펼침은 손으로 꾸민 예시다. 되풀이되던 사진 대신 CC0 사진 4장을 넣었다. 마지막 구역은 1440px에서 597px 높이다. 로그인 그림의 작은 책이 사람을 가리지 않는다. 앨범의 사진 묶음은 한 장은 원래 비율, 두 장은 같은 높이, 세 장부터는 첫 장을 크게 보여 주고 빈칸이 없다.
- D-12: 1024×900에서 첫 제목이 네 줄이 되는 것을 확인하고 글자 크기를 화면 폭에도 맞췄다. 1024~1920px의 8개 크기에서 모두 세 줄이다.
- 눈으로 본 화면: 첫 화면 390, 768, 1024, 1440px, 로그인 1440px, 앨범(사진 2, 6, 8장) 390, 1440px.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 387개, `npm run test:e2e` 120개 모두 통과.
- 실기기/실물 검사: 없음.
- 미해결 및 다음 작업: 배포 전에 사용자가 ADMIN.md 16, 17, 18번 SQL을 실행하고 main 병합을 승인해야 한다. 실제 아이폰 확인.
- 관련 결정 문서: DESIGN_IMPROVEMENT_PLAN.md.

### 2026-12-28 | 앨범에 들어오면 모두 공유, 선택 칸 없애기
- 목표: 사용자 요청. 앨범에 올린 사진은 무조건 공유이고 고르는 칸은 두지 않는다.
- 실제 변경 파일: lib/(memories, sharing, books).ts, features/memories, features/friends, features/books, app/(앨범, 멤버, 기록 남기기, 초대, 처리방침, 약관), e2e, docs/(DECISIONS, PRODUCT, DATABASE). lib/consent.ts와 features/memories/sharing-fields.tsx는 지웠다.
- 확인된 결과: 새 기록은 앨범, 책, 종이책, 선물에 모두 들어간다. 참여, 멤버, 기록 남기기, 기록 고치기, 책 만들기에 공유를 고르는 칸이 없다. 예전에 허락하지 않은 기록은 그대로이고 "모두 공유하기" 하나로 연다. 참여 화면과 멤버 화면을 390px에서 눈으로 확인.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 387개, `npm run test:e2e` 121개 모두 통과.
- 실기기/실물 검사: 없음.
- 테스트 간섭: 전체 e2e에서 한 번 실패한 materials 테스트는, 동시에 돌던 테스트가 가짜 서버의 실시간 신호를 모두에게서 껐기 때문이다. 이제 그 앨범의 사람에게만 끈다.
- 미해결 및 다음 작업: DB 변경 없음. 배포 전 할 일은 위와 같다(ADMIN.md 16, 17, 18번, main 병합 승인).
- 관련 결정 문서: DECISIONS.md ADR-045.

### 2026-12-28 | 사진마다 날짜 정하기
- 목표: 사용자 요청. 사진을 추가할 때 사진마다 날짜를 정한다.
- 실제 변경 파일: features/memories/(photo-picks, new-memory-form).tsx, e2e/adding.spec.ts.
- 확인된 결과: 고른 사진의 아래쪽(사진 위에 겹침, 10장이 한 화면에 들어오게)과 크게 보기 위쪽에 그 사진의 날짜가 있고, 누르면 기기의 달력이 열린다. 한 장을 바꿔도 다른 사진에 보이던 날짜는 그대로다. 날짜가 다르면 날짜별 기록으로 나뉘고, "하루의 기록으로 묶기"도 된다. 이미 올린 기록을 고칠 때는 전처럼 기록 전체의 날짜 하나를 바꾼다. 390px 화면을 눈으로 확인.
- 실행한 명령과 결과: lint, typecheck, build 통과. `npm test` 387개, `npm run test:e2e` 121개 모두 통과.
- 실기기/실물 검사: 없음. 실제 아이폰과 갤럭시에서 달력이 열리는지 확인해야 한다.
- 미해결 및 다음 작업: DB 변경 없음.
- 관련 결정 문서: 없음.
