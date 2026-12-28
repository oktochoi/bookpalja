import classicCover from "@/assets/templates/classic-cover.webp";
import classic1 from "@/assets/templates/classic-1.webp";
import classic2 from "@/assets/templates/classic-2.webp";
import diaryCover from "@/assets/templates/diary-cover.webp";
import diary1 from "@/assets/templates/diary-1.webp";
import diary2 from "@/assets/templates/diary-2.webp";
import magazineCover from "@/assets/templates/magazine-cover.webp";
import magazine1 from "@/assets/templates/magazine-1.webp";
import magazine2 from "@/assets/templates/magazine-2.webp";
import minimalCover from "@/assets/templates/minimal-cover.webp";
import minimal1 from "@/assets/templates/minimal-1.webp";
import minimal2 from "@/assets/templates/minimal-2.webp";

/** Drafts of the same photos in every style; see scripts/template-samples.ts. */
export const SAMPLES = {
  minimal: { cover: minimalCover, spreads: [minimal1, minimal2] },
  diary: { cover: diaryCover, spreads: [diary1, diary2] },
  magazine: { cover: magazineCover, spreads: [magazine1, magazine2] },
  classic: { cover: classicCover, spreads: [classic1, classic2] },
};
