"use client";

import { useState } from "react";
import { Check, History, Send, TriangleAlert } from "lucide-react";

import { isSent } from "@/lib/journey/engine";
import { day, when } from "@/lib/journey/history";
import type { FiledFile, JourneyTask, TaskState } from "@/lib/journey/types";
import { usePlan, useJourney } from "@/store/journey-store";
import { RegistryMark } from "./board/registry-object";
import { GHOST } from "./cortex-says";
import { FileDrop, FiledList } from "./filings";

/** The registry's reply documents go to Cortex's Reviewer pin, with the rest of its correspondence. */
const REPLY_INPUT = { type: "file", accept: ".pdf,.docx,.doc", formats: "PDF or Word", pin: "reviewer" } as const;

/**
 * A document you send, with the registry: once Cortex has passed it, you mark it sent
 * (the journey cannot see the registry's own systems), and when the registry answers
 * you record what it said: accepted, or changes asked, which opens the document again
 * for its next revision. Its reply document, if it sent one, is filed in Cortex.
 */
export function RegistryExchange({
  task,
  state,
  locked,
  inHistory = false,
}: {
  task: JourneyTask;
  state: TaskState;
  locked: boolean;
  /** Shown above the document's own history: no button to open it again. */
  inHistory?: boolean;
}) {
  const registry = usePlan().registry;
  const send = useJourney((store) => store.send);
  const reply = useJourney((store) => store.reply);
  const openHistory = useJourney((store) => store.openHistory);
  const canEdit = useJourney((store) => store.project?.canEdit ?? false);
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<FiledFile[]>([]);
  if (!registry || !isSent(task)) return null;

  const name = registry.label;
  const exchange = state.registry;
  const history = state.trail?.length && !inHistory ? (
    <button type="button" onClick={() => openHistory({ step: task.step, taskId: task.id, lane: "all" })} className={GHOST}>
      <History className="size-3.5" />
      History
    </button>
  ) : null;
  const header = (
    <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-white/50 uppercase">
      <RegistryMark registryId={registry.id} look={exchange?.status === "sent" ? "waiting" : exchange?.status ?? "idle"} className="h-2.5 w-5" />
      With {name}
    </p>
  );
  const answer = (outcome: "accepted" | "changes") => {
    reply(task.id, outcome, { note, files });
    setNote("");
    setFiles([]);
  };

  // Waiting for the registry: record its answer.
  if (exchange?.status === "sent") {
    return (
      <section className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
        {header}
        <p className="text-[12.5px] text-white">
          Revision {exchange.revision} is with {name}, since {when(exchange.sentAt)}.
        </p>
        {!locked && canEdit ? (
          <>
            <p className="text-[11.5px] text-white/65">When {name} answers, upload its reply if it sent one, say what it asked for, and record the answer.</p>
            {files.length ? <FiledList files={files} /> : <FileDrop task={task} input={REPLY_INPUT} onAnswer={setFiles} />}
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
              maxLength={4000}
              placeholder={`What ${name} said (optional)`}
              className="w-full resize-y rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-[12px] text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => answer("accepted")}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[12px] font-semibold text-[#0D1802] hover:bg-[#D9D0C3]"
              >
                <Check className="size-3.5" /> {name} accepted it
              </button>
              <button
                type="button"
                onClick={() => answer("changes")}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#A77618]/35 px-3 text-[12px] font-semibold text-[#F3E3C2] hover:bg-[#A77618]/50"
              >
                <TriangleAlert className="size-3.5" /> {name} asked for changes
              </button>
              {history}
            </div>
          </>
        ) : (
          <div className="flex flex-wrap gap-2">{history}</div>
        )}
      </section>
    );
  }

  if (exchange?.status === "accepted") {
    return (
      <section className="grid gap-2 rounded-xl border border-[#8B9C44]/30 bg-[#8B9C44]/[0.08] p-3">
        {header}
        <p className="text-[12.5px] text-white">
          {name} accepted revision {exchange.revision} on {day(exchange.answeredAt ?? exchange.sentAt)}.
        </p>
        {exchange.reply?.note ? <p className="text-[11.5px] text-white/70">“{exchange.reply.note}”</p> : null}
        {exchange.reply?.files?.length ? <FiledList files={exchange.reply.files} /> : null}
        {history ? <div className="flex flex-wrap gap-2">{history}</div> : null}
      </section>
    );
  }

  // Not sent yet, or sent again once the changes asked for are made.
  const next = exchange ? exchange.revision + 1 : 1;
  const ready = state.status === "done";
  return (
    <section className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
      {header}
      {exchange?.status === "changes" ? (
        <p className="text-[12px] text-[#EACD9C]">
          {name} asked for changes on revision {exchange.revision} ({day(exchange.answeredAt ?? exchange.sentAt)}).{" "}
          {ready ? `Revision ${next} is ready to go.` : "Make them, and Cortex checks it again before it goes back."}
        </p>
      ) : (
        <p className="text-[12px] text-white/70">
          {ready ? `Cortex has passed it. Send it to ${name}, then mark it sent here.` : `Once Cortex has passed it, you send it to ${name} and mark it sent here.`}
        </p>
      )}
      {registry.submitWhere ? <p className="text-[11px] text-white/50">{registry.submitWhere}</p> : null}
      <div className="flex flex-wrap gap-2">
        {ready && !locked && canEdit ? (
          <button
            type="button"
            onClick={() => send(task.id)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[12px] font-semibold text-[#0D1802] hover:bg-[#D9D0C3]"
          >
            <Send className="size-3.5" /> I sent revision {next} to {name}
          </button>
        ) : null}
        {history}
      </div>
    </section>
  );
}
