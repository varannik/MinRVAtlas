"use client";

import { useId } from "react";

import type { RegistryLook, Tone } from "@/lib/journey/history";

/**
 * Each registry's object in the lane under Cortex, and its colours. The object
 * stands for the registry; its disc is the registry's answer on the task Cortex is
 * on: dark while nothing has gone, a dashed ring while a document is with it, olivine
 * once accepted, ochre when it asks for changes, its own colour for what it sent back.
 *
 * Each is drawn from the registry's own mark and colours, as a raised tile with the
 * disc beside it. Puro.earth's: a rounded square in its cyan with a round cut.
 * Isometric's: a tile in its pink (#F9DFE2, rose sides) carrying its symbol, a
 * serifed I with four serifed arms along the isometric axes, in its warm black; its
 * answer is a hexagon, as Certify frames the mark, where Puro's is a disc.
 */

export interface RegistryStyle {
  label: string;
  /** Text and rail colour. */
  ink: string;
  /** Pale fill behind a status. */
  pale: string;
  slab: [string, string];
  border: string;
  shadow: string;
}

const PURO: RegistryStyle = {
  label: "Puro.earth",
  ink: "#02496A",
  pale: "#D0E7ED",
  slab: ["#E9EDEF", "#D0E7ED"],
  border: "#A9C6CF",
  shadow: "rgba(2,73,106,.32)",
};

/** Isometric's warm black, its pink and its rose (isometric.com's palette). */
const ISOMETRIC: RegistryStyle = {
  label: "Isometric",
  ink: "#211E1F",
  pale: "#F9DFE2",
  slab: ["#FDF7F8", "#F6E2E5"],
  border: "#DDC6C9",
  shadow: "rgba(33,30,31,.26)",
};

/** Isometric's symbol, 27.14 × 30, as on isometric.com. */
const ISOMETRIC_SYMBOL =
  "M12.8252 1.382L9.40003 1.382L9.40003 0L17.7382 0L17.7382 1.382L14.3141 1.382L14.3141 28.619L17.7382 28.619L17.7382 30L9.40003 30L9.40003 28.618L12.8242 28.618L12.8242 1.382L12.8252 1.382ZM8.50694 13.037C8.88146 13.247 9.3599 13.122 9.57597 12.759C9.79204 12.395 9.66343 11.93 9.28994 11.72L1.48882 7.343L1.48882 4.467L0 4.467L0 12.074L1.48882 12.074L1.48882 9.099L8.50694 13.037ZM1.48882 20.901L1.48882 17.926L0 17.926L0 25.533L1.48882 25.533L1.48882 22.656L9.28891 18.279C9.66343 18.069 9.79101 17.604 9.57494 17.24C9.35887 16.876 8.88043 16.752 8.50591 16.962L1.48882 20.901ZM18.6313 16.963C18.2568 16.753 17.7784 16.878 17.5633 17.241C17.3472 17.605 17.4759 18.07 17.8494 18.28L25.6494 22.657L25.6494 25.534L27.1383 25.534L27.1383 17.927L25.6494 17.927L25.6494 20.902L18.6313 16.963ZM25.6494 9.099L25.6494 12.074L27.1383 12.074L27.1383 4.467L25.6494 4.467L25.6494 7.344L17.8494 11.721C17.4748 11.931 17.3472 12.396 17.5633 12.76C17.7794 13.124 18.2578 13.248 18.6313 13.038L25.6494 9.099Z";

const NONE: RegistryStyle = {
  label: "The registry",
  ink: "#57544A",
  pale: "#EADAC7",
  slab: ["#F4EEE6", "#EADAC7"],
  border: "#D2C8B0",
  shadow: "rgba(13,24,2,.2)",
};

export function registryStyle(registryId: string | null | undefined): RegistryStyle {
  if (registryId === "puro") return PURO;
  if (registryId === "isometric") return ISOMETRIC;
  return NONE;
}

/** A status's colours: Cortex's olivine and ochre, the registry's own ink for what is with it or came from it. */
export function toneColours(tone: Tone | null, style: RegistryStyle): { bg: string; ink: string } {
  switch (tone) {
    case "waiting":
      return { bg: style.ink, ink: "#FFFFFF" };
    case "reply":
      return { bg: style.pale, ink: style.ink };
    case "accepted":
      return { bg: "#DCDFCE", ink: "#414F1B" };
    case "changes":
      return { bg: "#EFDDB5", ink: "#835A06" };
    case "ready":
      return { bg: "#DCDFCE", ink: "#414F1B" };
    case "draft":
      return { bg: "#F1EBE2", ink: "#3B3E2F" };
    default:
      return { bg: "transparent", ink: style.ink };
  }
}

interface Disc {
  front: string;
  side: string;
  /** A dashed ring: the document is with the registry. */
  ghost: boolean;
  check: boolean;
  bang: boolean;
  /** A sheet of paper: what went, or came back. */
  paper: boolean;
  glow: boolean;
}

/**
 * A pointy-top hexagon with rounded corners, centred on (cx, cy), `r` from the centre
 * to a corner: Isometric's answer takes this shape, as Certify frames its mark.
 */
function hexagon(cx: number, cy: number, r: number, round = r * 0.16): string {
  const corners = Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  });
  const toward = (from: number[], to: number[], by: number) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return [from[0] + ((to[0] - from[0]) * by) / length, from[1] + ((to[1] - from[1]) * by) / length];
  };
  const f = (n: number) => n.toFixed(2);
  return (
    corners
      .map((corner, i) => {
        const before = toward(corner, corners[(i + 5) % 6], round);
        const after = toward(corner, corners[(i + 1) % 6], round);
        return `${i === 0 ? "M" : "L"}${f(before[0])} ${f(before[1])} Q${f(corner[0])} ${f(corner[1])} ${f(after[0])} ${f(after[1])}`;
      })
      .join(" ") + " Z"
  );
}

/** A registry's disc colours: dark while nothing has gone, its own for what it sent back. */
interface DiscPalette {
  asleep: [string, string];
  dark: [string, string];
  own: [string, string];
}

const PURO_DISC: DiscPalette = { asleep: ["#C9D0CF", "#A9B2B0"], dark: ["#1A201F", "#0B0F0E"], own: [PURO.ink, "#0B0F0E"] };
const ISOMETRIC_DISC: DiscPalette = { asleep: ["#DDD9DA", "#BFB8BB"], dark: [ISOMETRIC.ink, "#0E0C0D"], own: ["#E4A6A6", "#B9797D"] };

function discOf(look: RegistryLook, palette: DiscPalette): Disc {
  const base = { ghost: false, check: false, bang: false, paper: false, glow: false };
  switch (look) {
    case "asleep":
      return { ...base, front: palette.asleep[0], side: palette.asleep[1] };
    case "idle":
      return { ...base, front: palette.dark[0], side: palette.dark[1] };
    case "ready":
      return { ...base, front: palette.dark[0], side: palette.dark[1], glow: true };
    case "waiting":
      return { ...base, front: "transparent", side: "transparent", ghost: true, paper: true };
    case "accepted":
      return { ...base, front: "#8B9C44", side: "#576627", check: true };
    case "changes":
      return { ...base, front: "#A77618", side: "#835A06", bang: true };
    case "received":
      return { ...base, front: palette.own[0], side: palette.own[1], paper: true };
  }
}

function PuroObject({ look }: { look: RegistryLook }) {
  const cut = useId();
  const asleep = look === "asleep";
  const frame = asleep
    ? { front: "#D0E7ED", side: "#A9C6CF", rim: "#FFFFFF", wall: "#8FB0BA" }
    : { front: "#00D0FF", side: "#0790B5", rim: "#9BEFFF", wall: "#02496A" };
  const disc = discOf(look, PURO_DISC);
  return (
    <svg aria-hidden viewBox="0 0 160 110" className="size-full overflow-visible">
      <defs>
        <clipPath id={cut}>
          <circle cx="48" cy="60" r="30" />
        </clipPath>
      </defs>
      <ellipse cx="84" cy="104" rx="78" ry="6" fill="rgba(2,73,106,.18)" />
      {[17.6, 14.4, 11.2].map((x, index) => (
        <rect key={x} x={x} y={11.6 + index * 2.8} width="80" height="80" rx="25" fill={frame.side} />
      ))}
      <rect x="8" y="20" width="80" height="80" rx="25" fill={frame.front} />
      <rect x="8.6" y="20.6" width="78.8" height="78.8" rx="24.4" fill="none" stroke={frame.rim} strokeWidth="1.2" opacity=".7" />
      <circle cx="48" cy="60" r="30" fill={frame.wall} />
      <circle cx="57.6" cy="51.6" r="30" fill="#DDEBEF" clipPath={`url(#${cut})`} />
      <circle cx="48" cy="60" r="33.5" fill="none" stroke="#FFFFFF" strokeWidth="3" className={disc.glow ? "animate-pulse" : ""} opacity={disc.glow ? 1 : 0} />
      <g opacity={disc.paper && look === "waiting" ? 1 : 0} className="transition-opacity duration-500" transform="rotate(-8 49 60)">
        <rect x="39" y="46" width="21" height="27" rx="2" fill="#FFFFFF" stroke={PURO.ink} strokeWidth="1.6" />
        <path d="M43 54h13M43 59h13M43 64h8" stroke={PURO.ink} strokeWidth="1.6" />
      </g>
      <circle cx="135.2" cy="53.6" r="30" fill={disc.side} />
      <circle cx="131.6" cy="56.8" r="30" fill={disc.side} />
      <circle cx="128" cy="60" r="30" fill={disc.front} />
      <DiscMarks disc={disc} cx={128} cy={60} r={29} ink={PURO.ink} pale="rgba(208,231,237,.55)" />
    </svg>
  );
}

/**
 * Isometric's tile: its symbol on its pink, raised like Puro's, with the disc beside it.
 * The paper lies on the tile while a document is with Isometric.
 */
function IsometricObject({ look }: { look: RegistryLook }) {
  const asleep = look === "asleep";
  const tile = asleep
    ? { front: "#F0EEEE", side: "#DDD9DA", rim: "#FFFFFF", mark: "#BFB8BB" }
    : { front: ISOMETRIC.pale, side: "#E4A6A6", rim: "#FFFFFF", mark: ISOMETRIC.ink };
  const disc = discOf(look, ISOMETRIC_DISC);
  return (
    <svg aria-hidden viewBox="0 0 160 110" className="size-full overflow-visible">
      <ellipse cx="84" cy="104" rx="78" ry="6" fill="rgba(33,30,31,.16)" />
      {[17.6, 14.4, 11.2].map((x, index) => (
        <rect key={x} x={x} y={11.6 + index * 2.8} width="80" height="80" rx="18" fill={tile.side} />
      ))}
      <rect x="8" y="20" width="80" height="80" rx="18" fill={tile.front} />
      <rect x="8.6" y="20.6" width="78.8" height="78.8" rx="17.4" fill="none" stroke={tile.rim} strokeWidth="1.2" opacity=".8" />
      {/* Faint under the paper while a document is with Isometric. */}
      <path
        d={ISOMETRIC_SYMBOL}
        fill={tile.mark}
        opacity={look === "waiting" ? 0.22 : 1}
        className="transition-opacity duration-500"
        transform="translate(24.25 33.75) scale(1.75)"
      />
      <rect x="4.5" y="16.5" width="87" height="87" rx="21.5" fill="none" stroke="#FFFFFF" strokeWidth="3" className={disc.glow ? "animate-pulse" : ""} opacity={disc.glow ? 1 : 0} />
      <g opacity={disc.paper && look === "waiting" ? 1 : 0} className="transition-opacity duration-500" transform="rotate(-8 49 60)">
        <rect x="38" y="45" width="22" height="28" rx="2" fill="#FFFFFF" stroke={ISOMETRIC.ink} strokeWidth="1.6" />
        <path d="M42 53h14M42 58h14M42 63h9" stroke={ISOMETRIC.ink} strokeWidth="1.6" />
      </g>
      {/* Its answer: a hexagon, raised like the tile, with Certify's thin light rim. */}
      <path d={hexagon(135.2, 53.6, 33)} fill={disc.side} />
      <path d={hexagon(131.6, 56.8, 33)} fill={disc.side} />
      <path d={hexagon(128, 60, 33)} fill={disc.front} />
      {disc.ghost ? null : <path d={hexagon(128, 60, 31.4)} fill="none" stroke="#FFFFFF" strokeWidth="1.1" opacity=".55" />}
      <DiscMarks disc={disc} cx={128} cy={60} r={32} ink={ISOMETRIC.ink} pale="rgba(249,223,226,.7)" hex />
    </svg>
  );
}

/** A tick when the registry accepted, an exclamation mark when it asked for changes; a dashed ring while it has the document. */
function DiscMarks({ disc, cx, cy, r, ink, pale, hex = false }: { disc: Disc; cx: number; cy: number; r: number; ink: string; pale: string; hex?: boolean }) {
  return (
    <>
      {disc.ghost ? (
        hex ? (
          <path d={hexagon(cx, cy, r)} fill={pale} stroke={ink} strokeWidth="2.6" strokeDasharray="6 6" />
        ) : (
          <circle cx={cx} cy={cy} r={r} fill={pale} stroke={ink} strokeWidth="2.6" strokeDasharray="6 6" />
        )
      ) : null}
      {disc.check ? (
        <path
          d={`M${cx - 11} ${cy + 0.5}l7.5 7.5 14.5 -15.5`}
          fill="none"
          stroke="#0D1802"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {disc.bang ? (
        <path d={`M${cx} ${cy - 13.5}v15.5M${cx} ${cy + 12.5}v.5`} stroke="#F1F0F0" strokeWidth="5" strokeLinecap="round" />
      ) : null}
    </>
  );
}

function NeutralObject({ look }: { look: RegistryLook }) {
  const disc = discOf(look, PURO_DISC);
  return (
    <svg aria-hidden viewBox="0 0 160 110" className="size-full overflow-visible">
      <ellipse cx="80" cy="103" rx="70" ry="6" fill="rgba(13,24,2,.12)" />
      <rect x="30" y="24" width="100" height="72" rx="18" fill="#EADAC7" stroke="#BEB290" strokeWidth="1.5" strokeDasharray="5 5" />
      <circle cx="80" cy="60" r="24" fill={disc.front === "transparent" ? "#F4EEE6" : disc.front} opacity=".6" />
    </svg>
  );
}

export function RegistryObject({ registryId, look }: { registryId: string | null | undefined; look: RegistryLook }) {
  if (registryId === "puro") return <PuroObject look={look} />;
  if (registryId === "isometric") return <IsometricObject look={look} />;
  return <NeutralObject look={look} />;
}

/** The registry's object, small: on its lane's cards and in the header. */
export function RegistryMark({ registryId, look = "idle", className = "h-2 w-4" }: { registryId: string | null | undefined; look?: RegistryLook; className?: string }) {
  const style = registryStyle(registryId);
  const disc = discOf(look, registryId === "isometric" ? ISOMETRIC_DISC : PURO_DISC);
  const discFill = disc.front === "transparent" ? style.pale : disc.front;
  if (registryId === "isometric") {
    return (
      <svg aria-hidden viewBox="0 0 24 12" className={`shrink-0 ${className}`}>
        <rect x="0" y="0" width="12" height="12" rx="3" fill={ISOMETRIC.pale} stroke="#E4A6A6" strokeWidth=".6" />
        <path d={ISOMETRIC_SYMBOL} fill={style.ink} transform="translate(2.2 1.6) scale(.29)" />
        <path d={hexagon(18.4, 6, 5.6, 0.9)} fill={discFill} stroke={disc.ghost ? style.ink : "none"} strokeWidth="1" strokeDasharray={disc.ghost ? "2 2" : undefined} />
      </svg>
    );
  }
  if (registryId === "puro") {
    return (
      <svg aria-hidden viewBox="0 0 24 12" className={`shrink-0 ${className}`}>
        <rect x="0" y="0" width="12" height="12" rx="3.6" fill="#00D0FF" />
        <circle cx="6" cy="6" r="4.2" fill={style.ink} />
        <circle cx="18.4" cy="6" r="4.4" fill={discFill} stroke={disc.ghost ? style.ink : "none"} strokeWidth="1" strokeDasharray={disc.ghost ? "2 2" : undefined} />
      </svg>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 24 12" className={`shrink-0 ${className}`}>
      <rect x="1" y="1" width="22" height="10" rx="4" fill="none" stroke={style.ink} strokeWidth="1" strokeDasharray="2 2" />
    </svg>
  );
}
