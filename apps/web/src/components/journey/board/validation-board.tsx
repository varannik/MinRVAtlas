"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";

import { cortexNow, laneDeck, registryAt } from "@/lib/journey/history";
import { stepState } from "@/lib/journey/steps";
import type { StepId } from "@/lib/journey/types";
import { firstOpenTask, stepProgress, taskState, usePlan, useJourney } from "@/store/journey-store";
import { onValidationFloor } from "../layout";
import {
  LANE_TOP,
  RAIL_Y,
  SLAB_H,
  SLAB_W,
  SLAB_X,
  STAGE_H,
  STAGE_W,
  STEP_COLOURS,
  Y,
  columnX,
  rgba,
} from "./geometry";
import { LaneDeck } from "./lane-deck";
import { RegistryObject, registryStyle, toneColours } from "./registry-object";
import { StepCluster } from "./step-cluster";

const CortexMoon = dynamic(() => import("./cortex-moon").then((mod) => mod.CortexMoon), { ssr: false });

/**
 * Facility validation as three lanes. On the path, each step is a cube of its tasks:
 * solid once done, glass until then, open on your step. Under the task you pick,
 * Cortex says what it is doing on it, and the registry (Puro.earth or Isometric)
 * keeps the last status of what went to it or came from it. Each lane leaves a card
 * under a step for every task with a document there; a card, Cortex, the registry
 * and a step's core open the history in the step panel.
 */
export function ValidationBoard({ active }: { active: boolean }) {
  const plan = usePlan();
  const tasks = useJourney((state) => state.tasks);
  const current = useJourney((state) => state.current);
  const selectedStep = useJourney((state) => state.selectedStep);
  const selectedTask = useJourney((state) => state.selectedTask);
  const history = useJourney((state) => state.history);
  const selectStep = useJourney((state) => state.selectStep);
  const selectTask = useJourney((state) => state.selectTask);
  const hoverTask = useJourney((state) => state.hoverTask);
  const openHistory = useJourney((state) => state.openHistory);
  const canEdit = useJourney((state) => state.project?.canEdit ?? false);

  const steps = useMemo(() => plan.steps.filter((step) => onValidationFloor(step.id)), [plan.steps]);
  const registryId = plan.registry?.id ?? null;
  const registryLabel = plan.registry?.label ?? "the registry";
  const style = registryStyle(registryId);

  // The stage keeps its proportions and scales to the room the floor gives it.
  const boxRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const fit = () => setZoom(Math.max(0.45, Math.min(1.7, box.clientWidth / STAGE_W, box.clientHeight / STAGE_H)));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // Where Cortex and the registry stand: the step you opened, else yours (the last
  // validation step once the project is past them), on its task you picked or the next one open.
  const hereStep: StepId = onValidationFloor(current) ? current : "listed";
  const focusStep: StepId = onValidationFloor(selectedStep) ? selectedStep : hereStep;
  const focusIndex = Math.max(0, steps.findIndex((step) => step.id === focusStep));
  const focus = steps[focusIndex];
  const pickedTask = selectedTask && focus?.tasks.some((task) => task.id === selectedTask) ? selectedTask : null;
  const focusTaskId = pickedTask ?? (focus ? firstOpenTask(focus, tasks) : null);
  const focusTask = focusTaskId ? plan.taskById[focusTaskId] : null;
  const focusState = focusTaskId ? taskState(tasks, focusTaskId) : null;
  const hereTask = useMemo(() => {
    const step = plan.stepById[hereStep];
    return step && onValidationFloor(current) ? firstOpenTask(step, tasks) : null;
  }, [plan, hereStep, current, tasks]);

  const cortex = focusTask && focusState ? cortexNow(focusTask, focusState, registryLabel) : null;
  // The registry stands for the task you are on when it goes there; otherwise it keeps its last status at the step.
  const at = focus ? registryAt(focus, tasks, focusTask, registryLabel) : null;
  const held = at?.now ?? null;
  const heldTask = at?.task ?? null;
  const pill = toneColours(cortex?.tone ?? null, style);
  const plate = toneColours(held?.tone ?? null, style);
  const lastIndex = Math.max(0, steps.findIndex((step) => step.id === hereStep));
  const quiet = !focusTask || focusTask.cortex.role === "none";
  const asleep = !held || held.look === "asleep";

  // What you can do with the registry from here: it opens the document's history with registry, which holds the controls.
  const action =
    canEdit && heldTask && focus && stepState(focus.id, current) !== "upcoming"
      ? held?.look === "waiting"
        ? "Record the answer"
        : held?.look === "ready"
          ? "Mark it sent"
          : held?.look === "changes"
            ? "See what it asked"
            : held?.look === "idle" && heldTask.flow && heldTask.flow !== "send"
              ? "Upload it when it comes"
              : null
      : null;

  const openFocus = (lane: "cortex" | "registry") => {
    if (focus) openHistory({ step: focus.id, taskId: lane === "registry" ? (heldTask?.id ?? null) : focusTaskId, lane });
  };

  return (
    <div ref={boxRef} data-floor-anchor="scene" className="absolute inset-0 grid place-items-center overflow-hidden">
      <div className="relative" style={{ width: STAGE_W * zoom, height: STAGE_H * zoom }}>
        <div className="absolute top-0 left-0 origin-top-left" style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${zoom})` }}>
          {/* The three lanes, tilted away like floors. */}
          <Slab top={LANE_TOP.path} background="linear-gradient(180deg, rgba(255,255,255,.85), rgba(255,255,255,.4))" border="#D2C8B0" shadow="rgba(13,24,2,.26)" />
          <Slab top={LANE_TOP.cortex} background="linear-gradient(180deg, rgba(232,233,226,.95), rgba(220,223,206,.55))" border="#C7CEAD" shadow="rgba(13,24,2,.26)" />
          <Slab top={LANE_TOP.registry} background={`linear-gradient(180deg, ${style.slab[0]}, ${style.slab[1]})`} border={style.border} shadow={style.shadow} radius={30} />

          <TierLabel top={76} name="Path" detail="One cube per step, open on yours" />
          <TierLabel top={220} name="Cortex" detail="Reviews, drafts, waits for you, files" />
          <TierLabel top={358} name="Registry" detail={plan.registry ? `${plan.registry.label} · keeps the last status` : "Chosen in step 2"} />

          {/* Rails: the path lit up to your step; Cortex's dotted; the registry's in its colour. */}
          <div className="absolute h-[3px] rounded-sm bg-olivine-700" style={{ left: columnX(0), top: RAIL_Y.path, width: columnX(lastIndex) - columnX(0) }} />
          <div
            className="absolute h-0.5"
            style={{
              left: columnX(lastIndex),
              top: RAIL_Y.path + 1,
              width: columnX(steps.length - 1) - columnX(lastIndex),
              background: "repeating-linear-gradient(90deg, #989077 0 7px, transparent 7px 12px)",
            }}
          />
          <div
            className="absolute h-0.5"
            style={{ left: columnX(0), top: RAIL_Y.cortex, width: columnX(steps.length - 1) - columnX(0), background: "repeating-linear-gradient(90deg, #9EAD69 0 3px, transparent 3px 8px)" }}
          />
          <div className="absolute h-[3px] rounded-sm opacity-30" style={{ left: columnX(0), top: RAIL_Y.registry, width: columnX(steps.length - 1) - columnX(0), background: style.ink }} />

          {steps.map((step, index) => {
            const x = columnX(index);
            const place = stepState(step.id, current);
            const progress = stepProgress(step, tasks);
            const isFocus = index === focusIndex;
            const open = step.id === hereStep && onValidationFloor(current) ? true : step.id === selectedStep;
            const colours = STEP_COLOURS[index % STEP_COLOURS.length];
            const under = isFocus ? focusTask?.label : step.id === hereStep ? (hereTask ? plan.taskById[hereTask]?.label : undefined) : undefined;
            const cortexCards = laneDeck(step, tasks, "cortex");
            const registryCards = laneDeck(step, tasks, "registry");
            const openIn = (lane: "cortex" | "registry") =>
              history && history.step === step.id && (history.lane === lane || history.lane === "all") ? history.taskId : null;
            return (
              <div key={step.id} className="absolute top-0 h-full w-0" style={{ left: x }}>
                <button
                  type="button"
                  onClick={() => selectStep(selectedStep === step.id ? null : step.id)}
                  aria-current={place === "current" ? "step" : undefined}
                  className="absolute top-0 -left-[57px] flex h-[42px] w-[114px] flex-col items-center justify-end gap-px rounded-[9px] px-1 pb-[3px] text-center focus-visible:outline-2 focus-visible:outline-olivine-800"
                  style={{ background: step.id === selectedStep ? "rgba(255,255,255,.8)" : "transparent" }}
                >
                  <span className="text-[11.5px] leading-[1.15] font-semibold text-earth">{step.label}</span>
                  <span className="text-[10px] font-medium text-strata-700">
                    {progress.done} of {progress.total} done
                  </span>
                </button>

                <div className="absolute" style={{ left: 0, top: Y.core }}>
                  <StepCluster
                    step={step}
                    colours={colours}
                    open={open}
                    stepDone={place === "done" || progress.complete}
                    litTaskId={isFocus ? focusTaskId : step.id === hereStep ? hereTask : null}
                    pickedTaskId={isFocus ? pickedTask : null}
                    hereTaskId={step.id === hereStep ? hereTask : null}
                    tasks={tasks}
                    onPickStep={() => selectStep(step.id)}
                    onPickTask={(taskId) => selectTask(taskId)}
                    onHoverTask={hoverTask}
                    onCore={() => openHistory({ step: step.id, taskId: null, lane: "all" })}
                  />
                </div>

                <div className="pointer-events-none absolute -left-16 flex w-32 flex-col items-center gap-0.5 text-center" style={{ top: Y.under }}>
                  {step.id === hereStep && onValidationFloor(current) ? (
                    <span className="rounded-full bg-olivine-800 px-[7px] py-px text-[8.5px] font-bold tracking-[0.14em] text-[#F1F0F0] uppercase shadow-[0_0_0_2px_rgba(178,190,139,.45)]">
                      You are here
                    </span>
                  ) : null}
                  {under ? (
                    <span className="text-[10px] leading-tight font-semibold" style={{ color: isFocus ? "#0D1802" : "#414F1B" }}>
                      {under}
                    </span>
                  ) : null}
                </div>

                <LaneDeck
                  cards={cortexCards}
                  lane="cortex"
                  registryId={registryId}
                  registryLabel={registryLabel}
                  top={Y.cortexCard}
                  shown={!isFocus}
                  openTaskId={openIn("cortex")}
                  onOpen={(taskId) => openHistory({ step: step.id, taskId, lane: "cortex" })}
                />
                <LaneDeck
                  cards={registryCards}
                  lane="registry"
                  registryId={registryId}
                  registryLabel={registryLabel}
                  top={Y.registryCard}
                  shown={!isFocus}
                  openTaskId={openIn("registry")}
                  onOpen={(taskId) => openHistory({ step: step.id, taskId, lane: "registry" })}
                />

                {/* Where the floor below joins: under the validated project. */}
                {step.id === "listed" ? <span data-floor-anchor="hub" className="absolute block size-0" style={{ left: 0, top: Y.core + 30 }} /> : null}
              </div>
            );
          })}

          {/* Cortex and the registry, under the task they are on. */}
          <div
            className="pointer-events-none absolute top-0 z-[5] h-full w-0 transition-[left] duration-700 ease-[cubic-bezier(.65,0,.35,1)]"
            style={{ left: columnX(focusIndex) }}
          >
            <span
              className="jb-drop absolute -left-5 size-10"
              style={{ top: Y.core + 7, opacity: focusTask ? 1 : 0, boxShadow: cortex?.busy ? "0 0 14px rgba(139,156,68,.55)" : "none" }}
            />
            <Link top={Y.linkA} height={Y.orb - Y.linkA} colour="#6F7F35" dashed={quiet} pulse={Boolean(cortex?.busy)} />
            <button
              type="button"
              onClick={() => openFocus("cortex")}
              aria-label={focusTask ? `History of ${focusTask.label} in Cortex` : "Cortex"}
              title={focusTask ? `${focusTask.label} in Cortex: ${cortex?.text ?? ""}` : "Cortex"}
              className="pointer-events-auto absolute -left-8 size-16 rounded-full p-0 transition-opacity duration-500 focus-visible:outline-2 focus-visible:outline-olivine-800"
              style={{ top: Y.orb, opacity: quiet ? 0.6 : 1 }}
            >
              <span
                className="absolute inset-[7px] rounded-full transition-shadow duration-500"
                style={{
                  background: "radial-gradient(closest-side, rgba(234,218,199,0) 70%, rgba(234,218,199,.8) 82%, rgba(234,218,199,0) 100%)",
                  boxShadow: cortex?.busy ? "0 0 22px rgba(158,173,105,.75)" : "0 9px 14px -8px rgba(13,24,2,.45)",
                }}
              />
              <span className="absolute inset-0">
                <CortexMoon thinking={Boolean(cortex?.busy)} active={active} zoom={zoom} />
              </span>
            </button>
            <div className="absolute -left-[90px] flex w-[180px] justify-center" style={{ top: Y.pill }}>
              {cortex ? (
                <span
                  className="rounded-full px-2 py-[3px] text-[10px] font-semibold whitespace-nowrap shadow-[0_5px_12px_-8px_rgba(13,24,2,.4)]"
                  style={{ background: pill.bg === "transparent" ? "rgba(255,255,255,.85)" : pill.bg, color: pill.ink }}
                >
                  {cortex.text}
                </span>
              ) : null}
            </div>
            <Link top={Y.linkB} height={Y.registryObject + 10 - Y.linkB} colour={style.ink} dashed={asleep || Boolean(at?.kept)} pulse={!at?.kept && held?.look === "waiting"} />
            <button
              type="button"
              onClick={() => openFocus("registry")}
              aria-label={heldTask ? `History of ${heldTask.label} with ${registryLabel}` : registryLabel}
              title={held ? `${registryLabel}: ${held.text}` : registryLabel}
              className="pointer-events-auto absolute -left-10 h-[55px] w-20 p-0 transition-opacity duration-500 focus-visible:outline-2 focus-visible:outline-olivine-800"
              style={{ top: Y.registryObject, opacity: asleep ? 0.55 : 1 }}
            >
              <RegistryObject registryId={registryId} look={held?.look ?? "asleep"} />
            </button>
            <div className="absolute -left-[130px] flex w-[260px] flex-col items-center gap-0.5 text-center" style={{ top: Y.plate }}>
              {held ? (
                <>
                  <span className="rounded-md px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap" style={{ background: plate.bg, color: plate.ink }}>
                    {held.text}
                  </span>
                  <span className="max-w-full truncate text-[9.5px] text-strata-700">{held.detail}</span>
                  {action || (at && at.others > 0) ? (
                    <span className="flex items-center gap-1.5 text-[9.5px] font-semibold" style={{ color: style.ink }}>
                      {action ? (
                        <button
                          type="button"
                          onClick={() => openFocus("registry")}
                          className="pointer-events-auto rounded-full px-1.5 py-px text-[9.5px] font-bold text-white focus-visible:outline-2 focus-visible:outline-olivine-800"
                          style={{ background: style.ink }}
                        >
                          {action}
                        </button>
                      ) : null}
                      {at && at.others > 0 && focus ? (
                        <button
                          type="button"
                          onClick={() => openHistory({ step: focus.id, taskId: null, lane: "registry" })}
                          className="pointer-events-auto rounded underline decoration-dotted underline-offset-2 focus-visible:outline-2 focus-visible:outline-olivine-800"
                        >
                          {at.others} more at this step
                        </button>
                      ) : null}
                    </span>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Slab({ top, background, border, shadow, radius = 22 }: { top: number; background: string; border: string; shadow: string; radius?: number }) {
  return (
    <div
      aria-hidden
      className="absolute"
      style={{
        left: SLAB_X,
        top,
        width: SLAB_W,
        height: SLAB_H,
        borderRadius: radius,
        background,
        border: `1px solid ${border}`,
        boxShadow: `0 26px 30px -20px ${shadow}`,
        transform: "perspective(900px) rotateX(64deg)",
      }}
    />
  );
}

function TierLabel({ top, name, detail }: { top: number; name: string; detail: string }) {
  return (
    <div className="absolute left-0 flex w-[96px] flex-col gap-0.5" style={{ top }}>
      <span className="text-base font-semibold text-earth">{name}</span>
      <span className="text-[11px] leading-[1.3] text-strata-700">{detail}</span>
    </div>
  );
}

/** A link between lanes; a pulse runs along it while something travels. */
function Link({ top, height, colour, dashed, pulse }: { top: number; height: number; colour: string; dashed: boolean; pulse: boolean }) {
  return (
    <div
      aria-hidden
      className="absolute -left-px w-0.5"
      style={{
        top,
        height,
        opacity: 0.85,
        background: dashed ? `repeating-linear-gradient(180deg, ${rgba(colour, 0.6)} 0 4px, transparent 4px 8px)` : colour,
      }}
    >
      {pulse ? <span className="jb-pulse" style={{ background: colour }} /> : null}
    </div>
  );
}
