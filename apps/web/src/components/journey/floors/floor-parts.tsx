"use client";

import type { ReactNode } from "react";

import type { FloorNumber } from "./floor-anchors";

/** A floor's name, set on the floor itself: dark ink on the light floors, Calcite at depth. */
export function FloorHeading({
  floor,
  eyebrow,
  title,
  sub,
  dark = false,
  children,
}: {
  floor: FloorNumber;
  eyebrow: string;
  title: string;
  sub?: string;
  dark?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p
        className={`flex items-center gap-2 text-[10.5px] font-semibold tracking-[0.2em] uppercase ${dark ? "text-sand" : "text-strata-700"}`}
      >
        <span
          className={`grid size-5 place-items-center rounded-md font-mono text-[10.5px] tracking-normal ${
            dark ? "bg-calcite/12 text-calcite ring-1 ring-calcite/25" : "bg-earth/8 text-earth ring-1 ring-earth/20"
          }`}
        >
          {floor}
        </span>
        Floor {floor} · {eyebrow}
      </p>
      <h2 className={`mt-1.5 text-[26px] leading-tight font-semibold tracking-tight lg:text-[32px] ${dark ? "text-calcite" : "text-earth"}`}>
        {title}
      </h2>
      {sub ? <p className={`mt-1 max-w-2xl text-[13px] leading-snug ${dark ? "text-sand" : "text-strata-700"}`}>{sub}</p> : null}
      {children}
    </div>
  );
}
