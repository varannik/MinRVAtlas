"use client";

import type { JourneyStep, TaskState } from "@/lib/journey/types";
import { taskState } from "@/store/journey-store";
import { cubeAt, cubeFaces, rgba } from "./geometry";

/**
 * A validation step on the path: one cube per task on a ring round the step's core.
 * A step that is not yours, and not the one you opened, folds into a single cube.
 * Colour alone says what is done: done tasks are solid in the step's colours, the
 * rest clear glass edged in them. Clicking a cube opens its task; the core opens
 * the history of every document at the step.
 */
export function StepCluster({
  step,
  colours,
  open,
  stepDone,
  litTaskId,
  pickedTaskId,
  hereTaskId,
  tasks,
  onPickStep,
  onPickTask,
  onHoverTask,
  onCore,
}: {
  step: JourneyStep;
  colours: [string, string];
  /** Spread into its tasks: your step, or the one you opened. */
  open: boolean;
  /** Every required task is in, or the project is past it. */
  stepDone: boolean;
  /** The task the ring turns to the front. */
  litTaskId: string | null;
  /** The task you opened, drawn larger. */
  pickedTaskId: string | null;
  /** The task you are on, at your step. */
  hereTaskId: string | null;
  tasks: Record<string, TaskState | undefined>;
  onPickStep: () => void;
  onPickTask: (taskId: string) => void;
  onHoverTask: (taskId: string | null) => void;
  onCore: () => void;
}) {
  const [light, deep] = colours;
  const count = Math.max(step.tasks.length, 1);
  const radius = count <= 4 ? 13 : count <= 7 ? 11.5 : 9.5;
  const front = Math.max(0, step.tasks.findIndex((task) => task.id === litTaskId));
  const angle = -(front * 360) / count;
  const spread = open ? 1 : 0;
  const done = step.tasks.filter((task) => taskState(tasks, task.id).status === "done").length;
  // The folded cube shows its seams more the more of the step is done.
  const seam = stepDone ? 0.35 : 0.55;

  return (
    <div className="absolute top-0 left-0 size-0">
      <button
        type="button"
        onClick={onCore}
        aria-label={`History of every document at ${step.label}`}
        title="History of every document at this step"
        className="absolute -top-[11px] -left-[11px] z-20 size-[22px] rounded-full p-0 transition-opacity duration-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olivine-800"
        style={{
          background: `radial-gradient(circle at 35% 30%, #FFFFFF 0%, ${light} 38%, ${deep} 100%)`,
          boxShadow: open ? `0 0 0 3px ${rgba(light, 0.55)}, 0 0 16px ${rgba(deep, 0.6)}` : "none",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
        }}
      />
      {step.tasks.map((task, index) => {
        const state = taskState(tasks, task.id);
        const isDone = state.status === "done";
        const picked = task.id === pickedTaskId;
        const here = task.id === hereTaskId;
        const lit = picked || here;
        const big = picked ? 1.3 : here ? 1.12 : 1;
        const place = cubeAt(angle, index, count, spread, big);
        const optional = task.optional && !isDone;
        const incoming = task.flow === "from-registry" || task.flow === "from-auditor";
        const width = +(1.732 * radius).toFixed(2);
        return (
          <button
            key={task.id}
            type="button"
            className="jb-cube"
            onClick={() => onPickTask(task.id)}
            onMouseEnter={() => onHoverTask(task.id)}
            onMouseLeave={() => onHoverTask(null)}
            onFocus={() => onHoverTask(task.id)}
            onBlur={() => onHoverTask(null)}
            aria-label={`${task.label} (${step.label}): ${isDone ? "done" : state.status === "flagged" ? "something to fix" : "not done yet"}`}
            title={task.label}
            tabIndex={open ? 0 : -1}
            style={{
              left: -width / 2,
              top: -radius,
              width,
              height: 2 * radius,
              transform: place.transform,
              zIndex: place.z,
              opacity: place.opacity,
              pointerEvents: open ? "auto" : "none",
              transitionDelay: open ? `${((0.45 * index) / Math.max(1, count - 1)) * 0.9}s` : "0s",
              filter: lit ? `drop-shadow(0 0 2px #FFFFFF) drop-shadow(0 0 5px ${rgba(deep, 0.9)})` : "drop-shadow(0 2px 2px rgba(13,24,2,.22))",
            }}
          >
            <span className="jb-hex" style={{ background: cubeFaces(light, deep, isDone, lit ? 0.72 : optional ? 0.32 : 0.5) }}>
              <span className="jb-shine" style={{ transform: place.shine, opacity: lit ? 0.85 : isDone ? 0.55 : 0.6 }} />
            </span>
            <svg aria-hidden viewBox="-0.866 -1 1.732 2" className="absolute inset-0 size-full overflow-visible">
              <path
                d="M0 -1L.866 -.5L.866 .5L0 1L-.866 .5L-.866 -.5ZM0 0L.866 -.5M0 0L-.866 -.5M0 0L0 1"
                fill="none"
                stroke={isDone ? "#FFFFFF" : deep}
                strokeWidth=".07"
                strokeLinejoin="round"
                opacity={isDone || optional ? 0.55 : 0.9}
              />
            </svg>
            {incoming ? (
              <span className="absolute top-[20%] left-1/2 -ml-[2px] size-1 rounded-full bg-[#02496A] shadow-[0_0_0_1px_#FFFFFF]" />
            ) : null}
          </button>
        );
      })}
      <button
        type="button"
        className="jb-cube"
        onClick={onPickStep}
        aria-label={`Open ${step.label}: ${done} of ${step.tasks.length} tasks done`}
        tabIndex={open ? -1 : 0}
        style={{
          left: -20.78,
          top: -24,
          width: 41.57,
          height: 48,
          zIndex: 50,
          transform: `scale(${open ? 0.55 : 1})`,
          opacity: open ? 0 : 1,
          pointerEvents: open ? "none" : "auto",
          transitionDelay: open ? "0s" : "0.35s",
          filter: "drop-shadow(0 7px 7px rgba(13,24,2,.3))",
        }}
      >
        <span className="jb-hex" style={{ background: cubeFaces(light, deep, stepDone, 0.5) }}>
          <span className="jb-shine" style={{ opacity: 0.5, transform: "translate(0, 6%)" }} />
        </span>
        <svg aria-hidden viewBox="-0.866 -1 1.732 2" className="absolute inset-0 size-full overflow-visible">
          <path
            d="M.433 -.75L-.433 -.25M-.433 -.75L.433 -.25M-.433 -.25L-.433 .75M-.866 0L0 .5M.433 -.25L.433 .75M.866 0L0 .5"
            stroke={stepDone ? "#FFFFFF" : deep}
            strokeWidth=".03"
            opacity={seam}
            fill="none"
          />
          <path
            d="M0 -1L.866 -.5L.866 .5L0 1L-.866 .5L-.866 -.5ZM0 0L.866 -.5M0 0L-.866 -.5M0 0L0 1"
            stroke={stepDone ? "#FFFFFF" : deep}
            strokeWidth=".04"
            opacity={stepDone ? 0.6 : 0.9}
            fill="none"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
