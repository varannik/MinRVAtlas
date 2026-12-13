import { isDocument, isSent, taskState } from "./engine";
import type { JourneyStep, JourneyTask, TaskState, TrailEvent, TrailLane, TrailWhat } from "./types";

/**
 * What the validation board and its history say about a document, from its trail
 * and its exchange with the registry. Every word the lanes show comes from here,
 * so the cards, the history and the status under Cortex and the registry agree.
 */

export type HistoryLane = TrailLane | "all";

/** How a status reads: its colours on the board and in the panel. */
export type Tone = "draft" | "ready" | "waiting" | "accepted" | "changes" | "reply";

/** The registry's object under the path: how it looks for the task Cortex is on. */
export type RegistryLook = "asleep" | "idle" | "ready" | "waiting" | "accepted" | "changes" | "received";

const SHORT: Record<TrailWhat, string> = {
  uploaded: "Filed",
  replaced: "Replaced",
  drafted: "Drafted",
  refined: "Draft refined",
  passed: "Checked",
  flagged: "Something to fix",
  kept: "Kept as it is",
  sent: "Sent",
  accepted: "Accepted",
  changes: "Changes asked",
  received: "Received",
  filed: "Reply filed",
};

const TONE: Record<TrailWhat, Tone> = {
  uploaded: "draft",
  replaced: "draft",
  drafted: "draft",
  refined: "draft",
  passed: "ready",
  flagged: "changes",
  kept: "ready",
  sent: "waiting",
  accepted: "accepted",
  changes: "changes",
  received: "reply",
  filed: "reply",
};

/** A date and time as the history shows them: "13 Dec 2026 · 09:10", in the viewer's time zone. */
export function when(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return at;
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} · ${time}`;
}

/** The day alone: "13 Dec". */
export function day(at: string): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? at : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function source(task: JourneyTask, registry: string): string {
  return task.flow === "from-auditor" ? "the auditor" : registry;
}

/** What happened, said in full for the history. */
export function eventText(event: TrailEvent, task: JourneyTask, registry: string): string {
  const revision = event.revision ? ` revision ${event.revision}` : "";
  switch (event.what) {
    case "uploaded":
      return "Filed in Cortex";
    case "replaced":
      return "Replaced with a new version";
    case "drafted":
      return "Drafted by Cortex";
    case "refined":
      return "Draft refined";
    case "passed":
      return event.note ? `Checked: ${event.note}` : "Checked: nothing to fix";
    case "flagged":
      return event.note ? `Something to fix: ${event.note}` : "Something to fix";
    case "kept":
      return "Kept as it is, over Cortex's flag";
    case "sent":
      return `Sent${revision} to ${registry}`;
    case "accepted":
      return `${registry} accepted${revision}`;
    case "changes":
      return `${registry} asked for changes on${revision}`;
    case "received":
      return `Uploaded what ${source(task, registry)} sent`;
    case "filed":
      return "Reply filed in Cortex, on the Reviewer pin";
  }
}

/** Who did it: a person (by name, or "You" on a practice journey), Cortex, or the registry. */
export function eventWho(event: TrailEvent, registry: string, practice: boolean): string {
  const person = event.name ?? (practice ? "You" : "Someone on the project");
  if (event.by === "cortex") return "Cortex";
  if (event.by === "registry") return event.name ? `${registry} · recorded by ${event.name}` : registry;
  return person;
}

export function eventTone(event: TrailEvent): Tone {
  return TONE[event.what];
}

/** The newest event of a task, in one lane or either. */
export function lastEvent(state: TaskState, lane: HistoryLane = "all"): TrailEvent | null {
  const trail = state.trail ?? [];
  for (let index = trail.length - 1; index >= 0; index -= 1) {
    if (lane === "all" || trail[index].lane === lane) return trail[index];
  }
  return null;
}

/** A task's latest status in a lane, said short for its card on the board. */
export function laneLine(event: TrailEvent, registry: string): { text: string; tone: Tone } {
  if (event.what === "sent") return { text: `With ${registry}${event.revision && event.revision > 1 ? ` · rev ${event.revision}` : ""}`, tone: "waiting" };
  if (event.what === "received") return { text: `Received ${day(event.at)}`, tone: "reply" };
  if ((event.what === "accepted" || event.what === "changes") && event.revision && event.revision > 1) {
    return { text: `Rev ${event.revision} · ${SHORT[event.what].toLowerCase()}`, tone: TONE[event.what] };
  }
  return { text: SHORT[event.what], tone: TONE[event.what] };
}

export interface DeckCard {
  task: JourneyTask;
  state: TaskState;
  last: TrailEvent;
}

/** A step's tasks with a document in a lane, newest first: the cards that lane keeps under the step. */
export function laneDeck(step: JourneyStep, tasks: Record<string, TaskState | undefined>, lane: TrailLane): DeckCard[] {
  const cards: DeckCard[] = [];
  for (const task of step.tasks) {
    if (!isDocument(task)) continue;
    const state = taskState(tasks, task.id);
    const last = lastEvent(state, lane);
    if (last) cards.push({ task, state, last });
  }
  return cards.sort((a, b) => (a.last.at < b.last.at ? 1 : a.last.at > b.last.at ? -1 : 0));
}

export interface HistoryGroup {
  task: JourneyTask;
  state: TaskState;
  /** Newest first, in the lane asked for. */
  events: TrailEvent[];
}

/** The history of one task's document, or of every document at a step, grouped by task and newest first. */
export function historyOf(
  step: JourneyStep,
  tasks: Record<string, TaskState | undefined>,
  taskId: string | null,
  lane: HistoryLane,
): HistoryGroup[] {
  const groups: HistoryGroup[] = [];
  for (const task of step.tasks) {
    if (taskId && task.id !== taskId) continue;
    if (!isDocument(task)) continue;
    const state = taskState(tasks, task.id);
    const events = (state.trail ?? []).filter((event) => lane === "all" || event.lane === lane).reverse();
    if (events.length) groups.push({ task, state, events });
  }
  return groups.sort((a, b) => (a.events[0].at < b.events[0].at ? 1 : a.events[0].at > b.events[0].at ? -1 : 0));
}

/** What Cortex is doing on a task, for the label under it on the board. */
export function cortexNow(task: JourneyTask, state: TaskState, registry: string): { text: string; tone: Tone; busy: boolean } {
  if (task.cortex.role === "none") return { text: "You fill this in", tone: "draft", busy: false };
  const drafts = task.input.type === "draft";
  switch (state.status) {
    case "checking":
      return { text: drafts && !state.draft?.length ? "Drafting" : "Reviewing", tone: "draft", busy: true };
    case "flagged":
      return { text: state.registry?.status === "changes" ? "Changes marked" : "Something to fix", tone: "changes", busy: false };
    case "done": {
      if (!isSent(task)) return { text: isDocument(task) ? "Filed" : "Checked", tone: "accepted", busy: false };
      const exchange = state.registry;
      if (!exchange) return { text: "Reviewed · ready to send", tone: "ready", busy: false };
      if (exchange.status === "sent") return { text: `Waiting for ${registry}`, tone: "waiting", busy: false };
      return { text: "Filed", tone: "accepted", busy: false };
    }
    case "open":
      return {
        text: drafts ? "Waiting to draft" : isDocument(task) ? (isSent(task) ? "Waiting for the document" : `Waiting for ${source(task, registry)}`) : "Waiting for your answer",
        tone: "draft",
        busy: false,
      };
  }
}

/** Where a task stands with the registry, for its object and the plate under it. */
export function registryNow(task: JourneyTask, state: TaskState, registry: string): { look: RegistryLook; text: string; detail: string; tone: Tone | null } {
  if (!isDocument(task)) return { look: "asleep", text: "Nothing to send", detail: "This one stays with you", tone: null };
  if (!isSent(task)) {
    const received = lastEvent(state, "registry");
    return received
      ? { look: "received", text: `Received ${day(received.at)}`, detail: `From ${source(task, registry)}`, tone: "reply" }
      : { look: "idle", text: "Nothing back yet", detail: `${source(task, registry) === registry ? registry : "The auditor"} sends it`, tone: null };
  }
  const exchange = state.registry;
  if (!exchange) {
    return state.status === "done"
      ? { look: "ready", text: "Ready to receive", detail: "Once you mark it sent", tone: "ready" }
      : { look: "idle", text: "Nothing sent yet", detail: "Waiting for Cortex", tone: null };
  }
  const revision = `Revision ${exchange.revision}`;
  switch (exchange.status) {
    case "sent":
      return { look: "waiting", text: `With ${registry}`, detail: `${revision} · since ${day(exchange.sentAt)}`, tone: "waiting" };
    case "accepted":
      return { look: "accepted", text: "Accepted", detail: `${revision} · ${day(exchange.answeredAt ?? exchange.sentAt)}`, tone: "accepted" };
    case "changes":
      return { look: "changes", text: "Changes asked", detail: `${revision} · ${day(exchange.answeredAt ?? exchange.sentAt)}`, tone: "changes" };
  }
}

export interface RegistryAt {
  /** The task whose document the registry object stands for, if any. */
  task: JourneyTask | null;
  now: { look: RegistryLook; text: string; detail: string; tone: Tone | null };
  /** True when the task you are on has nothing for the registry and it keeps its last status at the step. */
  kept: boolean;
  /** The step's other documents with a registry status. */
  others: number;
}

/**
 * What the registry object under a step shows. The task you are on, when its
 * document goes to the registry or comes back from it. Otherwise the registry keeps
 * the last status it holds at the step, for the document it was about, so a question
 * between two sends does not hide a document waiting with the registry.
 */
export function registryAt(
  step: JourneyStep,
  tasks: Record<string, TaskState | undefined>,
  focus: JourneyTask | null,
  registry: string,
): RegistryAt {
  const deck = laneDeck(step, tasks, "registry");
  if (focus && isDocument(focus)) {
    return { task: focus, now: registryNow(focus, taskState(tasks, focus.id), registry), kept: false, others: deck.filter((card) => card.task.id !== focus.id).length };
  }
  const newest = deck[0];
  if (newest) {
    const now = registryNow(newest.task, newest.state, registry);
    return { task: newest.task, now: { ...now, detail: `${newest.task.label} · ${now.detail}` }, kept: true, others: deck.length - 1 };
  }
  return {
    task: focus,
    now: focus ? registryNow(focus, taskState(tasks, focus.id), registry) : { look: "asleep", text: "Nothing to send", detail: "Nothing at this step goes to the registry", tone: null },
    kept: false,
    others: 0,
  };
}
