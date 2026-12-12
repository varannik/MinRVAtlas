// JITI_TSCONFIG_PATHS=true node --import jiti/register --import ./loaders/node-test.mjs --test src/lib/journey/reference.test.ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { KnowledgeDocument } from "@/lib/cortex/uploads";
import { documentFormat, findReference } from "./reference";
import type { TaskReference } from "./types";

const AT = "2026-12-12T09:00:00.000Z";
const REFERENCE: TaskReference = {
  pin: "protocols",
  find: ["concept note", "certification procedures"],
  name: "Puro's Certification Procedures",
  ask: "What must it contain?",
};

function doc(change: Partial<KnowledgeDocument>): KnowledgeDocument {
  return {
    key: `shared/puro/any/any/${change.name ?? "x.pdf"}`,
    name: "x.pdf",
    size: 1,
    uploadedAt: AT,
    status: "in_cortex",
    detail: "",
    scope: "shared",
    pin: null,
    passages: null,
    ...change,
  };
}

describe("the document a task follows", () => {
  it("finds a registry document by its title as Cortex labelled it, the most specific words first", () => {
    const procedures = doc({ name: "CP.pdf", label: { checked: true, title: "Puro.earth Certification Procedures", labelledAt: AT } });
    const template = doc({ name: "PCN_template.docx", label: { checked: true, title: "Project Concept Note", labelledAt: AT } });
    const other = doc({ name: "General_Rules_4_4.pdf" });
    const found = findReference([procedures, other, template], REFERENCE);
    assert.equal(found.state, "found");
    assert.deepEqual(found.state === "found" && found.documents.map((entry) => entry.name), ["PCN_template.docx", "CP.pdf"]);
  });

  it("matches the file name when Cortex has no label yet", () => {
    const found = findReference([doc({ name: "Puro_Earth_Certification_Procedures_v1.2_FINAL.pdf" })], REFERENCE);
    assert.equal(found.state, "found");
  });

  it("looks only on the reference's pin: Protocols holds the registry's documents and its own", () => {
    const elsewhere = doc({ scope: "project", pin: "evidence", name: "certification-procedures.pdf", key: "tenants/t/projects/p/evidence/certification-procedures.pdf" });
    assert.equal(findReference([elsewhere], REFERENCE).state, "missing");
    const own = doc({ scope: "tenant", pin: "protocols", name: "certification-procedures.pdf", key: "tenants/t/tenant/protocols/certification-procedures.pdf" });
    assert.equal(findReference([own], REFERENCE).state, "found");
  });

  it("says when the document is still being read, or is held out of search", () => {
    assert.equal(findReference([doc({ name: "Concept_Note.pdf", status: "admitting" })], REFERENCE).state, "reading");
    assert.equal(findReference([doc({ name: "Concept_Note.pdf", status: "held" })], REFERENCE).state, "held");
    assert.equal(findReference([doc({ name: "Concept_Note.pdf", status: "rejected" })], REFERENCE).state, "missing");
    assert.equal(findReference([], REFERENCE).state, "missing");
  });

  it("names the format from the file name", () => {
    assert.equal(documentFormat("a.PDF"), "PDF");
    assert.equal(documentFormat("a.docx"), "Word");
  });
});
