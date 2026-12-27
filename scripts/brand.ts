// Writes every form of the logo from the shapes in components/brand.tsx.
// Run with `npm run brand` after changing them or the sample books.
import { mkdirSync, writeFileSync } from "node:fs";
import { GlobalFonts, createCanvas, loadImage } from "@napi-rs/canvas";
import sharp from "sharp";
import { PERSON, PHOTO, WORDMARK } from "../components/brand";

const [BLUE, CREAM, PEACH, INK, WHITE] = ["#3B51CE", "#FAF7F0", "#F6D8BA", "#27252D", "#FFFFFF"];
const OUT = "assets/brand";
const svg = (box: string, inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${inside}</svg>\n`;
const word = (color: string) => `<path d="${WORDMARK.d}" fill="none" stroke="${color}" stroke-width="${WORDMARK.line}" stroke-linecap="round" stroke-linejoin="round"/>`;
const person = (color: string) => `<circle cx="${PERSON.cx}" cy="${PERSON.cy}" r="${PERSON.r}" fill="${color}"/>`;
const pair = `<path d="${PHOTO}" fill="${WHITE}"/>${person(PEACH)}`;
const icon = (corner: number) => svg("0 0 100 100", `<rect width="100" height="100" rx="${corner}" fill="${BLUE}"/>${pair}`);
/** In one colour a gap keeps the two apart. */
const mono = (color: string) => svg("12 15 77 72", `<mask id="gap"><rect width="100" height="100" fill="#fff"/><circle cx="${PERSON.cx}" cy="${PERSON.cy}" r="${PERSON.r + 5}" fill="#000"/></mask><path d="${PHOTO}" fill="${color}" mask="url(#gap)"/>${person(color)}`);
const png = (source: string, size: number) => sharp(Buffer.from(source), { density: 400 }).resize(size, size).png().toBuffer();

mkdirSync(OUT, { recursive: true });
const files: Record<string, string> = {
  "logo": svg(WORDMARK.box, word(BLUE)),
  "logo-ink": svg(WORDMARK.box, word(INK)),
  "logo-white": svg(WORDMARK.box, word(WHITE)),
  "symbol": svg("12 15 77 72", `<path d="${PHOTO}" fill="${BLUE}"/>${person(PEACH)}`),
  "symbol-ink": mono(INK),
  "symbol-white": mono(WHITE),
  "app-icon": icon(0),
};
for (const [name, source] of Object.entries(files)) writeFileSync(`${OUT}/${name}.svg`, source);
writeFileSync(`${OUT}/app-icon-1024.png`, await png(icon(0), 1024)); // phones round the corners themselves
writeFileSync("app/apple-icon.png", await png(icon(0), 180));
writeFileSync("app/icon.svg", icon(24));

// An .ico is a list of pictures; PNGs are allowed in it.
const sizes = [16, 32, 48];
const pictures = await Promise.all(sizes.map((size) => png(icon(24), size)));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let at = head.length;
pictures.forEach((picture, i) => {
  const entry = 6 + 16 * i;
  head.writeUInt8(sizes[i], entry);
  head.writeUInt8(sizes[i], entry + 1);
  head.writeUInt16LE(1, entry + 4);
  head.writeUInt16LE(32, entry + 6);
  head.writeUInt32LE(picture.length, entry + 8);
  head.writeUInt32LE(at, entry + 12);
  at += picture.length;
});
writeFileSync("app/favicon.ico", Buffer.concat([head, ...pictures]));

// What a shared link looks like.
GlobalFonts.registerFromPath("assets/fonts/cafe24-ssurround-2.0/Cafe24Ssurround.woff2", "Headline");
const card = createCanvas(1200, 630);
const g = card.getContext("2d");
g.fillStyle = CREAM;
g.fillRect(0, 0, 1200, 630);
g.drawImage(await loadImage(await sharp(Buffer.from(files.logo), { density: 300 }).resize({ height: 72 }).png().toBuffer()), 72, 72);
g.fillStyle = INK;
g.font = "62px Headline";
["우리의", "순간들을", "하나로 모아."].forEach((line, i) => g.fillText(line, 72, 380 + i * 84));
g.translate(840, 330);
g.rotate(-0.07);
g.shadowColor = "rgba(39,37,45,0.28)";
g.shadowBlur = 40;
g.shadowOffsetY = 18;
g.drawImage(await loadImage(await sharp("assets/landing/friends-open.webp").png().toBuffer()), -330, -234, 740, 525);
for (const name of ["opengraph-image", "twitter-image"]) writeFileSync(`app/${name}.png`, await sharp(card.toBuffer("image/png")).png({ palette: true, quality: 90 }).toBuffer());
