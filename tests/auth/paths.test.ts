import { describe, expect, it } from "vitest";
import { albumSchema, todayInKorea } from "@/lib/albums";
import { isPublicPath, nextFromEmail, safeNext } from "@/lib/auth/paths";

describe("paths", () => {
  it("keeps login links inside the site", () => {
    expect(safeNext("/albums/new?a=1")).toBe("/albums/new?a=1");
    for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "/.//evil.test", "/a/..//evil.test", "/\t/evil.test", "javascript:alert(1)", "", undefined, null]) {
      expect(safeNext(bad), String(bad)).toBe("/library");
    }
  });
  it("finds the way back in an email link, and never leaves the site", () => {
    expect(nextFromEmail("https://moa.example/auth/confirm?next=%2Finvite%2Fabc")).toBe("/invite/abc");
    expect(nextFromEmail("/auth/update-password")).toBe("/auth/update-password");
    for (const other of ["https://moa.example", "https://moa.example/", "https://evil.test/albums", "https://evil.test/auth/confirm?next=https://evil.test", "javascript:alert(1)", "", null]) {
      expect(nextFromEmail(other), String(other)).toBe("/library");
    }
  });
  it("opens only the front page, the account pages and those to read", () => {
    expect(["/", "/login", "/signup", "/auth/confirm", "/invite/abc", "/about", "/help", "/contact", "/terms", "/privacy", "/licenses", "/auth/resend"].every(isPublicPath)).toBe(true);
    expect(["/library", "/albums/new", "/loginx", "/authors", "/invites", "/api/x", "/orders", "/helpers"].some(isPublicPath)).toBe(false);
  });
});

describe("albumSchema", () => {
  const album = { id: "6f1f0c52-6d0e-4b6a-9a51-0d6b8f3f2a01", title: " 우리  둘 ", purpose: null, cover_color: "sage", closes_on: null };
  const parse = (patch: object) => albumSchema("2026-12-27").safeParse({ ...album, ...patch });
  it("tidies the title and counts characters like the database", () => {
    expect(parse({}).data?.title).toBe("우리 둘");
    expect(parse({ title: "🎉".repeat(40) }).success).toBe(true);
    expect(parse({ title: "가".repeat(41) }).success).toBe(false);
    expect(parse({ title: " \n " }).success).toBe(false);
  });
  it("rejects deadlines in the past and dates that do not exist", () => {
    expect(parse({ closes_on: "2026-12-27" }).success).toBe(true);
    expect(parse({ closes_on: "2026-12-26" }).success).toBe(false);
    expect(parse({ closes_on: "2027-02-30" }).success).toBe(false);
  });
  it("uses the Korean date", () => {
    expect(todayInKorea(new Date("2026-12-27T15:30:00Z"))).toBe("2026-12-28");
  });
});
