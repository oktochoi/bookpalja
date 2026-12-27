import localFont from "next/font/local";

// The very files the PDF embeds, so glyph widths match.
const regular = localFont({
  src: "../../assets/fonts/pretendard-1.3.9/Pretendard-Regular.ttf",
  variable: "--font-pretendard-regular",
  display: "block",
  adjustFontFallback: false,
});
const bold = localFont({
  src: "../../assets/fonts/pretendard-1.3.9/Pretendard-Bold.ttf",
  variable: "--font-pretendard-bold",
  display: "block",
  adjustFontFallback: false,
});
const ui = localFont({
  src: [
    { path: "../../assets/fonts/pretendard-1.3.9/Pretendard-Regular.ttf", weight: "400" },
    { path: "../../assets/fonts/pretendard-1.3.9/Pretendard-Bold.ttf", weight: "700" },
  ],
});

export const editorFonts = `${ui.className} ${regular.variable} ${bold.variable}`;
