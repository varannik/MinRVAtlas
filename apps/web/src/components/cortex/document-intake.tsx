"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUpRight, CircleAlert, CircleCheck, CirclePause, FileText, FilePlus2, FolderInput, LoaderCircle, ShieldCheck, Trash2, X } from "lucide-react";

import { CAPABILITY_BY_ID, LOBE_BY_ID, isCapabilityId, type Capability, type CapabilityId, type Lobe } from "@/lib/cortex/capabilities";
import {
  INBOX,
  KIND_PHRASE,
  adviceFor,
  filingChoices,
  filingPlaceName,
  inboxStage,
  isSettled,
  labelTitle,
  placeOfDocument,
  placeOfKey,
  uploadProblem,
  ORGANISATION_PINS,
  type CortexDocument,
  type DocumentScope,
  type DocumentStatus,
  type FilingPlace,
} from "@/lib/cortex/uploads";
import { postToStorage, sha256Of, type UploadForm } from "@/lib/cortex/upload-client";
import { useCortex } from "@/store/cortex-store";
import { ProjectPicker, noProjectReason, readJson, useCortexProject, type CortexProjectOption } from "./cortex-projects";
import { DocumentAdvice, useDocumentActions } from "./document-advice";

/**
 * Documents for Cortex, for one project. Every upload goes in through "Add to Cortex"
 * (add-to-cortex.tsx) to the project's inbox: the server signs an upload form with a
 * session scoped to that project, the browser posts the file to S3, and the inbox
 * follows it through the malware scan, admission and Cortex's reading. Cortex labels
 * it and suggests where it belongs (which pin, this project or every project); it is
 * not searched until a person files it there, or somewhere else. A pin's panel lists
 * the documents filed on it, which can be removed, and moved when Cortex suggests
 * another place (document-advice.tsx).
 */

/** The colours a document row is drawn in: its pin's lobe, or Cortex's own. */
type Tone = Pick<Lobe, "tint" | "ink">;

const CORTEX_TONE: Tone = { tint: "var(--color-serpentine-50)", ink: "var(--color-serpentine-700)" };

function toneOf(pin: string): Tone {
  return isCapabilityId(pin) ? LOBE_BY_ID[CAPABILITY_BY_ID[pin].lobe] : CORTEX_TONE;
}

interface InFlight {
  id: string;
  name: string;
  progress: number;
  /** Fingerprinting the file and checking Cortex does not have it already. */
  checking?: boolean;
  error?: string;
  /** Cortex has this very file already: the document it has, not added again. */
  duplicate?: { key: string; name: string };
}

/** A place to open from the sheet: a pin on the documents of one owner, or the core (registry documents). */
export interface ShownPlace {
  pin: CapabilityId | "core";
  scope: DocumentScope;
}

const BUTTON =
  "h-7 rounded-md px-2.5 text-[11.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-olivine-500 disabled:opacity-50";

const TIME = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const POLL_MS = 8000;

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// ── Status ──────────────────────────────────────────────────────────────────

const STATUS: Record<DocumentStatus, { label: string; tone: string; Icon: typeof CircleCheck }> = {
  scanning: { label: "Scanning", tone: "text-signal-sky", Icon: LoaderCircle },
  admitting: { label: "Admitting", tone: "text-signal-sky", Icon: ShieldCheck },
  in_cortex: { label: "In Cortex", tone: "text-olivine-700", Icon: CircleCheck },
  held: { label: "Held", tone: "text-ochre-ink", Icon: CirclePause },
  rejected: { label: "Not admitted", tone: "text-signal-rose", Icon: CircleAlert },
};

export function StatusChip({ status }: { status: DocumentStatus }) {
  const { label, tone, Icon } = STATUS[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${tone}`}>
      <Icon className={`size-3.5 ${status === "scanning" ? "animate-spin" : ""}`} aria-hidden />
      {label}
    </span>
  );
}

function Chip({ tone, Icon, spin = false, children }: { tone: string; Icon: typeof CircleCheck; spin?: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${tone}`}>
      <Icon className={`size-3.5 ${spin ? "animate-spin" : ""}`} aria-hidden />
      {children}
    </span>
  );
}

function Row({
  tone,
  name,
  meta,
  aside,
  children,
}: {
  tone: Tone;
  name: string;
  meta: string;
  aside: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li className="grid gap-1.5 rounded-lg border border-strata-300/80 bg-white/75 px-2.5 py-2">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5">
        <span className="grid size-7 place-items-center rounded-md" style={{ background: tone.tint, color: tone.ink }}>
          <FileText className="size-3.5" />
        </span>
        <span className="grid min-w-0">
          <span className="truncate text-[12.5px] font-semibold text-earth" title={name}>
            {name}
          </span>
          <span className="truncate text-[11px] text-strata-700">{meta}</span>
        </span>
        {aside}
      </div>
      {children}
    </li>
  );
}

function RemoveButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Remove ${name} from Cortex`}
      className="grid size-7 place-items-center rounded-md text-strata-700 transition-colors hover:bg-white/80 hover:text-earth focus-visible:outline-2 focus-visible:outline-olivine-500"
    >
      <Trash2 className="size-3.5" />
    </button>
  );
}

function ConfirmRemove({ name, owner, onRemove, onKeep }: { name: string; owner: string; onRemove: () => void; onKeep: () => void }) {
  return (
    <div className="grid gap-2 border-t border-strata-300/80 pt-2" role="alertdialog">
      <p className="text-[11.5px] leading-snug text-earth">
        Remove {name} from Cortex for {owner}? It goes within a few minutes. The original is kept as a deleted version for
        audit.
      </p>
      <div className="flex gap-1.5">
        <button type="button" onClick={onRemove} className={`${BUTTON} bg-signal-rose text-white hover:bg-signal-rose/85`}>
          Remove
        </button>
        <button type="button" onClick={onKeep} className={`${BUTTON} border border-strata-300/80 text-earth hover:bg-white/80`}>
          Keep
        </button>
      </div>
    </div>
  );
}

/** Removing documents from one list: which are going, and why one did not. */
function useRemovals(projectId: string, onSent: () => void) {
  const [confirm, setConfirm] = useState<string | null>(null);
  // Document key -> "" while its removal runs, or why it failed.
  const [removing, setRemoving] = useState<Record<string, string>>({});
  const remove = async (doc: CortexDocument, request: { pin: string; scope: DocumentScope }) => {
    setConfirm(null);
    setRemoving((current) => ({ ...current, [doc.key]: "" }));
    try {
      const query = new URLSearchParams({ project: projectId, pin: request.pin, name: doc.name, scope: request.scope });
      await readJson(await fetch(`/api/cortex/documents?${query}`, { method: "DELETE" }));
      onSent();
    } catch (failure) {
      setRemoving((current) => ({ ...current, [doc.key]: (failure as Error).message }));
    }
  };
  /** A fresh upload of a name removed earlier starts clean. */
  const forget = (key: string) =>
    setRemoving((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  return { confirm, setConfirm, removing, remove, forget };
}

// ── The inbox: uploads waiting to be filed ──────────────────────────────────

/** Where Cortex suggests an upload goes, and why, in words. */
function suggestionText(doc: CortexDocument, suggested: FilingPlace | null, projectName: string): string {
  const label = doc.label;
  if (!label?.checked || !label.kind) return "Cortex could not tell what this is. Choose where it goes.";
  const titled = labelTitle(label);
  const what = `Looks like ${KIND_PHRASE[label.kind]}${titled ? `: ${titled}` : ""}.`;
  const why = label.reason ? ` ${label.reason.replace(/\.?$/, ".")}` : "";
  if (label.kind === "not_mrv") {
    return `${what}${why} File it only if Cortex should read it.`;
  }
  const copy = label.sameAs
    ? ` Cortex already has it in ${placeOfKey(label.sameAs.key, projectName)}; filing it too would cite the same rules twice.`
    : "";
  return `${what}${why}${copy}${suggested ? ` Suggested: ${filingPlaceName(suggested)}.` : ""}`;
}

function InboxRow({
  doc,
  projectName,
  canUpload,
  canRemove,
  canShare,
  filing,
  removal,
  confirming,
  onFile,
  onAskRemove,
  onRemove,
  onKeep,
  onPreview,
}: {
  doc: CortexDocument;
  projectName: string;
  canUpload: boolean;
  canRemove: boolean;
  canShare: boolean;
  filing?: { to: FilingPlace; error?: string };
  removal?: string;
  confirming: boolean;
  onFile: (to: FilingPlace) => void;
  onAskRemove: () => void;
  onRemove: () => void;
  onKeep: () => void;
  /** The pin a filing choice points at, while pointed at. */
  onPreview?: (pin: string | null) => void;
}) {
  const stage = inboxStage(doc, new Date());
  const { suggested, others } = filingChoices(doc.label, { canShare });
  const busy = (filing && !filing.error) || removal === "";
  const removable = canRemove && isSettled(doc.status) && removal === undefined && !busy;
  const meta =
    removal ||
    [formatBytes(doc.size), TIME.format(new Date(doc.uploadedAt)), stage === "reading" ? "Cortex is reading it to suggest where it goes" : null]
      .filter(Boolean)
      .join(" · ");

  const chip =
    removal === "" ? (
      <Chip tone="text-signal-sky" Icon={LoaderCircle} spin>
        Removing
      </Chip>
    ) : filing && !filing.error ? (
      <Chip tone="text-signal-sky" Icon={LoaderCircle} spin>
        Filing
      </Chip>
    ) : stage === "ready" ? (
      <Chip tone="text-serpentine-700" Icon={FolderInput}>
        Ready to file
      </Chip>
    ) : stage === "reading" ? (
      <Chip tone="text-signal-sky" Icon={LoaderCircle} spin>
        Reading
      </Chip>
    ) : stage === "unreadable" ? (
      <Chip tone="text-signal-rose" Icon={CircleAlert}>
        Not readable
      </Chip>
    ) : (
      <StatusChip status={doc.status} />
    );

  return (
    <Row
      tone={suggested ? toneOf(suggested.pin) : CORTEX_TONE}
      name={doc.name}
      meta={removal ? `Not removed: ${removal}` : meta}
      aside={
        <span className="flex items-center gap-1.5">
          {chip}
          {removable && <RemoveButton name={doc.name} onClick={onAskRemove} />}
        </span>
      }
    >
      {stage === "ready" && !busy && removal === undefined && (
        <div className="grid gap-2 rounded-md bg-serpentine-50 px-2.5 py-2 text-[11.5px] leading-snug text-serpentine-800" role="note">
          <p className="flex items-start gap-1.5">
            <FolderInput className="mt-px size-3.5 shrink-0" aria-hidden />
            <span>{suggestionText(doc, suggested, projectName)}</span>
          </p>
          {canUpload ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {suggested && (
                <button
                  type="button"
                  onClick={() => onFile(suggested)}
                  onMouseEnter={() => onPreview?.(suggested.pin)}
                  onMouseLeave={() => onPreview?.(null)}
                  onFocus={() => onPreview?.(suggested.pin)}
                  onBlur={() => onPreview?.(null)}
                  className={`${BUTTON} bg-olivine-800 text-white hover:bg-olivine-900`}
                >
                  File in {filingPlaceName(suggested)}
                </button>
              )}
              <label className="sr-only" htmlFor={`file-${doc.key}`}>
                {suggested ? "File somewhere else" : "Choose where it goes"}
              </label>
              <select
                id={`file-${doc.key}`}
                value=""
                onChange={(event) => {
                  const [pin, scope] = event.target.value.split("|");
                  const to = others.find((place) => place.pin === pin && place.scope === scope);
                  if (to) onFile(to);
                }}
                className={`${BUTTON} border border-current/25 bg-white/60 pr-6 text-serpentine-800 hover:bg-white/80`}
              >
                <option value="" disabled>
                  {suggested ? "Somewhere else…" : "File in…"}
                </option>
                {others.map((place) => (
                  <option key={`${place.pin}|${place.scope}`} value={`${place.pin}|${place.scope}`}>
                    {filingPlaceName(place)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="opacity-80">Someone who can add to this project files it.</p>
          )}
        </div>
      )}
      {stage === "unreadable" && removal === undefined && (
        <p className="rounded-md bg-ochre-tint px-2.5 py-2 text-[11.5px] leading-snug text-ochre-ink">
          Cortex could not read any text in it, so it cannot be filed. Remove it, and give a PDF or Word file with text.
        </p>
      )}
      {stage === "rejected" && removal === undefined && <p className="text-[11.5px] leading-snug text-signal-rose">{doc.detail}</p>}
      {filing && !filing.error && (
        <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-strata-700" role="status">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
          Filing it in {filingPlaceName(filing.to)}. It is searched from there in a few minutes.
        </p>
      )}
      {filing?.error && (
        <p className="text-[11.5px] text-signal-rose" role="alert">
          Not filed: {filing.error}
        </p>
      )}
      {confirming && <ConfirmRemove name={doc.name} owner={projectName} onRemove={onRemove} onKeep={onKeep} />}
    </Row>
  );
}

/** A filing sent on its way: where to, and the document's name for when it has left the inbox. */
interface Filing {
  name: string;
  to: FilingPlace;
  error?: string;
}

function ListHeading({ title, aside }: { title: string; aside?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 pt-1">
      <span className="text-[11.5px] font-semibold text-earth">{title}</span>
      {aside && <span className="text-[11px] text-strata-700">{aside}</span>}
    </div>
  );
}

/**
 * A project's inbox, as "Add to Cortex" shows it: the dropzone, uploads going in, the
 * documents waiting to be filed with Cortex's suggestion, and those filed while it is
 * open. The callbacks let the brain show it: a document going into the core, Cortex
 * reading, a document going out to its pin.
 */
export function DocumentInbox({
  project,
  canUpload,
  canRemove,
  canShare,
  renderDropzone,
  onRead,
  onFound,
  onFiling,
  onBusy,
  onPreview,
  onShow,
  takeRef,
}: {
  project: CortexProjectOption;
  canUpload: boolean;
  canRemove: boolean;
  canShare: boolean;
  renderDropzone: (onFiles: (files: File[]) => void) => React.ReactNode;
  /** An upload sent from here has been read by Cortex: it is in, waiting to be filed. */
  onRead?: () => void;
  /** An upload Cortex already has, on this pin. */
  onFound?: (pin: CapabilityId) => void;
  /** A filing was sent on its way. */
  onFiling?: (to: FilingPlace) => void;
  /** Whether Cortex is taking in, scanning or reading any of them. */
  onBusy?: (busy: boolean) => void;
  /** The pin a filing choice points at, while pointed at. */
  onPreview?: (pin: string | null) => void;
  /** Open the place a document was filed in, or is already in. */
  onShow?: (place: ShownPlace) => void;
  /** Set to what takes files, for files dropped anywhere around the dropzone. */
  takeRef?: RefObject<((files: File[]) => void) | null>;
}) {
  const [documents, setDocuments] = useState<CortexDocument[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [uploads, setUploads] = useState<InFlight[]>([]);
  const [kept, setKept] = useState<string[]>([]);
  const [filing, setFiling] = useState<Record<string, Filing>>({});
  const [filed, setFiled] = useState<(Filing & { key: string })[]>([]);
  const [refresh, setRefresh] = useState(0);
  const again = () => setRefresh((value) => value + 1);
  const { confirm, setConfirm, removing, remove, forget } = useRemovals(project.id, again);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ project: project.id, pin: INBOX, scope: "project" });
    fetch(`/api/cortex/documents?${query}`, { signal: controller.signal })
      .then((response) => readJson<{ documents: CortexDocument[] }>(response))
      .then((body) => {
        setDocuments(body.documents);
        setListError(null);
      })
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setListError(failure.message);
      });
    return () => controller.abort();
  }, [project.id, refresh]);

  // A filing is done when its document has left the inbox.
  useEffect(() => {
    if (!documents) return;
    const here = new Set(documents.map((doc) => doc.key));
    const finished = Object.entries(filing).filter(([key, entry]) => !entry.error && !here.has(key));
    if (finished.length === 0) return;
    setFiling((current) => Object.fromEntries(Object.entries(current).filter(([key]) => here.has(key) || current[key].error)));
    setFiled((current) => [...finished.map(([key, entry]) => ({ ...entry, key })), ...current]);
  }, [documents, filing]);

  // Uploads still being scanned or read: each is drawn going into Cortex once Cortex has read it.
  const unread = useRef(new Set<string>());
  useEffect(() => {
    if (!documents) return;
    const at = new Date();
    for (const doc of documents) {
      const stage = inboxStage(doc, at);
      if (stage === "scanning" || stage === "admitting" || stage === "reading") unread.current.add(doc.key);
      else if (unread.current.delete(doc.key) && stage === "ready") onRead?.();
    }
  }, [documents, onRead]);

  const now = new Date();
  const reading =
    uploads.some((upload) => !upload.error && !upload.duplicate) ||
    (documents ?? []).some((doc) => {
      const stage = inboxStage(doc, now);
      return stage === "scanning" || stage === "admitting" || stage === "reading";
    });
  const moving =
    reading ||
    Object.values(filing).some((entry) => !entry.error) ||
    (documents ?? []).some((doc) => removing[doc.key] === "");
  useEffect(() => {
    if (!moving) return;
    const timer = window.setTimeout(() => setRefresh((value) => value + 1), POLL_MS);
    return () => window.clearTimeout(timer);
  }, [moving, refresh]);
  useEffect(() => {
    onBusy?.(reading);
  }, [reading, onBusy]);

  const progress = (id: string, change: Partial<InFlight>) =>
    setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, ...change } : upload)));

  const send = async (file: File) => {
    const id = newId();
    setUploads((current) => [...current, { id, name: file.name, progress: 0, checking: true }]);
    try {
      const sha256 = await sha256Of(file);
      const response = await fetch("/api/cortex/uploads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId: project.id, pin: INBOX, fileName: file.name, size: file.size, sha256, scope: "project" }),
      });
      if (response.status === 409) {
        // The very same file is in Cortex already: say where, and light that pin.
        const refusal = (await response.clone().json().catch(() => ({}))) as { reason?: string; key?: string; name?: string };
        if (refusal.reason === "duplicate" && refusal.key) {
          progress(id, { checking: false, duplicate: { key: refusal.key, name: refusal.name ?? file.name } });
          const place = placeOfDocument(refusal.key);
          if (place?.pin && !place.inbox) onFound?.(place.pin);
          return;
        }
      }
      const form = await readJson<UploadForm>(response);
      forget(form.key);
      progress(id, { checking: false });
      await postToStorage(form, file, (fraction) => progress(id, { progress: fraction }));
      unread.current.add(form.key);
      setUploads((current) => current.filter((upload) => upload.id !== id));
      again();
    } catch (failure) {
      progress(id, { error: (failure as Error).message });
    }
  };

  const take = (files: File[]) => {
    const readable = canUpload ? files.filter((file) => !uploadProblem(file)) : [];
    const others = files.filter((file) => !readable.includes(file));
    setKept(others.map((file) => `${file.name} (${canUpload ? uploadProblem(file) : "your role can read Cortex but not add to it"})`));
    for (const file of readable) void send(file);
  };

  useEffect(() => {
    if (takeRef) takeRef.current = take;
  });

  const file = async (doc: CortexDocument, to: FilingPlace) => {
    onPreview?.(null);
    setFiling((current) => ({ ...current, [doc.key]: { name: doc.name, to } }));
    try {
      await readJson(
        await fetch("/api/cortex/documents", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ project: project.id, pin: INBOX, name: doc.name, scope: "project", action: "file", toPin: to.pin, toScope: to.scope }),
        }),
      );
      onFiling?.(to);
      again();
    } catch (failure) {
      setFiling((current) => ({ ...current, [doc.key]: { name: doc.name, to, error: (failure as Error).message } }));
    }
  };

  const waiting = documents ?? [];
  const sending = uploads.filter((upload) => !upload.duplicate);
  const known = uploads.filter((upload) => upload.duplicate);
  const dismiss = (id: string) => setUploads((current) => current.filter((item) => item.id !== id));
  return (
    <div className="grid gap-3">
      {renderDropzone(take)}
      {kept.length > 0 && (
        <p className="text-[11.5px] leading-snug text-signal-rose" role="status">
          Not sent: {kept.join("; ")}.
        </p>
      )}
      {listError && (
        <p className="text-[11.5px] text-signal-rose" role="alert">
          {listError}
        </p>
      )}
      {known.length > 0 && (
        <div className="grid gap-1.5">
          <ListHeading title="Already in Cortex" aside="Not added again" />
          <ul className="grid gap-1.5" aria-live="polite">
            {known.map((upload) => {
              const duplicate = upload.duplicate!;
              const place = placeOfDocument(duplicate.key);
              const open: ShownPlace | null =
                !place || place.inbox || !place.pin
                  ? null
                  : place.scope === "shared"
                    ? { pin: "core", scope: "project" }
                    : { pin: place.pin, scope: place.scope };
              return (
                <Row
                  key={upload.id}
                  tone={place?.pin ? toneOf(place.pin) : CORTEX_TONE}
                  name={upload.name}
                  meta={
                    !place
                      ? "Elsewhere in Cortex"
                      : place.inbox
                        ? "Waiting to be filed here"
                        : place.scope === "shared"
                          ? "Registry documents"
                          : place.pin
                            ? filingPlaceName({ pin: place.pin, scope: place.scope })
                            : "Elsewhere in Cortex"
                  }
                  aside={
                    <span className="flex items-center gap-1.5">
                      <Chip tone="text-olivine-700" Icon={CircleCheck}>
                        Already in Cortex
                      </Chip>
                      {open && onShow && (
                        <button
                          type="button"
                          onClick={() => onShow(open)}
                          className={`${BUTTON} inline-flex items-center gap-1 border border-strata-300/80 text-earth hover:bg-white/80`}
                        >
                          Open
                          <ArrowUpRight className="size-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => dismiss(upload.id)}
                        aria-label={`Dismiss ${upload.name}`}
                        className="grid size-7 place-items-center rounded-md text-strata-700 transition-colors hover:bg-white/80 hover:text-earth focus-visible:outline-2 focus-visible:outline-olivine-500"
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  }
                >
                  <p className="text-[11.5px] leading-snug text-strata-700">
                    Cortex has this file as {duplicate.name}, in {placeOfKey(duplicate.key, project.name)}.{" "}
                    {place?.inbox ? "It waits to be filed there, so it was not added again." : "It searches it from there, so it was not added again."}
                  </p>
                </Row>
              );
            })}
          </ul>
        </div>
      )}
      {sending.length > 0 && (
        <div className="grid gap-1.5">
          <ListHeading title="Going into Cortex" aside="Fingerprinted, then uploaded" />
          <ul className="grid gap-1.5" aria-live="polite">
            {sending.map((upload) => (
              <Row
                key={upload.id}
                tone={CORTEX_TONE}
                name={upload.name}
                meta={
                  upload.error ??
                  (upload.checking ? "Checking Cortex does not have it already…" : `Uploading · ${Math.round(upload.progress * 100)}%`)
                }
                aside={
                  upload.error ? (
                    <button
                      type="button"
                      onClick={() => dismiss(upload.id)}
                      aria-label={`Dismiss ${upload.name}`}
                      className="grid size-7 place-items-center rounded-md text-strata-700 transition-colors hover:bg-white/80 hover:text-earth focus-visible:outline-2 focus-visible:outline-olivine-500"
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : (
                    <LoaderCircle className="size-3.5 animate-spin text-strata-700" aria-hidden />
                  )
                }
              >
                {!upload.error && (
                  <span className="h-1 overflow-hidden rounded-full bg-strata-300/60">
                    <span
                      className="block h-full rounded-full bg-serpentine-500 transition-[width]"
                      style={{ width: `${Math.round(upload.progress * 100)}%` }}
                    />
                  </span>
                )}
              </Row>
            ))}
          </ul>
        </div>
      )}
      {waiting.length > 0 && (
        <div className="grid gap-1.5">
          <ListHeading title={`Waiting to be filed in ${project.name}`} aside="Not searched until filed" />
          <ul className="grid gap-1.5" aria-live="polite">
            {waiting.map((doc) => (
              <InboxRow
                key={doc.key}
                doc={doc}
                projectName={project.name}
                canUpload={canUpload}
                canRemove={canRemove}
                canShare={canShare}
                filing={filing[doc.key]}
                removal={removing[doc.key]}
                confirming={confirm === doc.key}
                onFile={(to) => void file(doc, to)}
                onAskRemove={() => setConfirm(doc.key)}
                onRemove={() => void remove(doc, { pin: INBOX, scope: "project" })}
                onKeep={() => setConfirm(null)}
                onPreview={onPreview}
              />
            ))}
          </ul>
        </div>
      )}
      {filed.length > 0 && (
        <div className="grid gap-1.5">
          <ListHeading title="Filed just now" aside="Searched from there in a few minutes" />
          <ul className="grid gap-1.5" aria-live="polite">
            {filed.map((entry) => (
              <Row
                key={entry.key}
                tone={toneOf(entry.to.pin)}
                name={entry.name}
                meta={`Filed in ${filingPlaceName(entry.to)}`}
                aside={
                  <span className="flex items-center gap-1.5">
                    <Chip tone="text-olivine-700" Icon={CircleCheck}>
                      Filed
                    </Chip>
                    {onShow && (
                      <button
                        type="button"
                        onClick={() => onShow({ pin: entry.to.pin, scope: entry.to.scope })}
                        className={`${BUTTON} inline-flex items-center gap-1 border border-strata-300/80 text-earth hover:bg-white/80`}
                      >
                        Open
                        <ArrowUpRight className="size-3" />
                      </button>
                    )}
                  </span>
                }
              />
            ))}
          </ul>
        </div>
      )}
      {documents && waiting.length === 0 && uploads.length === 0 && filed.length === 0 && (
        <p className="text-center text-[12px] text-strata-700">Nothing is waiting to be filed in {project.name}.</p>
      )}
    </div>
  );
}

// ── What is filed on this pin ───────────────────────────────────────────────

/**
 * Documents filed on one pin, refreshed while any is still moving: the project's own,
 * or (scope "tenant") the organisation's, which every project searches.
 */
function PinDocuments({
  capability,
  lobe,
  projectId,
  projectName,
  owner,
  scope,
  canRemove,
  canUpload,
  canShare,
}: {
  capability: Capability;
  lobe: Lobe;
  projectId: string;
  projectName: string;
  /** Whose documents these are, for the copy: the project's name or "your organisation". */
  owner: string;
  scope: DocumentScope;
  canRemove: boolean;
  canUpload: boolean;
  /** May give documents to every project (moves there need it too). */
  canShare: boolean;
}) {
  const [documents, setDocuments] = useState<CortexDocument[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const again = () => setRefresh((value) => value + 1);
  const { confirm, setConfirm, removing, remove } = useRemovals(projectId, again);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ project: projectId, pin: capability.id, scope });
    fetch(`/api/cortex/documents?${query}`, { signal: controller.signal })
      .then((response) => readJson<{ documents: CortexDocument[] }>(response))
      .then((body) => {
        setDocuments(body.documents);
        setListError(null);
      })
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setListError(failure.message);
      });
    return () => controller.abort();
  }, [capability.id, projectId, scope, refresh]);

  const { acting, act, pending } = useDocumentActions(documents, again);
  const moving = pending || (documents ?? []).some((doc) => !isSettled(doc.status) || removing[doc.key] === "");
  useEffect(() => {
    if (!moving) return;
    const timer = window.setTimeout(() => setRefresh((value) => value + 1), POLL_MS);
    return () => window.clearTimeout(timer);
  }, [moving, refresh]);

  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2 pt-1">
        <span className="text-[11.5px] font-semibold text-earth">
          Filed on {capability.name} for {owner}
        </span>
        {moving && <span className="text-[11px] text-strata-700">Updating…</span>}
      </div>
      {listError && (
        <p className="text-[11.5px] text-signal-rose" role="alert">
          {listError}
        </p>
      )}
      <ul className="grid gap-1.5" aria-live="polite">
        {(documents ?? []).map((doc) => {
          const removal = removing[doc.key];
          const removable = canRemove && isSettled(doc.status) && removal === undefined;
          const titled = doc.label?.checked ? labelTitle(doc.label) : "";
          const advice =
            removal === undefined
              ? adviceFor(
                  { scope, pin: capability.id, label: doc.label },
                  { canUpload, canShare, placeOf: (key) => placeOfKey(key, projectName) },
                )
              : null;
          const request = { project: projectId, pin: capability.id, name: doc.name, scope };
          return (
            <Row
              key={doc.key}
              tone={lobe}
              name={doc.name}
              meta={
                removal
                  ? `Not removed: ${removal}`
                  : [titled, formatBytes(doc.size), TIME.format(new Date(doc.uploadedAt)), doc.detail].filter(Boolean).join(" · ")
              }
              aside={
                <span className="flex items-center gap-1.5">
                  {removal === "" ? (
                    <Chip tone="text-signal-sky" Icon={LoaderCircle} spin>
                      Removing
                    </Chip>
                  ) : (
                    <StatusChip status={doc.status} />
                  )}
                  {removable && <RemoveButton name={doc.name} onClick={() => setConfirm(doc.key)} />}
                </span>
              }
            >
              {advice && (
                <DocumentAdvice
                  advice={advice}
                  acting={acting[doc.key]}
                  onKeep={() => void act(doc, request, "keep")}
                  onStay={() => void act(doc, request, "stay")}
                  onMove={() => advice.kind === "move" && void act(doc, request, "move", advice.to)}
                  onRemove={removable ? () => setConfirm(doc.key) : undefined}
                  who={scope === "tenant" ? "An organisation admin" : "Someone who can add to this project"}
                />
              )}
              {confirm === doc.key && (
                <ConfirmRemove name={doc.name} owner={owner} onRemove={() => void remove(doc, { pin: capability.id, scope })} onKeep={() => setConfirm(null)} />
              )}
            </Row>
          );
        })}
      </ul>
      {documents && documents.length === 0 && (
        <p className="rounded-xl border border-dashed border-strata-300/80 px-3.5 py-3 text-[12.5px] text-strata-700">
          Nothing filed on {capability.name} {scope === "tenant" ? "for your organisation" : `for ${projectName}`} yet.
        </p>
      )}
    </div>
  );
}

/** The way in from a pin: documents are added to Cortex as a whole, not to one pin. */
function AddDocuments({ lobe, canUpload }: { lobe: Lobe; canUpload: boolean }) {
  const setAdding = useCortex((state) => state.setAdding);
  if (!canUpload) {
    return <p className="text-[11.5px] leading-snug text-strata-700">Your role can read Cortex but not add to it.</p>;
  }
  return (
    <button
      type="button"
      onClick={() => setAdding(true)}
      className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-dashed border-strata-300 bg-white/60 px-4 py-3 text-left transition-colors hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{ outlineColor: lobe.ink }}
    >
      <span className="grid size-8 place-items-center rounded-lg" style={{ background: lobe.tint, color: lobe.ink }}>
        <FilePlus2 className="size-4" />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="text-[13px] font-semibold text-earth">Add documents to Cortex</span>
        <span className="text-[12px] leading-snug text-strata-700">
          Cortex reads each one and suggests where it belongs, on this pin or another. You file it there.
        </span>
      </span>
      <ArrowUpRight className="size-4 text-strata-700 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </button>
  );
}

/**
 * The way in from a pin: the project the page works on, and Add to Cortex, which
 * takes documents for the whole of Cortex rather than for one pin.
 */
export function DocumentIntake({ lobe }: { lobe: Lobe }) {
  const { reply, error, project, note, setProject } = useCortexProject();
  if (!reply) {
    return (
      <p className="text-[11.5px] text-strata-700">{error ? `Cortex is unavailable (${error}).` : "Connecting to Cortex…"}</p>
    );
  }
  const why = noProjectReason(reply, project);
  if (why) {
    return <p className="text-[11.5px] text-strata-700">{why}</p>;
  }
  return (
    <div className="grid gap-2.5">
      <ProjectPicker projects={reply.projects} value={project?.id ?? ""} onChange={setProject} />
      {project ? (
        <AddDocuments lobe={lobe} canUpload={reply.canUpload} />
      ) : (
        <p className="rounded-xl border border-dashed border-strata-300/80 px-3.5 py-3 text-[12px] leading-snug text-strata-700">
          {note ?? "Choose a project to see its documents."}
        </p>
      )}
    </div>
  );
}

/**
 * What is filed on a pin, with what Cortex made of each document and what happened
 * to it, for the project chosen under Teach Cortex or for every project.
 */
export function PinDocumentList({ capability, lobe }: { capability: Capability; lobe: Lobe }) {
  const { reply, project } = useCortexProject();
  const sharable = ORGANISATION_PINS.has(capability.id);
  // Opened to show a document filed (or found) for every project: list those first.
  const shownScope = useCortex((state) => state.shownScope);
  const [scope, setScope] = useState<DocumentScope>(() => (sharable ? shownScope : "project"));

  if (!reply || !project || noProjectReason(reply, project)) {
    return (
      <p className="rounded-xl border border-dashed border-strata-300/80 px-3.5 py-3 text-[12px] leading-snug text-strata-700">
        {reply ? "Choose a project under Teach Cortex to see what is filed here." : "Connecting to Cortex…"}
      </p>
    );
  }

  const forOrganisation = sharable && scope === "tenant";
  return (
    <div className="grid gap-2.5">
      {sharable && (
        <div className="grid gap-1">
          <span className="text-[11.5px] font-medium text-strata-700">Show what is filed for</span>
          <div role="radiogroup" aria-label="Show documents filed for" className="grid grid-cols-2 gap-1 rounded-lg bg-strata-300/45 p-0.5">
            {(
              [
                ["project", "This project"],
                ["tenant", "Every project"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={scope === value}
                onClick={() => setScope(value)}
                className={`h-7 rounded-md text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-olivine-500 ${
                  scope === value ? "bg-white/75 text-earth shadow-sm" : "text-strata-700 hover:text-earth"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {forOrganisation && (
            <span className="text-[11px] leading-snug text-strata-700">
              Every project in your organisation searches these, alongside its own documents.
            </span>
          )}
        </div>
      )}
      <PinDocuments
        key={`${capability.id}:${project.id}:${forOrganisation ? "tenant" : "project"}`}
        capability={capability}
        lobe={lobe}
        projectId={project.id}
        projectName={project.name}
        owner={forOrganisation ? "your organisation" : project.name}
        scope={forOrganisation ? "tenant" : "project"}
        canUpload={forOrganisation ? reply.canShare : reply.canUpload}
        canRemove={forOrganisation ? reply.canShare && reply.canRemove : reply.canRemove}
        canShare={reply.canShare}
      />
    </div>
  );
}
