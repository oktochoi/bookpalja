import { describe, expect, it, vi } from "vitest";
import { onRequestError } from "@/instrumentation";
import { envProblem, siteUrl } from "@/lib/deploy";

const jwt = (role: string) => `x.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.x`;
const env = (key?: string, address: string | undefined = "https://abc.supabase.co") => ({ NEXT_PUBLIC_SUPABASE_URL: address, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key });

describe("settings of a deployment", () => {
  it("are complete with an address and a publishable key of either kind", () => {
    expect(envProblem(env("sb_publishable_abc"))).toBeNull();
    expect(envProblem(env(jwt("anon")))).toBeNull();
  });
  it("are refused when something is missing or the key is a secret one, without repeating it", () => {
    expect(envProblem({})).toMatch("URL is missing");
    expect(envProblem(env())).toMatch("KEY is missing");
    expect(envProblem(env("sb_publishable_abc", "your-project-url"))).toMatch("https address");
    for (const secret of ["sb_secret_abc", jwt("service_role")]) {
      expect(envProblem(env(secret))).toMatch("secret key");
      expect(envProblem(env(secret))).not.toContain(secret);
    }
  });
  it("give the public address, and a preview its own", () => {
    const hosts = { VERCEL_URL: "moa-x1.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "moa.example" };
    expect(siteUrl({ ...hosts, VERCEL_ENV: "production" })).toBe("https://moa.example");
    expect(siteUrl({ ...hosts, VERCEL_ENV: "preview" })).toBe("https://moa-x1.vercel.app");
    expect(siteUrl({})).toBe("http://localhost:3000");
  });
});

it("writes down where a request failed, without the invitation in its address", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const error = Object.assign(new Error("값: secret-words"), { digest: "123" });
  await onRequestError(error, { path: "/invite/secret-token", method: "GET", headers: { cookie: "secret-cookie" } }, { routerKind: "App Router", routePath: "/invite/[token]", routeType: "render", renderSource: "react-server-components", revalidateReason: undefined });
  const line = String(log.mock.calls[0][0]);
  log.mockRestore();
  expect(JSON.parse(line)).toMatchObject({ number: "123", route: "/invite/[token]", type: "render" });
  expect(line).not.toContain("secret");
});
