# DATABASE — 도메인 및 RLS 설계
2026-12-27 | 논리 모델. 실제 SQL은 supabase/migrations/ 기준이며 profiles, albums, album_members, assets, memories, memory_assets, books, album_invites, print_orders, print_file_opens, shared_books, gift_links, gift_readers, book_changes, text_locks까지 작성(books 이후는 실제 Supabase 적용 확인 전)

## 모델
Auth user는 auth.users.id를 사용, profiles.id와 1:1. 모든 개인 자료는 UUID, 생성/수정 시각 UTC, 필요한 곳 revision 및 schema version. 삭제는 고지된 정책에 따라 처리. 사진과 편지는 DB binary/Base64 금지.

| 테이블 | 핵심 필드 / 관계 |
|---|---|
| profiles | id(FK auth.users), display_name, avatar_asset_id nullable |
| albums | id, owner_id, title, cover_color, purpose, custom_category, cover_style, cover_layout, cover_photos, status, closes_on |
| album_members | album_id, user_id, role(owner/member), status(pending/approved/rejected/revoked), approved_at, unique(album_id,user_id) |
| album_invites | id, album_id, token_hash unique, expires_at, revoked_at, max_uses, used_count |
| memories | id, album_id, author_id, caption, occurred_on(date nullable), visibility(private/members), state(draft/published/deleted), revision, digital_consent, print_consent |
| memory_revisions | id, memory_id, revision, immutable caption/date/visibility/asset references; consent 변경은 현재 적용 정책과 별도 기록 |
| assets | id, album_id, uploader_id, object_key, thumbnail_key, mime, byte_size, width, height, sha256 optional, status |
| memory_assets | memory_id, asset_id, position, unique(memory_id,position); same album 제약 |
| books | id, album_id, creator_id, title, cover_spec jsonb, state, current_version_id nullable |
| pages | id, book_id, sort_order, author_id, template_version_id, layout jsonb, revision |
| page_sources | page_id, memory_revision_id, position; 동일 album의 consented 기록만 |
| page_revisions | id, page_id, revision, layout jsonb |
| templates / template_versions | id, key, content_schema, version, layout_schema, active |
| themes / theme_versions | id, key, version, style_tokens, active |
| book_versions | id, book_id, version_no, frozen_manifest jsonb, print_spec_version, created_by, created_at |
| exports | id, book_version_id, format(digital/print_interior/print_cover), spec_version, object_key, status, byte_size, error_code, unique(version,format,spec) |
| gift_links | id, book_version_id, token_hash, expiry, revoked_at, optional verified recipient binding |
| orders | id, buyer_id, book_version_id, status, currency, total_amount, delivery_fields restricted, tracking_no nullable |
| order_items | id, order_id, product_snapshot, quantity, unit_amount |
| consent_events | id, memory_id, user_id, consent_scope, value, occurred_at, policy_version |

- 책은 승인된 멤버 누구나 만들고(ADR-017), 바뀌면 비공개 Realtime 채널 `book:{id}`로 신호만 보낸다.
- 앨범의 책은 승인된 멤버가 read_album_book 함수로 지금 모습을 본다. '나만 보기'와 동의 없는 기록은 함수가 뺀다. 고치기는 멤버 누구나 change_book으로만 한다(ADR-018).
- book_changes에는 바뀐 펼침면 id만 남기고 최근 500번까지 이어받을 수 있다. 앨범을 떠난 사람의 책은 트리거가 방장에게 넘긴다.
- albums.room은 접속자 채널의 방 번호이고 누가 떠나면 바뀐다. text_locks는 지금 쓰는 중인 글상자이며 20초 뒤 만료된다(ADR-019).
- 현재 SQL과 표의 차이: book_versions 대신 책마다 하나인 shared_books(공유한 모습의 JSON과 사진 id 목록)를 쓰고, gift_links는 책당 한 줄이며 연 사람은 gift_readers에 남는다(ADR-014). memories에는 state가 없고 memory_revisions·consent_events도 없다. books는 document(jsonb)에 모든 쪽을 담으며 pages 계열 표가 없다. album_invites는 앨범당 한 줄이고 횟수 제한이 없다(ADR-012). assets는 object_key 대신 `<asset id>/print.jpg, view.webp, thumb.webp` 고정 경로를 쓴다. 이유는 DECISIONS.md ADR-011.
- 초기 SQL은 필요한 테이블부터 단계적으로 작성. 실제 테이블명 고정 후 DB generated TypeScript types 사용.
- memberships는 owner 포함, owner transfer는 MVP 제외. book은 album에 종속. 기록 작성 권한과 책 제작/순서/확정 권한 분리.
- 기록 조회/정렬은 album_id, occurred_on, created_at 인덱스. FK와 unique/check constraint로 상태·크기·권한 관련 무결성 강제.
- RLS 정책만으로 참조 무결성과 동의가 완전하지 않으므로 privileged 서버 트랜잭션 또는 안전한 DB 함수로 확정. security definer 함수는 search_path 고정, 최소 권한, 호출자 확인, 필요 없는 execute 권한 회수.

## 상태
- album: OPEN / CLOSED / ARCHIVED (책 확정과 독립)
- member: pending → approved/rejected; approved → revoked
- memory: draft → published → deleted; visibility separate. 공개 기록 수정은 새 revision.
- book: DRAFT → FINALIZED / ARCHIVED. 확정 버전은 고정; 새 제작·수정은 새 draft/version. 출력 실패가 확정을 되돌리지 않음.
- export: pending → processing → ready/failed, failed → retry
- order: PENDING → PAID → PRINTING → PACKED → SHIPPED → DELIVERED, 취소/실패/환불 분기. 현재 payment 상태는 서버 검증.

## RLS 매트릭스
| 데이터 | 방장(승인) | 승인 기여자 | 미승인/외부인 | 수신자 |
|---|---|---|---|---|
| 앨범 | 조회/수정 | 조회 | 제한 초대 정보만 | 없음 |
| 기록 공개 | 조회/자기 것 수정 | 조회/자기 것 수정 | 없음 | 없음 |
| 비공개/초안 | 본인의 것만 | 본인의 것만 | 없음 | 없음 |
| 멤버/초대 | 승인/폐기 | 본인 상태, 필요한 공개 명단 | 본인 요청 | 없음 |
| 책 초안 | 생성/구성/확정 | 권한이 부여된 초안 조회, 자기 페이지 내용만 수정 | 없음 | 없음 |
| 확정본 | 인가된 열람 | 독자 정책에 따라 | 없음 | 유효한 별도 열람 권한만 |
| assets/exports | 상위 객체의 권한을 따른다 | 동일 | 없음 | 확정본에 포함되고 승인된 파일만 |
| orders | 본인 주문만. 인쇄 파일은 관리자만 | 본인 주문만 | 없음 | 인증된 구매자만 |
| print_file_opens | 관리자만 | open_print_file만 | 없음 | 관리자가 파일을 받은 기록 |

관리자 권한은 일반 profile의 임의 필드가 아닌 서버 관리 권한에서 검증. 담당 범위 내 주문 및 인쇄 파일에만 접근/감사 로그. 비공개 기록의 임의 열람 금지.
- 책 제작 및 인쇄 포함은 기록 소유자가 명시적으로 동의한 scope에서만. 기억 원본의 비공개/권한 취소/동의 철회는 새 생성 및 미확정 책에서 즉시 제외 또는 재검수. 이미 전달한 PDF/책 회수는 불가능할 수 있으므로 고지; 기존 확정본의 온라인 접근 철회/보존/주문 처리 정책은 출시 전 확정.
- 자산 URL은 임의 asset_id 요청이 아니라 현재 상위 권한과 연결된 컨텍스트로 제공. 서명 URL 발급 후 TTL 동안의 접근 한계 고지 및 짧은 TTL 사용.

## 테스트
방장 A, 승인 B, 미승인 C, 다른 앨범 D, 수신자 E, 운영자 F. 직조회/REST/Storage signed URL 경로 모두 검증. B의 A기록 수정 실패, C/D의 조회/자산 실패, E의 원본 앨범 접근 실패, 비공개 기록/동의 누락 페이지 출력 차단, revoke 후 새로운 URL 발급 차단, revision conflict, 초대 max use race, 확정 snapshot 불변, 주문 가격 조작 실패. 성공 경로도 테스트한다.

## 책 요소의 종류 (20261228060000)
`books.document`의 요소는 image, text, stroke, shape 네 가지다. `public.book_part_types()`가 목록을 정하고 `change_book`이 그 밖의 것을 거절한다. shape은 도안 번호·색·선 굵기만 가지며 사진이나 기록과 이어지지 않으므로 동의 확인 대상이 아니다.

## 앨범 표지 (20261228090000)
- `purpose`는 12가지로 늘었고 값 이름은 그대로 쓴다(별도 category 열을 만들지 않음). `custom_category`(20자)는 purpose가 other일 때만 있다. `cover_color`는 12가지다. 예전 값은 모두 유효하고 예전 앨범은 `cover_style = 'classic'`이다.
- `cover_photos`는 이 앨범의 assets id 배열(최대 4)이다. 디자인마다 사진 수가 정해져 있고 check로 강제한다: classic 0, photo·polaroid·full 1, collage 2~4, custom은 배치에 따라 0 또는 1. `cover_layout`은 custom에만 있다.
- 세 열은 앱에서 직접 쓸 수 없다. 방장만 `set_album_cover`로 한 번에 바꾸며, 본인이 이 앨범에 올린 ready 사진만 받는다.
- 표지 사진은 다른 사진처럼 비공개 버킷에 있고 승인된 멤버만 읽는다. 표지에서 빠지면 다시 올린 사람만 본다. 표지에 쓰는 동안은 지울 수 없다. `invite_info`는 바꾸지 않아 초대 링크에는 이름과 색만 나온다.
- 표지 사진은 기록이 아니므로 책이나 인쇄에 쓸 수 없다. 책에는 기록의 동의를 거친 사진만 들어간다.
- 화면은 `album_cover_styles()`를 물어보고, 없으면 예전 4색·4분류만 보여 준다.
- 표지를 저장하면 앞 표지에만 있던 사진과, 올렸지만 쓰지 않은 사진을 지운다. 기록이나 표지에 쓰는 사진은 Storage 정책이 거절하므로 남는다.

## 판매와 결제 (20261230000000)
- `shop_settings`(한 줄, 가격표), `print_payments`(토스 결제, 함수만 씀), `print_order_events`(처리 기록, trigger만 씀), `private.server_keys`(서버 열쇠의 해시). 돈의 규칙은 `private.guard_order`, `begin_payment`, `record_payment`, `begin_refund`에 있고 어기면 `PT409`. PAYMENTS.md 4장.

## 사람: 초대 링크, 소식, 탈퇴 (20261231000000)
- `album_invites.link`: 8글자 링크. 방장만 읽는다. 이름을 token으로 하지 않은 까닭은 `invite_info(token)`처럼 매개변수와 이름이 같으면 SQL 함수에서 열이 이기기 때문이다.
- `album_members`가 바뀌면 `person:<user id>` 비공개 채널에 빈 신호를 보낸다. 자기 채널만 들을 수 있다. 참여 요청은 방장과 본인에게만 간다. 보내지 못해도 승인은 그대로 된다.
- 탈퇴는 세 단계이고 각각 다시 해도 된다: `close_account()`(앨범 넘기기, 내 것 삭제, 남은 파일 목록) → Storage에서 파일 삭제 → `delete_account()`(`auth.users` 삭제). 진행 중인 주문이 있거나 파일이 남으면 `PT409`. 지울 파일은 `private.discarded_photos`에 적어 두며 본인만 지울 수 있다.
- 함께 쓰던 앨범은 계정이 있는 친구 가운데 먼저 들어온 사람이, 없으면 게스트가 이어받는다. 주문은 `orderer_id`를 비우고 남긴다.

## 하루 제한 (20261229000000)
- assets 500, memories 500, albums 30, books 50, print_orders 20. 24시간 안에 만든 줄을 `private.limit_per_day` trigger가 세고, 넘으면 `PT429`로 거절한다(PostgREST가 HTTP 429로 답함). 지운 줄은 세지 않는다. 동시에 보낸 요청은 몇 개 더 들어갈 수 있다.
- 주문하지 않은 인쇄 파일도 쌓일 수 있어 `orders` 저장소에 하루 30개 제한을 restrictive 정책으로 더했다.

## 허락과 선물 링크 (20270101000000_consent.sql)
- `memories.gift_consent`: null이면 앨범과 선물을 한 안내로 묻던 때의 기록이다(그때의 답대로 다룬다). `private.giftable_*`가 선물용 판단이고, 앨범 안의 책은 전처럼 `private.usable_*`를 쓴다. 사진 파일도 `private.in_shared_book`에서 같은 판단을 거친다.
- `album_members.print_default`, `gift_default`: 참여할 때의 답. 새 기록의 처음 값일 뿐 기록의 허락이 아니다. 인쇄는 이제 묻지 않아 화면이 항상 true를 보낸다(ADR-044). `set_my_defaults`로만 바꾼다.
- `gift_links.maker_id`, `ended_at`, `end_reason(maker/owner/left)`: 끝난 링크는 줄을 지우지 않고 연 사람만 지운다. 새 링크를 만들면 새 사람으로 덮어쓴다.
- `print_asks(book_id, memory_id)`: 인쇄 허락 요청. `ask_to_print`, `asked_of_me`, `answer_print_ask`로만 바뀌고, 묻거나 받은 사람만 읽는다.
- `gift_asks(book_id, memory_id)`: 선물 허락 요청. `ask_for_gift`, `gifts_asked_of_me`, `answer_gift_ask`로만 바뀌고, 묻거나 받은 사람만 읽는다. 앨범을 나가면 지워진다.
- `album_members.answer`: 방장이 거절했으면 `rejected`, 내보냈으면 `removed`. 스스로 나갔거나 다시 요청하면 비운다. 본인은 `my_answers`로 읽고 `forget_answer`로 닫는다.
- `print_orders_consent` trigger: 책에 인쇄 허락이 없는 기록이 있으면 `PT409 no print consent`.

## 새 기록 알림 (20270101010000_album_news.sql)
- 기록이 생기거나 바뀌거나 지워지면 같은 앨범의 승인된 다른 멤버에게 `person:<uid>` 채널로 빈 신호를 보낸다. 한 명령에 한 번이다. 화면이 권한대로 다시 읽는다. 나만 보는 기록은 신호를 보내지 않는다.
- `private.album_visits`: 앨범을 마지막으로 본 때. 앱에서 직접 읽을 수 없고, 다른 멤버도 볼 수 없다.
- `see_album(앨범)`은 본 때를 적고, `album_news()`는 그 뒤에 다른 멤버가 올린 기록 수를 앨범마다 돌려준다.
- 되돌리기: `supabase/rollback/20270101010000_album_news.sql`. 기록은 바뀌지 않는다.

## 빈 액자 (20270101020000_empty_frames.sql)
- `private.without_empty_frames(전, 후)`: 사진이 빠진 묶음(`groupId`)에 도형만 남으면 그 도형도 뺀다. 글, 손글씨, 다른 사진이 남은 묶음은 그대로 둔다. `usable_elements`, `album_elements`, `giftable_elements`의 마지막에서 부르므로 편집, 멤버가 보는 책, 선물, 책장 표지에 모두 적용된다. 저장된 책은 다음 저장 때 바뀐다.
- 전에 이미 남은 빈 액자는 바꾸지 않는다. 앱의 `emptyFrames`(`lib/print/check.ts`)가 찾아 주문과 공유 화면에서 알린다.
- 되돌리기: `supabase/rollback/20270101020000_empty_frames.sql`. 이미 빠진 액자는 돌아오지 않는다.

## 기록의 사진 바꾸기 (20270101030000_memory_photos.sql)
- `change_memory(기록, 고치기 시작한 revision, 사진 목록, 글, 날짜, 공개, 허락 셋)`: 글과 사진을 한 번에 바꾸고 새 revision을 돌려준다. 그 사이 다른 곳에서 고쳤으면 아무것도 바꾸지 않고 null이다. 쓴 사람만 부를 수 있고, 사진은 그 앨범에 본인이 올려 끝난 것이며 다른 기록에 없는 것만 받는다(최대 10장).
- 빠진 사진의 파일과 `assets` 행은 저장된 뒤에 앱이 지운다. 사진을 바꾸지 않은 수정은 예전처럼 `memories`를 직접 고치므로 이 SQL이 없어도 된다.
- 되돌리기: `supabase/rollback/20270101030000_memory_photos.sql`. 이미 바꾼 기록은 그대로다.
