import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/lab/assets/[id]/route";
import { POST as upload } from "@/app/api/lab/assets/route";
import { PUT } from "@/app/api/lab/book/route";
import { POST as pdf } from "@/app/api/lab/pdf/route";
import { isLabPath } from "@/lib/lab/enabled";
import { readAsset, readBook, starterBook } from "@/lib/lab/store";
import { bookSchema, createBook } from "@/lib/print/book";
import { samplePage } from "../print/fixtures";

const sampleBook = createBook(8);
sampleBook.spreads[1].elements = samplePage.elements;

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
  it("saves a book and rejects a stale revision", async () => {
    const first = await PUT(request("PUT", { expectedRevision: 0, document: sampleBook }));
    expect(await first.json()).toEqual({ revision: 1 });
    const stale = await PUT(request("PUT", { expectedRevision: 0, document: createBook(4) }));
    expect(stale.status).toBe(409);
    expect(readBook()).toEqual({ revision: 1, document: sampleBook });
  });
  it("rejects invalid books and missing photos", async () => {
    expect((await PUT(request("PUT", { expectedRevision: 1, document: {} }))).status).toBe(400);
    expect((await pdf(request("POST", { format: "digital", document: sampleBook }))).status).toBe(422);
  });
  it("carries the old single page over to page 3", () => {
    writeFileSync(path.join(dir, "page.json"), JSON.stringify({ revision: 4, document: samplePage }));
    const book = starterBook();
    expect(bookSchema.safeParse(book).success).toBe(true);
    expect(book.spreads[1].elements.map((e) => e.x)).toEqual(samplePage.elements.map((e) => 148 + (e.type === "image" ? Math.max(0, e.x) : e.x)));
    // The photo loses only the strip that would cross the fold; it is not squeezed.
    const [before, after] = [samplePage, book.spreads[1]].map((page) => page.elements.find((e) => e.type === "image")!);
    if (before.type !== "image" || after.type !== "image") throw new Error("expected photos");
    expect(before.x).toBe(-3);
    expect(after.w).toBe(before.w - 3);
    expect(after.crop.w / after.w).toBeCloseTo(before.crop.w / before.w, 6);
    expect(after.crop.x + after.crop.w).toBeCloseTo(before.crop.x + before.crop.w, 6);
  });
  it("never reads outside the asset folder", async () => {
    expect(await readAsset("../book.json")).toBeNull();
    expect(await readAsset("..%2Fbook")).toBeNull();
  });
  it("is switched off in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const id = "6f1f0c52-6d0e-4b6a-9a51-0d6b8f3f2a01";
    const responses = await Promise.all([
      PUT(request("PUT", {})), pdf(request("POST", {})), upload(request("POST", {})),
      GET(new Request("http://localhost"), { params: Promise.resolve({ id }) }),
    ]);
    expect(responses.map((r) => r.status)).toEqual([404, 404, 404, 404]);
    expect(isLabPath("/lab/book-editor")).toBe(false);
    vi.stubEnv("NODE_ENV", "test");
    expect(isLabPath("/api/lab/pdf")).toBe(true);
    expect(isLabPath("/labels")).toBe(false);
  });
});
