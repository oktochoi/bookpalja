import { expect, it } from "vitest";
import { authLog, explainAuth } from "@/lib/auth/errors";

it("tells a mail that could not be sent from other failures", () => {
  expect(explainAuth({ code: "unexpected_failure", status: 500, message: "Error sending confirmation email" })).toContain("확인 메일을 보내지 못했어요");
  expect(explainAuth({ code: "email_address_not_authorized", status: 400 })).toContain("확인 메일을 보내지 못했어요");
  expect(explainAuth({ code: "unexpected_failure", status: 500, message: "Database error saving new user" })).toContain("처리하지 못했어요");
  expect(explainAuth({ name: "AuthRetryableFetchError", status: 504 })).toContain("연결하지 못했어요");
  expect(explainAuth({ code: "invalid_credentials", status: 400 })).toContain("맞지 않아요");
});

it("keeps the address out of the log", () => {
  const line = authLog("signup", { code: "email_address_not_authorized", status: 400, message: 'Email address "someone@example.com" cannot be used as it is not authorized' });
  expect(line).not.toContain("someone");
  expect(JSON.parse(line)).toMatchObject({ event: "auth-error", action: "signup", code: "email_address_not_authorized", status: 400 });
});
