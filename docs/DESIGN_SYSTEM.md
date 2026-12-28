# DESIGN SYSTEM — Playful Editorial
2026-12-27 | 시각 디자인 기준, 테스트 전

## 아트 디렉션
사진의 감정과 종이의 따뜻함이 중심. 독립서점/인쇄 브랜드 + 창작의 재미. 서비스의 조작부는 깔끔하고 기록·포토북 자체는 개성 있게. 빈 공간, 좋은 타이포, 실물 샘플 사진. 과한 SaaS 대시보드, 글래스, 카드 안 카드, 과도한 동그라미·배지·그라데이션 금지. 실제 제품 사진을 우선 사용하며 아직 없다면 예시임을 표시한다. 업로드 사진을 AI로 자동 변경하지 않는다.

## 색상 (CSS semantic tokens)
| 변수 | 값 | 역할 |
|---|---|---|
| --background | #FAF7F0 | 크림, 기본 배경 |
| --foreground | #27252D | 본문 |
| --surface | #FFFFFF | 입력/모달/작업 영역 |
| --primary | #3B51CE | 브랜드 블루, 주 CTA |
| --primary-strong | #2E41AD | hover/pressed |
| --secondary | #E7EAFA | selected background |
| --peach | #F6D8BA | 브랜드 Secondary, 따뜻한 구역 |
| --desk | #EBE4D8 | 종이가 놓이는 바닥 |
| --sand / --sand-muted / --sand-line | #EEEBE4 / #66645E / #D5D1C8 | Footer와 첫 화면의 모래색 구역 / 글자 / 구분선 |
| --primary-foreground | #FFFFFF | CTA 글자 |
| --muted-foreground | #6D6870 | 보조 글자 |
| --border | #E5DED1 | 구분선 |
| --input | #8C8679 | 입력칸과 사진 넣는 자리의 테두리. 흰 바탕과 크림에서 3:1 이상 |
| --coral | #EBA89C | 감성적 포인트 |
| --butter | #F4C86B | 따뜻한 포인트 |
| --sage | #9CAB91 | 차분한 포인트 |
| --success | #397451 | 저장/완료 |
| --warning | #9A6700 | 주의 |
| --error | #B42318 | 오류 |
- 보조색은 책 디자인/작은 장식 위주. 밝은 색 배경에 흰색 본문 금지. 상태는 텍스트·아이콘 함께. focus ring과 대비(WCAG AA 목표) 실측.

## 글꼴
UI는 Wanted Sans, 정해진 큰 제목은 카페24 써라운드(`components/display-font.ts`)를 쓴다. 이름, 로고, 색의 기준은 BRAND.md. 책에는 `lib/print/fonts.ts`의 10종(ADR-023)을 쓴다. 새 글꼴은 라이선스 원문, PDF 포함 허용, 글자 수를 확인한 뒤 더한다.
| 역할 | 클래스 | 크기 |
|---|---|---|
| 첫 화면의 큰 제목 | `text-display`, `lg:text-display-lg` | 34px, 1024px부터 56px |
| 페이지 제목 | `PageTitle`(`text-title`, `lg:text-title-lg`) | 28px, 1024px부터 36px |
| 구역 제목 | `text-lg`, `text-xl`, `text-2xl` | 18, 20, 24px |
| 본문 | `text-base` | 16px |
| 단추, 보조 글 | `text-sm` | 14px |
| 도구 이름 | `text-xs` | 12px |
첫 화면의 맨 위 제목만 화면 높이에 맞춰 따로 정한다. 사람이 지은 이름(앨범, 책)은 `PageTitle own`으로 UI 글꼴을 쓴다. 제목 크기를 더하면 `lib/utils.ts`에도 이름을 적는다. 크기를 px로 직접 적지 않는다.
본문 line-height 1.5~1.7, 제목 1.15~1.3부터 검토. 방대한 문구 대신 실제 내용을 보여준다.

## 레이아웃 및 상태
- 4px 그리드, 여백 8/12/16/24/32/48/64px. 단추 높이 44(기본)·48(`lg`)·56(`xl`)px, 입력 48px, 터치 타깃 최소 44px. 화면의 주요 CTA는 pill, 다른 조작부 radius 10, 카드 12, 창 16, 종이 2~4px.
- 모바일 좌우 20px, PC max-width 1280px, 1/2/3열은 화면 크기와 사진 비율 기준. 390px 모바일, 768px 태블릿, 1440px PC로 리뷰.
- 주 CTA 화면당 하나를 기본으로. 흰 배경에 명확한 secondary, destructive는 오류색과 확인 단계. 로딩 skeleton, 빈 상태, 오류 retry, 비활성 reason, 저장중/저장됨/실패 표시.
- 아이콘 Lucide 후보 20~24px, 의미 있는 라벨. 호버 외에도 터치/키보드 가능. 일반 모션 150~250ms, 책 넘김·기록 추가만 특별한 모션, prefers-reduced-motion.
- 사진 카드는 실제 촬영 비율을 보존하고 크롭은 미리보기만. 업로드 진행, 이미지 실패 및 재시도 표시. 앨범의 사진은 `PrivatePhoto`, 책 속 사진은 `DrawnPhoto`(`components/private-photo.tsx`)로 그린다. 실패하면 한 번 저절로 다시 부르고, 그래도 안 되면 원래 크기의 자리를 지키며 화면 위에 "다시 불러오기"가 나온다.
- 랜딩: 펼친 포토북 hero, 짧은 한 줄, CTA '시작하기'. 기능을 아이콘 카드로 나열하지 않는다. 예시 책은 `npm run landing:books`로 앱의 렌더러가 만든다. 타임라인은 날짜별 사진과 짧은 글, '+' 기록 CTA. 내 공간과 포토북 구분.
- 책 스타일을 고르는 화면의 그림도 앱의 렌더러가 만든다. `lib/print/themes.ts`, `covers.ts`, `page-layouts.ts`를 고치면 `npm run templates:samples`로 다시 만든다.
- 책의 단위는 마주 보는 두 쪽이다. 높이가 비슷한 사진은 윗선을, 다르면 아랫선을 맞추고, 글만 있는 쪽은 맞은편 사진의 윗선에서 시작한다(`levelled`). 좁은 사진은 바깥 여백에 붙인다. 줄 종이의 글은 줄 위에 앉는다(`onLines`). 매거진은 기록마다 첫 사진을 크게 놓는다. 이 규칙은 새로 만드는 책에만 쓰고 이미 만든 책은 옮기지 않는다.
- 휴대폰(768px 미만)의 편집기와 미리보기는 한 쪽으로 열리고 "펼침"을 고를 수 있다. 고른 것의 도구 줄은 책 위에 띄우지 않고 책 아래 쪽 넘김 자리에 놓는다. 도구를 고르거나 글을 쓰면 열린 시트는 닫힌다. 한 쪽 미리보기는 두드리면 두 배로 커지고, 펼친 미리보기는 밀어서 넘긴다.
- 편집기에서 새로 넣는 쪽, 글, 편지는 그 책의 종이와 글꼴로 시작한다. 템플릿은 비어 있지 않은 쪽에서 "다시 배치하기"와 "위에 더하기"를 고른다. 다시 배치해도 글의 내용은 바뀌지 않는다.
- 에디터: 모바일 slot input+하단 도구, 태블릿 펜, PC 왼쪽 도구/중앙 종이/오른쪽 속성/아래 쪽 목록. 준비되지 않은 도구는 보여주지 않는다. 페이지와 앱 도구를 시각적으로 분리. 결과물 영역에 UI 크롬 금지.
- Footer는 `components/site-footer.tsx` 하나다. `AppShell`에 기본으로 붙고, 책을 보거나 작업하는 화면은 `footer={false}`로 뺀다. 고정하지 않으며 내용이 짧으면 화면 맨 아래에 놓인다. 읽는 페이지는 `components/info-page.tsx`를 쓴다.
- 창은 `components/ui/dialog.tsx`의 `Dialog`(ask·pick·side·full)와 `ConfirmDialog`만 쓴다. 아이콘만 있는 단추는 `IconButton`, 설명은 `data-tip`과 `TooltipLayer`. 높이와 굵기를 화면에서 다시 적지 않는다.
- 키보드 포커스는 `app/globals.css` 한 곳에서 정한다(파란 선 2px, 2px 띄움). 화면에서 다시 적지 않는다. 어두운 바탕에서만 색을 바꾼다.
- 입력은 `Input`, `TextField`, `TextArea`, `SelectField`를 쓰고, 그 밖의 칸은 `field`(`components/ui/input.tsx`)를 쓴다.
- 여럿 가운데 고르는 것은 `chip`, 보이는 내용을 바꾸는 것은 `Tabs`(`components/ui/choice.tsx`). 글 링크는 `textLink("strong" | "quiet")`, 돌아가기는 `BackLink`(`components/ui/text-link.tsx`).
- 확인 창의 빨간 단추는 잃으면 되찾을 수 없는 일에만 쓴다. 다시 할 수 있는 일은 `tone="default"`.
- 아이폰: hover는 마우스가 있을 때만 쓴다(`hoverOnlyWhenSupported`). 파일을 고르는 칸은 입력이 라벨 전체를 덮는다(`FILE_OVER`). 사파리는 SVG 안쪽의 `touch-action`을 믿을 수 없으므로, 책 위에서 무언가를 잡고 있는 동안은 `touchmove`를 막아 화면이 움직이지 않게 한다. 손가락의 떨림은 10px까지 누르기로 본다.
- 크게 보는 사진은 `Zoomable`을 쓴다. 두 손가락, 두 번 두드리기, 단추로 확대한다. 책에서 고른 것은 두 손가락으로 크기를 바꾼다.
- 편집기에는 사용법을 늘 띄우지 않는다. 사용법은 도움말, 결과는 알림에만 둔다. 처음 여는 사람에게도 안내 띠를 띄우지 않는다.
- 공통 컴포넌트 Button, TextField, Modal, Toast, EmptyState, PhotoTile, MemoryCard, AlbumCard, BookCover, TemplateCard, BottomToolbar, SaveStatus, InviteGate, ProgressIndicator.

## 테마 및 템플릿
기본 3종: 인생샷(사진1+한줄), 추억 네컷(사진4), 그때 못했던 말(편지). 출시 확대 5종: 우정 상장, 추억 인터뷰, 너의 프로필, 내가 그린 너, 10년 뒤 우리. 필름로그(필름/아이보리), 하이틴(코발트/핑크/버터), 문학책(세리프/여백)의 3테마를 레이아웃과 분리. 8×3 최대 24조합은 품질 검증 후 노출.
- 기본 사진 선택/텍스트 슬롯 작성, 나중에 스티커·손글씨·배경·이동/회전/크기 조절. 템플릿 변경으로 내용 손실되면 확인.
- A5 비율, 넘침/안전 영역 표시. 원본 텍스트와 스타일 ID 및 글꼴 버전으로 PDF와 동일 렌더링.
- 기본 스티커는 자체 또는 허락된 자산; 저작권이 있는 캐릭터·게임 로고 임의 복제 금지.

## 레퍼런스 (영감, 복제 금지)
- Artifact Uprising https://www.artifactuprising.com/ — 제품 사진, 여백, 실물책
- OIMU https://oimu-seoul.com/ — 독립 출판·인쇄물 감각
- Canva https://www.canva.com/ — 템플릿 탐색 및 편집
- Zinnia https://www.pixiteapps.com/ — 스티커와 손글씨 경험
- Kudoboard https://www.kudoboard.com/ — 공동 참여와 선물
현재 참고 대상이며 직접적인 UX 효과를 검증한 자료는 아님.
