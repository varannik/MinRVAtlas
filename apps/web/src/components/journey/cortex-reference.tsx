"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { BookOpen, FilePlus2, FileText, LoaderCircle, MessageCircleQuestion, RotateCcw } from "lucide-react";

import { Answer } from "@/components/cortex/ask-cortex";
import { readJson } from "@/components/cortex/cortex-projects";
import { readEvents, sourceLabel, type AskEvent, type AskSource } from "@/lib/cortex/ask";
import { CAPABILITY_BY_ID } from "@/lib/cortex/capabilities";
import { labelTitle, type KnowledgeDocument } from "@/lib/cortex/uploads";
import { addToCortexHref, cortexHref, journeyHref } from "@/lib/journey/features";
import { documentFormat, findReference, type ReferenceFinding } from "@/lib/journey/reference";
import type { JourneyTask, TaskReference } from "@/lib/journey/types";
import { usePlan, useJourney } from "@/store/journey-store";
import { CortexSays, GHOST } from "./cortex-says";

/**
 * What a task's document is and must contain, in the registry's own words: the
 * document Cortex holds for it on its pin (journey.yaml `reference`), and Cortex's
 * cited answer about it on request. When Cortex has none, the task asks for it to
 * be added. A practice journey has no Cortex project to look in.
 */

const FRESH_MS = 30_000;
const POLL_MS = 8000;

const lists = new Map<string, { at: number; request: Promise<KnowledgeDocument[]> }>();

/** The documents the project's searches read, shared by the cards on screen. */
function knowledgeOf(projectId: string, fresh: boolean): Promise<KnowledgeDocument[]> {
  const cached = lists.get(projectId);
  if (!fresh && cached && Date.now() - cached.at < FRESH_MS) return cached.request;
  const request = fetch(`/api/cortex/knowledge?${new URLSearchParams({ project: projectId, passages: "0" })}`, {
    cache: "no-store",
  })
    .then((response) => readJson<{ documents?: KnowledgeDocument[] }>(response))
    .then((body) => body.documents ?? []);
  request.catch(() => lists.delete(projectId));
  lists.set(projectId, { at: Date.now(), request });
  return request;
}

type Look = { state: "looking" } | { state: "failed"; message: string } | ReferenceFinding;

function useReference(projectId: string | null, reference: TaskReference): { look: Look; again: () => void } {
  const [look, setLook] = useState<Look>({ state: "looking" });
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!projectId) return;
    let live = true;
    knowledgeOf(projectId, round > 0)
      .then((documents) => live && setLook(findReference(documents, reference)))
      .catch((error: unknown) => live && setLook({ state: "failed", message: (error as Error)?.message ?? "Cortex could not be reached." }));
    return () => {
      live = false;
    };
  }, [projectId, reference, round]);
  // While Cortex reads the document, look again now and then.
  useEffect(() => {
    if (look.state !== "reading") return;
    const timer = window.setTimeout(() => setRound((value) => value + 1), POLL_MS);
    return () => window.clearTimeout(timer);
  }, [look]);
  return {
    look,
    again: () => {
      setLook({ state: "looking" });
      setRound((value) => value + 1);
    },
  };
}

// ── Asking Cortex about it ──────────────────────────────────────────────────

interface Reply {
  state: "asking" | "done" | "error";
  status: string | null;
  answer: string;
  sources: AskSource[];
  cited: string[];
  error?: string;
}

/** Cortex's answers about a task's reference, for as long as the page is open. */
const useReplies = create<{ replies: Record<string, Reply>; change: (key: string, change: (reply: Reply) => Reply) => void }>(
  (set) => ({
    replies: {},
    change: (key, change) =>
      set((state) => {
        const current = state.replies[key] ?? { state: "asking", status: null, answer: "", sources: [], cited: [] };
        return { replies: { ...state.replies, [key]: change(current) } };
      }),
  }),
);

function applyEvent(reply: Reply, event: AskEvent): Reply {
  switch (event.type) {
    case "status":
      return { ...reply, status: event.text };
    case "sources": {
      const seen = new Set(reply.sources.map((source) => source.id));
      return { ...reply, sources: [...reply.sources, ...event.sources.filter((source) => !seen.has(source.id))] };
    }
    case "text":
      return { ...reply, answer: reply.answer + event.text, status: null };
    case "reset":
      return { ...reply, answer: "" };
    case "done":
      return { ...reply, state: "done", status: null, cited: event.cited };
    case "error":
      return { ...reply, state: "error", status: null, error: event.message };
  }
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function askCortex(key: string, projectId: string, question: string): Promise<void> {
  const change = useReplies.getState().change;
  change(key, () => ({ state: "asking", status: "Reading the registry's documents", answer: "", sources: [], cited: [] }));
  try {
    const response = await fetch("/api/cortex/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ projectId, question, conversationId: newId() }),
    });
    if (!response.ok || !response.body) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? `Cortex could not answer (${response.status}).`);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = readEvents(buffer);
      buffer = rest;
      for (const event of events) change(key, (reply) => applyEvent(reply, event));
    }
    change(key, (reply) => (reply.state === "asking" ? { ...reply, state: "error", status: null, error: "The answer stopped early. Ask again." } : reply));
  } catch (failure) {
    change(key, (reply) => ({ ...reply, state: "error", status: null, error: failure instanceof Error ? failure.message : "Cortex could not answer." }));
  }
}

// ── The card ────────────────────────────────────────────────────────────────

const SCOPE_WORD: Record<KnowledgeDocument["scope"], string> = {
  shared: "Registry document",
  tenant: "Your organisation",
  project: "This project",
};

const ACTION =
  "inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[12px] font-semibold text-[#0D1802] transition-colors hover:bg-[#D9D0C3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50";

function Heading({ pin }: { pin: string }) {
  return (
    <p className="mb-1 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.12em] uppercase opacity-70">
      <BookOpen className="size-3" aria-hidden /> Cortex&apos;s reference · {pin}
    </p>
  );
}

function DocumentRow({ doc }: { doc: KnowledgeDocument }) {
  const title = (doc.label && labelTitle(doc.label)) || doc.name;
  return (
    <li className="grid gap-0.5 rounded-xl bg-black/15 px-2.5 py-2">
      <span className="flex min-w-0 items-start gap-1.5">
        <FileText className="mt-0.5 size-3.5 shrink-0 opacity-70" aria-hidden />
        <span className="min-w-0">
          <span className="block font-semibold wrap-anywhere">{title}</span>
          <span className="block text-[11px] wrap-anywhere opacity-65">
            {documentFormat(doc.name)} · {SCOPE_WORD[doc.scope]}
            {title !== doc.name ? ` · ${doc.name}` : ""}
          </span>
        </span>
      </span>
      {doc.label?.summary ? <span className="pl-5 text-[11.5px] leading-snug opacity-80">{doc.label.summary}</span> : null}
    </li>
  );
}

function ReplyBubble({ reply, onAgain }: { reply: Reply; onAgain: () => void }) {
  const cited = reply.sources.filter((source) => reply.cited.includes(source.id));
  const shown = cited.length > 0 ? cited : reply.state === "done" ? [] : reply.sources.slice(0, 3);
  return (
    <CortexSays busy={reply.state === "asking"} tone={reply.state === "error" ? "warn" : "cortex"}>
      {reply.state === "error" ? (
        <p>{reply.error}</p>
      ) : reply.answer ? (
        <p className="whitespace-pre-line">
          <Answer text={reply.answer} />
        </p>
      ) : (
        <p className="inline-flex items-center gap-1.5 text-white/75">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
          {reply.status ?? "Reading"}
        </p>
      )}
      {shown.length > 0 ? (
        <div className="mt-2 border-t border-white/10 pt-1.5">
          <p className="text-[10.5px] font-semibold tracking-[0.12em] text-white/55 uppercase">{cited.length > 0 ? "Cited" : "Reading"}</p>
          <ul className="mt-0.5 grid gap-0.5 text-[11px] text-white/70">
            {shown.map((source) => (
              <li key={source.id} className="wrap-anywhere">
                {sourceLabel(source)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {reply.state !== "asking" ? (
        <button type="button" onClick={onAgain} className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-white/65 hover:text-white">
          <RotateCcw className="size-3" aria-hidden /> Ask again
        </button>
      ) : null}
    </CortexSays>
  );
}

export function CortexReference({ task, reference }: { task: JourneyTask; reference: TaskReference }) {
  const scenarioId = useJourney((state) => state.scenarioId);
  const projectId = useJourney((state) => (state.project && !state.project.practice ? state.project.id : null));
  const registry = usePlan().registry?.label ?? "the registry";
  const pinName = CAPABILITY_BY_ID[reference.pin].name;
  const { look, again } = useReference(projectId, reference);
  const replyKey = `${projectId}|${task.id}`;
  const reply = useReplies((state) => state.replies[replyKey]);
  const back = journeyHref(projectId, scenarioId);

  if (!projectId) {
    return (
      <CortexSays tone="note">
        <Heading pin={pinName} />
        <p>
          A practice journey has no Cortex project to look in. On a saved project I look in {pinName} for {reference.name} and say
          from it what this document needs.
        </p>
      </CortexSays>
    );
  }

  if (look.state === "looking") {
    return (
      <CortexSays busy tone="note">
        <Heading pin={pinName} />
        <p>
          Looking in {pinName} for {reference.name}…
        </p>
      </CortexSays>
    );
  }

  if (look.state === "failed") {
    return (
      <CortexSays tone="note">
        <Heading pin={pinName} />
        <p>I couldn&apos;t look in Cortex: {look.message}</p>
        <button type="button" onClick={again} className={`${GHOST} mt-2`}>
          <RotateCcw className="size-3.5" aria-hidden /> Look again
        </button>
      </CortexSays>
    );
  }

  if (look.state === "missing") {
    return (
      <CortexSays tone="warn">
        <Heading pin={pinName} />
        <p className="font-semibold">I have no {reference.name} in {pinName}.</p>
        <p className="mt-0.5">
          Without it I can&apos;t tell you in {registry}&apos;s own words what this document must be or contain. Add it to Cortex: I&apos;ll
          read it, say what it requires and check yours against it.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href={addToCortexHref(back, projectId)} className={ACTION}>
            <FilePlus2 className="size-3.5" aria-hidden /> Add to Cortex
          </Link>
          <button type="button" onClick={again} className={`${GHOST} border-[#EACD9C]/30 text-[#EACD9C]`}>
            <RotateCcw className="size-3.5" aria-hidden /> Look again
          </button>
        </div>
      </CortexSays>
    );
  }

  if (look.state === "reading" || look.state === "held") {
    return (
      <CortexSays tone={look.state === "held" ? "warn" : "note"} busy={look.state === "reading"}>
        <Heading pin={pinName} />
        <ul className="mb-1.5 grid gap-1">
          {look.documents.slice(0, 2).map((doc) => (
            <DocumentRow key={doc.key} doc={doc} />
          ))}
        </ul>
        {look.state === "reading" ? (
          <p>I&apos;m still reading it. Once I have, I can say what this document needs.</p>
        ) : (
          <>
            <p>It is held out of search, so I don&apos;t read it yet. Keep it in Cortex and I will.</p>
            <Link href={cortexHref(reference.pin, back, projectId)} className={`${GHOST} mt-2 border-[#EACD9C]/30 text-[#EACD9C]`}>
              Open {pinName} in Cortex
            </Link>
          </>
        )}
      </CortexSays>
    );
  }

  return (
    <div className="grid gap-2">
      <CortexSays>
        <Heading pin={pinName} />
        <p className="mb-1.5">
          I follow {look.documents.length === 1 ? "this document" : "these documents"} in {pinName}:
        </p>
        <ul className="grid gap-1">
          {look.documents.slice(0, 2).map((doc) => (
            <DocumentRow key={doc.key} doc={doc} />
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          {!reply ? (
            <button type="button" className={ACTION} onClick={() => void askCortex(replyKey, projectId, reference.ask)}>
              <MessageCircleQuestion className="size-3.5" aria-hidden /> Ask Cortex what it requires
            </button>
          ) : null}
          <Link href={cortexHref(reference.pin, back, projectId)} className={GHOST}>
            Open {pinName}
          </Link>
        </div>
      </CortexSays>
      {reply ? <ReplyBubble reply={reply} onAgain={() => void askCortex(replyKey, projectId, reference.ask)} /> : null}
    </div>
  );
}
