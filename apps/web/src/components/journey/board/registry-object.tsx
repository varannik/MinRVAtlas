"use client";

import { useId } from "react";

import type { RegistryLook, Tone } from "@/lib/journey/history";

/**
 * Each registry's object in the lane under Cortex, and its colours. The object
 * stands for the registry; its disc is the registry's answer on the task Cortex is
 * on: dark while nothing has gone, a dashed ring while a document is with it, olivine
 * once accepted, ochre when it asks for changes, its own colour for what it sent back.
 *
 * Puro.earth's is drawn from its mark (a rounded square with a round cut, and a disc).
 * Isometric's mark is a wordmark only, so its object is drawn from its name instead:
 * a plate in isometric projection, with the disc standing on it.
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

const ISOMETRIC: RegistryStyle = {
  label: "Isometric",
  ink: "#1F2421",
  pale: "#E4E5E1",
  slab: ["#F2F2EF", "#E1E2DD"],
  border: "#BFC1BA",
  shadow: "rgba(31,36,33,.28)",
};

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

function discOf(look: RegistryLook, ink: string): Disc {
  const base = { ghost: false, check: false, bang: false, paper: false, glow: false };
  switch (look) {
    case "asleep":
      return { ...base, front: "#C9D0CF", side: "#A9B2B0" };
    case "idle":
      return { ...base, front: "#1A201F", side: "#0B0F0E" };
    case "ready":
      return { ...base, front: "#1A201F", side: "#0B0F0E", glow: true };
    case "waiting":
      return { ...base, front: "transparent", side: "transparent", ghost: true, paper: true };
    case "accepted":
      return { ...base, front: "#8B9C44", side: "#576627", check: true };
    case "changes":
      return { ...base, front: "#A77618", side: "#835A06", bang: true };
    case "received":
      return { ...base, front: ink, side: "#0B0F0E", paper: true };
  }
}

function PuroObject({ look }: { look: RegistryLook }) {
  const cut = useId();
  const asleep = look === "asleep";
  const frame = asleep
    ? { front: "#D0E7ED", side: "#A9C6CF", rim: "#FFFFFF", wall: "#8FB0BA" }
    : { front: "#00D0FF", side: "#0790B5", rim: "#9BEFFF", wall: "#02496A" };
  const disc = discOf(look, PURO.ink);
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
      <DiscMarks disc={disc} cx={128} cy={60} r={29} ink={PURO.ink} />
    </svg>
  );
}

/** Isometric's plate, drawn in isometric projection, with its disc standing on it. */
function IsometricObject({ look }: { look: RegistryLook }) {
  const asleep = look === "asleep";
  const plate = asleep
    ? { top: "#ECEDE9", left: "#D3D5CF", right: "#BFC1BA", edge: "#A9ABA4" }
    : { top: "#F7F7F4", left: "#C9CBC4", right: "#9C9F97", edge: "#1F2421" };
  const disc = discOf(look, ISOMETRIC.ink);
  // The disc: an isometric circle on the plate, lifted into a short cylinder.
  const cx = 80;
  const base = 56;
  const lift = 9;
  return (
    <svg aria-hidden viewBox="0 0 160 110" className="size-full overflow-visible">
      <ellipse cx="80" cy="103" rx="74" ry="6" fill="rgba(31,36,33,.16)" />
      <path d="M6 58 L80 95 L80 104 L6 67 Z" fill={plate.left} />
      <path d="M80 95 L154 58 L154 67 L80 104 Z" fill={plate.right} />
      <path d="M80 21 L154 58 L80 95 L6 58 Z" fill={plate.top} stroke={plate.edge} strokeWidth="1.4" strokeLinejoin="round" />
      {/* The plate's grid, in the projection that names it. */}
      <path d="M43 39.5 L117 76.5 M117 39.5 L43 76.5" stroke={plate.edge} strokeWidth=".8" opacity=".22" />
      {disc.ghost ? null : (
        <>
          <path
            d={`M${cx - 34} ${base} L${cx - 34} ${base - lift} A34 17 0 0 1 ${cx + 34} ${base - lift} L${cx + 34} ${base} A34 17 0 0 1 ${cx - 34} ${base} Z`}
            fill={disc.side}
          />
          <ellipse cx={cx} cy={base - lift} rx="34" ry="17" fill={disc.front} />
        </>
      )}
      <ellipse
        cx={cx}
        cy={base - lift}
        rx="34"
        ry="17"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="3"
        className={disc.glow ? "animate-pulse" : ""}
        opacity={disc.glow ? 1 : 0}
      />
      {disc.ghost ? (
        <ellipse cx={cx} cy={base - lift} rx="33" ry="16.5" fill="rgba(228,229,225,.65)" stroke={ISOMETRIC.ink} strokeWidth="2.4" strokeDasharray="6 6" />
      ) : null}
      <g opacity={disc.paper ? 1 : 0} className="transition-opacity duration-500" transform={`translate(${cx - 10} ${base - lift - 34}) rotate(-6 10 13)`}>
        <rect x="0" y="0" width="20" height="26" rx="2" fill="#FFFFFF" stroke={ISOMETRIC.ink} strokeWidth="1.6" />
        <path d="M4 8h12M4 13h12M4 18h7" stroke={ISOMETRIC.ink} strokeWidth="1.6" />
      </g>
      <DiscMarks disc={{ ...disc, ghost: false }} cx={cx} cy={base - lift} r={15} ink={ISOMETRIC.ink} flat />
    </svg>
  );
}

/** A tick when the registry accepted, an exclamation mark when it asked for changes; Puro's dashed ring while it has it. */
function DiscMarks({ disc, cx, cy, r, ink, flat = false }: { disc: Disc; cx: number; cy: number; r: number; ink: string; flat?: boolean }) {
  const squash = flat ? 0.55 : 1;
  return (
    <>
      {disc.ghost ? (
        <circle cx={cx} cy={cy} r={r} fill="rgba(208,231,237,.55)" stroke={ink} strokeWidth="2.6" strokeDasharray="6 6" />
      ) : null}
      {disc.check ? (
        <path
          d={`M${cx - 11} ${cy + 0.5 * squash}l7.5 ${7.5 * squash} 14.5 ${-15.5 * squash}`}
          fill="none"
          stroke="#0D1802"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {disc.bang ? (
        <path d={`M${cx} ${cy - 13.5 * squash}v${15.5 * squash}M${cx} ${cy + 12.5 * squash}v.5`} stroke="#F1F0F0" strokeWidth="5" strokeLinecap="round" />
      ) : null}
    </>
  );
}

function NeutralObject({ look }: { look: RegistryLook }) {
  const disc = discOf(look === "asleep" ? "asleep" : look, NONE.ink);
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
  const disc = discOf(look, style.ink);
  const discFill = disc.front === "transparent" ? style.pale : disc.front;
  if (registryId === "isometric") {
    return (
      <svg aria-hidden viewBox="0 0 24 12" className={`shrink-0 ${className}`}>
        <path d="M12 1 L23 6.5 L12 12 L1 6.5 Z" fill="#F7F7F4" stroke={style.ink} strokeWidth="1" strokeLinejoin="round" />
        <ellipse cx="12" cy="5.6" rx="5" ry="2.5" fill={discFill} stroke={disc.ghost ? style.ink : "none"} strokeWidth=".8" strokeDasharray={disc.ghost ? "1.5 1.5" : undefined} />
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
