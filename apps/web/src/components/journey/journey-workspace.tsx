"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, CircleAlert, Cloud, FolderPlus, LoaderCircle, RotateCcw, X } from "lucide-react";

import { forgetProjects, useCortexProjects } from "@/components/cortex/cortex-projects";
import { atlasSeed, type AtlasProjectHint } from "@/lib/journey/atlas";
import { formatLocation } from "@/lib/journey/cortex";
import type { Tasks } from "@/lib/journey/engine";
import { stepState } from "@/lib/journey/steps";
import type { ScenarioId } from "@/lib/journey/types";
import { usePlan, useJourney } from "@/store/journey-store";
import { RegistryMark } from "./board/registry-object";
import { FLOOR_IDS, type FloorNumber } from "./floors/floor-anchors";
import { FloorLinks } from "./floors/floor-links";
import { FloorLift, HereBeacon } from "./floors/floor-lift";
import { FloorHeading } from "./floors/floor-parts";
import { JourneyQuality } from "./floors/journey-quality";
import { LowerFloors } from "./floors/lower-floors";
import { StepPanel } from "./step-panel";

const EASE = [0.22, 1, 0.36, 1] as const;

function Loading() {
  return (
    <div className="grid h-full place-items-center">
      <div className="flex items-center gap-3 text-xs tracking-[0.2em] text-strata-700 uppercase">
        <span className="size-2 animate-pulse rounded-full bg-olivine-600" />
        Laying out the journey
      </div>
    </div>
  );
}

const ValidationBoard = dynamic(() => import("./board/validation-board").then((mod) => mod.ValidationBoard), {
  ssr: false,
  loading: Loading,
});

// ── Project and save state ──────────────────────────────────────────────────

/** What the page was asked to open: a stored Cortex project, or a practice scenario. */
export interface JourneyRequest {
  project: string | null;
  practice: string | null;
  /** An Atlas project, for when Cortex has no journey saved for it. */
  atlas: AtlasProjectHint | null;
}

/** Whether what is shown is saved, being saved, read only or practice. */
function SyncNote() {
  const project = useJourney((state) => state.project);
  const sync = useJourney((state) => state.sync);
  const dismiss = useJourney((state) => state.dismissError);
  const scenarioId = useJourney((state) => state.scenarioId);
  const practiceSeed = useJourney((state) => state.practiceSeed);
  const load = useJourney((state) => state.load);
  const base = "journey-panel flex max-w-80 items-start gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] leading-snug";

  if (sync.state === "error") {
    return (
      <p role="alert" className={`${base} border-[#E0A79D]/35 bg-[#3F2811]/90 text-[#E0A79D]`}>
        <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0">{sync.message}</span>
        <button type="button" onClick={dismiss} aria-label="Dismiss" className="ml-1 shrink-0 text-calcite/60 hover:text-calcite">
          <X className="size-3.5" />
        </button>
      </p>
    );
  }
  if (sync.state === "loading" || sync.state === "saving" || !project) {
    return (
      <p role="status" className={`${base} text-calcite/75`}>
        <LoaderCircle className="mt-px size-3.5 shrink-0 animate-spin" aria-hidden />
        {sync.state === "saving" ? "Saving…" : "Opening the journey…"}
      </p>
    );
  }
  if (project.practice && scenarioId === "new") return <NewProjectNote base={base} />;
  if (project.practice) {
    return (
      <p className={`${base} items-center text-calcite/75`}>
        Practice: saved for you only.
        <button
          type="button"
          onClick={() => void load(scenarioId, practiceSeed ?? undefined, true)}
          title="Start this practice journey again from its starting point"
          className="ml-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-calcite hover:bg-calcite/10"
        >
          <RotateCcw className="size-3" />
          Start again
        </button>
      </p>
    );
  }
  return (
    <p className={`${base} text-calcite/75`}>
      <Cloud className="mt-px size-3.5 shrink-0" aria-hidden />
      {!project.canEdit
        ? "Read only: your role can see this journey but not change it."
        : project.stored
          ? "Saved for everyone on this project."
          : "Nothing saved yet: your first answer saves the journey for the team."}
    </p>
  );
}

/**
 * A new project is practice until it is created in Cortex: then its documents and its
 * journey are the project's, for everyone on it. Organisation admins create it, once
 * the facility has a name.
 */
function NewProjectNote({ base }: { base: string }) {
  const { reply } = useCortexProjects();
  const named = useJourney((state) => Boolean(state.base.tasks["setup.name"]?.value?.trim()));
  const createProject = useJourney((state) => state.createProject);
  const [creating, setCreating] = useState(false);
  const canCreate = Boolean(reply?.configured && reply.tenantStatus === "active" && reply.canCreate);

  const create = async () => {
    setCreating(true);
    // Opened for an Atlas project Cortex does not have yet: it keeps the Atlas id.
    const wanted = new URLSearchParams(window.location.search).get("project");
    const id = await createProject(wanted && wanted !== "new" ? wanted : undefined);
    setCreating(false);
    if (!id) return;
    forgetProjects();
    // The address names the project now, so a reload or a link opens it.
    window.history.replaceState(null, "", `/journey?project=${encodeURIComponent(id)}`);
  };

  // One line, as the other notes; the whole story on hover.
  return (
    <p
      className={`${base} items-center text-calcite/75`}
      title="New project, saved for you only until it is created in Cortex. Then its documents and journey are the project's, for everyone on it."
    >
      {canCreate ? "New project: saved for you only." : "New project: yours only until an admin creates it."}
      {canCreate ? (
        <button
          type="button"
          disabled={!named || creating}
          onClick={() => void create()}
          title={named ? "Create this project in your organisation on Cortex" : "Give the facility a name first"}
          className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-calcite hover:bg-calcite/10 disabled:opacity-50"
        >
          {creating ? <LoaderCircle className="size-3 animate-spin" /> : <FolderPlus className="size-3" />}
          {named ? "Create project" : "Name it first"}
        </button>
      ) : null}
    </p>
  );
}

function Legend() {
  const registryId = usePlan().registry?.id ?? null;
  const cube = (done: boolean) => (
    <span
      className="size-3 shrink-0"
      style={{
        clipPath: "polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)",
        background: done ? "linear-gradient(135deg, #9EAD69, #414F1B)" : "rgba(199,206,173,.45)",
        boxShadow: done ? "none" : "inset 0 0 0 1.5px #7F8F3B",
      }}
    />
  );
  return (
    <ul className="glass flex flex-wrap items-center gap-x-3.5 gap-y-1 rounded-full px-3.5 py-1.5 text-[11px] text-strata-700">
      <li className="flex items-center gap-1.5">{cube(true)} Task done</li>
      <li className="flex items-center gap-1.5">{cube(false)} Not done yet</li>
      <li className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-[radial-gradient(circle_at_35%_30%,#EEE5DB_0%,#C7CEAD_30%,#8D8465_64%,#262C10_100%)]" />
        Cortex, under the task you pick
      </li>
      <li className="flex items-center gap-1.5">
        <RegistryMark registryId={registryId} className="h-2 w-4" />
        The registry keeps the last status
      </li>
    </ul>
  );
}

// ── Which floor is in view ──────────────────────────────────────────────────

function useFloorInView(root: React.RefObject<HTMLElement | null>): FloorNumber {
  const [viewing, setViewing] = useState<FloorNumber>(1);
  useEffect(() => {
    const scroller = root.current;
    if (!scroller) return;
    const shares = new Map<FloorNumber, number>();
    const floors = (Object.entries(FLOOR_IDS) as [string, string][]).map(([floor, id]) => ({
      floor: Number(floor) as FloorNumber,
      node: document.getElementById(id),
    }));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const floor = floors.find((row) => row.node === entry.target)?.floor;
          // Share of the viewport the floor covers, so a tall floor is not penalised.
          if (floor) shares.set(floor, entry.intersectionRect.height / Math.max(1, entry.rootBounds?.height ?? 1));
        }
        let best: FloorNumber = 1;
        let most = -1;
        for (const [floor, share] of shares) {
          if (share > most) {
            most = share;
            best = floor;
          }
        }
        setViewing(best);
      },
      { root: scroller, threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
    );
    for (const { node } of floors) if (node) observer.observe(node);
    return () => observer.disconnect();
  }, [root]);
  return viewing;
}

// ── Workspace ───────────────────────────────────────────────────────────────

/**
 * A project's journey as floors, from the surface down: facility validation
 * (once per facility: the path, with Cortex and the registry in the lanes under it),
 * the removal ledger (one block per monitoring period, each through the
 * verification steps), and the calculation tree of the period selected on
 * the ledger. Dashed lines join the floors; the page always shows where the
 * project is.
 */
export function JourneyWorkspace({ request }: { request: JourneyRequest }) {
  const scenarioId = useJourney((state) => state.scenarioId);
  const project = useJourney((state) => state.project);
  const selectedStep = useJourney((state) => state.selectedStep);
  const selectStep = useJourney((state) => state.selectStep);
  // The crediting period starts once the project is validated: its last validation step is behind it.
  const validated = useJourney((state) => stepState("listed", state.current) === "done");
  const load = useJourney((state) => state.load);
  const openProject = useJourney((state) => state.openProject);
  const { reply, error: projectsError } = useCortexProjects();
  const reduce = useReducedMotion();
  const plan = usePlan();
  const scenario = useJourney((state) => state.scenario);
  const scrollRef = useRef<HTMLElement>(null);
  const viewing = useFloorInView(scrollRef);
  // The header follows what has been answered, so a new project fills in as it goes.
  const name = useJourney((state) => state.tasks["setup.name"]?.value) || project?.name || scenario?.name || "";
  const location = useJourney((state) => state.tasks["setup.location"]?.value);
  const place =
    project && !project.practice
      ? location
        ? formatLocation(location)
        : "Location not given yet"
      : scenarioId === "new" && location
        ? formatLocation(location)
        : (scenario?.place ?? "");
  const projects = useMemo(() => (reply?.configured && reply.tenantStatus === "active" ? reply.projects : []), [reply]);
  const methodology = plan.methodology
    ? [plan.methodology.label, plan.methodology.version].filter(Boolean).join(" ")
    : "Methodology not chosen yet";

  // Open what the link asks for, once the user's Cortex projects are known: one of
  // them is read from the server; a practice scenario keeps this tab's answers
  // (for example after a trip to Cortex) unless the link asks for another one.
  // The project is chosen before the journey opens, so there is no switcher here.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || (!reply && !projectsError)) return;
    opened.current = true;
    // Practice journeys are kept on the server, one per person, so opening one
    // again picks up where it was left.
    const practise = (id: ScenarioId, seed?: Tasks) => void load(id, seed);
    const wanted = request.project ?? (request.practice ? null : projects[0]?.id ?? null);
    const stored = wanted ? projects.find((option) => option.id === wanted) : undefined;
    void (async () => {
      const scenarios = await fetch("/api/journey/scenarios", { cache: "no-store" })
        .then((response) => (response.ok ? (response.json() as Promise<{ scenarios: { id: string }[] }>) : { scenarios: [] }))
        .catch(() => ({ scenarios: [] }));
      const known = new Set(scenarios.scenarios.map((entry) => entry.id));
      if (stored) {
        const result = await openProject(stored.id, stored.name);
        // Journeys not set up on this deployment: practise on the same scenario if there is one.
        if (result === "unavailable") practise(known.has(stored.id) ? stored.id : "new");
        return;
      }
      const scenarioWanted = request.practice ?? request.project;
      if (scenarioWanted && known.has(scenarioWanted)) {
        practise(scenarioWanted);
        return;
      }
      // An Atlas project without a saved journey, on any registry: practise on it as itself.
      if (request.atlas) {
        practise("new", atlasSeed(request.atlas));
        return;
      }
      practise("fujairah-mineral");
    })();
  }, [reply, projectsError, projects, request, load, openProject]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && useJourney.getState().selectedStep) selectStep(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectStep]);

  const panelOpen = selectedStep !== null;

  return (
    <JourneyQuality requested={request.project}>
    <main ref={scrollRef} className="journey-strata scroll-slim fixed inset-0 overflow-x-clip overflow-y-auto">
      <div className="relative">
        {/* Floor 1 · facility validation: the path, Cortex and the registry */}
        <section
          id={FLOOR_IDS[1]}
          aria-label="Floor 1, facility validation"
          className="journey-floor journey-floor--validation flex h-[100svh] min-h-[640px] flex-col overflow-clip pt-20 pb-4"
        >
          <div
            className={`flex flex-wrap items-start gap-3 px-4 transition-[padding] duration-300 sm:px-6 lg:px-8 ${
              panelOpen ? "lg:pr-[calc(min(470px,42vw)+2.5rem)]" : ""
            }`}
          >
            <FloorHeading floor={1} eyebrow="once per facility" title="Facility validation" sub={`${methodology} · ${place}`} />
          </div>

          <div
            className={`relative mx-2 min-h-0 flex-1 transition-[margin] duration-300 sm:mx-4 ${panelOpen ? "lg:mr-[calc(min(470px,42vw)+2rem)]" : ""}`}
          >
            <ValidationBoard active={viewing === 1} />
          </div>

          <div className={`hidden justify-center px-4 transition-opacity duration-300 md:flex ${panelOpen ? "lg:opacity-0" : ""}`}>
            <div className="flex flex-col items-center gap-2">
              <Legend />
              <p className="text-[11px] text-strata-700">
                Click a cube for its task · a step&apos;s core for the history of its documents · a card for that document&apos;s · Scroll down for the ledger
              </p>
            </div>
          </div>
        </section>

        {/* Floors 2 and 3 · removal ledger and calculation tree */}
        <LowerFloors requested={request.project} />

        <FloorLinks hubLabel="Crediting period starts" calcLabel="How it is calculated" validated={validated} />
      </div>

      {/* Always on screen: the project, where it is and what to do now (centred), and whether it is saved. */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-40 flex items-start gap-3 px-4 pt-4 transition-[padding] duration-300 sm:px-6 md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] ${
          panelOpen ? "lg:pr-[calc(min(470px,42vw)+2.5rem)]" : ""
        }`}
      >
        <div className="journey-panel pointer-events-auto flex max-w-full min-w-0 items-center gap-1 justify-self-start rounded-2xl p-1">
          <Link
            href="/"
            aria-label="Back to Atlas"
            className="grid size-8 shrink-0 place-items-center rounded-xl text-calcite/70 hover:bg-calcite/10 hover:text-calcite"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <span className="min-w-0 truncate px-1 text-[12.5px] font-semibold">{name}</span>
          <span className="hidden shrink-0 pr-2 text-[11px] text-sand xl:inline">· {plan.registry?.label ?? "No registry yet"}</span>
        </div>
        <div className="pointer-events-auto hidden min-w-0 md:block">
          {/* What to do now, under it, on wide screens; the step panel says it while it is open. */}
          <span className={panelOpen ? "" : "lg:hidden"}>
            <HereBeacon compact />
          </span>
          {panelOpen ? null : (
            <span className="hidden lg:block">
              <HereBeacon />
            </span>
          )}
        </div>
        <div className={`pointer-events-auto ml-auto hidden shrink-0 justify-self-end transition-opacity duration-300 sm:block ${panelOpen ? "lg:opacity-0" : ""}`}>
          <SyncNote />
        </div>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 md:hidden">
        <div className={`pointer-events-auto min-w-0 ${panelOpen ? "hidden" : ""}`}>
          <HereBeacon compact />
        </div>
      </div>

      <FloorLift viewing={viewing} hidden={panelOpen} />

      <AnimatePresence mode="wait">
        {panelOpen && selectedStep ? (
          <motion.aside
            key={selectedStep}
            aria-label={`${plan.stepById[selectedStep].label} step`}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: 20 }}
            transition={{ duration: 0.32, ease: EASE }}
            className="journey-panel journey-panel--solid fixed inset-x-3 bottom-3 z-50 flex max-h-[62vh] flex-col overflow-hidden rounded-2xl text-calcite shadow-[0_24px_70px_rgba(13,24,2,0.5)] lg:inset-x-auto lg:top-5 lg:right-5 lg:bottom-5 lg:max-h-none lg:w-[min(470px,42vw)]"
          >
            <StepPanel stepId={selectedStep} />
          </motion.aside>
        ) : null}
      </AnimatePresence>
    </main>
    </JourneyQuality>
  );
}
