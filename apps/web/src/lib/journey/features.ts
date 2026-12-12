import type { CapabilityId } from "@/lib/cortex/capabilities";
import type { FeatureUse, JourneyTask } from "./types";

/**
 * The Cortex capabilities a task draws on come from journey.yaml
 * (`cortex.uses`). Shown as pins on Cortex beside an open step, and as chips
 * in the panel; each opens that capability in Cortex.
 */

export type { FeatureUse };

/** The journey's own link: a saved project, or a practice scenario. */
export function journeyHref(project: string | null, scenarioId: string): string {
  return project ? `/journey?project=${encodeURIComponent(project)}` : `/journey?practice=${scenarioId}`;
}

/**
 * The capability's page in Cortex for this journey's project (a practice journey has
 * none, so Cortex picks none), with a way back to the journey.
 */
export function cortexHref(id: CapabilityId, journey: string, project: string | null): string {
  const params = new URLSearchParams({ pin: id, back: journey });
  if (project) params.set("project", project);
  else params.set("practice", "1");
  return `/cortex?${params.toString()}`;
}

/** Cortex with Add to Cortex open, for this journey's project, with a way back to the journey. */
export function addToCortexHref(journey: string, project: string | null): string {
  const params = new URLSearchParams({ add: "1", back: journey });
  if (project) params.set("project", project);
  else params.set("practice", "1");
  return `/cortex?${params.toString()}`;
}

export function featuresFor(task: JourneyTask): FeatureUse[] {
  return task.cortex.uses;
}
