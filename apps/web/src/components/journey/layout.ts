import type { StepId } from "@/lib/journey/types";

/**
 * The steps on the top floor, facility validation, in order: the validation board
 * draws one column each, ending at the validated project. Monitoring periods live
 * on the floor below (the removal ledger), so the verification steps have none here.
 */
export const FLOOR_STEPS = ["setup", "methodology", "onboarding", "package", "validation", "listed"] as const;
const ON_FLOOR = new Set<StepId>(FLOOR_STEPS);

/** Whether a step has a column on the validation floor. */
export function onValidationFloor(id: StepId | null | undefined): id is (typeof FLOOR_STEPS)[number] {
  return Boolean(id && ON_FLOOR.has(id));
}
