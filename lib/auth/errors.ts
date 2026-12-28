type Problem = { code?: string; status?: number; name?: string; message?: string };

const ERRORS: Record<string, string> = {
  invalid_credentials: "이메일이나 비밀번호가 맞지 않아요.",
  email_not_confirmed: "아직 이메일 확인 전이에요. 메일함의 확인 링크를 눌러 주세요.",
  weak_password: "더 추측하기 어려운 비밀번호로 정해 주세요.",
  same_password: "지금과 다른 비밀번호로 정해 주세요.",
  email_exists: "이 이메일은 쓸 수 없어요. 이미 계정이 있다면 로그인해 주세요.",
  email_address_invalid: "이 이메일 주소는 쓸 수 없어요. 다른 주소를 적어 주세요.",
  over_email_send_rate_limit: "지금은 메일을 더 보낼 수 없어요. 한 시간쯤 뒤에 다시 시도해 주세요.",
  over_request_rate_limit: "요청이 많아요. 잠시 후 다시 시도해 주세요.",
  signup_disabled: "지금은 새로 가입할 수 없어요.",
  email_provider_disabled: "지금은 이메일로 가입할 수 없어요.",
};

/** Supabase answers a mail server that refuses with the same code as any other failure of its own. */
const noMail = ({ code, message = "" }: Problem) => code === "email_address_not_authorized" || /error sending/i.test(message);

/** What to tell the person who asked. */
export function explainAuth(error: Problem) {
  if (noMail(error)) return "확인 메일을 보내지 못했어요. 모아의 메일 설정에 문제가 있어 지금은 다시 시도해도 받을 수 없어요.";
  // Between two emails to the same address, or for the whole project in an hour: the code is the same.
  const seconds = /after (\d+) seconds?/.exec(error.message ?? "")?.[1];
  if (error.code === "over_email_send_rate_limit" && seconds) return `방금 메일을 보냈어요. ${seconds}초 뒤에 다시 시도해 주세요.`;
  if (ERRORS[error.code ?? ""]) return ERRORS[error.code!];
  if (!error.status || error.status >= 502) return "서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.";
  return "처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

/** One line for the server's log, without the address that Supabase repeats in some messages. */
export const authLog = (action: string, { code, status, name, message = "" }: Problem) =>
  JSON.stringify({ event: "auth-error", action, code: code ?? null, status: status ?? null, name: name ?? null, message: message.replace(/\S*@\S*/g, "[email]").slice(0, 200) });
