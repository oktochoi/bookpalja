export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;
export const TARGET_PPI = 300;

export const mmToPt = (mm: number) => (mm * PT_PER_INCH) / MM_PER_INCH;
export const ptToMm = (pt: number) => (pt * MM_PER_INCH) / PT_PER_INCH;

/** `pxPerMm` is the current on-screen zoom, never a stored value. */
export const mmToPx = (mm: number, pxPerMm: number) => mm * pxPerMm;
export const pxToMm = (px: number, pxPerMm: number) => px / pxPerMm;
