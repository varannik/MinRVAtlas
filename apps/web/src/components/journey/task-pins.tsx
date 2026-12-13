"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, CircleDashed } from "lucide-react";

import { CAPABILITY_BY_ID, LOBE_BY_ID } from "@/lib/cortex/capabilities";
import { featureContent } from "@/lib/journey/feature-content";
import { cortexHref, featuresFor, journeyHref } from "@/lib/journey/features";
import type { JourneyTask } from "@/lib/journey/types";
import { useCortex } from "@/store/cortex-store";
import { usePlan, useJourney } from "@/store/journey-store";

/**
 * The Cortex pins a task draws on (journey.yaml cortex.uses), each in its lobe's
 * colour with what Cortex does with it and what it holds for this project. Each
 * opens that pin in Cortex, with a way back to the journey; a pin with nothing on
 * it yet is dashed and says to add some there.
 */
export function TaskPins({ task }: { task: JourneyTask }) {
  const plan = usePlan();
  const tasks = useJourney((state) => state.tasks);
  const scenarioId = useJourney((state) => state.scenarioId);
  const cortexProject = useJourney((state) => (state.project && !state.project.practice ? state.project.id : null));
  const staged = useCortex((state) => state.staged);
  const loadStaged = useCortex((state) => state.loadStaged);
  useEffect(() => {
    void loadStaged();
  }, [loadStaged]);

  const uses = featuresFor(task);
  if (task.cortex.role === "none" || uses.length === 0) return null;
  const back = journeyHref(cortexProject, scenarioId);

  return (
    <section aria-label="Cortex pins for this task" className="grid gap-1.5">
      <h4 className="text-[10px] font-semibold tracking-[0.14em] text-white/50 uppercase">Cortex pins for this task</h4>
      <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {uses.map((use) => {
          const capability = CAPABILITY_BY_ID[use.id];
          const lobe = LOBE_BY_ID[capability.lobe];
          const content = featureContent(use.id, { staged, tasks, plan, task });
          const ready = content.count > 0;
          return (
            <li key={use.id}>
              <Link
                href={cortexHref(use.id, back, cortexProject)}
                title={`${content.sources.join(" · ")}\nOpen ${capability.name} in Cortex${ready ? "" : " to add some"}`}
                className={`flex items-start gap-2 rounded-xl border-[1.5px] bg-[#1D250A]/90 px-2.5 py-1.5 text-calcite transition-[filter] hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  ready ? "" : "border-dashed"
                }`}
                style={{ borderColor: ready ? lobe.glow : `${lobe.glow}99`, boxShadow: ready ? `0 0 14px ${lobe.glow}40` : "none" }}
              >
                <span className="mt-1 size-2 shrink-0 rounded-full" style={{ background: lobe.glow, boxShadow: `0 0 8px ${lobe.glow}` }} />
                <span className="grid min-w-0 flex-1 leading-tight">
                  <span className="text-[12px] font-semibold" style={{ color: lobe.glow }}>
                    {capability.name}
                  </span>
                  <span className="text-[10.5px] text-calcite/80">{use.doing}</span>
                  <span className={`mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-semibold ${ready ? "text-[#B2BE8B]" : "text-[#EACD9C]"}`}>
                    {ready ? <Check className="size-3" strokeWidth={3} /> : <CircleDashed className="size-3" />}
                    {ready ? content.label : `${content.label} · add in Cortex`}
                  </span>
                </span>
                <ArrowUpRight className="size-3.5 shrink-0 text-calcite/60" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
