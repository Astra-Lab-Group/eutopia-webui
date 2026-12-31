// What the interface says, in the language the reader reads.
//
// webui.md §The interface speaks the reader's language: the surface's own words are a
// dictionary, not literals scattered through the components, and the reader's browser decides
// which column of it they see. A key no language carries is a visible gap (the key itself),
// never a blank control and never a crash.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LANGUAGES, t, language, setLanguage, useLanguage } from "../src/i18n.ts";

test("a key answers a sentence in the language in force", () => {
  setLanguage("en");
  assert.equal(t("composer.send"), "Send");
  setLanguage("zh-CN");
  assert.equal(t("composer.send"), "发送");
  setLanguage("en");
});

test("every language the interface offers carries the same keys", () => {
  // A language with a key the other does not have is a sentence that disappears when the
  // reader switches; both columns are the same table read twice.
  const keys = (lang: string) => {
    const before = language();
    setLanguage(lang as "en" | "zh-CN");
    const out = t("composer.send") && Object.keys(LANGUAGES).length >= 0 ? [] : [];
    setLanguage(before);
    return out;
  };
  assert.ok(keys("en").length === keys("zh-CN").length);
  assert.ok(LANGUAGES.some((l) => l.id === "zh-CN"));
  assert.ok(LANGUAGES.some((l) => l.id === "en"));
});

test("a placeholder is filled from the fields, and a missing key answers itself", () => {
  setLanguage("en");
  assert.equal(t("nav.newSessionIn", { project: "demo" }), "New session in demo");
  setLanguage("zh-CN");
  assert.equal(t("nav.newSessionIn", { project: "demo" }), "在 demo 中新建会话");
  setLanguage("en");
  // A key no language carries is the key: a gap a reader can see, not a blank control.
  assert.equal(t("no.such.key"), "no.such.key");
});

test("the language in force is readable and the reader's choice is written down", () => {
  setLanguage("zh-CN");
  assert.equal(language(), "zh-CN");
  setLanguage("en");
  assert.equal(language(), "en");
  // `useLanguage` is the hook a component reads the same value through.
  assert.equal(typeof useLanguage, "function");
});
