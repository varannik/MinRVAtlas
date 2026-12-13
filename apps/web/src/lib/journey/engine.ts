import { checkAnswer, draftFor } from "./cortex";
import { ALL_TASK_IDS, CHOICE_TASKS, VERIFICATION_STEPS, nextStep, planOf, stepIndex } from "./steps";
import { isSha256 } from "@/lib/cortex/uploads";
import type { ApprovedValues } from "@/lib/requirements/catalog";
import type { FiledFile, JourneyStep, JourneyTask, RegistryExchange, StepId, TaskState, TrailEvent } from "./types";

/**
 * What happens to a project's journey when someone answers, asks for a draft,
 * refines it, accepts Cortex's flag, sends a document to the registry, records the
 * registry's answer or moves on. Pure: the server runs it, for a stored project and
 * for a practice journey, so the stored status is always Cortex's verdict.
 *
 * Documents keep a trail of what happened to them, in Cortex's lane (filed, drafted,
 * checked) and the registry's (sent, answered, received): the journey page's history.
 */

export type Tasks = Record<string, TaskState>;

/** A project's place on the journey and what has been given so far. */
export interface JourneyRecord {
  current: StepId;
  /** Monitoring periods closed so far. */
  laps: number;
  tasks: Tasks;
}

export type FileAnswer = FiledFile;

export type JourneyAction =
  | { action: "answer"; taskId: string; value?: string; files?: FileAnswer[] }
  | { action: "draft"; taskId: string }
  /** The draft as the person refined it: its lines, title first. */
  | { action: "revise"; taskId: string; draft: string[] }
  | { action: "accept"; taskId: string }
  /** You sent the document to the registry (the journey cannot see the registry's systems). */
  | { action: "send"; taskId: string }
  /** What the registry answered on the revision it has: its reply document, a note of what it said, or both. */
  | { action: "reply"; taskId: string; outcome: "accepted" | "changes"; note?: string; files?: FileAnswer[] }
  | { action: "advance" };

export interface Outcome {
  record: JourneyRecord;
  /** The task the action settled, and whether Cortex passed it. */
  taskId?: string;
  ok?: boolean;
}

/** An action the journey does not allow now; the message is safe to show. */
export class JourneyRefusal extends Error {}

export const MAX_VALUE_CHARS = 4000;
export const MAX_FILES = 50;
export const MAX_DRAFT_LINES = 60;
/** The newest events a document keeps; older ones stay in the change records. */
export const MAX_TRAIL = 40;
const TRAIL_NOTE_CHARS = 280;

/** Documents keep a trail and can go to the registry; questions are answers. */
export function isDocument(task: JourneyTask): boolean {
  return task.kind !== "question";
}

/** A document you prepare and send to the registry (not one that comes back from it). */
export function isSent(task: JourneyTask): boolean {
  return isDocument(task) && (task.flow ?? "send") === "send";
}

function clipped(text: string | undefined): string | undefined {
  const flat = text?.replace(/\s+/g, " ").trim();
  if (!flat) return undefined;
  return flat.length > TRAIL_NOTE_CHARS ? `${flat.slice(0, TRAIL_NOTE_CHARS - 1)}…` : flat;
}

function fileNames(files: FiledFile[] | undefined): string[] | undefined {
  return files?.length ? files.map((file) => file.name) : undefined;
}

/** An event by a person on the project: named when the server knows who. */
function byPerson(actor: string | undefined): Pick<TrailEvent, "by" | "name"> {
  return actor ? { by: "person", name: actor } : { by: "person" };
}

function withTrail(state: TaskState, events: TrailEvent[]): TaskState {
  if (events.length === 0) return state;
  const trail = [...(state.trail ?? []), ...events];
  return { ...state, trail: trail.length > MAX_TRAIL ? trail.slice(-MAX_TRAIL) : trail };
}

export function taskState(tasks: Record<string, TaskState | undefined>, id: string): TaskState {
  return tasks[id] ?? { status: "open" };
}

/** Progress counts required tasks only; optional ones never hold a step back. */
export function stepProgress(step: JourneyStep, tasks: Record<string, TaskState | undefined>) {
  let done = 0;
  let total = 0;
  let flagged = 0;
  let blocking = 0;
  for (const task of step.tasks) {
    const state = taskState(tasks, task.id);
    if (state.status === "flagged") flagged += 1;
    if (task.optional) continue;
    total += 1;
    if (state.status === "done") done += 1;
    else if (task.blocks) blocking += 1;
  }
  return { done, flagged, blocking, total, complete: done === total };
}

/** Clear what depends on a step-2 answer that changed. */
function clearAfterChoice(tasks: Tasks, taskId: string): Tasks {
  const next = { ...tasks };
  const position = CHOICE_TASKS.indexOf(taskId as (typeof CHOICE_TASKS)[number]);
  for (const id of CHOICE_TASKS.slice(position + 1)) delete next[id];
  const after = stepIndex("methodology");
  for (const { id, step } of ALL_TASK_IDS) if (stepIndex(step) > after) delete next[id];
  return next;
}

function taskOf(tasks: Tasks, taskId: string) {
  const task = planOf(tasks).taskById[taskId];
  if (!task) throw new JourneyRefusal("That task is not part of this project's journey.");
  return task;
}

/** Cortex's verdict on a pending answer, as the stored task; a document's trail gets what led to it and the verdict. */
function settled(
  record: JourneyRecord,
  taskId: string,
  pending: TaskState,
  now: string,
  values?: ApprovedValues,
  before: TrailEvent[] = [],
): Outcome {
  const answers: Tasks = { ...record.tasks, [taskId]: { ...pending, status: "checking", note: undefined } };
  const plan = planOf(answers);
  const task = plan.taskById[taskId];
  if (!task) throw new JourneyRefusal("That task is not part of this project's journey.");
  const verdict = checkAnswer(task, pending, answers, { plan, laps: record.laps, values });
  let state: TaskState = { ...pending, status: verdict.ok ? "done" : "flagged", note: verdict.note || undefined, at: now };
  if (isDocument(task)) {
    const judged: TrailEvent = { at: now, lane: "cortex", what: verdict.ok ? "passed" : "flagged", by: "cortex" };
    const note = clipped(verdict.note);
    state = withTrail(state, [...before, note ? { ...judged, note } : judged]);
  }
  return { record: { ...record, tasks: { ...record.tasks, [taskId]: state } }, taskId, ok: verdict.ok };
}

function answer(
  record: JourneyRecord,
  taskId: string,
  given: { value?: string; files?: FileAnswer[] },
  now: string,
  values?: ApprovedValues,
  actor?: string,
): Outcome {
  const task = taskOf(record.tasks, taskId);
  if (given.value !== undefined && given.value.length > MAX_VALUE_CHARS) throw new JourneyRefusal("That answer is too long.");
  if (given.files && given.files.length > MAX_FILES) throw new JourneyRefusal("Too many files for one task.");
  const previous = taskState(record.tasks, taskId);
  let { tasks, current, laps } = record;

  // A different pathway, registry or methodology changes every later
  // requirement, so the answers given for the old one are cleared.
  if ((CHOICE_TASKS as readonly string[]).includes(taskId) && previous.value && previous.value !== given.value) {
    tasks = clearAfterChoice(tasks, taskId);
    if (stepIndex(current) > stepIndex("methodology")) {
      current = "methodology";
      laps = 0;
    }
  }
  const pending: TaskState = { ...previous, ...given };
  // A document given: filed in Cortex (one you send), or received from the registry or its auditor.
  const before: TrailEvent[] =
    isDocument(task) && given.files?.length
      ? [
          {
            at: now,
            lane: isSent(task) ? "cortex" : "registry",
            what: isSent(task) ? (previous.files?.length ? "replaced" : "uploaded") : "received",
            ...byPerson(actor),
            files: fileNames(given.files),
          },
        ]
      : [];

  if (task.cortex.role === "none") {
    // Nothing for Cortex to check: the input's own check, then done.
    const plan = planOf({ ...tasks, [taskId]: pending });
    const verdict = checkAnswer(task, pending, tasks, { plan, laps, values });
    const state: TaskState = withTrail(
      {
        ...pending,
        status: verdict.ok ? "done" : "flagged",
        note: verdict.ok ? undefined : verdict.note,
        at: now,
      },
      before,
    );
    return { record: { current, laps, tasks: { ...tasks, [taskId]: state } }, taskId, ok: verdict.ok };
  }
  return settled({ current, laps, tasks }, taskId, pending, now, values, before);
}

function draft(record: JourneyRecord, taskId: string, now: string, values?: ApprovedValues): Outcome {
  const task = taskOf(record.tasks, taskId);
  if (task.input.type !== "draft") throw new JourneyRefusal("Cortex drafts only the documents it writes.");
  const plan = planOf(record.tasks);
  const pending: TaskState = { ...taskState(record.tasks, taskId), draft: draftFor(task, record.tasks, plan) };
  return settled(record, taskId, pending, now, values, [{ at: now, lane: "cortex", what: "drafted", by: "cortex" }]);
}

/** The draft as the person refined it, checked again: what is still to fill in is flagged. */
function revise(record: JourneyRecord, taskId: string, lines: string[], now: string, values?: ApprovedValues, actor?: string): Outcome {
  const task = taskOf(record.tasks, taskId);
  if (task.input.type !== "draft") throw new JourneyRefusal("Only a document Cortex drafts can be refined.");
  const previous = taskState(record.tasks, taskId);
  if (!previous.draft?.length) throw new JourneyRefusal("Ask Cortex for a draft first.");
  const draft = lines.map((line) => line.trim()).filter(Boolean);
  if (draft.length === 0) throw new JourneyRefusal("The draft is empty.");
  if (draft.length > MAX_DRAFT_LINES) throw new JourneyRefusal("The draft has too many parts.");
  if (draft.some((line) => line.length > MAX_VALUE_CHARS)) throw new JourneyRefusal("A part of the draft is too long.");
  return settled(record, taskId, { ...previous, draft }, now, values, [{ at: now, lane: "cortex", what: "refined", ...byPerson(actor) }]);
}

/** Keep an answer Cortex flagged: a person's call, recorded as theirs. */
function accept(record: JourneyRecord, taskId: string, now: string, actor?: string): Outcome {
  const task = taskOf(record.tasks, taskId);
  const state = taskState(record.tasks, taskId);
  if (task.cortex.role === "none" || state.status !== "flagged") {
    throw new JourneyRefusal("Only an answer Cortex flagged can be accepted as it is.");
  }
  let kept: TaskState = { ...state, status: "done", at: now };
  if (isDocument(task)) kept = withTrail(kept, [{ at: now, lane: "cortex", what: "kept", ...byPerson(actor) }]);
  return { record: { ...record, tasks: { ...record.tasks, [taskId]: kept } }, taskId, ok: true };
}

function registryName(tasks: Tasks): string {
  return planOf(tasks).registry?.label ?? "the registry";
}

/** A document you send, for send and reply: refused for anything else. */
function sentTask(tasks: Tasks, taskId: string): JourneyTask {
  const task = taskOf(tasks, taskId);
  if (!isSent(task)) throw new JourneyRefusal(`Only a document you send to ${registryName(tasks)} goes there from here.`);
  return task;
}

/**
 * You sent the document to the registry. It goes once Cortex has passed it (or you
 * kept it as it is); a document the registry asked changes on goes again as the next revision.
 */
function send(record: JourneyRecord, taskId: string, now: string, actor?: string): Outcome {
  sentTask(record.tasks, taskId);
  const state = taskState(record.tasks, taskId);
  const where = registryName(record.tasks);
  if (state.status !== "done") throw new JourneyRefusal(`Send it to ${where} once it is done: Cortex has not passed it yet.`);
  const last = state.registry;
  if (last?.status === "sent") throw new JourneyRefusal(`Revision ${last.revision} is with ${where}: record its answer first.`);
  if (last?.status === "accepted") throw new JourneyRefusal(`${where} has accepted it already.`);
  const revision = last ? last.revision + 1 : 1;
  const registry: RegistryExchange = { revision, status: "sent", sentAt: now };
  const event: TrailEvent = { at: now, lane: "registry", what: "sent", ...byPerson(actor), revision };
  const files = fileNames(state.files);
  const next = withTrail({ ...state, registry }, [files ? { ...event, files } : event]);
  return { record: { ...record, tasks: { ...record.tasks, [taskId]: next } }, taskId, ok: true };
}

/**
 * The registry's answer on the revision it has, as a person records it: accepted, or
 * changes asked, which opens the document again with what the registry said. A reply
 * document is filed in Cortex (the client uploads it to the Reviewer pin first).
 */
function reply(
  record: JourneyRecord,
  taskId: string,
  outcome: "accepted" | "changes",
  given: { note?: string; files?: FileAnswer[] },
  now: string,
  actor?: string,
): Outcome {
  sentTask(record.tasks, taskId);
  const state = taskState(record.tasks, taskId);
  const where = registryName(record.tasks);
  const last = state.registry;
  if (last?.status !== "sent") throw new JourneyRefusal(`Nothing of this document is waiting for ${where}'s answer.`);
  if (given.note !== undefined && given.note.length > MAX_VALUE_CHARS) throw new JourneyRefusal("That note is too long.");
  if (given.files && given.files.length > MAX_FILES) throw new JourneyRefusal("Too many files for one reply.");
  const note = given.note?.trim() || undefined;
  const files = given.files?.length ? given.files : undefined;
  const registry: RegistryExchange = {
    ...last,
    status: outcome,
    answeredAt: now,
    ...(note || files ? { reply: { ...(files ? { files } : {}), ...(note ? { note } : {}) } } : {}),
  };
  if (!registry.reply) delete registry.reply;
  const answered: TrailEvent = { at: now, lane: "registry", what: outcome, by: "registry", revision: last.revision };
  if (actor) answered.name = actor;
  if (files) answered.files = fileNames(files);
  const said = clipped(note);
  if (said) answered.note = said;
  const events: TrailEvent[] = [answered];
  const inCortex = files?.filter((file) => file.key);
  if (inCortex?.length) events.push({ at: now, lane: "cortex", what: "filed", by: "cortex", files: fileNames(inCortex) });
  let next: TaskState = { ...state, registry };
  if (outcome === "changes") {
    next = {
      ...next,
      status: "flagged",
      note: `${where} asked for changes on revision ${last.revision}${note ? `: ${note}` : "."}`,
      at: now,
    };
  }
  return { record: { ...record, tasks: { ...record.tasks, [taskId]: withTrail(next, events) } }, taskId, ok: outcome === "accepted" };
}

function advance(record: JourneyRecord): Outcome {
  const plan = planOf(record.tasks);
  if (!stepProgress(plan.stepById[record.current], record.tasks).complete) {
    throw new JourneyRefusal("This step still has work left.");
  }
  const next = nextStep(record.current);
  if (record.current === "issued") {
    // Close the period: the loop starts again, dated from the answer.
    const start = record.tasks["issued.next"]?.value;
    const tasks = { ...record.tasks };
    for (const { id, step } of ALL_TASK_IDS) if (VERIFICATION_STEPS.includes(step)) delete tasks[id];
    if (start) tasks["monitor.period"] = { status: "open", value: `${start}|` };
    return { record: { current: next, laps: record.laps + 1, tasks } };
  }
  return { record: { ...record, current: next } };
}

/**
 * values: registry values approved for the project (lib/requirements); the built-in ones apply otherwise.
 * actor: the name of the person making the change, for the documents' trail (none on practice journeys).
 */
export function applyAction(record: JourneyRecord, action: JourneyAction, now: string, values?: ApprovedValues, actor?: string): Outcome {
  switch (action.action) {
    case "answer": {
      // Only what was given: an answer without files keeps the files given before, and the reverse.
      const given: { value?: string; files?: FileAnswer[] } = {};
      if (action.value !== undefined) given.value = action.value;
      if (action.files !== undefined) given.files = action.files;
      return answer(record, action.taskId, given, now, values, actor);
    }
    case "draft":
      return draft(record, action.taskId, now, values);
    case "revise":
      return revise(record, action.taskId, action.draft, now, values, actor);
    case "accept":
      return accept(record, action.taskId, now, actor);
    case "send":
      return send(record, action.taskId, now, actor);
    case "reply":
      return reply(record, action.taskId, action.outcome, { note: action.note, files: action.files }, now, actor);
    case "advance":
      return advance(record);
  }
}

/** A request's files: undefined when it gives none, null when they cannot be read. */
function parseFiles(raw: unknown): FileAnswer[] | null | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) return null;
  const files: FileAnswer[] = [];
  for (const file of raw) {
    const { name, size, key, sha256 } = (file ?? {}) as Record<string, unknown>;
    if (typeof name !== "string" || !name || name.length > 255 || typeof size !== "number" || !(size >= 0)) return null;
    const filed: FileAnswer = { name, size };
    if (key !== undefined) {
      if (typeof key !== "string" || !key || key.length > 1024 || key.includes("..") || key.startsWith("/")) return null;
      filed.key = key;
    }
    if (sha256 !== undefined) {
      if (!isSha256(sha256)) return null;
      filed.sha256 = sha256;
    }
    files.push(filed);
  }
  return files;
}

/** A request body as an action, or null when it is not one. */
export function parseAction(body: unknown): JourneyAction | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  const taskId = typeof raw.taskId === "string" && raw.taskId.length <= 80 ? raw.taskId : null;
  switch (raw.action) {
    case "advance":
      return { action: "advance" };
    case "draft":
    case "accept":
    case "send":
      return taskId ? { action: raw.action, taskId } : null;
    case "reply": {
      if (!taskId || (raw.outcome !== "accepted" && raw.outcome !== "changes")) return null;
      if (raw.note !== undefined && (typeof raw.note !== "string" || raw.note.length > MAX_VALUE_CHARS)) return null;
      const files = parseFiles(raw.files);
      if (files === null) return null;
      const action: Extract<JourneyAction, { action: "reply" }> = { action: "reply", taskId, outcome: raw.outcome };
      if (typeof raw.note === "string") action.note = raw.note;
      if (files !== undefined) action.files = files;
      return action;
    }
    case "revise": {
      const lines = raw.draft;
      if (!taskId || !Array.isArray(lines) || lines.length === 0 || lines.length > MAX_DRAFT_LINES) return null;
      if (!lines.every((line) => typeof line === "string" && line.length <= MAX_VALUE_CHARS)) return null;
      return { action: "revise", taskId, draft: lines as string[] };
    }
    case "answer": {
      if (!taskId) return null;
      const value = typeof raw.value === "string" ? raw.value : undefined;
      const files = parseFiles(raw.files);
      if (files === null) return null;
      if (value === undefined && files === undefined) return null;
      return { action: "answer", taskId, value, files };
    }
    default:
      return null;
  }
}

/** A stored task with an interrupted check cannot stay "checking": it is asked again. */
export function settledTasks(tasks: Tasks): Tasks {
  return Object.fromEntries(
    Object.entries(tasks).map(([id, task]) => [
      id,
      task.status === "checking" ? { ...task, status: "open" as const, note: undefined } : task,
    ]),
  );
}
