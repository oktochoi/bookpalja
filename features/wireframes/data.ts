// Shared example content for every wireframe. Nothing here is real user data.
export type ExamplePhoto = { label: string; ratio: number };
export type ExampleMemory = {
  id: string;
  /** null: the author left the date empty. */
  date: string | null;
  author: string;
  photos: ExamplePhoto[];
  caption: string;
};

export const album = {
  title: "우리의 슬기로운 순간들",
  period: "2026.11–12",
  owner: "옥토",
  members: ["옥토", "민서", "지우", "하람", "도윤"],
};

const wide = 4 / 3;
const tall = 3 / 4;
const p = (label: string, ratio = wide): ExamplePhoto => ({ label, ratio });

export const memories: ExampleMemory[] = [
  { id: "m12", date: "2026-12-18", author: "옥토", photos: [p("동아리 단체사진")], caption: "마지막 모임. 다들 집에 안 가려고 해서 결국 막차를 놓쳤다." },
  { id: "m11", date: "2026-12-18", author: "민서", photos: [p("웃는 친구들", tall), p("케이크", 1), p("손 모은 사진", 1), p("뒷모습", tall), p("간판", 1)], caption: "사진 고르다가 또 웃었어." },
  { id: "m10", date: "2026-12-18", author: "지우", photos: [], caption: "사진은 못 찍었지만 적어 둘게. 그날 도윤이가 해 준 말이 오래 남았어. 우리가 한 학기 동안 만든 건 결과물보다 서로였다는 말. 다음 학기에도 이 마음을 잊지 않으면 좋겠다." },
  { id: "m9", date: "2026-12-09", author: "하람", photos: [p("겨울 해질녘")], caption: "해 지는 거 보러 뛰어 올라간 날." },
  { id: "m8", date: "2026-12-09", author: "도윤", photos: [p("산책길", tall), p("벤치", 1)], caption: "" },
  { id: "m7", date: "2026-12-02", author: "민서", photos: [p("노트북 앞 회의")], caption: "늘 밤늦게까지 함께 만들었던 우리." },
  { id: "m6", date: "2026-11-27", author: "옥토", photos: [p("점심", 1), p("메뉴판", 1), p("빈 그릇", 1), p("식당 앞", 1)], caption: "회의보다 점심이 길었다." },
  { id: "m5", date: "2026-11-27", author: "지우", photos: [p("창가 자리", tall)], caption: "여기 우리 자리." },
  { id: "m4", date: "2026-11-20", author: "하람", photos: [p("첫 발표")], caption: "떨렸는데 다들 웃어 줘서 괜찮았어." },
  { id: "m3", date: "2026-11-13", author: "도윤", photos: [p("포스터 작업", 1)], caption: "포스터 다섯 번째 수정본." },
  { id: "m2", date: "2026-11-06", author: "옥토", photos: [p("첫 모임")], caption: "어색했던 첫날." },
  { id: "m1", date: null, author: "민서", photos: [p("필름 사진", tall)], caption: "언제였는지 기억이 안 나." },
];

export type BookPage = {
  kind: "cover" | "photo" | "grid" | "letter" | "blank" | "back";
  memoryId?: string;
};

/** 16 pages including covers: four folded A4 sheets. */
export const bookPages: BookPage[] = [
  { kind: "cover" },
  { kind: "blank" },
  { kind: "photo", memoryId: "m2" },
  { kind: "photo", memoryId: "m3" },
  { kind: "photo", memoryId: "m4" },
  { kind: "photo", memoryId: "m5" },
  { kind: "grid", memoryId: "m6" },
  { kind: "photo", memoryId: "m7" },
  { kind: "photo", memoryId: "m9" },
  { kind: "grid", memoryId: "m8" },
  { kind: "photo", memoryId: "m12" },
  { kind: "grid", memoryId: "m11" },
  { kind: "letter", memoryId: "m10" },
  { kind: "photo", memoryId: "m1" },
  { kind: "blank" },
  { kind: "back" },
];

export const memoryById = (id: string | undefined) => memories.find((m) => m.id === id);
