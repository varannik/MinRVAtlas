"use client";

import { ArrowLeft, FileText, Upload } from "lucide-react";

import { isDocument, isSent } from "@/lib/journey/engine";
import { eventText, eventWho, historyOf, laneLine, registryNow, when, type HistoryLane } from "@/lib/journey/history";
import { stepState } from "@/lib/journey/steps";
import type { JourneyTask } from "@/lib/journey/types";
import { taskState, usePlan, useJourney, type JourneyHistory } from "@/store/journey-store";
import { RegistryMark, registryStyle, toneColours } from "./board/registry-object";
import { GHOST } from "./cortex-says";
import { RegistryExchange } from "./registry-exchange";

/**
 * The history of a step's documents, newest first: one task's (from its card in a
 * lane, or from Cortex or the registry under it) or every task's at the step (from
 * the step's core), grouped by task with each one's latest status. Cortex's events
 * are round dots, the registry's square ones in its colour. One document's history
 * opens with what you can do with the registry: mark it sent or record the answer
 * for a document you send, upload what came back for one the registry sends.
 */
export function DocumentHistory({ history }: { history: JourneyHistory }) {
  const plan = usePlan();
  const tasks = useJourney((state) => state.tasks);
  const practice = useJourney((state) => state.project?.practice ?? true);
  const openHistory = useJourney((state) => state.openHistory);
  const closeHistory = useJourney((state) => state.closeHistory);
  const selectTask = useJourney((state) => state.selectTask);
  const current = useJourney((state) => state.current);
  const step = plan.stepById[history.step];
  const locked = stepState(history.step, current) === "upcoming";
  const registry = plan.registry?.label ?? "the registry";
  const style = registryStyle(plan.registry?.id);
  const task = history.taskId ? plan.taskById[history.taskId] : null;
  const groups = historyOf(step, tasks, history.taskId, history.lane);
  const others = history.taskId ? historyOf(step, tasks, null, "all").some((group) => group.task.id !== history.taskId) : false;
  const lanes: [HistoryLane, string][] = [
    ["all", "All"],
    ["cortex", "Cortex"],
    ["registry", plan.registry?.label ?? "Registry"],
  ];
  const where = history.lane === "registry" ? `, with ${registry}` : history.lane === "cortex" ? ", in Cortex" : "";

  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <div className="flex items-center gap-2">
          <button type="button" onClick={closeHistory} className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-white/65 hover:text-white">
            <ArrowLeft className="size-3.5" /> Back to the tasks
          </button>
        </div>
        <h3 className="text-[15px] leading-snug font-semibold text-white">
          {task ? `History of ${task.label}` : `Every document at ${step.label}`}
          {where}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Which lane">
          {lanes.map(([lane, label]) => (
            <button
              key={lane}
              type="button"
              aria-pressed={history.lane === lane}
              onClick={() => openHistory({ ...history, lane })}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                history.lane === lane ? "border-white bg-white text-[#0D1802]" : "border-white/20 text-white/75 hover:bg-white/10"
              }`}
            >
              {label}
            </button>
          ))}
          {task && others ? (
            <button
              type="button"
              onClick={() => openHistory({ step: history.step, taskId: null, lane: history.lane })}
              className="ml-auto text-[11.5px] font-semibold text-[#D9D0C3] underline-offset-2 hover:underline"
            >
              Every document at {step.label}
            </button>
          ) : null}
        </div>
      </div>

      {task && history.lane !== "cortex" ? <RegistryActions task={task} locked={locked} /> : null}

      {groups.length === 0 ? (
        <p className="rounded-xl bg-white/[0.05] px-3 py-2.5 text-[12px] text-white/70">
          {task ? `Nothing has happened to ${task.label}` : `No document at ${step.label} has been filed, drafted or sent`}
          {history.lane === "registry" ? ` with ${registry}` : history.lane === "cortex" ? " in Cortex" : ""} yet. A card stays in the lane once one has.
        </p>
      ) : null}

      {groups.map((group) => {
        const latest = laneLine(group.events[0], registry);
        const chip = toneColours(latest.tone, style);
        return (
          <section key={group.task.id} className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <header className="flex items-start gap-2">
              <FileText className="mt-0.5 size-4 shrink-0 text-white/60" aria-hidden />
              <button
                type="button"
                onClick={() => selectTask(group.task.id)}
                className="min-w-0 flex-1 text-left text-[13px] leading-snug font-semibold text-white underline-offset-2 hover:underline"
                title="Open this task"
              >
                {group.task.label}
              </button>
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap"
                style={{ background: chip.bg === "transparent" ? "rgba(255,255,255,.12)" : chip.bg, color: chip.bg === "transparent" ? "#FFFFFF" : chip.ink }}
              >
                {latest.text}
              </span>
            </header>
            {!task && history.lane !== "cortex" && isSent(group.task) && registryNow(group.task, group.state, registry).look === "waiting" ? (
              <button
                type="button"
                onClick={() => openHistory({ step: history.step, taskId: group.task.id, lane: "registry" })}
                className="justify-self-start pl-6 text-[11.5px] font-semibold text-[#D9D0C3] underline-offset-2 hover:underline"
              >
                Record {registry}&rsquo;s answer
              </button>
            ) : null}
            {group.state.files?.length ? (
              <p className="truncate pl-6 text-[11px] text-white/55" title={group.state.files.map((file) => file.name).join("\n")}>
                {group.state.files.map((file) => file.name).join(" · ")}
              </p>
            ) : null}
            <ol className="grid">
              {group.events.map((event, index) => {
                const registryEvent = event.lane === "registry";
                return (
                  <li key={`${event.at}-${index}`} className="relative grid grid-cols-[18px_1fr] gap-x-2 pb-2.5 last:pb-0">
                    {index < group.events.length - 1 ? <span aria-hidden className="absolute top-3.5 bottom-0 left-[8.5px] w-px bg-white/15" /> : null}
                    <span className="mt-1 grid size-[18px] place-items-center">
                      {registryEvent ? (
                        <RegistryMark registryId={plan.registry?.id} className="h-2 w-4" />
                      ) : (
                        <span className="size-2.5 rounded-full bg-[#9EAD69] shadow-[0_0_0_3px_rgba(158,173,105,.25)]" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[12.5px] leading-snug text-white">{eventText(event, group.task, registry)}</span>
                      {event.files?.length ? <span className="block truncate text-[11px] text-white/55">{event.files.join(" · ")}</span> : null}
                      {event.note && (event.what === "accepted" || event.what === "changes") ? (
                        <span className="block text-[11.5px] text-white/70">“{event.note}”</span>
                      ) : null}
                      <span className="block text-[10.5px] text-white/45">
                        {eventWho(event, registry, practice)} · {when(event.at)}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

/**
 * The registry's side of one document: the exchange for one you send; for one the
 * registry (or its auditor) sends, a way to the task to upload it.
 */
function RegistryActions({ task, locked }: { task: JourneyTask; locked: boolean }) {
  const plan = usePlan();
  // The stored state itself: taskState() makes a new object for a task never answered, which the store would see as a change on every read.
  const stored = useJourney((store) => store.tasks[task.id]);
  const state = stored ?? taskState({}, task.id);
  const canEdit = useJourney((store) => store.project?.canEdit ?? false);
  const selectTask = useJourney((store) => store.selectTask);
  if (!plan.registry || !isDocument(task) || state.status === "checking") return null;
  if (isSent(task)) return <RegistryExchange task={task} state={state} locked={locked} inHistory />;
  const name = plan.registry.label;
  const from = task.flow === "from-auditor" ? `the auditor, through ${name}` : name;
  const received = Boolean(state.files?.length);
  return (
    <section className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-white/50 uppercase">
        <RegistryMark registryId={plan.registry.id} look={received ? "received" : "idle"} className="h-2.5 w-5" />
        From {name}
      </p>
      <p className="text-[12px] text-white/70">
        {received ? `What ${from} sent is filed. Upload a newer one on the task if it sends one.` : `${from[0].toUpperCase()}${from.slice(1)} sends this one. When it arrives, upload it on the task and Cortex files it.`}
      </p>
      {!locked && canEdit ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => selectTask(task.id)} className={GHOST}>
            <Upload className="size-3.5" />
            {received ? "Open the task" : `Upload what ${name} sent`}
          </button>
        </div>
      ) : null}
    </section>
  );
}
