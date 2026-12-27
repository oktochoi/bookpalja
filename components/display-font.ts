import localFont from "next/font/local";

/** Large headings only; everything else is Pretendard. */
export const displayFont = localFont({ src: "../assets/fonts/google-fonts-d50d12f/gowunbatang/GowunBatang-Bold.woff2", display: "swap", adjustFontFallback: false, fallback: ["serif"] });
