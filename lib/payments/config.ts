import { published } from "@/lib/site";

type Env = Record<string, string | undefined>;
export type Payments = {
  /** The only one of these that may reach a browser. */
  clientKey: string;
  secretKey: string;
  /** Proves to our own database that the server is speaking. */
  serverKey: string;
  test: boolean;
  api: string;
};

/** Why nobody can pay online, or null when they can. For admins; holds no values. */
export function paymentProblem(env: Env = process.env, policies = published().policies): string | null {
  const [client, secret] = [env.TOSS_CLIENT_KEY, env.TOSS_SECRET_KEY];
  if (!client && !secret) return "토스페이먼츠 키가 없어요.";
  if (!client) return "TOSS_CLIENT_KEY가 없어요.";
  if (!secret) return "TOSS_SECRET_KEY가 없어요.";
  const kinds = [/^(test|live)_ck_/.exec(client)?.[1], /^(test|live)_sk_/.exec(secret)?.[1]];
  if (!kinds[0]) return "TOSS_CLIENT_KEY는 ‘API 개별 연동 키’의 클라이언트 키(test_ck_ 또는 live_ck_)여야 해요.";
  if (!kinds[1]) return "TOSS_SECRET_KEY는 ‘API 개별 연동 키’의 시크릿 키(test_sk_ 또는 live_sk_)여야 해요.";
  if (kinds[0] !== kinds[1]) return "테스트 키와 라이브 키가 섞여 있어요.";
  if ((env.PAYMENT_SERVER_KEY ?? "").length < 32) return "PAYMENT_SERVER_KEY가 없거나 32자보다 짧아요.";
  if (kinds[0] === "live" && !policies) return "이용약관, 개인정보 처리방침, 환불 기준, 문의처를 공개해야 실제 결제가 켜져요.";
  return null;
}

/** Null while paying online is off. */
export function payments(env: Env = process.env, policies?: boolean): Payments | null {
  if (paymentProblem(env, policies)) return null;
  return {
    clientKey: env.TOSS_CLIENT_KEY!,
    secretKey: env.TOSS_SECRET_KEY!,
    serverKey: env.PAYMENT_SERVER_KEY!,
    test: env.TOSS_CLIENT_KEY!.startsWith("test_"),
    api: env.TOSS_API_URL ?? "https://api.tosspayments.com",
  };
}
