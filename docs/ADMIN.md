# ADMIN — 주문과 관리자
2026-12-27

## 1. 처음 한 번 설정하기
1. Supabase SQL Editor에서 `supabase/migrations/20261227180000_print_orders.sql`을 실행한다. 앞의 세 migration이 먼저 적용되어 있어야 한다.
2. 관리자로 쓸 계정으로 서비스에 가입한 다음, SQL Editor에서 이메일만 바꿔 실행한다. 이메일은 저장소에 남기지 않는다.
   ```sql
   insert into private.admins (user_id)
   select id from auth.users where email = '관리자@example.com';
   ```
   한 줄이 추가됐는지 확인한다. 그만둘 때는 같은 조건으로 `delete from private.admins where user_id = (...)`.
3. 다시 접속하면 화면 위쪽에 ‘주문 관리’가 보인다. 주소는 `/admin`.
4. 이어서 `supabase/migrations/20261227210000_shared_books.sql`을 실행한다. 책 공유와 선물 링크에 필요하다. 없으면 터미널에 `PGRST202 ... shared_shelf` 오류가 보인다.
5. 이어서 `supabase/migrations/20261227230000_album_books.sql`을 실행한다. 앨범 친구가 책을 바로 보는 데 필요하다.
6. 이어서 `supabase/migrations/20261227233000_live_books.sql`을 실행한다. 멤버가 책을 만들고, 열린 책이 새로고침 없이 바뀌는 데 필요하다.
7. 이어서 `supabase/migrations/20261227235000_shared_editing.sql`을 실행한다. 함께 고치기에 필요하다. 새 앱 코드와 같은 때에 적용한다. 이 SQL이 없으면 새 앱에서 책을 열 수 없고, 적용하면 이전 앱에서 책을 열 수 없다.
   - 바꾸기 전 책은 `private.books_before_v3`에 남는다. 책들이 잘 열리는지 확인한 다음 `drop table private.books_before_v3;`로 지운다. 지운 글과 사진 정보가 그 안에 남아 있으므로 오래 두지 않는다.
   - 문제가 있어 이전 앱으로 돌아가야 하면 `supabase/rollback/20261227235000_shared_editing.sql`을 실행한다. 그동안 고친 내용은 남는다.
8. 이어서 `supabase/migrations/20261228000000_presence.sql`을 실행한다. 접속자·커서 표시와 글상자 잠금에 필요하다. 없으면 새 앱에서 책이 저장되지 않는다. 되돌릴 때는 이 SQL의 rollback을 7번보다 먼저 실행한다.
9. 이어서 `supabase/migrations/20261228030000_admin_only_pdf.sql`을 실행한다. PDF를 관리자만 받게 한다. 새 앱 코드와 같은 때에 적용한다. 둘 중 하나만 바뀌면 주문 신청이 실패한다. 되돌릴 때는 이 SQL의 rollback을 가장 먼저 실행한다.
10. 이어서 `supabase/migrations/20261228060000_materials.sql`을 실행한다. 스티커, 테이프, 도형, 배경에 필요하다. 적용하기 전에는 편집기에 '꾸미기'가 보이지 않고 나머지는 그대로 동작한다. 실행한 뒤 편집 화면을 새로고침한다.
11. 이어서 `supabase/migrations/20261228090000_album_covers.sql`(앨범 표지)과 `supabase/migrations/20261229000000_daily_limits.sql`(하루 제한)을 실행한다. 하루 제한은 없어도 앱이 그대로 동작한다.
12. 이어서 `supabase/migrations/20261230000000_paid_orders.sql`을 실행한다. 가격표, 결제, 환불, 처리 기록에 필요하다. 적용하기 전에는 지금처럼 신청만 받는다. 되돌리면 결제와 환불 기록이 지워지므로 판매를 시작한 뒤에는 rollback을 실행하지 않는다.
13. 이어서 `supabase/migrations/20261231000000_people.sql`을 실행한다. 짧은 초대 링크, 참여 요청·승인의 자동 갱신, 회원 탈퇴에 필요하다. 적용하기 전에는 예전처럼 긴 링크가 만들어지고, 새로고침해야 보이고, 탈퇴는 실패 안내가 나온다. 이미 보낸 긴 링크는 기한까지 그대로 열린다.
14. 이어서 `supabase/migrations/20270101000000_consent.sql`을 실행한다. 선물과 인쇄를 따로 허락받기, 방장의 선물 링크 관리, 나간 사람의 링크 끄기, 인쇄 허락 부탁하기에 필요하다. 이미 올린 기록의 허락과 이미 열린 링크는 바뀌지 않는다. 적용하기 전에는 새 선택지가 보이지 않고 예전처럼 동작한다.
15. 가입 없는 참여와 선물 열기를 켜려면 Supabase의 Authentication 설정에서 익명 로그인(Anonymous sign-ins)을 켠다. 꺼져 있으면 초대와 선물 화면이 가입을 안내한다.

- `supabase/migrations/`가 적용용이고 `supabase/rollback/`은 되돌리기용이다. 파일 이름이 같으니 폴더를 확인한다. 되돌리기 파일은 `stop` 줄을 지워야만 실행된다.
- 7번을 적용한 뒤 그 rollback을 실수로 실행했다면(책을 열거나 저장할 수 없고 `book_state`나 `change_book`의 `PGRST202` 오류가 보임) `supabase/repair/restore_editing.sql`을 한 번 실행한다. 8번과 9번까지 함께 적용된다.

## 2. 주문이 흐르는 순서
| 상태 | 누가 | 하는 일 |
|---|---|---|
| 결제 전 | 주문한 사람 | 가격표로 주문했고 아직 내지 않았다. 직접 취소할 수 있다. 계좌 입금이면 관리자가 통장을 보고 ‘입금 확인’을 누른다. |
| 새 주문 | 주문한 사람 | 결제를 마쳤거나, 금액 없이 신청했다. 직접 취소할 수 있고 카드 결제는 바로 환불된다. 입금한 주문은 취소를 요청한다. |
| 확인함 | 관리자 | PDF를 열어 본다. 금액 없는 신청이면 금액과 입금 방법을 적는다. 주문한 사람은 취소를 요청할 수 있다. |
| 제작 중 | 관리자 | 인쇄소에 맡긴다. 이때부터 취소를 요청할 수 없다. |
| 발송함 | 관리자 | 택배사와 송장번호를 적는다. |
| 완료 / 취소 | 관리자 | 마무리한다. 결제한 주문은 ‘환불하고 취소’로만 취소된다. |

- 취소를 요청한 주문은 목록 위 ‘취소 요청’에 모인다. 카드는 ‘환불하고 취소’가 결제를 바로 되돌린다. 입금한 주문은 직접 송금한 다음 누른다.
- 상태, 금액, 결제, 환불을 누가 언제 바꿨는지 ‘처리 기록’에 남고 고칠 수 없다.
- 가격과 판매 켜기는 `/admin/settings`. 결제를 연결하는 방법은 PAYMENTS.md.
- 자동 발주와 알림 메일은 없다. 관리자가 `/admin`을 직접 확인한다.

## 3. 권한과 개인정보
- PDF는 관리자만 받는다. 받을 때마다 이름과 시각이 주문 화면의 ‘파일을 받은 기록’에 남고, 취소된 주문의 PDF는 받을 수 없다. 주문한 사람은 자기 주문의 파일도 받을 수 없다.
- 관리자는 주문과 주문에 딸린 PDF만 본다. 앨범, 기록, 책은 열 수 없다. 데이터베이스 권한(RLS)으로 막는다.
- 주문한 순간의 PDF를 따로 보관하므로, 뒤에 책을 고치거나 지워도 주문은 그대로다.
- 올린 사람이 인쇄를 허락하지 않은 사진·글이 있으면 신청이 막힌다. 화면과 서버, DB가 각각 확인한다. 신청한 뒤에 동의를 거두어도 이미 만든 PDF에서는 빠지지 않는다. 이때는 관리자가 주문을 취소하고 새로 받는다.
- 받는 사람, 연락처, 주소를 저장한다. **실제 주문을 받기 전에 정할 것:** 보관 기간과 삭제 방법, 개인정보 처리방침, 환불·교환 기준.

- 주문을 신청하다 마지막에 실패하면 쓰이지 않는 파일이 `orders` 버킷에 남는다. 가끔 아래 SQL로 찾아 Supabase의 Storage 화면에서 지운다.
  ```sql
  select name, created_at from storage.objects o
  where bucket_id = 'orders' and created_at < now() - interval '1 day'
    and not exists (select 1 from public.print_orders p where p.file_path = o.name);
  ```

## 4. 다음 단계 (아직 없음)
1. 새 주문 알림(메일 등)과 배송 정보 삭제
2. 인쇄소가 요구하는 형식(겉장 분리, 쪽 배열, CMYK)으로 PDF 내보내기: 업체 답변 이후
