import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FONTS, PACKAGES, PHOTOS } from "@/lib/licenses";
import { SITE, type Policies, published, readContact, readPolicies } from "@/lib/site";

describe("licenses", () => {
  it("name every example photo, and no other", () => {
    expect(PHOTOS.map(({ file }) => file).sort()).toEqual(readdirSync("assets/landing/photos").filter((name) => name.endsWith(".jpg")).sort());
    const credits = readFileSync("assets/landing/photos/CREDITS.md", "utf8");
    for (const { file, by, href } of PHOTOS) expect(credits.split("\n").find((line) => line.startsWith(`| ${file} |`)), file).toSatisfy((line: string) => line.includes(href) && line.includes(by));
  });
  it("name every font with the notice that came with it", () => {
    for (const { from, notice } of FONTS) expect(readFileSync(`assets/fonts/${from}`, "utf8").split(/\r?\n/)[0].trim(), from).toBe(notice);
    const folders = readdirSync("assets/fonts").flatMap((name) => (existsSync(`assets/fonts/${name}/README.md`) ? readdirSync(`assets/fonts/${name}`, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => `${name}/${entry.name}`) : [name]));
    expect(FONTS.map(({ from }) => from.replace(/\/[^/]+$/, "")).sort()).toEqual(folders.sort());
  });
  it("name the packages the app imports, with the license they state", () => {
    for (const { name, license } of PACKAGES) expect(JSON.parse(readFileSync(`node_modules/${name}/package.json`, "utf8")).license, name).toBe(license);
    const code = ["app", "components", "features", "lib"].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((name) => /\.tsx?$/.test(name)).map((name) => readFileSync(`${dir}/${name}`, "utf8"))).join("\n");
    const { dependencies } = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> };
    const used = Object.keys(dependencies).filter((name) => name === "react-dom" || new RegExp(`(from|import) "${name}["/]`).test(code));
    expect(PACKAGES.map(({ name }) => name).sort()).toEqual(used.filter((name) => name !== "pretendard").sort()); // a font, listed as one
  });
});

describe("pages that need decisions", () => {
  const policies: Policies = { operator: "운영자", since: "2027-01-01", privacyOfficer: "담당자", processors: [], orderRetention: "기간", deletionPeriod: "기간", refunds: "기준" };
  it("are public only once everything is decided", () => {
    expect(published({ contactEmail: null, policies })).toEqual({ contact: false, policies: false });
    expect(published({ contactEmail: "help@example.com", policies: null })).toEqual({ contact: true, policies: false });
    expect(published({ contactEmail: "help@example.com", policies })).toEqual({ contact: true, policies: true });
    expect(readContact({ contactEmail: null, policies }, false)).toBeNull();
    expect(readPolicies({ contactEmail: "help@example.com", policies: null }, false)).toBeNull();
    expect(readPolicies({ contactEmail: "help@example.com", policies }, false)).toMatchObject({ operator: "운영자", email: "help@example.com", draft: false });
  });
  it("say that they are drafts on a developer's machine", () => {
    expect(readContact({ contactEmail: null, policies: null }, true)?.draft).toBe(true);
    expect(readPolicies({ contactEmail: null, policies: null }, true)?.draft).toBe(true);
    expect(JSON.stringify(SITE)).not.toContain("[");
  });
});
