// Writes the emails that Supabase sends, and the two pictures in them, from the brand.
// Run with `npm run emails` after changing the words here or the logo. The HTML files in
// supabase/templates are pasted into the Supabase dashboard; see docs/DEPLOY.md.
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { WORDMARK } from "../components/brand";

const [BLUE, CREAM, INK, MUTED, LINE] = ["#3B51CE", "#FAF7F0", "#27252D", "#6D6870", "#E6E0D4"];
const FONT = "-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif";
type Email = { title: string; text: string; button: string; type: "email" | "recovery" | "email_change"; next: string; ignore: string; picture?: boolean };

/**
 * `token_hash` works in any browser, unlike the link of the default emails, which only
 * opens where the person signed up. Mail programs ignore most CSS, hence the tables.
 */
const html = ({ title, text, button, type, next, ignore, picture }: Email) => {
  const link = `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=${type}&next=${next}`;
  const row = (inside: string, top: number, more = "") => `<tr><td style="padding:${top}px 32px 0;font-family:${FONT};${more}">${inside}</td></tr>`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light only">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:${CREAM};word-break:keep-all">
<div style="display:none;max-height:0;overflow:hidden">${text}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${CREAM}"><tr><td align="center" style="padding:40px 0 48px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
${row(`<img src="{{ .SiteURL }}/email/logo.png" width="63" height="32" alt="모아" style="display:block;border:0;font-size:24px;font-weight:bold;color:${BLUE}">`, 0)}
${picture ? row(`<img src="{{ .SiteURL }}/email/book.jpg" width="456" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:4px">`, 32) : ""}
${row(title, 32, `font-size:26px;line-height:1.4;font-weight:bold;color:${INK}`)}
${row(text, 12, `font-size:16px;line-height:1.7;color:${INK}`)}
${row(`<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${BLUE}" style="border-radius:28px"><a href="${link}" style="display:inline-block;padding:16px 32px;font-family:${FONT};font-size:16px;line-height:24px;font-weight:bold;color:#FFFFFF;text-decoration:none">${button}</a></td></tr></table>`, 28)}
${row(`이 단추는 한 시간 동안, 한 번만 쓸 수 있어요. 눌러지지 않으면 아래 주소를 브라우저에 붙여 넣어 주세요.<br><a href="${link}" style="color:${MUTED};word-break:break-all">${link}</a>`, 28, `font-size:13px;line-height:1.7;color:${MUTED}`)}
${row(`<div style="border-top:1px solid ${LINE};padding-top:20px">${ignore}</div>`, 28, `font-size:13px;line-height:1.7;color:${MUTED}`)}
</table>
</td></tr></table>
</body>
</html>
`.replace(/\n{2,}/g, "\n");
};

const EMAILS: Record<string, Email> = {
  "confirm-signup": {
    title: "반가워요! 이제 하나만 남았어요.", text: "아래 단추를 누르면 가입이 끝나고, 사진을 모을 책장이 열려요.",
    button: "이메일 확인하기", type: "email", next: "{{ .RedirectTo }}", ignore: "모아에 가입한 적이 없다면 이 메일을 지워 주세요. 아무 일도 일어나지 않아요.", picture: true,
  },
  "change-email": {
    title: "이 이메일로 계정을 만들까요?", text: "아래 단추를 누르고 비밀번호를 정하면 돼요. 그동안 남긴 사진과 글은 그대로 이어져요.",
    button: "이메일 확인하기", type: "email_change", next: "/auth/update-password", ignore: "모아에서 이 이메일을 적은 적이 없다면 이 메일을 지워 주세요. 아무 일도 일어나지 않아요.", picture: true,
  },
  "reset-password": {
    title: "비밀번호를 새로 정해 주세요.", text: "아래 단추를 누르면 새 비밀번호를 정할 수 있어요.",
    button: "비밀번호 새로 정하기", type: "recovery", next: "/auth/update-password", ignore: "요청한 적이 없다면 이 메일을 지워 주세요. 비밀번호는 그대로예요.",
  },
};

mkdirSync("supabase/templates", { recursive: true });
for (const [name, email] of Object.entries(EMAILS)) writeFileSync(`supabase/templates/${name}.html`, html(email));

// Many mail programs show neither SVG nor WebP. Twice the size they are shown at.
mkdirSync("public/email", { recursive: true });
const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${WORDMARK.box}"><path d="${WORDMARK.d}" fill="none" stroke="${BLUE}" stroke-width="${WORDMARK.line}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
writeFileSync("public/email/logo.png", await sharp(Buffer.from(logo), { density: 300 }).resize({ height: 64 }).png().toBuffer());
writeFileSync("public/email/book.jpg", await sharp("assets/landing/friends-open.webp").resize({ width: 912 }).flatten({ background: CREAM }).jpeg({ quality: 78, mozjpeg: true }).toBuffer());
