"use client";

import { useState } from "react";

import { laneLine, registryNow, type DeckCard } from "@/lib/journey/history";
import type { TrailLane } from "@/lib/journey/types";
import { CARD_H, CARD_W, FAN_STEP } from "./geometry";
import { RegistryMark, registryStyle, toneColours } from "./registry-object";

/**
 * The cards a lane keeps under a step: one per task with a document in that lane,
 * newest in front, each with the task's latest status there. Hovering the stack, or
 * tabbing into it, fans it out so each card can be opened; a card opens that
 * task's history in that lane.
 */
export function LaneDeck({
  cards,
  lane,
  registryId,
  registryLabel,
  top,
  shown,
  openTaskId,
  onOpen,
}: {
  cards: DeckCard[];
  lane: TrailLane;
  registryId: string | null;
  registryLabel: string;
  top: number;
  /** False under the step Cortex and the registry are at: they stand for it there. */
  shown: boolean;
  /** The task whose history is open in this lane, ringed. */
  openTaskId: string | null;
  onOpen: (taskId: string) => void;
}) {
  const [fanned, setFanned] = useState(false);
  const count = cards.length;
  const visible = shown && count > 0;
  const fan = visible && fanned && count > 1;
  const style = registryStyle(registryId);
  const cortex = lane === "cortex";
  const spanTop = fan ? -((count - 1) / 2) * FAN_STEP - 4 : 0;
  const spanHeight = fan ? (count - 1) * FAN_STEP + CARD_H + 8 : CARD_H;

  return (
    <div
      className="absolute transition-opacity duration-500"
      onMouseEnter={() => setFanned(true)}
      onMouseLeave={() => setFanned(false)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFanned(false);
      }}
      style={{
        left: -CARD_W / 2,
        top,
        width: CARD_W,
        height: CARD_H,
        zIndex: fan ? 60 : 8,
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? "auto" : "none",
        transitionDelay: visible ? "0.45s" : "0s",
      }}
    >
      {/* Keeps the fanned stack open across the gaps between its cards. */}
      <span className="absolute -inset-x-1.5" style={{ top: spanTop, height: spanHeight }} />
      {cards.map((card, index) => {
        const front = fan || index === 0;
        const line = laneLine(card.last, registryLabel);
        const tone = toneColours(line.tone, style);
        const ink = cortex ? "#576627" : tone.ink === "#FFFFFF" ? style.ink : tone.ink;
        const ringed = card.task.id === openTaskId;
        const look = cortex ? null : registryNow(card.task, card.state, registryLabel).look;
        return (
          <button
            key={card.task.id}
            type="button"
            onClick={() => {
              setFanned(false);
              onOpen(card.task.id);
            }}
            onFocus={() => setFanned(true)}
            tabIndex={visible && front ? 0 : -1}
            aria-label={`${index === 0 && count > 1 && !fan ? `${count} tasks with documents here. Newest: ` : ""}${card.task.label}, ${line.text}. Open its history.`}
            title={`${card.task.label} · ${line.text}`}
            className="absolute top-0 left-0 flex items-center gap-1.5 rounded-[10px] px-1.5 py-1 text-left transition-[transform,opacity] duration-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olivine-800"
            style={{
              width: CARD_W,
              height: CARD_H,
              background: cortex ? "rgba(255,255,255,.94)" : `linear-gradient(180deg, #FFFFFF, ${style.pale})`,
              borderRadius: cortex ? 10 : 13,
              boxShadow: cortex
                ? `${ringed ? "0 0 0 2px #576627" : "0 0 0 1px rgba(139,156,68,.35)"}, 0 10px 16px -12px rgba(13,24,2,.45)`
                : `${ringed ? `0 0 0 2px ${style.ink}` : `0 0 0 1px ${style.border}`}, 0 10px 16px -12px ${style.shadow}`,
              transform: `translateY(${fan ? (index - (count - 1) / 2) * FAN_STEP : -5 * index}px) scale(${fan ? 1 : 1 - 0.05 * index})`,
              zIndex: 20 - index,
              opacity: fan || index < 3 ? 1 : 0,
              pointerEvents: visible && front ? "auto" : "none",
            }}
          >
            {cortex ? (
              <span className="size-[13px] shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#EEE5DB_0%,#C7CEAD_30%,#8D8465_64%,#262C10_100%)] shadow-[0_0_0_2px_rgba(168,160,135,.22)]" />
            ) : (
              <RegistryMark registryId={registryId} look={look ?? "idle"} />
            )}
            <span className="flex min-w-0 flex-col gap-px">
              <span className="truncate text-[10px] leading-tight font-semibold text-earth">{card.task.label}</span>
              <span className="truncate text-[9.5px] leading-tight" style={{ color: ink }}>
                {line.text}
              </span>
            </span>
            {index === 0 && count > 1 && !fan ? (
              <span
                className="absolute -top-[7px] -right-1.5 h-4 min-w-4 rounded-full px-1 text-center text-[9.5px] leading-4 font-bold text-[#F1F0F0] shadow-[0_0_0_2px_#FFFFFF]"
                style={{ background: cortex ? "#576627" : style.ink }}
              >
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
