import { planFor } from "@/lib/journey/steps";
import type { JourneyScenario, StepId, TaskState, TrailEvent } from "@/lib/journey/types";

/**
 * Starting points for review: a listed Puro facility part-way through its first
 * monitoring period, a project created today, and one practice project per
 * registry at registry onboarding, with documents sent, answered and received, to
 * show the validation board's lanes. Fujairah's period-1 figures and gaps come from
 * docs/Fujairah_Puro_Monitoring_Period_Data_Requirements.xlsx; its package gaps from
 * reports/Puro and Isometric supplier onboarding.md. The practice projects are made
 * up: their names say so, and none of their answers is a real filing.
 */

/** Every required task of a registry's plan, done, up to and including `last`. */
function doneOn(registry: string, methodology: string, last: StepId): Record<string, TaskState> {
  const seed: Record<string, TaskState> = {};
  for (const step of planFor(registry, methodology).steps) {
    for (const task of step.tasks) if (!task.optional) seed[task.id] = { status: "done" };
    if (step.id === last) break;
  }
  return seed;
}

const FUJAIRAH: JourneyScenario = {
  id: "fujairah-mineral",
  name: "Fujairah Peridotite Mineralisation",
  place: "Adgat storage site (ACE2.5), Fujairah, UAE",
  tag: "Listed · period 1",
  current: "monitor",
  laps: 0,
  seed: {
    ...doneOn("puro", "puro-gsc", "listed"),
    "setup.name": { status: "done", value: "Fujairah Peridotite Mineralisation" },
    // ACE2.5 storage site, Adgat (see src/lib/projects.ts).
    "setup.location": { status: "done", value: "25.4860833, 56.30925" },
    "methodology.category": { status: "done", value: "technology" },
    "methodology.registry": { status: "done", value: "puro" },
    "methodology.pick": { status: "done", value: "puro-gsc" },
    "onboarding.other-schemes": { status: "done", value: "Never registered or assessed elsewhere" },
    "package.lca": {
      status: "done",
      files: [{ name: "puro_4401_LCA_2.xlsm", size: 0 }],
      note: "Uses forecasts for 1 May – 31 Oct 2026; the output report replaces them with metered values. Re-check it against GSC v6's amortisation and mass-balance rules.",
    },
    "package.index": { status: "done", files: [{ name: "Audit Document Index - GSC_Final.xlsx", size: 0 }] },
    "validation.combined": { status: "done", value: "Combined with validation" },
    "listed.crediting": { status: "done", value: "2026-07-17" },
    "listed.forecast": { status: "done", value: "24000" },

    "monitor.period": {
      status: "done",
      value: "2026-07-17|2026-08-17",
      note: "00:00 17 Jul to 23:59 17 Aug, Gulf time (UTC+4). In S3 (UTC) that is 16 Jul 20:00 to 17 Aug 19:59.",
    },
    "monitor.injected": {
      status: "flagged",
      value: "142.32",
      note: "FT_04 + FT_05 give 142.32 t. FT_14 reads 4.6% lower (135.84 t). The site must confirm which meter is the last point of measurement.",
    },
    "monitor.chain": {
      status: "flagged",
      files: [
        { name: "Totalizers_17Jul_17Aug (2).xlsx", size: 0 },
        { name: "Holcim CDR July 17th to Aug 17th (1).xlsx", size: 0 },
      ],
      note: "Captured ≈63.8 t, liquefied ≈47.9 t, loaded 70.70 t, received 136.20 t; matches S3. Capture-site totalisers reset at 13:03 UTC on 17 Jul, so the extract leaves out ≈2.9 t captured that morning. 6.12 t more was injected than received and 22.8 t more loaded than liquefied: both come from tank stock. Use one start time for every stream.",
    },
    "monitor.energy": {
      status: "flagged",
      files: [{ name: "Totalizers_17Jul_17Aug (2).xlsx", size: 0 }],
      note: "Capture site ≈111.7 MWh, storage site 4,039 kWh, water 4,153 t. Storage-site power isn't split into solar and generator: both incomer meters read 0 all period. No I-REC retirement statements for the period.",
    },
    "monitor.biogenic": { status: "open", note: "No radiocarbon results for the period yet." },
    "monitor.feedstock": {
      status: "open",
      note: "Only 2025 weighbridge reports are in the pack, some suppliers have no licence on file, and tyre-derived fuel has no Puro category.",
    },
    "monitor.calibration": { status: "open", note: "No calibration certificates in the pack." },
    "monitor.storage": { status: "open", note: "Monitoring results are offline." },
    "monitor.reversal": { status: "open", note: "No reversal register yet." },
  },
};

/** A moment in December 2026, UTC. */
const at = (day: number, time: string) => `2026-12-${String(day).padStart(2, "0")}T${time}:00.000Z`;

function event(lane: TrailEvent["lane"], what: TrailEvent["what"], by: TrailEvent["by"], when: string, extra: Partial<TrailEvent> = {}): TrailEvent {
  return { at: when, lane, what, by, ...extra };
}

/** Setup and the methodology chosen, for a practice project on a registry. */
function practiceStart(registry: string, methodology: string, name: string): Record<string, TaskState> {
  return {
    ...doneOn(registry, methodology, "methodology"),
    "setup.name": { status: "done", value: name },
    "setup.location": { status: "done", value: "24.1, 56.2" },
    "setup.commitment": { status: "done", value: "2025-09-01" },
    "methodology.category": { status: "done", value: "technology" },
    "methodology.registry": { status: "done", value: registry },
    "methodology.pick": { status: "done", value: methodology },
    "onboarding.other-schemes": { status: "done", value: "Never registered or assessed elsewhere" },
  };
}

/**
 * Puro.earth: the concept note went twice (Puro asked for yearly credit estimates on
 * the first) and passed Initial Qualification; Puro's Preliminary Assessment came
 * back; the KYB / KYC papers are with Puro now.
 */
const PURO_ONBOARDING: JourneyScenario = {
  id: "puro-onboarding",
  name: "Practice: mineralisation on Puro.earth",
  place: "Practice site, ultramafic rock",
  tag: "Puro.earth · registry onboarding",
  current: "onboarding",
  laps: 0,
  seed: {
    ...practiceStart("puro", "puro-gsc", "Practice: mineralisation on Puro.earth"),
    "onboarding.qualification": {
      status: "done",
      at: at(4, "09:40"),
      draft: [
        "Project Concept Note — Practice: mineralisation on Puro.earth",
        "Operator entity and contacts: the practice operator; contacts are in the KYB / KYC file",
        "Location: 24.1, 56.2",
        "Methodology: Geologically Stored Carbon Edition 2024 v6",
        "Non-technical summary: biogenic CO₂ captured at a kiln is dissolved in water and injected into ultramafic rock, where it turns into carbonate minerals",
        "Credit estimate: about 24,000 CORCs a year: 18,000 in the first year, 24,000 in the second and third",
        "Implementation timeline: committed 2025-09-01; first injection mid-2026; facility audit after the first monitoring period",
        "Stakeholder engagement and PAD development: local consultation before the facility audit; the Project Activity Description follows Initial Qualification",
        "Earlier certification attempts, including by a legal predecessor: Never registered or assessed elsewhere",
      ],
      registry: {
        revision: 2,
        status: "accepted",
        sentAt: at(4, "10:20"),
        answeredAt: at(8, "14:05"),
        reply: { files: [{ name: "Initial Qualification - accepted.pdf", size: 0 }], note: "Initial Qualification passed." },
      },
      trail: [
        event("cortex", "drafted", "cortex", at(1, "09:00")),
        event("cortex", "flagged", "cortex", at(1, "09:00"), { note: "Fill in the parts in brackets: entity, summary, credit estimate, timeline, stakeholder engagement." }),
        event("cortex", "refined", "person", at(1, "15:30")),
        event("cortex", "passed", "cortex", at(1, "15:30"), { note: "All five parts of CP v1.2 4.1 are covered." }),
        event("registry", "sent", "person", at(2, "10:00"), { revision: 1 }),
        event("registry", "changes", "registry", at(3, "16:10"), { revision: 1, note: "Give the credit estimate for each of the first three years." }),
        event("cortex", "refined", "person", at(4, "09:38")),
        event("cortex", "passed", "cortex", at(4, "09:40"), { note: "All five parts of CP v1.2 4.1 are covered." }),
        event("registry", "sent", "person", at(4, "10:20"), { revision: 2 }),
        event("registry", "accepted", "registry", at(8, "14:05"), { revision: 2, files: ["Initial Qualification - accepted.pdf"], note: "Initial Qualification passed." }),
      ],
    },
    "onboarding.preliminary": {
      status: "done",
      at: at(11, "10:06"),
      files: [
        { name: "Preliminary Assessment - public summary.pdf", size: 0 },
        { name: "Preliminary Assessment - extended report.pdf", size: 0 },
      ],
      note: "The extended report lists three gaps for the project documents: monitoring of the bubble-point margin, the reversal register, and the host country's legal framework.",
      trail: [
        event("registry", "received", "person", at(11, "10:05"), {
          files: ["Preliminary Assessment - public summary.pdf", "Preliminary Assessment - extended report.pdf"],
        }),
        event("cortex", "passed", "cortex", at(11, "10:06"), { note: "Filed on Evidence; the extended report lists three gaps for the project documents." }),
      ],
    },
    "onboarding.kyc": {
      status: "done",
      at: at(12, "11:10"),
      files: [
        { name: "Certificate of incorporation.pdf", size: 0 },
        { name: "Register of shareholders.pdf", size: 0 },
        { name: "Proof of signatory rights.pdf", size: 0 },
      ],
      registry: { revision: 1, status: "sent", sentAt: at(12, "11:30") },
      trail: [
        event("cortex", "uploaded", "person", at(12, "11:10"), {
          files: ["Certificate of incorporation.pdf", "Register of shareholders.pdf", "Proof of signatory rights.pdf"],
        }),
        event("cortex", "passed", "cortex", at(12, "11:10"), { note: "The three documents the task asks for are there." }),
        event("registry", "sent", "person", at(12, "11:30"), { revision: 1 }),
      ],
    },
  },
};

/**
 * Isometric: its eligibility report came back and asks for a fossil-share
 * justification; the company's details and the Supplier Agreement are in; the
 * Certify description is with Isometric now.
 */
const ISOMETRIC_ONBOARDING: JourneyScenario = {
  id: "isometric-onboarding",
  name: "Practice: mineralisation on Isometric",
  place: "Practice site, ultramafic rock",
  tag: "Isometric · registry onboarding",
  current: "onboarding",
  laps: 0,
  seed: {
    ...practiceStart("isometric", "isometric-bioccs", "Practice: mineralisation on Isometric"),
    "onboarding.eligibility": {
      status: "done",
      at: at(2, "13:02"),
      files: [{ name: "Isometric eligibility report.pdf", size: 0 }],
      note: "Eligible under BioCCS v1.5 with the In-situ Mineralization module, once the fossil share above 5% of feedstock mass is justified.",
      trail: [
        event("registry", "received", "person", at(2, "13:00"), { files: ["Isometric eligibility report.pdf"] }),
        event("cortex", "passed", "cortex", at(2, "13:02"), { note: "Filed on Evidence. The report asks for a justification of the fossil share above 5%." }),
      ],
    },
    "onboarding.offtake": { status: "done", value: "In negotiation", at: at(3, "10:00") },
    "onboarding.kyc": { status: "done", value: "Practice operator Ltd · registered address and company number on file · carbon removal", at: at(5, "09:00") },
    "onboarding.agreement": { status: "done", value: "2026-12-07", at: at(7, "12:00") },
    "onboarding.registration": { status: "done", value: "prj_practice", at: at(9, "15:00") },
    "onboarding.summary": {
      status: "done",
      at: at(12, "15:40"),
      draft: [
        "Certify project — Practice: mineralisation on Isometric",
        "Location: 24.1, 56.2",
        "Pathway: BioCCS · Protocol: Biogenic Carbon Capture and Storage BioCCS v1.5",
        "Modules: In-situ Mineralization v1.2, Biomass Feedstock Accounting v1.4, GHG Accounting v1.1, Energy Use Accounting v1.3",
        "Description (400 characters at most): Biogenic CO₂ captured at a kiln is dissolved in water and injected into ultramafic rock, where it mineralises as carbonate.",
      ],
      registry: { revision: 1, status: "sent", sentAt: at(12, "16:00") },
      trail: [
        event("cortex", "drafted", "cortex", at(12, "15:20")),
        event("cortex", "flagged", "cortex", at(12, "15:20"), { note: "Fill in the description, in 400 characters at most." }),
        event("cortex", "refined", "person", at(12, "15:39")),
        event("cortex", "passed", "cortex", at(12, "15:40"), { note: "The description is 128 characters." }),
        event("registry", "sent", "person", at(12, "16:00"), { revision: 1 }),
      ],
    },
  },
};

const NEW_PROJECT: JourneyScenario = {
  id: "new",
  name: "New project",
  place: "Location not set",
  tag: "Setup",
  current: "setup",
  laps: 0,
  seed: {},
};

export const SCENARIOS: JourneyScenario[] = [FUJAIRAH, PURO_ONBOARDING, ISOMETRIC_ONBOARDING, NEW_PROJECT];
