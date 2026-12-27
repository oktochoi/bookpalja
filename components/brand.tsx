/** Drawn for the brand, not typed. The files in assets/brand are made from these by `npm run brand`. */
export const WORDMARK = { box: "0 0 198 100", line: 17, d: "M29 12H55A13 13 0 0 1 68 25V37A13 13 0 0 1 55 50H29A13 13 0 0 1 16 37V25A13 13 0 0 1 29 12ZM42 50V84M10 84H74M96 47A27 27 0 0 1 150 47A27 27 0 0 1 96 47ZM172 12V88M172 47H189" };
/** A photo (ㅁ) and a person (ㅇ), put together. In a box of 100. */
export const PHOTO = "M29 20H49A12 12 0 0 1 61 32V52A12 12 0 0 1 49 64H29A12 12 0 0 1 17 52V32A12 12 0 0 1 29 20Z";
export const PERSON = { cx: 61, cy: 59, r: 23 };

/** The name as a picture, in the colour of the text around it. */
export const Logo = ({ className }: { className?: string }) => (
  <svg viewBox={WORDMARK.box} role="img" aria-label="모아" className={className} fill="none" stroke="currentColor" strokeWidth={WORDMARK.line} strokeLinecap="round" strokeLinejoin="round"><path d={WORDMARK.d} /></svg>
);
