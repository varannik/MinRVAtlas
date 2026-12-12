"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, CircleDashed, PenLine, Quote, RotateCcw, Save, Sparkles } from "lucide-react";

import {
  draftOutline,
  firstToFill,
  hasToFill,
  splitDraftLine,
  toFillAt,
  toFillParts,
  type DraftPart,
  type PartState,
} from "@/lib/journey/cortex";
import type { JourneyTask, TaskState } from "@/lib/journey/types";
import { usePlan, useJourney } from "@/store/journey-store";
import { GHOST, SEND } from "./cortex-says";

/**
 * A document Cortex drafts, in three moves: what it must contain (each part,
 * where Cortex takes it from and what you write), the draft Cortex makes from
 * your answers, and the draft as you refine it. Cortex checks each version and
 * flags it while anything is left to write in.
 */

const PART: Record<PartState, { Icon: typeof Check; tone: string; word: string }> = {
  given: { Icon: Check, tone: "text-[#B2BE8B]", word: "From your answers" },
  write: { Icon: PenLine, tone: "text-[#EACD9C]", word: "You write it" },
  missing: { Icon: CircleDashed, tone: "text-white/55", word: "Waits on an answer" },
  fixed: { Icon: Quote, tone: "text-white/55", word: "Set wording" },
};

function partDetail(part: DraftPart): ReactNode {
  const open = part.from.filter((source) => source.status !== "done");
  // A line that is another task's status ("✓ CO₂ balance").
  if (!part.preview && part.from.length === 1 && part.from[0].label === part.part) {
    const status = part.from[0].status;
    return status === "done" ? "Done on the journey." : status === "flagged" ? "Given, with a question open." : "Not done on the journey yet.";
  }
  if (part.state === "missing") {
    return `Needs ${open.map((source) => `“${source.label}”`).join(", ")}${open.some((source) => source.status === "flagged") ? ", which has a question open" : ", not answered yet"}.`;
  }
  if (part.state === "write") {
    // Answers in it: show the part as it will read, with what you write marked.
    const mixed = toFillParts(part.preview).some((piece) => !piece.fill && piece.text.trim());
    return mixed ? <Marked text={part.preview} /> : `You write: ${part.write.join("; ")}.`;
  }
  if (part.state === "given") return part.preview || `From “${part.from.map((source) => source.label).join("”, “")}”.`;
  return part.preview && part.preview !== part.part ? part.preview : "Set wording, as it stands.";
}

/** What the document must contain, before anything is drafted. */
function DraftOutline({ task, parts }: { task: JourneyTask; parts: DraftPart[] }) {
  const count = (state: PartState) => parts.filter((part) => part.state === state).length;
  const given = count("given");
  const write = count("write");
  const missing = count("missing");
  const summary = [
    given ? `${given} from your answers` : "",
    write ? `${write} you write` : "",
    missing ? `${missing} waiting on an answer` : "",
  ].filter(Boolean);

  return (
    <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5">
      <p className="text-[10.5px] font-semibold tracking-[0.12em] text-white/55 uppercase">
        What the {task.label} must contain{task.rule ? ` · ${task.rule}` : ""}
      </p>
      <ol className="mt-2 grid gap-1.5">
        {parts.map((part, index) => {
          const look = PART[part.state];
          return (
            <li key={index} className="flex items-start gap-2 text-[12px] leading-snug">
              <look.Icon className={`mt-0.5 size-3.5 shrink-0 ${look.tone}`} aria-label={look.word} />
              <span className="min-w-0">
                <span className="block font-semibold text-white">{part.part}</span>
                <span className="block text-[11.5px] wrap-anywhere text-white/60">{partDetail(part)}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {summary.length > 0 ? (
        <p className="mt-2 border-t border-white/10 pt-2 text-[11.5px] text-white/60">
          {parts.length} parts: {summary.join(", ")}.
        </p>
      ) : null}
    </div>
  );
}

/** A part's text with what is still to fill marked. */
function Marked({ text }: { text: string }) {
  return (
    <>
      {toFillParts(text).map((piece, index) =>
        piece.fill ? (
          <mark key={index} className="rounded bg-[#A77618]/30 px-0.5 text-[#EACD9C] decoration-dotted">
            {piece.text}
          </mark>
        ) : (
          <span key={index}>{piece.text}</span>
        ),
      )}
    </>
  );
}

/** The draft as it stands, read-only. */
function DraftView({ lines }: { lines: string[] }) {
  return (
    <div className="rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2.5">
      <p className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-white/55 uppercase">
        <Sparkles className="size-3" /> Draft
      </p>
      <ol className="grid gap-1.5 text-[12px] leading-snug text-white/90">
        {lines.map((line, index) => {
          if (index === 0) {
            return (
              <li key={index} className="font-semibold text-white">
                {line}
              </li>
            );
          }
          const { part, text } = splitDraftLine(line);
          return (
            <li key={index} className="whitespace-pre-line">
              {part ? <span className="font-semibold text-white">{part}: </span> : null}
              <Marked text={text} />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function rowsFor(text: string): number {
  const lines = text.split("\n");
  return Math.min(10, lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 46)), 0));
}

/**
 * What is still to write is selected so typing replaces it: the first [hint] or
 * blank when a part is reached with the keyboard, the one clicked on with a pointer.
 */
function useToFillSelection() {
  const pointer = useRef(false);
  return {
    onPointerDown: () => {
      pointer.current = true;
    },
    onFocus: (event: { currentTarget: HTMLTextAreaElement }) => {
      if (pointer.current) return;
      const field = event.currentTarget;
      const range = firstToFill(field.value);
      if (!range) return;
      // After the browser has put back the field's last caret, which it does once focus is in,
      // and only if nothing has been selected since.
      window.setTimeout(() => {
        if (document.activeElement === field && field.selectionStart === field.selectionEnd) field.setSelectionRange(range.start, range.end);
      }, 0);
    },
    onClick: (event: { currentTarget: HTMLTextAreaElement }) => {
      pointer.current = false;
      const field = event.currentTarget;
      if (field.selectionStart !== field.selectionEnd) return;
      const range = toFillAt(field.value, field.selectionStart);
      if (range) field.setSelectionRange(range.start, range.end);
    },
  };
}

/** The draft, part by part, for the person to refine and send back to Cortex. */
function DraftEditor({
  task,
  state,
  canCancel,
  onCancel,
}: {
  task: JourneyTask;
  state: TaskState;
  canCancel: boolean;
  onCancel: () => void;
}) {
  const lines = state.draft ?? [];
  const [title, setTitle] = useState(lines[0] ?? "");
  const [parts, setParts] = useState(() => lines.slice(1).map(splitDraftLine));
  const joined = [title, ...parts.map(({ part, text }) => (part ? `${part}: ${text.trim()}` : text.trim()))];
  const changed = joined.join("\n") !== lines.join("\n");
  const toFill = parts.filter((part) => hasToFill(part.text)).length;
  const select = useToFillSelection();

  const save = (event: FormEvent) => {
    event.preventDefault();
    useJourney.getState().revise(task.id, joined);
  };

  return (
    <form onSubmit={save} className="grid gap-2.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3">
      <p className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-semibold tracking-[0.12em] text-white/55 uppercase">
        <span className="flex items-center gap-1.5">
          <PenLine className="size-3" aria-hidden /> Refine the draft
        </span>
        <span className={toFill > 0 ? "text-[#EACD9C]" : "text-[#B2BE8B]"}>
          {toFill > 0 ? `${toFill} part${toFill === 1 ? "" : "s"} to fill in` : "Every part filled in"}
        </span>
      </p>
      <label className="grid gap-1 text-[11px] font-medium text-white/60">
        Title
        <input
          className="h-9 w-full min-w-0 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 text-[13px] font-semibold text-white outline-none focus:border-[#A8A087] focus:shadow-[0_0_0_3px_rgba(168,160,135,0.3)]"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      {parts.map((row, index) => {
        const open = hasToFill(row.text);
        return (
          <label key={index} className="grid gap-1 text-[11px] font-medium text-white/70">
            <span className={`flex items-center justify-between gap-2 ${row.part || open ? "" : "sr-only"}`}>
              <span className="min-w-0 font-semibold text-white/85">{row.part ?? `Line ${index + 2}`}</span>
              {open ? (
                <span className="shrink-0 rounded-full bg-[#A77618]/30 px-1.5 py-px text-[10px] font-semibold text-[#EACD9C]">To fill in</span>
              ) : null}
            </span>
            <textarea
              rows={rowsFor(row.text)}
              value={row.text}
              {...select}
              onChange={(event) => {
                const text = event.target.value;
                setParts((rows) => rows.map((entry, at) => (at === index ? { ...entry, text } : entry)));
              }}
              className={`w-full min-w-0 resize-y rounded-lg border bg-white/[0.06] px-2.5 py-1.5 text-[12.5px] leading-snug text-white outline-none transition-[border-color,box-shadow] placeholder:text-white/35 focus:shadow-[0_0_0_3px_rgba(168,160,135,0.3)] ${
                open ? "border-[#A77618]/60 focus:border-[#EACD9C]" : "border-white/15 focus:border-[#A8A087]"
              }`}
            />
          </label>
        );
      })}
      <p className="text-[11px] leading-snug text-white/50">
        Replace each [bracketed hint] with your own words. Cortex checks the draft again when you save it.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={SEND} disabled={!changed}>
          <Save className="size-3.5" aria-hidden />
          Save the draft
        </button>
        {state.status === "flagged" && !changed ? (
          <button type="button" className={GHOST} onClick={() => useJourney.getState().accept(task.id)}>
            <Check className="size-3.5" aria-hidden />
            Accept as it is
          </button>
        ) : null}
        <button
          type="button"
          className={GHOST}
          title="Your changes to the draft are replaced"
          onClick={() => useJourney.getState().draft(task.id)}
        >
          <RotateCcw className="size-3.5" aria-hidden />
          Draft again from my answers
        </button>
        {canCancel ? (
          <button type="button" onClick={onCancel} className="text-[11.5px] font-semibold text-white/55 hover:text-white">
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}

/**
 * The draft task below Cortex's question: what the document needs and a way to
 * draft it, then the draft to refine until every part is written, then the
 * finished draft with a way back into it.
 */
export function DraftPanel({ task, state, locked, indent }: { task: JourneyTask; state: TaskState; locked: boolean; indent: string }) {
  const tasks = useJourney((store) => store.tasks);
  const plan = usePlan();
  const [editing, setEditing] = useState(false);
  if (state.status === "checking") return null;
  const lines = state.draft ?? [];

  if (lines.length === 0) {
    if (state.status === "done") {
      return (
        <div className={`${indent} grid gap-2`}>
          <p className="text-[12px] text-white/55">Done earlier, without a draft here.</p>
          {!locked ? (
            <button type="button" className={`${GHOST} justify-self-start`} onClick={() => useJourney.getState().draft(task.id)}>
              <Sparkles className="size-3.5" aria-hidden />
              Create a draft
            </button>
          ) : null}
        </div>
      );
    }
    return (
      <div className={`${indent} grid gap-2.5`}>
        <DraftOutline task={task} parts={draftOutline(task, tasks, plan)} />
        {!locked ? (
          <button type="button" className={`${SEND} justify-self-start`} onClick={() => useJourney.getState().draft(task.id)}>
            <Sparkles className="size-3.5" aria-hidden />
            Create a draft
          </button>
        ) : null}
      </div>
    );
  }

  if (!locked && (editing || state.status !== "done")) {
    return (
      <div className={indent}>
        <DraftEditor task={task} state={state} canCancel={state.status === "done"} onCancel={() => setEditing(false)} />
      </div>
    );
  }

  return (
    <div className={`${indent} grid gap-2`}>
      <DraftView lines={lines} />
      {!locked ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditing(true)} className={GHOST}>
            <PenLine className="size-3.5" aria-hidden />
            Edit the draft
          </button>
          <button type="button" onClick={() => useJourney.getState().draft(task.id)} className={GHOST}>
            <RotateCcw className="size-3.5" aria-hidden />
            Draft again
          </button>
        </div>
      ) : null}
    </div>
  );
}
