// projects.ts — the projects a deployment holds, and the grouping the session list is drawn
// from.
//
// protocol.md §Projects: a project is an entity of its own and a session belongs to one by a
// relation. A session belongs to at most one project, and to none by default — none is a real
// affiliation, so a session that belongs to none is grouped under it rather than dropped.

import { test } from "node:test";
import assert from "node:assert/strict";
import { affiliationOf, groupByProject, projectsOf } from "../src/projects.ts";

test("projectsOf reads the roster", () => {
  assert.deepEqual(
    projectsOf({
      items: [
        { id: "p1", name: "Alpha", description: "the first one" },
        { id: "p2", name: "Beta" },
      ],
    }),
    { items: [{ id: "p1", name: "Alpha", description: "the first one" }, { id: "p2", name: "Beta" }] },
  );
});

test("projectsOf drops a row that is not a project, and answers null for a non-answer", () => {
  const roster = projectsOf({ items: [{ id: "p1", name: "A" }, { name: "no id" }, { id: "", name: "x" }, { id: "p3" }] });
  assert.deepEqual(roster?.items, [{ id: "p1", name: "A" }]);
  assert.equal(projectsOf(null), null);
  assert.equal(projectsOf({ items: "nope" }), null);
});

test("an empty roster is an empty list, not a null", () => {
  assert.deepEqual(projectsOf({ items: [] }), { items: [] });
});

test("affiliationOf answers null when a row says it belongs to none", () => {
  assert.equal(affiliationOf(undefined), null);
  assert.equal(affiliationOf(null), null);
  assert.equal(affiliationOf({}), null);
  assert.deepEqual(affiliationOf({ id: "p1", name: "Alpha" }), { id: "p1", name: "Alpha" });
});

test("sessions are grouped by the project they belong to, and ones that belong to none are still drawn", () => {
  // protocol.md §Projects: none is a real affiliation, not a missing value to guess about.
  const groups = groupByProject(
    [
      { id: "s1", project: { id: "p1", name: "Alpha" } },
      { id: "s2" },
      { id: "s3", project: { id: "p2", name: "Beta" } },
    ],
    [
      { id: "p1", name: "Alpha" },
      { id: "p2", name: "Beta" },
    ],
  );
  assert.deepEqual(groups.map((g) => [g.key, g.title, g.sessions.map((s) => s.id)]), [
    ["project:p1", "Alpha", ["s1"]],
    ["project:p2", "Beta", ["s3"]],
    ["none", "No project", ["s2"]],
  ]);
});

test("the roster's order is the order groups are drawn in, and the ungrouped group comes last", () => {
  const groups = groupByProject(
    [{ id: "s1" }, { id: "s2", project: { id: "p2", name: "Beta" } }],
    [
      { id: "p1", name: "Alpha" },
      { id: "p2", name: "Beta" },
    ],
  );
  assert.deepEqual(groups.map((g) => g.key), ["project:p1", "project:p2", "none"]);
});

test("a project with no session is drawn, so a new project is visible before anything is in it", () => {
  // The roster is the deployment's list of what exists: a project created a moment ago has
  // no sessions yet, and the surface that creates sessions in it has to be able to see it.
  const groups = groupByProject([{ id: "s1" }], [{ id: "p1", name: "Alpha" }]);
  assert.deepEqual(groups.map((g) => [g.key, g.sessions.length]), [["project:p1", 0], ["none", 1]]);
});

test("a row naming a project the roster does not hold is drawn under the name the row stated", () => {
  // The row is what the session said; the roster is what the deployment holds. Dropping the
  // session would lose it, and filing it under "no project" would contradict the row.
  const groups = groupByProject(
    [{ id: "s1", project: { id: "p9", name: "Ghost" } }],
    [{ id: "p1", name: "Alpha" }],
  );
  assert.deepEqual(groups.map((g) => [g.key, g.title]), [["project:p1", "Alpha"], ["project:p9", "Ghost"]]);
});
