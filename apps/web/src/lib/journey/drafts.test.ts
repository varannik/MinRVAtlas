// JITI_TSCONFIG_PATHS=true node --import jiti/register --import ./loaders/node-test.mjs --test src/lib/journey/drafts.test.ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { draftOutline, firstToFill, hasToFill, splitDraftLine, toFillParts } from "./cortex";
import { seedScenario } from "@/test/seed";
import { planOf } from "./steps";

describe("what a draft must contain", () => {
  it("lists the concept note's parts: from the answers, written by the person, waiting, or set", () => {
    const tasks = structuredClone(seedScenario("fujairah-mineral").seed);
    delete tasks["onboarding.other-schemes"];
    const plan = planOf(tasks);
    const parts = draftOutline(plan.taskById["onboarding.qualification"], tasks, plan);
    const byName = Object.fromEntries(parts.map((part) => [part.part, part]));

    assert.equal(byName["Location"].state, "given");
    assert.ok(byName["Location"].preview);
    assert.equal(byName["Methodology"].state, "given");
    assert.equal(byName["Operator entity and contacts"].state, "write");
    assert.match(byName["Operator entity and contacts"].write[0], /^legal name/);
    // A committed date from the answers, the other dates for the person to write.
    assert.equal(byName["Implementation timeline"].state, "write");
    assert.equal(byName["Earlier certification attempts, including by a legal predecessor"].state, "missing");
    assert.equal(byName["Declaration"].state, "fixed");
    assert.equal(parts.some((part) => part.part.startsWith("Project Concept Note")), false);
  });

  it("names a status line by its task, and drops one for a task not on this journey", () => {
    const tasks = structuredClone(seedScenario("fujairah-mineral").seed);
    const plan = planOf(tasks);
    const parts = draftOutline(plan.taskById["package.index"], tasks, plan);
    assert.ok(parts.length > 0);
    assert.ok(parts.every((part) => part.part && !part.part.includes("{")));
    assert.ok(parts.some((part) => part.part === plan.taskById["package.ownership"].label));
  });
});

describe("draft lines", () => {
  it("splits a line into its part and its text", () => {
    assert.deepEqual(splitDraftLine("Location: 25.1°N"), { part: "Location", text: "25.1°N" });
    assert.deepEqual(splitDraftLine("[Supplier] holds the rights: all of them"), { part: null, text: "[Supplier] holds the rights: all of them" });
    assert.deepEqual(splitDraftLine("Summary: first\nsecond"), { part: "Summary", text: "first\nsecond" });
  });

  it("finds what is still to write in: a [hint] or a blank", () => {
    assert.equal(hasToFill("Volume: [CORCs a year]"), true);
    assert.equal(hasToFill("Signed: ________"), true);
    assert.equal(hasToFill("Volume: 12,000 CORCs a year"), false);
    assert.deepEqual(firstToFill("first injection [date]; audit [date]"), { start: 16, end: 22 });
    assert.deepEqual(toFillParts("a [b] c"), [
      { text: "a ", fill: false },
      { text: "[b]", fill: true },
      { text: " c", fill: false },
    ]);
  });
});
