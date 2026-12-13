/**
 * The validation board's stage, in its own units (it is scaled to fit): three lanes
 * under one another (the path, Cortex and the registry), one column per validation
 * step. The numbers are the design's; the board scales the whole stage.
 */

export const STAGE_W = 880;
export const STAGE_H = 470;

/** The lanes' slabs: left edge, width, and each lane's top. */
export const SLAB_X = 112;
export const SLAB_W = 748;
export const SLAB_H = 130;
export const LANE_TOP = { path: 31, cortex: 175, registry: 313 } as const;

/** Rails along each lane, and where the step columns sit on them. */
export const RAIL_Y = { path: 95, cortex: 239, registry: 377 } as const;
export const COLUMN_X0 = 175;
export const COLUMN_PITCH = 124;

/** Where things sit in a column, from the top of the stage. */
export const Y = {
  label: 0,
  core: 96,
  under: 146,
  linkA: 176,
  orb: 208,
  pill: 270,
  linkB: 294,
  cortexCard: 219,
  registryCard: 357,
  registryObject: 348,
  plate: 406,
} as const;

export const CARD_W = 118;
export const CARD_H = 42;
/** Gap between cards when a stack fans out. */
export const FAN_STEP = 46;

export function columnX(index: number): number {
  return COLUMN_X0 + index * COLUMN_PITCH;
}

/** One colour pair per step, light to deep: the 44.01 strata. */
export const STEP_COLOURS: [string, string][] = [
  ["#F1E6D8", "#CDBC9C"],
  ["#C9BC9F", "#8D8465"],
  ["#A8A087", "#5C5733"],
  ["#C7CEAD", "#7F8F3B"],
  ["#9EAD69", "#414F1B"],
  ["#6F7F35", "#1C2807"],
];

type Rgb = [number, number, number];

function rgbOf(hex: string): Rgb {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return a.map((value, index) => value + (b[index] - value) * t) as Rgb;
}

function css(colour: Rgb, alpha = 1): string {
  const [r, g, b] = colour.map((value) => Math.round(value));
  return alpha === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function rgba(hex: string, alpha: number): string {
  return css(rgbOf(hex), alpha);
}

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

/**
 * A cube's three faces in its step's colours, top lightest and right deepest. Colour
 * alone says what is done: a done cube is solid; one not done yet is clear glass.
 */
export function cubeFaces(light: string, deep: string, done: boolean, alpha: number): string {
  const a = rgbOf(light);
  const b = rgbOf(deep);
  const conic = (top: string, right: string, left: string) =>
    `conic-gradient(from -60deg at 50% 50%, ${top} 0deg 120deg, ${right} 120deg 240deg, ${left} 240deg 360deg)`;
  if (done) return conic(css(mix(a, b, 0.12)), css(mix(b, BLACK, 0.14)), css(mix(a, b, 0.55)));
  return conic(css(mix(a, WHITE, 0.6), alpha), css(mix(b, WHITE, 0.45), alpha), css(mix(a, WHITE, 0.35), alpha));
}

/**
 * A task's cube on the ring round its step's core: the front is the bottom, so the
 * task the ring turns to sits nearest. `spread` 0 is the step folded into one cube,
 * 1 every task out; cubes unfold one after another.
 */
export function cubeAt(angle: number, index: number, count: number, spread: number, big: number) {
  const theta = (((index * 360) / count + angle) * Math.PI) / 180;
  const depth = Math.cos(theta);
  const x = 38 * Math.sin(theta);
  const y = 27 * depth;
  const t = Math.max(0, Math.min(1, (spread - (0.45 * index) / Math.max(1, count - 1)) / 0.55));
  const e = t * t * (3 - 2 * t);
  const scale = (0.8 + (0.35 * (depth + 1)) / 2) * (0.35 + 0.65 * e) * big;
  const length = Math.hypot(x, y) || 1;
  return {
    transform: `translate(${(x * e).toFixed(2)}px, ${(y * e).toFixed(2)}px) scale(${scale.toFixed(3)})`,
    z: depth >= 0 ? 30 + Math.round(depth * 9) : 10 + Math.round((depth + 1) * 8),
    opacity: +(Math.min(1, e * 1.6) * (0.72 + (0.28 * (depth + 1)) / 2)).toFixed(3),
    // The light comes from the core: each cube is brightest on the side facing it.
    shine: `translate(${((-x / length) * 30).toFixed(1)}%, ${((-y / length) * 30).toFixed(1)}%)`,
  };
}
