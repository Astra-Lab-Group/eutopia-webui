// skills.ts — the skills page's data: the catalogue the deployment offers.
//
// protocol.md §Skills: `skills-catalogue` answers the skills the deployment's providers offer,
// each as a name and a summary. A body is not in the catalogue.

import { test } from "node:test";
import assert from "node:assert/strict";
import { skillsOf } from "../src/skills.ts";

test("skillsOf reads the catalogue as name and summary", () => {
  const cat = skillsOf({
    items: [
      { name: "deploy", summary: "how a release is cut" },
      { name: "review", summary: "how a diff is read" },
    ],
  });
  assert.deepEqual(cat, {
    items: [
      { name: "deploy", summary: "how a release is cut" },
      { name: "review", summary: "how a diff is read" },
    ],
  });
});

test("skillsOf drops an entry that is not a skill", () => {
  const cat = skillsOf({
    items: [
      { name: "deploy", summary: "good" },
      { name: "no summary" },
      { summary: "no name" },
      { name: "", summary: "empty name" },
    ],
  });
  assert.deepEqual(cat, { items: [{ name: "deploy", summary: "good" }] });
});

test("skillsOf answers null when what arrived is not a skills answer", () => {
  assert.equal(skillsOf(null), null);
  assert.equal(skillsOf({}), null);
  assert.equal(skillsOf({ items: "nope" }), null);
});

test("an empty catalogue is an empty list, not a null", () => {
  assert.deepEqual(skillsOf({ items: [] }), { items: [] });
});
