import localFont from "next/font/local";

// The very files the PDF embeds, so glyph widths match. None may be preloaded: the
// styles of all of them end up in one file, and any page with that file, such as the
// shelf, would then fetch megabytes ahead for nothing.
const regular = localFont({
  src: "../../assets/fonts/pretendard-1.3.9/Pretendard-Regular.ttf",
  variable: "--font-pretendard-regular",
  display: "block",
  adjustFontFallback: false,
  preload: false,
});
const bold = localFont({
  src: "../../assets/fonts/pretendard-1.3.9/Pretendard-Bold.ttf",
  variable: "--font-pretendard-bold",
  display: "block",
  adjustFontFallback: false,
  preload: false,
});
const ui = localFont({
  src: [
    { path: "../../assets/fonts/pretendard-1.3.9/Pretendard-Regular.ttf", weight: "400" },
    { path: "../../assets/fonts/pretendard-1.3.9/Pretendard-Bold.ttf", weight: "700" },
  ],
  preload: false,
});


// The others hold the same outlines as the files for the PDF, packed for the web.
// Browsers fetch them only for words that use them. Next needs every call spelled out.
const gowunDodum = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/gowundodum/GowunDodum-Regular.woff2", variable: "--font-gowun-dodum", display: "block", adjustFontFallback: false, preload: false });
const gowunBatang = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/gowunbatang/GowunBatang-Regular.woff2", variable: "--font-gowun-batang", display: "block", adjustFontFallback: false, preload: false });
const gowunBatangBold = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/gowunbatang/GowunBatang-Bold.woff2", variable: "--font-gowun-batang-bold", display: "block", adjustFontFallback: false, preload: false });
const nanumMyeongjo = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/nanummyeongjo/NanumMyeongjo-Regular.woff2", variable: "--font-nanum-myeongjo", display: "block", adjustFontFallback: false, preload: false });
const nanumMyeongjoBold = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/nanummyeongjo/NanumMyeongjo-Bold.woff2", variable: "--font-nanum-myeongjo-bold", display: "block", adjustFontFallback: false, preload: false });
const nanumPen = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/nanumpenscript/NanumPenScript-Regular.woff2", variable: "--font-nanum-pen", display: "block", adjustFontFallback: false, preload: false });
const gaegu = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/gaegu/Gaegu-Regular.woff2", variable: "--font-gaegu", display: "block", adjustFontFallback: false, preload: false });
const gaeguBold = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/gaegu/Gaegu-Bold.woff2", variable: "--font-gaegu-bold", display: "block", adjustFontFallback: false, preload: false });
const eastSeaDokdo = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/eastseadokdo/EastSeaDokdo-Regular.woff2", variable: "--font-east-sea-dokdo", display: "block", adjustFontFallback: false, preload: false });
const jua = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/jua/Jua-Regular.woff2", variable: "--font-jua", display: "block", adjustFontFallback: false, preload: false });
const doHyeon = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/dohyeon/DoHyeon-Regular.woff2", variable: "--font-do-hyeon", display: "block", adjustFontFallback: false, preload: false });
const songMyung = localFont({ src: "../../assets/fonts/google-fonts-d50d12f/songmyung/SongMyung-Regular.woff2", variable: "--font-song-myung", display: "block", adjustFontFallback: false, preload: false });

/** All but Pretendard, which most pages have as the UI font. */
export const bookFonts = [gowunDodum, gowunBatang, gowunBatangBold, nanumMyeongjo, nanumMyeongjoBold, nanumPen, gaegu, gaeguBold, eastSeaDokdo, jua, doHyeon, songMyung].map((font) => font.variable).join(" ");
export const editorFonts = `${ui.className} ${regular.variable} ${bold.variable} ${bookFonts}`;
