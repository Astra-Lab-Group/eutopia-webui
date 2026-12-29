// jobs.ts — the session's background jobs, as data and as a view.
//
// protocol.md §Jobs: the jobs the session owns, read as they stand. The owner is a label on
// the registry, not an entry in the record — so this is not a projection of the session's
// history, and a session that started no job answers an empty list.

import { test } from "node:test";
import assert from "node:assert/strict";
import { jobsOf, runningCount, JobsStatus } from "../src/jobs.ts";

test("jobsOf keeps a running job and a finished job with its outcome", () => {
  const state = jobsOf({
    items: [
      { id: 1, label: "index the repository", state: "running" },
      { id: 2, label: "build", state: "finished", outcome: "returned" },
    ],
  });
  assert.deepEqual(state, {
    items: [
      { id: 1, label: "index the repository", state: "running" },
      { id: 2, label: "build", state: "finished", outcome: "returned" },
    ],
  });
});

test("jobsOf drops a row that is not a job", () => {
  const state = jobsOf({
    items: [
      { id: 1, label: "good", state: "running" },
      { id: 2, state: "running" },
      { label: "no id", state: "running" },
      { id: 3, label: "bad state", state: "bogus" },
      { id: 4, label: "finished without outcome", state: "finished" },
    ],
  });
  assert.deepEqual(state, { items: [{ id: 1, label: "good", state: "running" }] });
});

test("jobsOf answers null when what arrived is not a jobs answer", () => {
  assert.equal(jobsOf(null), null);
  assert.equal(jobsOf({}), null);
  assert.equal(jobsOf({ items: "nope" }), null);
});

test("runningCount counts only the jobs still running", () => {
  const state = jobsOf({
    items: [
      { id: 1, label: "a", state: "running" },
      { id: 2, label: "b", state: "running" },
      { id: 3, label: "c", state: "finished", outcome: "cancelled" },
    ],
  });
  assert.equal(runningCount(state), 2);
  assert.equal(runningCount(null), 0);
});

test("JobsStatus draws nothing when the session owns no job", () => {
  assert.equal(JobsStatus({ jobs: { items: [] } }), null);
  assert.equal(JobsStatus({ jobs: null }), null);
  assert.equal(JobsStatus({}), null);
});

test("JobsStatus reports the count it was given", () => {
  const el = JobsStatus({
    jobs: {
      items: [
        { id: 1, label: "a", state: "running" },
        { id: 2, label: "b", state: "finished", outcome: "returned" },
      ],
    },
  }) as unknown as { props: Record<string, string>; children?: unknown };
  assert.equal(el.props["data-slot"], "conversation.status.jobs");
  assert.equal(el.props["data-count"], "2");
  assert.equal(el.props["data-running"], "1");
});
