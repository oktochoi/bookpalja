# 책에 쓰는 글꼴

모두 [google/fonts](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl)에서 받은 원본이며 SIL Open Font License 1.1이다. 폴더마다 라이선스 원문(`OFL.txt`)을 함께 둔다.

- `.ttf`: 받은 그대로. PDF에 넣는다.
- `.woff2`: 같은 파일을 fontTools 압축만 한 것(`fontTools.ttLib.woff2.compress`). 화면에 쓴다.
- 파일은 바꾸지 않는다. 이미 만든 책의 줄바꿈이 달라진다. 새 판이 필요하면 새 폴더와 새 글꼴 ID를 만든다.
- 글꼴을 더할 때: `lib/print/fonts.ts`와 `features/editor/fonts.ts`에 적고 `npm run fonts:metrics`를 실행한다.
