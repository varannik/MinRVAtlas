import type { ReactNode } from "react";

/**
 * The pieces of a journey task's conversation: Cortex's avatar and what it says,
 * and the fields and buttons the person answers with.
 */

export const INPUT =
  "h-9 w-full min-w-0 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 text-[13px] text-white placeholder:text-white/35 outline-none transition-[border-color,box-shadow] [color-scheme:dark] focus:border-[#A8A087] focus:shadow-[0_0_0_3px_rgba(168,160,135,0.3)] disabled:opacity-60";

export const SEND =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 text-[12px] font-semibold text-[#0D1802] transition-colors hover:bg-[#D9D0C3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40";

export const GHOST =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12px] font-semibold text-white/85 transition-colors hover:bg-white/10";

/** Cortex's avatar: the moon's colours as a small sphere. */
export function CortexAvatar({ size = 26, busy = false }: { size?: number; busy?: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative inline-block shrink-0 rounded-full ${busy ? "animate-pulse" : ""}`}
      style={{
        width: size,
        height: size,
        background: "radial-gradient(circle at 35% 30%, #EEE5DB 0%, #C7CEAD 30%, #8D8465 64%, #262C10 100%)",
        boxShadow: "0 0 0 2px rgba(168,160,135,0.22), 0 0 14px rgba(178,190,139,0.5)",
      }}
    />
  );
}

type Tone = "cortex" | "ok" | "warn" | "note";

const TONE: Record<Tone, string> = {
  cortex: "bg-[#6F663F]/[0.16] text-white ring-1 ring-[#A8A087]/20",
  ok: "bg-[#8B9C44]/[0.16] text-[#DCDFCE] ring-1 ring-[#8B9C44]/30",
  warn: "bg-[#A77618]/[0.2] text-[#EACD9C] ring-1 ring-[#A77618]/40",
  note: "bg-white/[0.05] text-white/80 ring-1 ring-white/10",
};

export function CortexSays({ children, busy = false, tone = "cortex" }: { children: ReactNode; busy?: boolean; tone?: Tone }) {
  return (
    <div className="flex items-start gap-2">
      <CortexAvatar busy={busy} />
      <div className={`min-w-0 flex-1 rounded-2xl rounded-tl-sm px-3 py-2 text-[12.5px] leading-snug wrap-anywhere ${TONE[tone]}`}>
        {children}
      </div>
    </div>
  );
}
