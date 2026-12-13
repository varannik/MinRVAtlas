/**
 * DOM anchors the floor links join, marked with `data-floor-anchor`: the validation
 * board ("scene") and the validated project on it ("hub"), the first monitoring
 * period on the ledger, the selected period, and the calculation tree.
 */
export type FloorAnchor = "scene" | "hub" | "first" | "selected" | "calc";

export const FLOOR_IDS = {
  1: "floor-validation",
  2: "floor-ledger",
  3: "floor-calc",
} as const;

export type FloorNumber = keyof typeof FLOOR_IDS;

/** Scroll the journey to one of its floors. */
export function goToFloor(floor: FloorNumber, smooth = true): void {
  document.getElementById(FLOOR_IDS[floor])?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
}
