// Acceptance against a *deployed* interface: the fixture harness proves the code, this
// proves the build that is actually serving readers — sign-in, the reader's own language and
// theme, the view a reload restores, and the keyboard/naming contract on a real origin.
//
// Run: EUTOPIA_BROWSER=... EUTOPIA_USER=... EUTOPIA_PASSWORD=... \
//      node test/browser/accept-deployment.mjs https://host:port/
//
// The credentials are read from the environment and never written down here: the account a
// deployment admits is the deployment's own. The browser is an explicit input for the same
// reason `make browser-check` names one — a host's own Chrome is not the pinned browser.

import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.argv[2];
const browser = process.env.EUTOPIA_BROWSER;
const user = process.env.EUTOPIA_USER;
const password = process.env.EUTOPIA_PASSWORD;
if (!url || !browser || !user || !password) {
  console.error("usage: EUTOPIA_BROWSER=... EUTOPIA_USER=... EUTOPIA_PASSWORD=... " +
                "node test/browser/accept-deployment.mjs <url>");
  process.exit(2);
}

const port = 10700 + Math.floor(Math.random() * 200);
const profile = await mkdtemp(join(tmpdir(), "accept-deployment-"));

const child = spawn(browser, [
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  "--headless=new", "--no-sandbox", "--disable-gpu",
  "--disable-dev-shm-usage", "--no-first-run", "--no-default-browser-check",
  "--ignore-certificate-errors",
], { stdio: ["ignore", "pipe", "pipe"] });
child.stderr.on("data", () => {});

async function waitForPort() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return; } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error("CDP port never came up");
}
await waitForPort();

const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });

let seq = 0;
const pending = new Map();
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
});
// sessionId goes at the TOP LEVEL of the message (flatten mode), never inside params.
function send(method, params, sessionId) {
  return new Promise((res) => {
    const id = ++seq;
    pending.set(id, res);
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    ws.send(JSON.stringify(msg));
  });
}

const created = await send("Target.createTarget", { url: "about:blank" });
const targetId = created.result.targetId;
const attach = await send("Target.attachToTarget", { targetId, flatten: true });
const sid = attach.result.sessionId;
const s = (m, p = {}) => send(m, p, sid);
const evaluate = async (expression) => {
  const r = await s("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw Error(r.result.exceptionDetails.exception?.description || "eval failed");
  return r.result?.result?.value;
};
const until = async (expr, label, timeout = 25000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (await evaluate(expr)) return; await new Promise(r => setTimeout(r, 250)); }
  throw new Error(`Timed out: ${label}`);
};
const click = (sel) => evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);

const results = [];
function pass(name, detail) { results.push({ ok: true, name, detail }); console.log(`PASS ${name}${detail ? " :: " + detail : ""}`); }
function fail(name, detail) { results.push({ ok: false, name, detail }); console.log(`FAIL ${name} :: ${detail}`); }

try {
  await s("Page.enable");
  await s("Page.navigate", { url });
  await until(`!!document.querySelector('[data-action="login"]') || !!document.querySelector('[data-action="new-session"]')`, "sign-in or app");
  const signedIn = await evaluate(`!!document.querySelector('[data-action="new-session"]')`);

  if (!signedIn) {
    await evaluate(`(() => {
      const u = document.querySelector('#username'); u.value = ${JSON.stringify(user)};
      const p = document.querySelector('#password'); p.value = ${JSON.stringify(password)};
      document.querySelector('[data-action="login"]').click();
    })()`);
    await until(`!!document.querySelector('[data-action="new-session"]')`, "signed in");
  }
  pass("sign-in", signedIn ? "cookie resumed" : "form submitted");

  // Open a session
  await click('[data-action="new-session"]');
  await until(`!!document.querySelector('.u-session-row-active')`, "session opened");
  await until(`!!document.querySelector('.u-composer-input')`, "composer");
  pass("session-open");

  // 1. Chinese message round-trips
  await evaluate(`document.querySelector('.u-composer-input').focus()`);
  await s("Input.insertText", { text: "中文测试 café 😀" });
  await click('form button[type="submit"]');
  await until(`[...document.querySelectorAll('[data-kind="message"]')].some(n => n.innerText.includes('中文测试'))`, "chinese message echoed");
  const echoed = await evaluate(`[...document.querySelectorAll('[data-kind="message"]')].map(n => n.innerText).join('\\n')`);
  const intact = echoed.includes("中文测试 café 😀");
  if (intact) pass("utf8-roundtrip", "message intact"); else fail("utf8-roundtrip", JSON.stringify(echoed.slice(0, 200)));

  // 2. Language switch persists across reload
  await click('[data-action="settings"]');
  await until(`!!document.querySelector('[data-action="settings-language"]')`, "settings");
  await evaluate(`(() => { const sel = document.querySelector('[data-action="settings-language"]'); sel.value = 'zh-CN'; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(`document.documentElement.lang === 'zh-CN'`, "lang attribute");
  pass("language-switch", "html lang is zh-CN");

  // 3. Theme switch: dark writes data-theme and changes background
  await until(`!!document.querySelector('[data-action="settings-theme"]')`, "theme select");
  await evaluate(`(() => { const sel = document.querySelector('[data-action="settings-theme"]'); sel.value = 'dark'; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(`document.documentElement.dataset.theme === 'dark'`, "data-theme dark");
  const bg = await evaluate(`getComputedStyle(document.body).backgroundColor`);
  if (bg === "rgb(17, 17, 17)") pass("theme-dark", `body background ${bg}`);
  else fail("theme-dark", `expected rgb(17, 17, 17), got ${bg}`);

  // 4. Theme survives a reload. Go back to the conversation first: the page itself is
  // remembered too, and a reload on the settings page is expected to land on the settings
  // page with the session reopened behind it, not on the composer.
  await click('.u-session-row-active');
  await until(`!!document.querySelector('.u-composer-input')`, "back on the conversation");
  await s("Page.reload");
  await until(`document.readyState === 'complete'`, "reloaded");
  await until(`!!document.querySelector('[data-action="new-session"]') || !!document.querySelector('[data-action="login"]')`, "app after reload");
  const themeAfter = await evaluate(`document.documentElement.dataset.theme`);
  if (themeAfter === "dark") pass("theme-persists", "data-theme=dark after reload");
  else fail("theme-persists", `expected dark, got ${themeAfter}`);

  // 5. The remembered session is reopened after the reload (not the empty state)
  await until(`!!document.querySelector('.u-session-row-active')`, "session restored after reload");
  const hasComposer = await evaluate(`!!document.querySelector('.u-composer-input')`);
  if (hasComposer) pass("session-restored", "composer present"); else fail("session-restored", "expected the remembered session to be reopened");

  // 6. The remembered language survives too
  const langAfter = await evaluate(`document.documentElement.lang`);
  if (langAfter === "zh-CN") pass("language-persists", "lang=zh-CN after reload");
  else fail("language-persists", `expected zh-CN, got ${langAfter}`);

  // 7. Skip link is the first tab stop, and every visible control has a name
  await s("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  await s("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  const firstStop = await evaluate(`document.activeElement?.dataset.action`);
  if (firstStop === "skip-to-main") pass("skip-link-first", "first tab stop = skip-to-main");
  else fail("skip-link-first", `got ${firstStop}`);

  const nameless = await evaluate(`[...document.querySelectorAll('button, input, select, textarea')]
    .filter(n => n.offsetParent !== null)
    .filter(n => !((n.getAttribute('aria-label') || n.getAttribute('title') || n.innerText || '').trim()
                   || (n.id && document.querySelector('label[for="' + n.id + '"]')) || n.closest('label')))
    .map(n => n.outerHTML.slice(0, 100))`);
  if (nameless.length === 0) pass("controls-named", "all visible controls named");
  else fail("controls-named", JSON.stringify(nameless));

  // 8. No horizontal overflow at a narrow viewport
  await s("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await new Promise(r => setTimeout(r, 400));
  const ov = await evaluate(`({ doc: document.documentElement.scrollWidth, win: innerWidth })`);
  if (ov.doc <= ov.win) pass("narrow-no-overflow", `doc=${ov.doc} win=${ov.win}`);
  else fail("narrow-no-overflow", JSON.stringify(ov));

} catch (e) {
  fail("exception", String(e && e.stack || e));
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}

const failed = results.filter(r => !r.ok);
console.log(`\n=== ${failed.length === 0 ? "ALL PASS" : failed.length + " FAILED"} (${results.length} checks) ===`);
process.exit(failed.length === 0 ? 0 : 1);
