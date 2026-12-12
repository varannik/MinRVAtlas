"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, MessageSquareText } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import {
  CAPABILITY_BY_ID,
  LOBES,
  capabilitiesIn,
  isCapabilityId,
} from "@/lib/cortex/capabilities";
import { CORTEX_ID } from "@/lib/cortex/uploads";
import { stagedFor, useCortex } from "@/store/cortex-store";
import { AppSwitcher } from "../nav/app-switcher";
import { AddToCortex, AddToCortexButton } from "./add-to-cortex";
import { CapabilityPanel, CorePanel } from "./capability-panel";

const EASE = [0.22, 1, 0.36, 1] as const;

function Waking() {
  return (
    <div className="grid h-full place-items-center">
      <div className="flex items-center gap-3 text-xs tracking-[0.2em] text-sand uppercase">
        <span className="size-2 animate-pulse rounded-full bg-olivine-300" />
        Waking Cortex
      </div>
    </div>
  );
}

const BrainScene = dynamic(
  () => import("./brain-scene").then((mod) => mod.BrainScene),
  { ssr: false, loading: Waking },
);

function CapabilityRail({ hidden }: { hidden: boolean }) {
  const selected = useCortex((state) => state.selected);
  const hovered = useCortex((state) => state.hovered);
  const staged = useCortex((state) => state.staged);
  const select = useCortex((state) => state.select);
  const hover = useCortex((state) => state.hover);

  return (
    <nav
      aria-label="Cortex capabilities"
      aria-hidden={hidden || undefined}
      // Below the header in one column (CortexWorkspace), so a taller header pushes it down.
      // Each lobe's pins wrap as chips, so all of them fit without scrolling; it scrolls only on a very short screen.
      className={`glass-dark scroll-slim hidden min-h-0 w-[17rem] shrink overflow-y-auto rounded-[22px] p-3 transition-opacity duration-300 lg:block ${
        hidden ? "pointer-events-none opacity-0" : "pointer-events-auto opacity-100"
      }`}
    >
      <div className="grid gap-2.5">
        {LOBES.map((lobe) => (
          <div key={lobe.id} className="grid gap-1">
            <div className="flex items-center gap-1.5 px-0.5 text-[10px] font-semibold tracking-[0.16em] text-sand uppercase">
              <span className="size-1.5 rounded-full" style={{ background: lobe.glow }} />
              {lobe.name}
            </div>
            <div className="flex flex-wrap gap-1">
              {capabilitiesIn(lobe.id).map((item) => {
                const active = selected === item.id || hovered === item.id;
                const count = stagedFor(staged, item.id).length;
                return (
                  <button
                    key={item.id}
                    type="button"
                    tabIndex={hidden ? -1 : 0}
                    onClick={() => select(item.id)}
                    onMouseEnter={() => hover(item.id)}
                    onMouseLeave={() => hover(null)}
                    onFocus={() => hover(item.id)}
                    onBlur={() => hover(null)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-[3px] text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-calcite ${
                      active
                        ? "border-calcite bg-calcite text-earth"
                        : "border-calcite/15 text-calcite/85 hover:border-calcite/30 hover:bg-calcite/10 hover:text-calcite"
                    }`}
                  >
                    {item.name}
                    {count > 0 && (
                      <span className={`tabular rounded-full px-1.5 text-[10px] ${active ? "bg-earth/10" : "bg-olivine-300/25 text-calcite"}`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </nav>
  );
}

export function CortexWorkspace({
  pin = null,
  back = null,
  project = null,
  practice = false,
  add = false,
}: {
  pin?: string | null;
  back?: string | null;
  project?: string | null;
  practice?: boolean;
  /** Open Add to Cortex on arrival (a journey task asking for a document). */
  add?: boolean;
}) {
  const selected = useCortex((state) => state.selected);
  const staged = useCortex((state) => state.staged);
  const select = useCortex((state) => state.select);
  const hover = useCortex((state) => state.hover);
  const adding = useCortex((state) => state.adding);
  const setAdding = useCortex((state) => state.setAdding);
  const openedFrom = useCortex((state) => state.openedFrom);
  // Opened from a journey: its project is the one every pin works on, until another is picked.
  const [initialProject] = useState(() => (project && CORTEX_ID.test(project) ? project : null));
  const [initialPractice] = useState(practice);
  useEffect(() => {
    if (initialProject || initialPractice) openedFrom(initialProject, initialPractice);
  }, [initialProject, initialPractice, openedFrom]);
  const reduce = useReducedMotion();
  // ?pin= (passed in by the page) lands on a capability once. The URL is not kept
  // in sync: rewriting it makes the App Router remount the page and drop the selection.
  const [initialPin] = useState(pin);
  // Opened from a project journey: offer the way back. Only journey paths are allowed.
  const backTo = back && /^\/journey(\?|$)/.test(back) ? back : null;

  useEffect(() => {
    if (initialPin === "core") select("core");
    else if (isCapabilityId(initialPin)) select(initialPin);
  }, [initialPin, select]);

  const [initialAdd] = useState(add);
  useEffect(() => {
    if (initialAdd) setAdding(true);
  }, [initialAdd, setAdding]);

  useEffect(
    () => () => {
      select(null);
      hover(null);
      setAdding(false);
    },
    [select, hover, setAdding],
  );

  useEffect(() => {
    if (!selected) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, select]);

  const capability = selected && selected !== "core" ? CAPABILITY_BY_ID[selected] : null;
  const panelOpen = selected !== null;

  return (
    <main className="fixed inset-0 overflow-hidden bg-earth text-calcite">
      <BrainScene />

      {/* The header and, below it, the pin list: one column, so they never overlap whatever the header holds. */}
      <div className="pointer-events-none fixed top-5 bottom-16 left-5 z-30 flex max-w-[min(22rem,calc(100vw-2.5rem))] flex-col items-start gap-5 lg:top-6 lg:left-6">
        <header inert={adding} className={`shrink-0 transition-opacity duration-300 ${adding ? "opacity-0" : "opacity-100"}`}>
          {backTo ? (
            <Link
              href={backTo}
              className="glass-dark pointer-events-auto mb-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold text-calcite transition-colors hover:text-off-white focus-visible:outline-2 focus-visible:outline-calcite"
            >
              <ArrowLeft className="size-3.5" />
              Back to journey
            </Link>
          ) : null}
          <p className="text-[10.5px] font-semibold tracking-[0.2em] text-sand uppercase">
            MinRV · AI data expert
          </p>
          <h1 className="mt-1 text-[30px] leading-none font-semibold tracking-tight text-off-white lg:text-[36px]">
            Cortex
          </h1>
          <p className="mt-2 hidden text-[13.5px] leading-snug text-calcite/85 sm:block">
            The expert that checks your MRV data. Add documents to teach it; open a pin to see what it holds.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <AddToCortexButton />
            <button
              type="button"
              onClick={() => select("core")}
              className="glass-thumb pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold text-earth transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-calcite"
            >
              <MessageSquareText className="size-3.5 text-serpentine-500" />
              Ask Cortex
            </button>
          </div>
          {staged.length > 0 && (
            <p className="glass-dark mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold text-calcite">
              <span className="size-1.5 rounded-full bg-olivine-300" />
              <span className="tabular">{staged.length}</span> staged in this browser
            </p>
          )}
        </header>

        <CapabilityRail hidden={panelOpen || adding} />
      </div>

      <p
        className={`pointer-events-none fixed bottom-7 left-6 z-30 hidden text-[11.5px] text-sand transition-opacity lg:block ${
          panelOpen || adding ? "opacity-0" : "opacity-100"
        }`}
      >
        Drag to turn · Click a pin or the core · Esc closes
      </p>

      <AnimatePresence mode="wait">
        {panelOpen && (
          <motion.aside
            key={selected}
            aria-label={capability ? `${capability.name} capability` : "Cortex core"}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: 20 }}
            transition={{ duration: 0.32, ease: EASE }}
            // Two thirds of a wide screen; the brain shrinks into the third that is left.
            className="glass-strong fixed inset-x-3 bottom-21 z-40 flex max-h-[60vh] flex-col overflow-hidden rounded-[26px] text-earth lg:inset-x-auto lg:top-5 lg:right-5 lg:bottom-21 lg:max-h-none lg:w-[calc(66.667vw-1.25rem)]"
          >
            {capability ? <CapabilityPanel capability={capability} /> : <CorePanel />}
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>{adding && <AddToCortex />}</AnimatePresence>

      {/* Faded out with the rest of the page while documents are added. */}
      <div inert={adding} className={`transition-opacity duration-300 ${adding ? "opacity-0" : "opacity-100"}`}>
        <AppSwitcher active="cortex" />
      </div>
    </main>
  );
}
