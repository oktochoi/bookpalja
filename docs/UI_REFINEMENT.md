# UI 다듬기 — 감사와 계획
2026-12-28 | 근거: 사용자의 UI/UX REFINEMENT 지침. 새 기능보다 완성도, 정보 구조, 일관성을 먼저 한다.

방향: 사진과 책이 주인공, 따뜻한 종이색, 절제된 글자, 차분하고 장난기 있는 함께 만들기. 아이보리·잉크·코발트는 유지한다.

## 1. 감사 결과
| 화면 | 문제 | 단계 |
|---|---|---|
| 랜딩 | 사진 자리에 만화 그림, 3칸 기능 소개, 파란 띠, CTA 이름이 서로 다름, FAQ가 화면의 1/5 | 1 완료 |
| 편집기 | 인쇄 확인이 늘 떠 있음 | 1 완료 |
| 편집기 | '가운데 점선이 접는 선이에요…'와 '사진이나 글을 끌어서…'가 늘 떠 있음 | 2 완료 |
| 편집기 | 도움말을 여는 곳이 없음. 접는 선은 끌 수 없고 안전 여백만 끌 수 있음 | 2 완료 |
| 편집기 | 아이콘 단추가 브라우저 기본 title에 기대어 설명이 늦고 터치에서는 안 보임 | 2 완료 |
| 책장·앨범 | 알림, 요청, 나만 보기, 초대 권유가 모두 색 상자라 사진보다 먼저 보임 | 3 완료 |
| 앨범 | 위쪽 단추 셋과 아래쪽 '친구에게 링크 보내기'가 같은 일을 되풀이함 | 3 완료 |
| 공유·친구·주문 | 구역마다 radius 20 흰 카드, 긴 설명문 | 4 완료 |
| 가입·로그인 | 옆 그림이 단색 표지라 제품을 보여 주지 않음 | 4 완료 |

공통 컴포넌트
- `Button`의 기본 높이가 36px이라 화면마다 `h-11`(81곳)과 `h-12`(51곳)를 다시 적는다. 크기를 44/48/56으로 정하고 없앤다.
- 모서리가 6·8·10·12·20px로 섞여 있다. 조작부 10, 창 16, 종이 2로 줄인다.
- `<dialog>` 여덟 곳이 열기·닫기·배경을 각자 구현한다. Dialog 하나로 합친다.
- 편집기의 `Icon`과 `Tool`이 같은 단추다. IconButton으로 합치고 Tooltip을 붙인다.
- Toast가 없다. 결과를 화면 위 띠나 글로 알린다. → `toast()`(3단계). 끝난 일은 Toast, 답이 필요한 오류는 그 자리에 둔다.
- 스타터의 안내용 컴포넌트(hero, tutorial, 로고, 배포 단추 등)가 남아 있다. 쓰이지 않는 것을 확인하고 지웠다.

## 2. 계획
1. **랜딩, 인쇄 확인** (완료)
2. **편집기 안내** (완료): 상시 설명문 제거, 위쪽 도움말 단추와 Help Panel(조작법, 인쇄 가이드), 접는 선·안전 여백·재단선 보기 설정, 첫 사용 안내 한 번, Tooltip. 공통 Button·IconButton·Dialog도 함께 정리한다.
3. **편집기·책장·앨범** (완료): 종이를 더 넓게, 커서와 이름표를 작게, 알림 상자를 한 줄로, 겹치는 단추 정리, Toast, 휴대폰 Bottom Sheet.
4. **나머지** (완료): 가입, 초대, 친구, 기록, 공유, 주문, 관리자.
5. 390·768·1440px 확인, 기능과 권한 회귀 테스트. (Chrome에서 완료, 실기기는 배포 뒤)

가이드와 협업 표시는 책 데이터에 넣지 않으므로 PDF에 나오지 않는다. 2단계에서 가이드를 켜도 저장할 변경이 생기지 않는 것을 테스트로 확인했다.

## 3. 1단계 Before / After
| | Before | After |
|---|---|---|
| 1440px | ![](ui/index-before-1440.webp) | ![](ui/index-after-1440.webp) |
| 390px | ![](ui/index-before-390.webp) | ![](ui/index-after-390.webp) |

## 4. 2단계 Before / After
| | Before | After |
|---|---|---|
| 1440px | ![](ui/editor-before-1440.webp) | ![](ui/editor-after-1440.webp) |
| 768px | ![](ui/editor-before-768.webp) | ![](ui/editor-after-768.webp) |
| 390px | ![](ui/editor-before-390.webp) | ![](ui/editor-after-390.webp) |

도움말: ![](ui/editor-help-1440.webp)

## 5. 3단계 Before / After
| | Before | After |
|---|---|---|
| 앨범 1440px | ![](ui/album-before-1440.webp) | ![](ui/album-after-1440.webp) |
| 앨범 390px | ![](ui/album-before-390.webp) | ![](ui/album-after-390.webp) |
| 함께 편집 1440px | ![](ui/collab-before-1440.webp) | ![](ui/collab-after-1440.webp) |
| 휴대폰 시트 390px | ![](ui/sheet-before-390.webp) | ![](ui/sheet-after-390.webp) |

## 6. 4단계 Before / After
| | Before | After |
|---|---|---|
| 로그인 1440px | ![](ui/login-before-1440.webp) | ![](ui/login-after-1440.webp) |
| 책 공유 1440px | ![](ui/share-before-1440.webp) | ![](ui/share-after-1440.webp) |
| 친구 390px | ![](ui/friends-before-390.webp) | ![](ui/friends-after-390.webp) |
| 주문 1440px | ![](ui/order-before-1440.webp) | ![](ui/order-after-1440.webp) |
| 주문 관리 390px | ![](ui/admin-before-390.webp) | ![](ui/admin-after-390.webp) |
