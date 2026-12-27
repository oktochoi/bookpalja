import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formatDay, newMemorySchema } from "@/lib/memories";
import { newId } from "@/lib/new-id";

const base = { id: newId(), albumId: newId(), caption: "", occurred_on: null, assetIds: [] as string[], visibility: "private" as "private" | "members", digital_consent: false, print_consent: false };

describe("memories", () => {
  it("makes ids the server accepts", () => {
    expect(z.uuid().safeParse(newId()).success).toBe(true);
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
  it("never sends consent that the sharing choice rules out", () => {
    const consent = (patch: object) => {
      const { visibility, digital_consent, print_consent } = newMemorySchema.parse({ ...base, caption: "글", digital_consent: true, print_consent: true, ...patch });
      return [visibility, digital_consent, print_consent];
    };
    expect(consent({})).toEqual(["private", false, false]);
    expect(consent({ visibility: "members" })).toEqual(["members", true, true]);
    expect(consent({ visibility: "members", digital_consent: false })).toEqual(["members", false, false]);
  });
  it("keeps line breaks and counts characters like the database", () => {
    expect(newMemorySchema.parse({ ...base, caption: " 첫 줄\r\n둘째 줄 " }).caption).toBe("첫 줄\n둘째 줄");
    expect(newMemorySchema.safeParse({ ...base, caption: "🎉".repeat(1000) }).success).toBe(true);
    expect(newMemorySchema.safeParse({ ...base, caption: "가".repeat(1001) }).success).toBe(false);
  });
});
