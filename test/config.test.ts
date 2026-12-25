// The settings surface's data, as assertions. Each clause restates a sentence of
// docs/reference/webui.md §Settings show the deployment's configuration.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  describeConfig,
  describeSections,
  credentialFields,
  fieldEditable,
  sectionFromHash,
  hashForSection,
} from "../src/config.ts";

// What config/describe answers: one entry per configured component.
const described = [
  {
    id: "llm",
    config: [
      { endpoint: "https://example.invalid/v1" },
      { api_key: "set" },
      { model: "some-model" },
    ],
  },
  {
    id: "tools",
    config: [{ shell: "/bin/sh" }],
  },
];

test("a settings section is one component the deployment configures", () => {
  const sections = describeSections(described);
  assert.deepEqual(
    sections.map((s) => s.id),
    ["llm", "tools"],
  );
  assert.equal(sections[0].fields.length, 3);
});

test("a credential is shown as present or absent, never as its value", () => {
  // The describe answer literally says "set"; the surface must show that and never the value.
  const summary = credentialFields(described);
  assert.deepEqual(summary, [{ component: "llm", field: "api_key", present: true }]);
  // no pre-fill: a credential field's value is not exposed by the describe view
  const fields = describeConfig(described).find((s) => s.id === "llm")!.fields;
  const cred = fields.find((f) => f.key === "api_key")!;
  assert.equal(cred.value, undefined);
  assert.equal(cred.present, true);
});

test("a non-credential field carries its value", () => {
  const fields = describeConfig(described).find((s) => s.id === "llm")!.fields;
  assert.equal(fields.find((f) => f.key === "endpoint")!.value, "https://example.invalid/v1");
  assert.equal(fields.find((f) => f.key === "model")!.value, "some-model");
});

test("a credential that is unset shows absent, not empty-string", () => {
  const d = [{ id: "llm", config: [{ api_key: "unset" }] }];
  assert.deepEqual(credentialFields(d), [{ component: "llm", field: "api_key", present: false }]);
});

test("a field is editable over the contract — one component, one field, one value", () => {
  // The surface builds the config/set params from the same names the describe answered.
  const params = fieldEditable("llm", "model", "another-model");
  assert.deepEqual(params, { component: "llm", field: "model", value: "another-model" });
});

test("an empty describe is no section, not an invented one", () => {
  assert.deepEqual(describeSections([]), []);
  assert.deepEqual(describeSections(null), []);
});

// webui.md §Settings: a section is addressable — the hash names it, so a link opens that
// section and a bookmarked one comes back to it. The address is a name and nothing else:
// an empty hash, a fragment that is not a bare name, or one the deployment does not have
// names no section at all, and the surface then picks its own first section.
test("the hash names the section it says", () => {
  assert.equal(sectionFromHash("#llm"), "llm");
  assert.equal(sectionFromHash("#tool-terminal"), "tool-terminal");
  // a fragment that is not a bare name is not a section name
  assert.equal(sectionFromHash("#"), "");
  assert.equal(sectionFromHash(""), "");
  assert.equal(sectionFromHash("#a b"), "");
  assert.equal(sectionFromHash("#llm?x=1"), "");
  assert.equal(sectionFromHash("#../secrets"), "");
});

test("a section's address names that section back", () => {
  for (const id of ["llm", "tool-terminal", "session-persistence", "a.b_c-1"]) {
    assert.equal(sectionFromHash(hashForSection(id)), id);
  }
});

test("hashForSection writes the name the hash carries", () => {
  assert.equal(hashForSection("llm"), "#llm");
  assert.equal(hashForSection(""), "#");
});
