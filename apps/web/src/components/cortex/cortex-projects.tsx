"use client";

import { useEffect, useId, useState } from "react";

import { useCortex } from "@/store/cortex-store";

/**
 * The Cortex projects the signed-in user may work on (from the tenancy table),
 * shared by the document pins and Ask Cortex. One request per page load.
 */

export interface CortexProjectOption {
  id: string;
  name: string;
  registry?: string;
  methodology?: string;
  edition?: string;
}

export interface ProjectsReply {
  configured: boolean;
  tenantStatus: string;
  projects: CortexProjectOption[];
  canUpload: boolean;
  canRemove: boolean;
  /** May add and remove documents every project in the organisation searches (admins). */
  canShare: boolean;
  /** May create a project in the organisation (admins), from a new project's journey. */
  canCreate?: boolean;
}

export async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status}).`);
  return body;
}

let projectsRequest: Promise<ProjectsReply> | null = null;

/** Read the list again on next use: a project was just created. */
export function forgetProjects(): void {
  projectsRequest = null;
}

function loadProjects(): Promise<ProjectsReply> {
  if (!projectsRequest) {
    projectsRequest = fetch("/api/cortex/projects").then((response) => readJson<ProjectsReply>(response));
    projectsRequest.catch(() => {
      projectsRequest = null;
    });
  }
  return projectsRequest;
}

export function useCortexProjects(): { reply: ProjectsReply | null; error: string | null } {
  const [reply, setReply] = useState<ProjectsReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadProjects()
      .then((value) => live && setReply(value))
      .catch((failure: Error) => live && setError(failure.message));
    return () => {
      live = false;
    };
  }, []);
  return { reply, error };
}

/** Why there is no project to work on, or null when there is one to choose. */
export function noProjectReason(reply: ProjectsReply, project?: CortexProjectOption): string | null {
  if (!reply.configured) return "Cortex is not set up on this deployment.";
  if (reply.tenantStatus !== "active") return "Your organisation is not active on Cortex yet.";
  if (!project && reply.projects.length === 0) return "You have no Cortex project yet. An admin grants projects.";
  return null;
}

/**
 * The project this page works on, shared by every pin: the one Cortex was opened for
 * (a project's journey), or the one picked here. With neither, the first project;
 * opened from a practice journey, or for a project the user cannot open, none until
 * they pick one, with `note` saying why.
 */
export function useCortexProject(): {
  reply: ProjectsReply | null;
  error: string | null;
  project: CortexProjectOption | undefined;
  note: string | null;
  setProject: (id: string) => void;
} {
  const { reply, error } = useCortexProjects();
  const stored = useCortex((state) => state.projectId);
  const fromPractice = useCortex((state) => state.fromPractice);
  const setProject = useCortex((state) => state.setProject);
  const projects = reply?.projects ?? [];
  if (stored) {
    const project = projects.find((item) => item.id === stored);
    const note =
      reply && !project
        ? "The project this was opened for is not one of your Cortex projects. Choose one of yours to see its documents."
        : null;
    return { reply, error, project, note, setProject };
  }
  if (fromPractice) {
    const note =
      "Opened from a practice journey, which Cortex keeps no documents for. Create the project from its journey to give it documents, or choose a project.";
    return { reply, error, project: undefined, note, setProject };
  }
  return { reply, error, project: projects[0], note: null, setProject };
}

export function ProjectPicker({
  projects,
  value,
  onChange,
  disabled = false,
}: {
  projects: CortexProjectOption[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const selectId = useId();
  const current = projects.find((project) => project.id === value);
  return (
    <div className="grid gap-1">
      <label htmlFor={selectId} className="text-[11.5px] font-medium text-strata-700">
        Project
      </label>
      <select
        id={selectId}
        value={current ? value : ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full min-w-0 rounded-lg border border-strata-300/80 bg-white/75 px-2.5 text-[13px] text-earth outline-none focus:border-olivine-500 focus:shadow-[0_0_0_3px_rgba(139,156,68,0.25)] disabled:opacity-60"
      >
        {!current && (
          <option value="" disabled>
            Choose a project
          </option>
        )}
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
      {current?.methodology && (
        <span className="font-mono text-[10.5px] text-strata-700">
          {current.methodology}
          {current.edition ? ` · ${current.edition}` : ""}
        </span>
      )}
    </div>
  );
}
