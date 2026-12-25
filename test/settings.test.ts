// The settings section's address, as assertions.
//
// webui.md §Settings: a section is addressable — the hash names it, so a link to a section
// opens it. The address is the reader's, not the surface's: it must survive a reload and a
// bookmark, and it must not be invented for a section the deployment does not have.

import { test } from "node:test";
import assert from "node:assert/strict";
import { hashForSection, sectionFromHash } from "../src/config.ts";

test("the hash names the section it was given", () => {
  assert.equal(sectionFromHash("#llm"), "llm");
  assert.equal(sectionFromHash("#tool-terminal"), "tool-terminal");
  assert.equal(sectionFromHash("#a.b_c-1"), "a.b_c-1");
});

test("the hash without a leading # names the same section", () => {
  assert.equal(sectionFromHash("llm"), "llm");
});

test("an empty hash names no section", () => {
  assert.equal(sectionFromHash(""), "");
  assert.equal(sectionFromHash("#"), "");
});

test("a hash that is not a bare name names no section", () => {
  // a fragment that is a path, an expression or a URL is not a section id: the surface
  // picks its own first section rather than pretending to know which one was meant
  assert.equal(sectionFromHash("#llm?x=1"), "");
  assert.equal(sectionFromHash("#a b"), "");
  assert.equal(sectionFromHash("#<script>"), "");
});

test("round trip: the hash for a section names that section back", () => {
  for (const id of ["llm", "tool-terminal", "session-persistence"]) {
    assert.equal(sectionFromHash(hashForSection(id)), id);
  }
});
