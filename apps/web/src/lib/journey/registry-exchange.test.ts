// JITI_TSCONFIG_PATHS=true node --import jiti/register --import ./loaders/node-test.mjs --test src/lib/journey/registry-exchange.test.ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { JourneyRefusal, MAX_TRAIL, applyAction, parseAction, type JourneyRecord } from "./engine";
import { cortexNow, historyOf, laneDeck, laneLine, registryAt, registryNow } from "./history";
import { planOf } from "./steps";
import { journeySummary } from "./summary";

const T = (minute: number) => `2026-12-13T09:${String(minute).padStart(2, "0")}:00.000Z`;

/** A project on a registry's mineralisation methodology, at registry onboarding. */
function onboarding(registry: "puro" | "isometric"): JourneyRecord {
  return {
    current: "onboarding",
    laps: 0,
    tasks: {
      "methodology.category": { status: "done", value: "technology" },
      "methodology.registry": { status: "done", value: registry },
      "methodology.pick": { status: "done", value: registry === "puro" ? "puro-gsc" : "isometric-bioccs" },
    },
  };
}

const KYC = "onboarding.kyc";
const FILES = [{ name: "Certificate of incorporation.pdf", size: 10 }];

describe("a document's trail", () => {
  it("records the upload in Cortex's lane, then Cortex's verdict, with the person's name", () => {
    const { record } = applyAction(onboarding("puro"), { action: "answer", taskId: KYC, files: FILES }, T(0), undefined, "Ana");
    const state = record.tasks[KYC];
    assert.equal(state.status, "done");
    assert.deepEqual(
      state.trail?.map((event) => [event.lane, event.what, event.by, event.name ?? null]),
      [
        ["cortex", "uploaded", "person", "Ana"],
        ["cortex", "passed", "cortex", null],
      ],
    );
    assert.deepEqual(state.trail?.[0].files, ["Certificate of incorporation.pdf"]);
  });

  it("says replaced when files were filed before", () => {
    const first = applyAction(onboarding("puro"), { action: "answer", taskId: KYC, files: FILES }, T(0)).record;
    const { record } = applyAction(first, { action: "answer", taskId: KYC, files: [{ name: "Register.pdf", size: 3 }] }, T(5));
    assert.equal(record.tasks[KYC].trail?.at(-2)?.what, "replaced");
  });

  it("puts a document that comes back from the registry in the registry's lane", () => {
    const { record } = applyAction(
      onboarding("puro"),
      { action: "answer", taskId: "onboarding.preliminary", files: [{ name: "PA public summary.pdf", size: 4 }] },
      T(0),
    );
    assert.deepEqual(record.tasks["onboarding.preliminary"].trail?.[0].lane, "registry");
    assert.deepEqual(record.tasks["onboarding.preliminary"].trail?.[0].what, "received");
  });

  it("keeps no trail for a question", () => {
    // Isometric asks KYC as a question: the company's details, not documents.
    const { record } = applyAction(onboarding("isometric"), { action: "answer", taskId: KYC, value: "44.01 Ltd" }, T(0));
    assert.equal(record.tasks[KYC].trail, undefined);
  });

  it("keeps the newest events only", () => {
    let record = onboarding("puro");
    for (let minute = 0; minute < MAX_TRAIL; minute += 1) {
      record = applyAction(record, { action: "answer", taskId: KYC, files: [{ name: `v${minute}.pdf`, size: 1 }] }, T(minute)).record;
    }
    const trail = record.tasks[KYC].trail ?? [];
    assert.equal(trail.length, MAX_TRAIL);
    assert.equal(trail.at(-1)?.at, T(MAX_TRAIL - 1));
  });
});

describe("sending to the registry and its answer", () => {
  const filed = () => applyAction(onboarding("puro"), { action: "answer", taskId: KYC, files: FILES }, T(0)).record;

  it("sends a passed document as revision 1, once", () => {
    const { record } = applyAction(filed(), { action: "send", taskId: KYC }, T(1));
    assert.deepEqual(record.tasks[KYC].registry, { revision: 1, status: "sent", sentAt: T(1) });
    assert.equal(record.tasks[KYC].trail?.at(-1)?.what, "sent");
    assert.throws(() => applyAction(record, { action: "send", taskId: KYC }, T(2)), JourneyRefusal);
  });

  it("refuses to send what Cortex has not passed, or a document that comes back", () => {
    assert.throws(() => applyAction(onboarding("puro"), { action: "send", taskId: KYC }, T(1)), JourneyRefusal);
    assert.throws(() => applyAction(onboarding("puro"), { action: "send", taskId: "onboarding.preliminary" }, T(1)), JourneyRefusal);
    assert.throws(() => applyAction(onboarding("puro"), { action: "send", taskId: "onboarding.other-schemes" }, T(1)), JourneyRefusal);
  });

  it("opens the document again when the registry asks for changes, and sends the next revision", () => {
    const sent = applyAction(filed(), { action: "send", taskId: KYC }, T(1)).record;
    const changes = applyAction(sent, { action: "reply", taskId: KYC, outcome: "changes", note: "Add the register of shareholders." }, T(2), undefined, "Ana").record;
    const state = changes.tasks[KYC];
    assert.equal(state.status, "flagged");
    assert.equal(state.note, "Puro.earth asked for changes on revision 1: Add the register of shareholders.");
    assert.equal(state.registry?.status, "changes");
    assert.deepEqual(state.registry?.reply, { note: "Add the register of shareholders." });
    const answered = state.trail?.at(-1);
    assert.equal(answered?.by, "registry");
    assert.equal(answered?.name, "Ana");
    // Nothing is waiting now, and it cannot go again until it is done.
    assert.throws(() => applyAction(changes, { action: "reply", taskId: KYC, outcome: "accepted" }, T(3)), JourneyRefusal);
    assert.throws(() => applyAction(changes, { action: "send", taskId: KYC }, T(3)), JourneyRefusal);

    const fixed = applyAction(changes, { action: "answer", taskId: KYC, files: [...FILES, { name: "Register of shareholders.pdf", size: 2 }] }, T(4)).record;
    const again = applyAction(fixed, { action: "send", taskId: KYC }, T(5)).record;
    assert.equal(again.tasks[KYC].registry?.revision, 2);
    const accepted = applyAction(
      again,
      { action: "reply", taskId: KYC, outcome: "accepted", files: [{ name: "Puro reply.pdf", size: 1, key: "tenants/t/projects/p/reviewer/x.pdf" }] },
      T(6),
    );
    assert.equal(accepted.ok, true);
    assert.equal(accepted.record.tasks[KYC].status, "done");
    assert.equal(accepted.record.tasks[KYC].registry?.status, "accepted");
    // A reply document in Cortex is filed there too.
    assert.deepEqual(accepted.record.tasks[KYC].trail?.slice(-2).map((event) => [event.lane, event.what]), [
      ["registry", "accepted"],
      ["cortex", "filed"],
    ]);
    assert.throws(() => applyAction(accepted.record, { action: "send", taskId: KYC }, T(7)), JourneyRefusal);

    const summary = journeySummary(accepted.record).steps.find((step) => step.id === "onboarding")?.tasks.find((task) => task.id === KYC);
    assert.equal(summary?.registry?.status, "accepted");
    assert.equal(summary?.registry?.revision, 2);
    assert.deepEqual(summary?.registry?.reply_files, ["Puro reply.pdf"]);
  });

  it("reads send and reply requests, and refuses malformed ones", () => {
    assert.deepEqual(parseAction({ action: "send", taskId: KYC }), { action: "send", taskId: KYC });
    assert.deepEqual(parseAction({ action: "reply", taskId: KYC, outcome: "changes", note: "x" }), {
      action: "reply",
      taskId: KYC,
      outcome: "changes",
      note: "x",
    });
    assert.equal(parseAction({ action: "reply", taskId: KYC, outcome: "maybe" }), null);
    assert.equal(parseAction({ action: "reply", taskId: KYC, outcome: "accepted", files: [{ name: "a.pdf", size: 1, key: "../x" }] }), null);
    assert.equal(parseAction({ action: "send" }), null);
  });
});

describe("what the board says", () => {
  it("stacks a step's documents in each lane, newest first, with their latest status", () => {
    let record = onboarding("puro");
    record = applyAction(record, { action: "answer", taskId: "onboarding.preliminary", files: [{ name: "PA.pdf", size: 1 }] }, T(0)).record;
    record = applyAction(record, { action: "answer", taskId: KYC, files: FILES }, T(1)).record;
    record = applyAction(record, { action: "send", taskId: KYC }, T(2)).record;
    const step = planOf(record.tasks).stepById.onboarding;

    const cortex = laneDeck(step, record.tasks, "cortex");
    assert.deepEqual(cortex.map((card) => card.task.id), [KYC, "onboarding.preliminary"]);
    const registry = laneDeck(step, record.tasks, "registry");
    assert.deepEqual(registry.map((card) => card.task.id), [KYC, "onboarding.preliminary"]);
    assert.equal(laneLine(registry[0].last, "Puro.earth").text, "With Puro.earth");

    const all = historyOf(step, record.tasks, null, "all");
    assert.deepEqual(all.map((group) => group.task.id), [KYC, "onboarding.preliminary"]);
    assert.deepEqual(all[0].events.map((event) => event.what), ["sent", "passed", "uploaded"]);
    assert.deepEqual(historyOf(step, record.tasks, KYC, "registry")[0].events.map((event) => event.what), ["sent"]);

    const kyc = planOf(record.tasks).taskById[KYC];
    assert.equal(registryNow(kyc, record.tasks[KYC], "Puro.earth").look, "waiting");
    assert.equal(cortexNow(kyc, record.tasks[KYC], "Puro.earth").text, "Waiting for Puro.earth");
    const pa = planOf(record.tasks).taskById["onboarding.preliminary"];
    assert.equal(registryNow(pa, record.tasks["onboarding.preliminary"], "Puro.earth").look, "received");
  });

  it("keeps the registry's last status at the step while you are on a question", () => {
    let record = onboarding("puro");
    record = applyAction(record, { action: "answer", taskId: "onboarding.preliminary", files: [{ name: "PA.pdf", size: 1 }] }, T(0)).record;
    record = applyAction(record, { action: "answer", taskId: KYC, files: FILES }, T(1)).record;
    record = applyAction(record, { action: "send", taskId: KYC }, T(2)).record;
    const plan = planOf(record.tasks);
    const step = plan.stepById.onboarding;

    const onQuestion = registryAt(step, record.tasks, plan.taskById["onboarding.agreement"], "Puro.earth");
    assert.equal(onQuestion.task?.id, KYC);
    assert.equal(onQuestion.kept, true);
    assert.equal(onQuestion.now.look, "waiting");
    assert.match(onQuestion.now.detail, /^KYB \/ KYC · Revision 1/);
    assert.equal(onQuestion.others, 1);

    const onDocument = registryAt(step, record.tasks, plan.taskById["onboarding.jurisdiction"], "Puro.earth");
    assert.equal(onDocument.task?.id, "onboarding.jurisdiction");
    assert.equal(onDocument.kept, false);
    assert.equal(onDocument.now.look, "idle");
    assert.equal(onDocument.others, 2);

    const fresh = onboarding("isometric");
    const isoPlan = planOf(fresh.tasks);
    const nothing = registryAt(isoPlan.stepById.onboarding, fresh.tasks, isoPlan.taskById["onboarding.offtake"], "Isometric");
    assert.equal(nothing.kept, false);
    assert.equal(nothing.now.look, "asleep");
  });
});
