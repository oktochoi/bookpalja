# SECURITY & STORAGE
2026-12-27 | 설계안, 출시 전 실기기 및 권한 테스트 필수

## 인증 및 초대
- 방장/구매자는 정식 인증. 참여는 Supabase Anonymous Auth(고유 ID)로 가능. @supabase/ssr 쿠키 사용, 서버에서 세션·권한 검증. 이름은 신원 확인 수단이 아님.
- 기존 게스트는 같은 브라우저 쿠키를 통해 재접속하나 로그아웃/쿠키 제거/새 기기·브라우저에서는 미연결 계정에 접근하지 못할 수 있다. 작성 성공 후 이메일 인증 또는 OAuth 연결을 권장. 현재 anonymous identity에 연결하고 기존 정식 계정 중복은 소유권 검증 및 데이터 이전 정책으로 처리. 브라우저 간 쿠키 자동 공유 불가.
- 카톡 User-Agent 감지를 UX 보조로만 사용(권한 판단에 사용하지 않음). 인증·저장 전에 기본 브라우저 전환을 시도할 수 있음. 비공식 호출은 지원 보장하지 않으므로 사용자 탭 버튼/링크 복사/메뉴 안내 fallback. 무한 리다이렉트 금지. Chrome/Safari/삼성 인터넷 및 iOS/Android 실제 기기 확인. 세션 토큰을 URL로 넘기지 않는다.
- 앨범 초대는 8글자 링크(약 1조 가지, 7일)이고 방장만 다시 볼 수 있게 DB에 그대로 둔다. 링크만으로는 앨범 이름과 색, 방장 이름만 보이고 방장이 승인해야 들어온다(ADR-035). 승인 없이 열리는 선물 링크는 crypto.randomBytes(32) 수준 난수를 쓰고 해시만 저장한다. 공통: 만료·폐기·사용 한도, 원자적 승인/사용 처리. 재방문은 멤버십을 기준으로 판단. 링크에 접근해도 제목 등 제한된 초대 정보만. 방장 승인 이후에만 사진/글. 토큰 노출 로그·referrer·분석 금지, 인증 완료 후 민감 token URL 제거 검토. 수신자 링크는 별도 token 및 reader 정책.
- 초대/게스트 생성/업로드/다운로드/출력 요청 rate limit, 필요 CAPTCHA. 모든 private API 및 Storage RLS 검증. service role은 서버만, 서버에서 실제 identity 및 membership 확인; 비공개 응답 no-store, 캐시로 세션 섞이지 않게. 쿠키 Secure/SameSite 등 상황별 설정 및 CSRF 방어.

## 사진 최적화
| 객체 | 형식/저장 위치 |
|---|---|
| 일반 사진 | WebP/JPEG 고품질 binary → private Storage |
| preview/thumbnail | WebP/JPEG → private Storage, 필요한 크기만 |
| 원본 기록 및 레이아웃 | JSON / DB |
| 손글씨 | 벡터 경로 또는 좌표/필압 JSON, 복잡하면 private Storage |
| 스티커/템플릿 | 승인된 공용 SVG/JSON 참조 (사용자 SVG는 제한) |
| PDF | private Storage, 확정 version당 생성 |
- Object Storage 기본 Supabase Storage. 파일 key에 개인 이름/토큰 넣지 않고 UUID 사용. URL 대신 asset ID 저장. PostgreSQL binary/Base64 직접 저장 및 일반 사진 SVG화 금지.
- 압축 후보: 긴 변 3000px, 품질 85~90, 썸네일 400~600px, 사진당 300KB~1MB 목표. 사진 해상도/크롭·인쇄 크기 기준 300ppi 검증, 손실 최소화; 필요시 더 큰 원본 유지. 업로드 품질 낮으면 경고만 하고 원본을 업스케일하여 고품질이라고 주장하지 않는다.
- HEIC 등 지원 포맷 실제 decode 확인 및 안전 변환; 브라우저에서 실패 시 안내. 회전 보정 후 EXIF/GPS 제거. 실제 파일 타입/바이트/픽셀 상한 검사, 손상·악성 파일 차단. 운영 한도는 파일럿에 맞춰 config로 정한다.
- 업로드 준비→검증→ready/failed. ready 자산만 게시 및 인쇄. 재시도 시 기존 성공 객체 재사용. 동일 앨범 내부 해시 및 접근 권한 내 중복 확인; 타 앨범 존재 정보 노출 금지.
- 편집 자동 저장은 JSON revision만, 모든 save에 이미지/PDF 생성 금지. 썸네일은 필요 시 생성. 긴 목록 lazy loading, pagination. 확정 version의 file references 유지.
- 임시 파일 7일, 불필요 중간 export 30일 삭제는 정책 후보. 실제 참조/주문/보존 정책 및 고지 확인 후 적용, 성급한 자동 삭제 금지. 인쇄용 적정 화질의 사진 및 확정본 장기 유지. 장애/이전 대비 backup/restore 검사. 원본은 영구 보관 보장 없음.
- Storage 비용은 stored GB/month뿐 아니라 요청/egress/변환/API 및 운영 공수도 포함. Supabase에서 시작하고 실제 비용 증대로 R2 검토; 동일 용량/요청/트래픽 기준 공식 요금 재확인.
- 탈퇴는 `/account`에서 직접 하고 유예 없이 바로 지운다(ADR-035). 사용자용 내보내기, 보존 기간, 수신자 범위, 배송·프린터 전달 고지를 출시 전 확정. 파일럿에는 최소 정보만 수집. 사진에 타인 포함 시 공유/인쇄 동의와 신고/삭제 요청을 고려.
- 업로드 SVG는 MVP에서 금지하거나 안전하게 변환/검증. script/external resource/HTML injection 금지. 시스템 SVG는 승인 자산만.
- 공개 web analytics에 개인 사진, 캡션, 원문 URL token, 이름, 배송정보 저장 금지.

## 공식 참고 (2026-12-25 확인했던 내용; 작업 시 재검증)
- 게스트 계정/제약: https://supabase.com/docs/guides/auth/auth-anonymous
- SSR 쿠키: https://supabase.com/docs/guides/auth/server-side
- Storage 요금: https://supabase.com/docs/guides/storage/pricing
- R2 요금: https://developers.cloudflare.com/r2/pricing/
- WebP: https://developers.google.com/speed/webp/
- 카톡 외부 브라우저 메뉴: https://devtalk.kakao.com/t/in-app/133486 (2023년 안내, 최신 실기기 검증 필요)
