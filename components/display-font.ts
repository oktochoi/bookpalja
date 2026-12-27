import localFont from "next/font/local";

/** 카페24 써라운드, for headlines only; everything else is Wanted Sans. */
export const displayFont = localFont({ src: "../assets/fonts/cafe24-ssurround-2.0/Cafe24Ssurround.woff2", weight: "400 900", display: "swap", adjustFontFallback: false, fallback: ["Wanted Sans Variable", "sans-serif"] });
