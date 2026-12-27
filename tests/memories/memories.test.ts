import { describe, expect, it } from "vitest";
import { formatDay, memoryEditSchema, newMemorySchema } from "@/lib/memories";
import { newId } from "@/lib/new-id";

const base = { id: newId(), albumId: newId(), caption: "", occurred_on: null, assetIds: [] as string[] };

describe("memories", () => {
  it("makes ids the server accepts", () => {
    expect(memoryEditSchema.shape.id.safeParse(newId()).success).toBe(true);
    expect(new Set(Array.from({ length: 100 }, newId)).size).toBe(100);
  });
  it("writes days the same way everywhere", () => {
    expect(formatDay("2026-12-19")).toBe("2026년 12월 19일 (토)");
    expect(formatDay(null)).toBe("날짜 없음");
  });
  it("needs a photo or words", () => {
    expect(newMemorySchema.safeParse(base).success).toBe(false);
    expect(newMemorySchema.safeParse({ ...base, caption: " \n " }).success).toBe(false);
    expect(newMemorySchema.safeParse({ ...base, assetIds: [newId()] }).success).toBe(true);
    expect(newMemorySchema.safeParse({ ...base, assetIds: Array.from({ length: 11 }, newId) }).success).toBe(false);
  });
  it("keeps line breaks and counts characters like the database", () => {
    expect(newMemorySchema.parse({ ...base, caption: " 첫 줄\r\n둘째 줄 " }).caption).toBe("첫 줄\n둘째 줄");
    expect(newMemorySchema.safeParse({ ...base, caption: "🎉".repeat(1000) }).success).toBe(true);
    expect(newMemorySchema.safeParse({ ...base, caption: "가".repeat(1001) }).success).toBe(false);
  });
});
