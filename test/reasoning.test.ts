// The reasoning effort selector in the composer, as assertions.
//
// protocol.md §Models: a model in the deployment's list carries its own description,
// including the reasoning efforts it offers. The selector follows that description — it is
// the model's contract, not the interface's guess — so a model that names no efforts draws
// no control, and switching models falls back to the deployment's default because the old
// effort may not exist on the new one.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReasoningEffortSelect } from "../src/reasoning.ts";

test("a model that names no efforts draws no control", () => {
  const html = renderToStaticMarkup(
    createElement(ReasoningEffortSelect, {
      model: { id: "m1", reasoning: [] },
      effort: "",
      onChoose: () => {},
    }),
  );
  assert.equal(html, "");
});

test("a model with efforts draws a selector of those levels", () => {
  const html = renderToStaticMarkup(
    createElement(ReasoningEffortSelect, {
      model: { id: "m1", reasoning: ["low", "high"] },
      effort: "",
      onChoose: () => {},
    }),
  );
  assert.match(html, /Reasoning effort/);
  assert.match(html, />low</);
  assert.match(html, />high</);
  // the deployment's default is always offered
  assert.match(html, />default effort</);
});

test("the chosen effort is the selected option", () => {
  const html = renderToStaticMarkup(
    createElement(ReasoningEffortSelect, {
      model: { id: "m1", reasoning: ["low", "high"] },
      effort: "high",
      onChoose: () => {},
    }),
  );
  assert.match(html, /<option value="high" selected="">high</);
});

test("no model selected draws nothing", () => {
  // An empty model id means the deployment's default is in force; no model entry answers
  // for it, so no efforts are known and there is nothing to choose.
  const html = renderToStaticMarkup(
    createElement(ReasoningEffortSelect, {
      model: null,
      effort: "",
      onChoose: () => {},
    }),
  );
  assert.equal(html, "");
});
