export const screens = {
  landing: {
    code: "S01",
    name: "랜딩",
    states: { default: "기본" },
    pc: "제목은 왼쪽 5칸, 펼친 책은 오른쪽 7칸",
    mobile: "제목 → 설명 → 버튼 → 책 순서로 한 줄",
  },
  album: {
    code: "S05",
    name: "공동 앨범",
    states: {
      default: "방장",
      member: "기여자",
      empty: "빈 앨범",
      loading: "불러오는 중",
      error: "불러오기 실패",
      denied: "권한 없음",
    },
    pc: "사진 추가는 제목 아래, 기록은 2~3열",
    mobile: "사진 추가는 화면 아래에 고정, 기록은 1열",
  },
  "memory-new": {
    code: "S06",
    name: "기록 등록",
    states: {
      default: "처음",
      filled: "사진 선택함",
      "upload-error": "업로드 실패",
      "save-error": "저장 실패",
      saved: "저장 완료 (게스트)",
    },
    pc: "왼쪽 사진, 오른쪽 입력",
    mobile: "사진부터 한 줄로, 저장 버튼은 아래에 고정",
  },
  "book-editor": {
    code: "S10",
    name: "포토북 에디터",
    states: {
      default: "기본",
      "save-error": "저장 실패",
      conflict: "다른 창에서 수정됨",
      consent: "인쇄 동의 철회",
    },
    pc: "두 쪽 펼침. 왼쪽 쪽 목록, 오른쪽 속성",
    mobile: "한 쪽씩 보기. 도구는 아래, 속성은 올라오는 창",
  },
} as const;

export type ScreenId = keyof typeof screens;
export const isScreenId = (value: string): value is ScreenId => Object.hasOwn(screens, value);

/** Falls back to the default state for unknown values in the URL. */
export function resolveState(screen: ScreenId, value: string | string[] | undefined): string {
  return typeof value === "string" && Object.hasOwn(screens[screen].states, value) ? value : "default";
}

export const wireframeHref = (screen: ScreenId, state = "default") =>
  `/lab/wireframes/${screen}${state === "default" ? "" : `?state=${state}`}`;
