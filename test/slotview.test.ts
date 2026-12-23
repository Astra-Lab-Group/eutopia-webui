// The slot renderer, as assertions: a contribution that was registered is drawn by the
// surface; a slot nobody contributes to draws nothing; and every place the surface declares
// has a render site (a declared slot with no renderer is a place nobody can see).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { declareSlot, declareContribution, slots, contributionsOf } from "../src/slots.ts";
import { SlotView, KeyedSlotView } from "../src/slotview.ts";

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (p.endsWith(".ts") || p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

const srcText = sources(new URL("../src", import.meta.url).pathname)
  .map((p) => readFileSync(p, "utf8"))
  .join("\n");

test("a contribution registered into a slot is drawn by the surface", () => {
  declareSlot("test.drawn", "list", "root", "view");
  declareContribution({
    slot: "test.drawn",
    kind: "view",
    render: (data: unknown) => createElement("span", null, `drawn:${String((data as { v: string }).v)}`),
  });
  const html = renderToStaticMarkup(createElement(SlotView, { slot: "test.drawn", data: { v: "x" } }));
  assert.ok(html.includes("drawn:x"), `the contribution's render was not drawn: ${html}`);
  assert.ok(html.includes('data-slot="test.drawn"'));
  // the contribution receives the slot's data and nothing else: the render got {v:"x"}
  assert.equal(contributionsOf("test.drawn").length, 1);
});

test("a slot with no contribution draws nothing", () => {
  declareSlot("test.empty", "list", "root", "view");
  const html = renderToStaticMarkup(createElement(SlotView, { slot: "test.empty", data: {} }));
  assert.equal(html, "");
});

test("a contribution with no render is data only and is not drawn by itself", () => {
  declareSlot("test.dataonly", "list", "root", "action");
  declareContribution({ slot: "test.dataonly", kind: "action", title: "a label" });
  const html = renderToStaticMarkup(createElement(SlotView, { slot: "test.dataonly", data: {} }));
  assert.equal(html, "");
});

test("a keyed slot draws only the contribution whose key is asked for", () => {
  declareSlot("test.keyed", "keyed", "root", "page");
  declareContribution({
    slot: "test.keyed",
    key: "conversation",
    kind: "page",
    render: () => createElement("b", null, "conversation page"),
  });
  declareContribution({
    slot: "test.keyed",
    key: "workbench",
    kind: "page",
    render: () => createElement("b", null, "workbench page"),
  });
  const html = renderToStaticMarkup(
    createElement(KeyedSlotView, { slot: "test.keyed", slotKey: "workbench", data: {} }),
  );
  assert.ok(html.includes("workbench page"));
  assert.ok(!html.includes("conversation page"));
});

// Every place the surface declares is rendered somewhere: a declared slot with no render
// site is a place that exists and can be contributed to, and that nobody can see. The check
// is exact — a render site is a `slot="<name>"` prop — so one page cannot stand in for
// another by coincidence of a shared expression.
test("every slot the surface declares has a render site in the source", () => {
  // `declareSurface` is called at module load in App.tsx; the declarations are in slots.ts.
  const declared = [...srcText.matchAll(/declareSlot\("([^"]+)"/g)].map((m) => m[1]);
  assert.ok(declared.length > 0);
  for (const name of declared) {
    assert.ok(srcText.includes(`slot="${name}"`), `declared slot ${name} has no render site`);
  }
});
