# DEPLOY — Vercel에 올리기
2026-12-28 | 코드 쪽 준비는 끝남. 실제 배포는 아직 하지 않음

처음에는 1~4번만 해도 휴대폰에서 열어 볼 수 있다. 다른 사람을 초대하기 전에 5번과 6번을 마친다.

## 1. Vercel에 연결하기
1. GitHub에 푸시하고 작업 브랜치를 `main`에 합친다. Vercel은 `main`을 공개 주소에, 다른 브랜치는 미리보기 주소에 올린다. 미리보기 주소는 Vercel 로그인을 요구할 수 있어 휴대폰 확인에는 공개 주소가 편하다.
2. Vercel에서 Add New → Project → `bookpalja` 저장소를 고른다. 빌드 설정은 바꾸지 않는다.
3. Environment Variables에 `.env.local`의 두 값을 넣는다. Production과 Preview 모두 켠다.
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: publishable(또는 anon) 키만 넣는다. secret이나 service_role 키를 넣으면 모든 방문자에게 보이므로 빌드가 멈추게 해 두었다.
   - `.env.local`의 내용을 통째로 복사해 Key 칸에 붙여 넣으면 두 값으로 나뉘어 들어간다.
4. Deploy를 누른다. 빌드 기록에 `NEXT_PUBLIC_SUPABASE_URL is missing`이 나오면 3번이 빠진 것이다. 프로젝트의 Settings → Environment Variables에 넣고 Deployments에서 Redeploy한다.
5. Settings → Environment Variables에서 "System Environment Variables" 사용이 켜져 있는지 본다. 카카오톡 미리보기 그림의 주소에 쓴다.

값을 바꾸면 다시 배포해야 적용된다. 미리보기도 같은 Supabase를 쓰므로 거기서 지운 것은 실제로 지워진다.

## 2. Supabase에 새 주소 알리기
Authentication → URL Configuration
- Site URL: `https://<공개 주소>` (끝에 `/`를 붙이지 않는다. 메일의 링크와 그림이 이 주소로 만들어진다. `/`가 있으면 그림 주소가 `//email/logo.png`가 되어 308로 답하고, 메일 앱에 따라 그림이 깨질 수 있다)
- Redirect URLs: `https://<공개 주소>/**`, `http://localhost:3000/**`
- 미리보기에서도 메일 링크를 쓰려면 `https://*-<Vercel 팀 이름>.vercel.app/**`도 넣는다.

빠뜨리면 확인 메일의 링크가 예전 주소(처음 값은 localhost)로 간다.

## 3. SQL 적용하기
`supabase/migrations/20261229000000_daily_limits.sql`을 SQL Editor에서 실행한다. 한 사람이 24시간에 만들 수 있는 양을 정한다. 적용하기 전에도 앱은 그대로 동작하지만 제한은 없다.

| 사진 | 기록 | 앨범 | 책 | 인쇄 주문 | 인쇄 파일 |
|---|---|---|---|---|---|
| 500 | 500 | 30 | 50 | 20 | 30 |

이어서 `supabase/migrations/20261230000000_paid_orders.sql`을 실행한다. 종이책을 판매할 때 필요하고, 결제 키와 켜는 순서는 PAYMENTS.md에 있다.

## 4. 서버 위치 확인하기
`vercel.json`에서 서울(`icn1`)로 정했다. Supabase의 Project Settings → General에서 Region을 본다. 서울(ap-northeast-2)이면 그대로 둔다. 다른 곳이면 그 근처로 바꾸는 편이 빠르다. 한 화면이 DB에 여러 번 묻기 때문이다. 예: 도쿄 `hnd1`, 싱가포르 `sin1`.

## 5. 가입 메일 보내기 (다른 사람이 가입하기 전에)
Supabase가 기본으로 보내는 메일은 **프로젝트 팀원의 주소로만, 한 시간에 2통**까지다. 그대로 두면 다른 사람은 가입 확인 메일과 비밀번호 찾기 메일을 받지 못한다.
- 메일 발송 서비스와 보낼 도메인을 정하고 Authentication → Emails → SMTP Settings에 넣는다. 넣은 뒤 처음 한도는 한 시간 30통이다.
- 메일 서비스의 클릭 추적(link tracking)은 끈다. 켜면 링크가 바뀌어 열리지 않는다.
- 가입이 안 되면 Vercel → Logs에서 `auth-error`를 찾는다. 오류 코드와 이유가 있고 이메일 주소는 없다. `Error sending confirmation email`이면 SMTP의 서버 주소, 포트, 사용자 이름, 비밀번호와 보내는 주소(메일 서비스에서 확인을 마친 도메인)를 고친다. 메일 서버가 알려 준 자세한 이유는 Supabase → Logs → Auth에 있다.
- 이어서 Authentication → Email Templates에서 아래 세 가지의 제목과 본문(Source)을 바꾼다. 2026-06-03 이후에 만든 무료 프로젝트는 SMTP를 넣은 뒤에만 바꿀 수 있다.

  | Supabase의 이름 | 제목 | 본문으로 붙여 넣을 파일 |
  |---|---|---|
  | Confirm sign up | [모아] 이메일 인증 | `supabase/templates/confirm-signup.html` |
  | Change email address | [모아] 이메일 인증 | `supabase/templates/change-email.html` |
  | Reset password | [모아] 비밀번호 재설정 | `supabase/templates/reset-password.html` |

- 기본 양식의 링크는 가입한 그 브라우저에서만 열린다. 새 양식의 링크는 다른 브라우저에서도 열리므로, 카카오톡 안에서 가입하고 메일 앱에서 눌러도 된다.
- 그림과 링크는 공개 주소를 쓴다. 배포와 2번을 먼저 끝낸다. 내 컴퓨터나 미리보기에서 가입해도 메일의 링크는 공개 주소로 간다.
- 문구에 적은 1시간은 Supabase의 처음 값이다. Email OTP Expiration을 바꾸면 문구도 바꾼다. 문구와 모양은 `scripts/emails.ts`에서 고치고 `npm run emails`를 실행한 뒤 다시 붙여 넣는다.
- 일부 회사 메일은 링크를 먼저 열어 검사해서 한 번 쓰는 링크가 만료될 수 있다. 실제로 생기면 단추를 한 번 더 누르는 확인 화면을 둔다.
- 로그인, 가입, 비밀번호 찾기는 우리 서버가 대신 요청하므로 Supabase는 모두를 같은 주소로 센다(5분에 가입·메일 30번, 로그인 150번). 파일럿에는 충분하고, 모자라면 Supabase의 IP 전달 기능을 검토한다. 이 기능에는 서버 전용 비밀 키가 필요하다.

## 6. 이름만으로 참여하기
2026-12-28에 확인했을 때 실제 Supabase에서 **익명 로그인이 꺼져 있었다**. 초대와 선물 화면이 가입을 안내하므로, 메일(5번)이 없으면 친구가 들어올 방법이 없다.
- Authentication → Sign In / Providers → Anonymous sign-ins를 켠다. 한 주소에서 한 시간에 30명까지다.
- 널리 알리기 전에는 CAPTCHA가 필요하다. 지금 앱에는 없으므로 Supabase에서 CAPTCHA만 켜면 로그인이 막힌다.

## 7. 휴대폰에서 확인하기
iPhone Safari, Android Chrome, 카카오톡 안에서 각각 해 본다.
- [ ] 가입 → 메일 링크 → 책장
- [ ] 앨범 만들기, 표지 사진 저장
- [ ] 사진 여러 장 올리기: 방금 찍은 사진, 세로 사진, 아이폰 HEIC
- [ ] 초대 링크를 카카오톡으로 보내기: 미리보기 그림, 이름만으로 참여, 승인
- [ ] 책 만들기: 한 손가락으로 옮기기, 두 손가락으로 확대, 글 쓸 때 자판이 가리는 곳, 손글씨
- [ ] 두 휴대폰에서 같은 책 고치기
- [ ] 인쇄 주문(테스트 키로 결제) → 관리자 화면에서 PDF 받기

화면에 "오류 번호"가 나오면 그 번호를 적어 둔다.

## 8. 오류 찾기
Vercel → 프로젝트 → Logs에서 오류 번호로 찾는다. `request-error`로 시작하는 기록에 어느 화면에서 났는지, 바로 아래에 오류 내용이 있다.
- 무료 요금제는 **한 시간**만 보관한다. 문제가 생기면 바로 봐야 한다.
- 우리가 남기는 기록에는 주소, 쿠키, 글 내용을 적지 않는다. 다만 Vercel의 기록에는 방문한 주소가 남고, 초대와 선물 링크도 그 안에 있다. 프로젝트에 다른 사람을 넣을 때 주의한다.
- 휴대폰 화면 안에서만 난 오류는 서버에 남지 않는다. 이때는 오류 번호가 보이지 않는다.

### 방문 수와 속도
Vercel 프로젝트의 **Analytics**와 **Speed Insights**에서 각각 Enable을 누르고 다시 배포한다. 공개 주소(Production)에서만 센다. 확장 프로그램이 막는 방문은 빠진다.
- 무료 한도: Analytics는 한 달 5만 건, Speed Insights는 30일 1만 건(팀 전체). 넘으면 잠시 멈추고 요금은 나오지 않는다.
- 토큰, 앨범 번호, `?` 뒤는 지우고 보내므로 화면이 `/albums/[id]`처럼 보인다.

## 9. 백업
**Supabase 무료 요금제에는 자동 백업이 없고**, 유료 백업에도 사진 파일은 들어 있지 않다. 일주일 쓰지 않으면 프로젝트가 멈춘다.
- 실제 사용자의 기록을 받기 전에: DB는 `supabase db dump`로 내려받고(옵션은 `supabase db dump --help`로 확인), `photos`와 `orders` 저장소는 따로 받는다. 다른 프로젝트에 되살려 본 적이 있어야 백업이라고 할 수 있다. **아직 해 보지 않았다.**
- 백업 파일에는 이메일과 배송지가 들어 있다. 저장소나 공유 폴더에 두지 않는다.
- 무료 저장 공간은 1GB다. 장당 1~2MB로 어림하면 사진 500~1,000장이면 찬다.

## 10. 되돌리기
Vercel → Deployments에서 잘 되던 배포를 골라 Promote(또는 Instant Rollback)한다. DB는 함께 돌아가지 않으므로, 그 사이에 적용한 SQL이 있으면 ADMIN.md를 먼저 본다.

## 확인한 제한 (2026-12-28, Vercel·Supabase 공식 문서)
| 항목 | 제한 | 우리 앱 |
|---|---|---|
| 서버로 보내는 크기 | 4.5MB | 사진은 휴대폰에서 4MB 아래로 줄여 보낸다 |
| 서버가 보내는 크기 | 4.5MB, 나누어 보내면 제한 없음 | 사진과 인쇄 PDF는 나누어 보낸다 |
| 함수 크기 | 250MB | 가장 큰 것이 약 88MB(책 글꼴 61MB 포함, Mac에서 잰 값) |
| 실행 시간 | 300초 | 사진이 많은 책의 PDF는 Vercel에서 재 보지 않음 |
| 메모리(무료) | 2GB | 위와 같음 |
| Node.js | 22, 24, 26 | 26 |

- Vercel 무료(Hobby) 요금제로 주문을 받아도 되는지는 확인하지 못했다. 돈을 받기 전에 이용 약관을 확인한다.
- 문의 이메일과 처리방침(`lib/site.ts`)이 비어 있어 공개 주소에서 그 페이지들은 열리지 않는다. 모르는 사람의 정보를 받기 전에 채운다.

출처: vercel.com/docs의 functions/limitations, functions/runtimes/node-js/node-js-versions, regions, environment-variables/system-environment-variables, logs/runtime. supabase.com/docs의 guides/auth/redirect-urls, auth-smtp, auth-email-templates, passwords, rate-limits, auth-anonymous, guides/platform/backups. supabase.com/pricing.
