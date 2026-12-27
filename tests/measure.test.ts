import { describe, expect, it } from "vitest";
import { isMeasurePath, measuredUrl } from "@/lib/measure";

describe("statistics", () => {
  it("never learn an invitation, a gift, an album or a query", () => {
    const at = (path: string) => measuredUrl(`https://moa.example${path}`);
    expect(at("/")).toBe("https://moa.example/");
    expect(at("/auth/forgot-password")).toBe("https://moa.example/auth/forgot-password");
    expect(at("/invite/Zk3_9xQ-secret")).toBe("https://moa.example/invite/[id]");
    expect(at("/gift/abcdefghijklmnopqrstuvwxyzabcdefghijklmnopq")).toBe("https://moa.example/gift/[id]");
    expect(at("/albums/6f1f0c52-6d0e-4b6a-9a51-0d6b8f3f2a01/friends")).toBe("https://moa.example/albums/[id]/friends");
    expect(at("/login?next=%2Finvite%2Fsecret#secret")).toBe("https://moa.example/login");
    expect(measuredUrl("nothing")).toBeNull();
  });
  it("reach Vercel without logging in, and open nothing else", () => {
    const config = JSON.stringify({ analytics: { scriptSrc: "a1b2/script.js", viewEndpoint: "/a1b2/view" }, speedInsights: { endpoint: "c3/vitals" } });
    expect(["/a1b2/script.js", "/a1b2/view", "/c3/vitals", "/_vercel/insights/view"].every((path) => isMeasurePath(path, config))).toBe(true);
    expect(["/", "/library", "/a1b2", "/a1b2/view/x"].some((path) => isMeasurePath(path, config))).toBe(false);
    expect(isMeasurePath("/library", "broken")).toBe(false);
  });
});
