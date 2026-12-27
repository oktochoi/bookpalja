# Claude Code | 모아(MOA)

이 저장소는 사진 중심 비공개 공동 기록 및 포토북 MVP다. 기능 구현 전 [AGENTS.md](AGENTS.md)를 읽고 공통 규칙을 따른다. 문서의 사실과 가설을 구분한다. 사용자와 대화는 한국어, 식별자와 코드 주석은 저장소 관례를 따른다.

## 세션 시작
1. AGENTS.md, docs/PROGRESS.md, docs/MVP_ROADMAP.md를 읽고 현재 단계와 다음 작업을 파악한다.
2. 요청에 맞는 상세 문서만 추가로 읽는다. UI → DESIGN_SYSTEM.md/UX_FLOW.md, 인증·DB → DATABASE.md/SECURITY_STORAGE.md, 에디터/PDF → ARCHITECTURE.md/PRINT_SPEC.md, 제품 변경 → PRODUCT.md/DECISIONS.md.
3. Git 상태와 기존 코드/스타터, package.json, lockfile을 확인한다. 구현 전 짧게 계획을 제시한다. 의사결정이 필요한 충돌이나 파괴적 작업은 먼저 확인한다.
4. 지정된 한 단계만 진행하고 전체 기능을 일괄 구현하지 않는다. 임시 mock을 실제 연결로 표현하지 않는다.

## 특히 지킬 것
- 사진 추가/짧은 글/함께 보는 경험이 기본, 책 편집은 결과물 만들 때 제공.
- Next.js App Router + TypeScript + Supabase. 서버 권한 체크/RLS, private Storage, 게스트 쿠키 및 계정 연결, 인앱 브라우저 fallback.
- UI/DB/렌더러 분리, JSON+asset ID, 사진 WebP/JPEG, 손글씨 좌표/SVG path. PDF/인쇄 품질 검증이 필요.
- 모바일 우선, 코발트와 아이보리, 실제 사진 중심. 기존 디자인 시스템 사용.
- 작은 변경, 테스트를 실행하고 실패를 숨기지 않기. 비밀키/개인정보 노출 금지. 임의 커밋·푸시·배포·결제 금지.
- 작업 종료 후 PROGRESS.md에 실제 완료 항목과 검증 증거 및 다음 작업을 기록한다. 스코프 변경을 승인받으면 DECISIONS.md와 관련 스펙 갱신.

## 완료 보고 형식
- 변경 내용 / 변경 파일
- 실행한 테스트 및 실제 결과 (실행 못 했다면 이유)
- 미해결 리스크 / 다음 작업

공식 참고: https://code.claude.com/docs/en/how-claude-code-works (프로젝트 지침과 세션).
