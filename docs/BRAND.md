# BRAND — 모아(MOA)
2026-12-28 | 근거: 사용자의 Brand Identity 지침. 서비스 이름을 책팔자에서 모아로 바꾼다.

출판 서비스의 진지함보다, 친구들과 일상의 사진과 기억을 모으고 함께 꾸미는 감성적인 라이프스타일 서비스.
Rounded, Playful, Warm, Friendly, Contemporary, Photo-first.

## 로고
글꼴로 입력하지 않고 직접 그린다. 도형은 `components/brand.tsx`에 있고 `npm run brand`가 아래 파일을 모두 만든다. 유아용처럼 귀엽게 만들지 않는다.
| 쓰임 | 파일 |
|---|---|
| 메인 로고 | `assets/brand/logo.svg`, 화면에서는 `<Logo />` |
| 심볼(사진 ㅁ과 사람 ㅇ이 모인 모양) | `assets/brand/symbol.svg` |
| 단색 | `logo-ink`, `logo-white`, `symbol-ink`, `symbol-white` |
| 파비콘 | `app/icon.svg`, `app/favicon.ico` |
| 앱 아이콘 | `app/apple-icon.png`, `assets/brand/app-icon-1024.png` |
| 공유 그림 | `app/opengraph-image.png`, `app/twitter-image.png` |

상태: 확정(2026-12-28, 사용자가 랜딩에서 보고 결정). A/B 시안 파일은 받지 못했다.

## 색
Primary #3B51CE, Background #FAF7F0, Surface #FFFFFF, Secondary #F6D8BA, Text #27252D, Muted #6D6870.
코드의 `peach`가 브랜드의 Secondary다. 코드의 `secondary`는 고른 상태의 옅은 파랑(#E7EAFA)이라 이름이 다르다.
배경, 사진, 글씨, 단추, 여백은 한 화면 안에서 함께 정한다. 랜딩은 크림 → 베이지(#EFEBE2, 예시 책) → 파랑 → 복숭아색 → Footer로 구역을 나눈다.

## 글꼴
- 큰 제목: 카페24 써라운드(`components/display-font.ts`). 정해진 제목에만 쓰고, 사용자가 지은 이름에는 쓰지 않는다.
- UI와 본문: Wanted Sans 1.0.3.
- 라이선스: 둘 다 SIL OFL 1.1. 카페24의 안내문에서 로고, 웹사이트, 임베딩, 재배포가 되는 것을 확인했다(2026-12-28). 글꼴만 따로 파는 것은 안 된다. 카페24는 이 글꼴을 쓴 인쇄물과 광고 이미지를 홍보에 쓸 수 있다고 적었고, 원치 않으면 요청할 수 있다.
- 책 속 글꼴(ADR-023)은 그대로다.

## 모양
화면의 주요 CTA는 pill(`Button`의 기본 색 `lg`·`xl`), 다른 단추 10px, 사진과 카드 8~16px, 종이 2px. 필요 없는 카드, 과한 그림자와 그라데이션을 쓰지 않는다.

## 문구
- 화면에는 꼭 필요한 말만 쓴다. 잘 되고 있다는 말, 다음에 무엇이 나온다는 말, 단추가 이미 하는 말, 감상을 덧붙이는 부제는 쓰지 않는다(사용자 요청, 2026-12-28). 누가 볼 수 있는지, 되돌릴 수 없는 일, 개인정보, 오류를 푸는 방법은 짧게 남긴다.
- 메일은 '~해 주세요', '~합니다'로 담백하게 쓴다. '~않아요', '~돼요' 같은 말투와 느낌표를 쓰지 않는다(사용자 요청).
- 메인: 우리의 순간들을 하나로 모아.
- 서브: 사진을 모으고, 함께 꾸미는 우리만의 포토북.
- 함께 만들기: 따로 찍고, 같이 모아.

## 랜딩의 화면과 움직임
- 첫 화면, 함께 꾸미기, 마지막 CTA는 한 화면(`svh`)을 채운다. 첫 화면에는 제목, 시작하기, 책까지만 보인다. 예시 책은 내용만큼만 차지하는 탭 갤러리 하나다(`features/landing/showcase.tsx`).
- 처음 열 때 글이 떠오르고 사진이 책으로 모인다. 아래 구역은 스크롤해서 닿을 때 한 번만 나타난다(`features/landing/reveal.tsx`). 움직임을 줄이도록 설정한 사람에게는 움직이지 않는다.
