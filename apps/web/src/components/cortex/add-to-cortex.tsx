"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { FilePlus2, FolderInput, ScanSearch, Upload, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

import { isCapabilityId, type CapabilityId } from "@/lib/cortex/capabilities";
import { INBOX, MAX_UPLOAD_BYTES, UPLOAD_FORMATS, UPLOAD_TYPES, type CortexDocument, type FilingPlace } from "@/lib/cortex/uploads";
import { useCortex } from "@/store/cortex-store";
import { ProjectPicker, noProjectReason, readJson, useCortexProject } from "./cortex-projects";
import { DocumentInbox, type ShownPlace } from "./document-intake";

/**
 * "Add to Cortex": documents come into Cortex as a whole, not onto one pin. The page
 * fades, a sheet takes the left half (below the brain on a narrow screen) and the
 * brain sits beside it: the core lit while Cortex scans and reads a document, a spark
 * into the core once it is read and waits to be filed, then a spark out to the pin it
 * is filed on (brain-scene.tsx). A file Cortex already has is not added again: the
 * sheet says where it is and that pin lights up. Uploads wait in the project's inbox,
 * out of search, until a person files them where Cortex suggests or somewhere else.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const ACCEPT = Object.keys(UPLOAD_TYPES)
  .map((extension) => `.${extension}`)
  .join(",");

const STEPS = [
  { Icon: Upload, title: "Add", text: "Drop documents in" },
  { Icon: ScanSearch, title: "Cortex reads", text: "Scanned, then read" },
  { Icon: FolderInput, title: "You file", text: "Where Cortex suggests" },
] as const;

/** The project's uploads waiting to be filed, counted when the sheet is closed. */
function useWaiting(projectId: string | undefined, adding: boolean): number {
  const [waiting, setWaiting] = useState<{ projectId: string; count: number } | null>(null);
  useEffect(() => {
    if (!projectId || adding) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ project: projectId, pin: INBOX, scope: "project" });
    fetch(`/api/cortex/documents?${query}`, { signal: controller.signal })
      .then((response) => readJson<{ documents: CortexDocument[] }>(response))
      .then((body) => setWaiting({ projectId, count: body.documents.length }))
      .catch(() => undefined);
    return () => controller.abort();
  }, [projectId, adding]);
  return waiting && waiting.projectId === projectId ? waiting.count : 0;
}

/** The way in, at the top of Cortex. Says how many uploads still wait to be filed. */
export function AddToCortexButton() {
  const adding = useCortex((state) => state.adding);
  const setAdding = useCortex((state) => state.setAdding);
  const { project } = useCortexProject();
  const waiting = useWaiting(project?.id, adding);
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => setAdding(true)}
      className="btn-primary pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-calcite"
    >
      <FilePlus2 className="size-3.5" />
      Add to Cortex
      {waiting > 0 && (
        <span className="tabular rounded-full bg-white/20 px-1.5 py-px text-[10.5px]" title={`Waiting to be filed in ${project?.name}`}>
          {waiting} to file
        </span>
      )}
    </button>
  );
}

function Dropzone({ over, disabled, onFiles }: { over: boolean; disabled: boolean; onFiles: (files: File[]) => void }) {
  const inputId = useId();
  return (
    <label
      htmlFor={inputId}
      aria-disabled={disabled || undefined}
      className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border-2 border-dashed px-3.5 py-2.5 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-olivine-500 ${
        disabled
          ? "cursor-not-allowed border-strata-300/70 bg-white/30 opacity-60"
          : over
            ? "cursor-copy border-serpentine-500 bg-serpentine-50"
            : "cursor-pointer border-strata-300 bg-white/55 hover:bg-white/75"
      }`}
    >
      <input
        id={inputId}
        type="file"
        multiple
        accept={ACCEPT}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      <span className={`grid size-9 place-items-center rounded-xl bg-serpentine-50 text-serpentine-700 transition-transform ${over ? "scale-110" : ""}`}>
        <FilePlus2 className="size-4.5" />
      </span>
      <span className="grid min-w-0">
        <span className="truncate text-[13.5px] font-semibold text-earth">{over ? "Let go to add them to Cortex" : "Drop documents into Cortex"}</span>
        <span className="truncate text-[11.5px] text-strata-700">
          {UPLOAD_FORMATS}, up to {MAX_UPLOAD_BYTES / (1024 * 1024)} MB each
        </span>
      </span>
      <span className="btn-primary inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold">
        <Upload className="size-3" />
        Choose files
      </span>
    </label>
  );
}

/** The full-screen sheet over the faded page. Esc or Close shuts it; uploads already sent carry on. */
export function AddToCortex() {
  const titleId = useId();
  const reduce = useReducedMotion();
  const setAdding = useCortex((state) => state.setAdding);
  const flow = useCortex((state) => state.flow);
  const setReading = useCortex((state) => state.setReading);
  const hover = useCortex((state) => state.hover);
  const showPin = useCortex((state) => state.showPin);
  const reading = useCortex((state) => state.reading);
  const { reply, error, project, note, setProject } = useCortexProject();
  const closeRef = useRef<HTMLButtonElement>(null);
  // Files dropped anywhere on the sheet go to the inbox's dropzone.
  const takeRef = useRef<((files: File[]) => void) | null>(null);
  const [over, setOver] = useState(false);

  const close = useCallback(() => setAdding(false), [setAdding]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [close]);

  const onPreview = useCallback((pin: string | null) => hover(isCapabilityId(pin) ? pin : null), [hover]);
  const onFiling = useCallback(
    (to: FilingPlace) => {
      if (isCapabilityId(to.pin)) flow("out", to.pin);
    },
    [flow],
  );
  const onShow = useCallback((place: ShownPlace) => showPin(place.pin, place.scope), [showPin]);
  // A document is drawn going into the core once Cortex has read it, ready to be filed.
  const onRead = useCallback(() => flow("in"), [flow]);
  const onFound = useCallback((pin: CapabilityId) => flow("here", pin), [flow]);

  const why = reply ? noProjectReason(reply, project) : null;
  const canAdd = Boolean(reply && !why && project && reply.canUpload);

  let body: React.ReactNode;
  if (!reply) {
    body = <p className="text-center text-[12.5px] text-strata-700">{error ? `Cortex is unavailable (${error}).` : "Connecting to Cortex…"}</p>;
  } else if (why) {
    body = <p className="text-center text-[12.5px] text-strata-700">{why}</p>;
  } else if (!project) {
    body = (
      <div className="grid gap-3">
        <ProjectPicker projects={reply.projects} value="" onChange={setProject} />
        <p className="rounded-xl border border-dashed border-strata-300/80 px-3.5 py-3 text-[12.5px] leading-snug text-strata-700">
          {note ?? "Choose the project these documents are for."}
        </p>
        <Dropzone over={false} disabled onFiles={() => undefined} />
      </div>
    );
  } else {
    body = (
      <div className="grid gap-4">
        <ProjectPicker projects={reply.projects} value={project.id} onChange={setProject} />
        {!reply.canUpload && (
          <p className="text-[12px] text-strata-700">Your role can read Cortex but not add to it. You can see what waits to be filed.</p>
        )}
        <DocumentInbox
          key={project.id}
          project={project}
          canUpload={reply.canUpload}
          canRemove={reply.canRemove}
          canShare={reply.canShare}
          renderDropzone={(onFiles) => <Dropzone over={over} disabled={!reply.canUpload} onFiles={onFiles} />}
          takeRef={takeRef}
          onRead={onRead}
          onFound={onFound}
          onFiling={onFiling}
          onBusy={setReading}
          onPreview={onPreview}
          onShow={onShow}
        />
      </div>
    );
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="fixed inset-0 z-[70] text-calcite"
      onDragOver={(event) => {
        if (!canAdd) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        setOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (canAdd) takeRef.current?.(Array.from(event.dataTransfer.files));
      }}
    >
      {/* The page fades; the brain stays clear beside the sheet (above it on a narrow screen), where documents go in. */}
      <div
        aria-hidden
        className="absolute inset-0 hidden lg:block"
        style={{
          background:
            "radial-gradient(ellipse 30% 46% at 75% 50%, rgb(13 24 2 / 0) 0%, rgb(13 24 2 / 0) 55%, rgb(13 24 2 / 0.5) 100%), linear-gradient(to right, rgb(13 24 2 / 0.65) 0%, rgb(13 24 2 / 0.4) 50%, rgb(13 24 2 / 0.1) 62%)",
        }}
      />
      <div
        aria-hidden
        className="absolute inset-0 lg:hidden"
        style={{
          background:
            "radial-gradient(ellipse 42% 40% at 50% 25%, rgb(13 24 2 / 0) 0%, rgb(13 24 2 / 0) 55%, rgb(13 24 2 / 0.55) 100%), linear-gradient(to bottom, rgb(13 24 2 / 0.1) 0%, rgb(13 24 2 / 0.1) 40%, rgb(13 24 2 / 0.6) 100%)",
        }}
      />

      <header className="absolute inset-x-5 top-5 flex items-start justify-between gap-4 lg:inset-x-6 lg:top-6">
        <div className="max-w-[19rem] lg:max-w-[calc(50vw-2.25rem)]">
          <p className="text-[10.5px] font-semibold tracking-[0.2em] text-sand uppercase">Cortex</p>
          <h2 id={titleId} className="mt-1 text-[26px] leading-none font-semibold tracking-tight text-off-white lg:text-[30px]">
            Add to Cortex
          </h2>
          <p className="mt-2 hidden text-[12.5px] leading-snug text-calcite/80 sm:block lg:max-w-[34rem]">
            Each document goes into Cortex, is scanned and read, and waits until you file it where it belongs. It is not
            searched before.
          </p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          className="glass-dark inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold text-calcite transition-colors hover:text-off-white focus-visible:outline-2 focus-visible:outline-calcite"
        >
          <X className="size-3.5" />
          Close
          <span className="hidden text-[10.5px] font-medium text-sand sm:inline">Esc</span>
        </button>
      </header>

      <p
        role="status"
        className={`glass-dark absolute top-[calc(46vh-2.75rem)] left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold whitespace-nowrap text-calcite transition-opacity duration-300 lg:top-auto lg:bottom-8 lg:left-3/4 ${
          reading ? "opacity-100" : "opacity-0"
        }`}
      >
        <span className="size-1.5 animate-pulse rounded-full bg-olivine-300" />
        Cortex is reading
      </p>

      <motion.section
        aria-label="Documents for Cortex"
        initial={reduce ? { opacity: 0 } : { opacity: 0, x: -32 }}
        animate={{ opacity: 1, x: 0 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, x: -24 }}
        transition={{ duration: 0.4, ease: EASE, delay: reduce ? 0 : 0.08 }}
        // The left half of a wide screen, from below the title to the bottom; below the brain on a narrow one.
        className="glass-strong absolute inset-x-3 top-[46vh] bottom-3 mx-auto flex max-w-3xl flex-col overflow-hidden rounded-[26px] text-earth sm:inset-x-6 lg:top-[8.75rem] lg:right-auto lg:bottom-6 lg:left-6 lg:mx-0 lg:w-[calc(50vw-2.25rem)] lg:max-w-none"
      >
        <ol className="grid grid-cols-3 gap-1 border-b border-strata-400/25 px-5 py-3 lg:px-7">
          {STEPS.map(({ Icon, title, text }, index) => (
            <li key={title} className="flex min-w-0 items-center gap-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-serpentine-50 text-serpentine-700">
                <Icon className="size-3.5" />
              </span>
              <span className="grid min-w-0">
                <span className="truncate text-[12px] font-semibold text-earth">
                  {index + 1}. {title}
                </span>
                <span className="hidden truncate text-[11px] text-strata-700 sm:block">{text}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="scroll-slim min-h-0 flex-1 overflow-y-auto px-5 py-4 lg:px-7">{body}</div>
      </motion.section>
    </motion.div>
  );
}
