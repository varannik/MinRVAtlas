import { isSettled, type KnowledgeDocument } from "@/lib/cortex/uploads";
import type { TaskReference } from "./types";

/**
 * The document in Cortex a journey task follows (journey.yaml `reference`): a
 * registry's own words on what the task's document is and must contain. It is
 * looked for among the documents the project's searches read, on the pin it
 * belongs on, by words in its title (as Cortex labelled it) or its file name.
 */

export type ReferenceFinding =
  /** Cortex searches it: it can say what the document needs. */
  | { state: "found"; documents: KnowledgeDocument[] }
  /** Given, but Cortex is still scanning or reading it. */
  | { state: "reading"; documents: KnowledgeDocument[] }
  /** Given, but held out of search until someone keeps it. */
  | { state: "held"; documents: KnowledgeDocument[] }
  | { state: "missing" };

/** Registry documents count as Protocols: they are the registry's rules. */
export function onPin(doc: Pick<KnowledgeDocument, "scope" | "pin">, pin: string): boolean {
  return doc.scope === "shared" ? pin === "protocols" : doc.pin === pin;
}

function words(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/\.(pdf|docx?)$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

/** How well a document answers to the reference: the first of its words it carries (0 is best), or -1. */
function rank(doc: KnowledgeDocument, reference: TaskReference): number {
  const haystack = words([doc.label?.title, doc.name].filter(Boolean).join(" "));
  return reference.find.findIndex((term) => haystack.includes(words(term)));
}

/** The documents on the reference's pin that match it, best first, and whether Cortex can read them yet. */
export function findReference(documents: KnowledgeDocument[], reference: TaskReference): ReferenceFinding {
  const ranked = documents
    .filter((doc) => doc.status !== "rejected" && onPin(doc, reference.pin))
    .map((doc) => ({ doc, rank: rank(doc, reference) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.doc);
  const searched = ranked.filter((doc) => doc.status === "in_cortex");
  if (searched.length > 0) return { state: "found", documents: searched };
  const reading = ranked.filter((doc) => !isSettled(doc.status));
  if (reading.length > 0) return { state: "reading", documents: reading };
  const held = ranked.filter((doc) => doc.status === "held");
  if (held.length > 0) return { state: "held", documents: held };
  return { state: "missing" };
}

/** "PDF" or "Word", from the file name. */
export function documentFormat(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".docx") || lower.endsWith(".doc")) return "Word";
  return "Document";
}
