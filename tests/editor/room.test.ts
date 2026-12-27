import { describe, expect, it } from "vitest";
import { PEER_COLORS, pause } from "@/features/editor/use-room";

describe("room", () => {
  it("stays under half of the free allowance of 100 messages a second", () => {
    for (let people = 2; people <= 10; people++) {
      // Counted once when sent and once for everyone who gets it, with everybody moving at once.
      const each = 1000 / pause(people);
      expect(people * each * people, `${people} people`).toBeLessThanOrEqual(50);
    }
    expect(1000 / pause(2)).toBeGreaterThanOrEqual(5);
  });
  it("keeps names readable in white on every colour", () => {
    for (const color of PEER_COLORS) {
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05), color).toBeGreaterThanOrEqual(4.5);
    }
  });
});
