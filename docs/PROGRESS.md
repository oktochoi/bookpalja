# PROGRESS — 실제 진행 기록
2026-12-27

## 현재 상태
- 완료: v2.0 제품 방향, 디자인 기준, 기술·DB·UX·보안·인쇄 계획, 개발 로드맵 문서화.
- 완료: 단계 0 중 저장소 조사·개발 도구 정리, 단계 1의 1-1~1-3(페이지 스키마, 공용 줄바꿈, 고정 JSON → PDF).
- 미완료: 편집 화면, 사진 업로드, 저장/복원 화면, 실기기, 실물 인쇄, Supabase dev 연결. 기능 화면은 아직 없음(스타터 상태).
- 다음: 1-4 사진 업로드 → 1-5 SVG 편집 화면 → 1-6 저장·PDF 내려받기.
- 차단/결정: 인쇄 업체 2곳 규격(출혈, CMYK, PDF/X), 테스트용 실제 사진, 실기기 목록.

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
