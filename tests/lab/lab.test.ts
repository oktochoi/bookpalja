import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/lab/assets/[id]/route";
import { POST as upload } from "@/app/api/lab/assets/route";
import { PUT } from "@/app/api/lab/page/route";
import { POST as pdf } from "@/app/api/lab/pdf/route";
import { isLabPath } from "@/lib/lab/enabled";
import { readAsset, readPage } from "@/lib/lab/store";
import { samplePage } from "../print/fixtures";

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "lab-"));
  vi.stubEnv("LAB_DATA_DIR", dir);
});
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

const request = (method: string, body: unknown) =>
  new Request("http://localhost/api/lab", { method, body: JSON.stringify(body) });

describe("lab API", () => {
  it("saves a page and rejects a stale revision", async () => {
    const first = await PUT(request("PUT", { expectedRevision: 0, document: samplePage }));
    expect(await first.json()).toEqual({ revision: 1 });
    const stale = await PUT(request("PUT", { expectedRevision: 0, document: { ...samplePage, elements: [] } }));
    expect(stale.status).toBe(409);
    expect(readPage()).toEqual({ revision: 1, document: samplePage });
  });
  it("rejects invalid pages and missing photos", async () => {
    expect((await PUT(request("PUT", { expectedRevision: 1, document: {} }))).status).toBe(400);
    expect((await pdf(request("POST", { format: "digital", document: samplePage }))).status).toBe(422);
  });
  it("never reads outside the asset folder", async () => {
    expect(await readAsset("../page.json")).toBeNull();
    expect(await readAsset("..%2Fpage")).toBeNull();
  });
  it("is switched off in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const id = "6f1f0c52-6d0e-4b6a-9a51-0d6b8f3f2a01";
    const responses = await Promise.all([
      PUT(request("PUT", {})), pdf(request("POST", {})), upload(request("POST", {})),
      GET(new Request("http://localhost"), { params: Promise.resolve({ id }) }),
    ]);
    expect(responses.map((r) => r.status)).toEqual([404, 404, 404, 404]);
    expect(isLabPath("/lab/page-editor")).toBe(false);
    vi.stubEnv("NODE_ENV", "test");
    expect(isLabPath("/api/lab/pdf")).toBe(true);
    expect(isLabPath("/labels")).toBe(false);
  });
});
