// Drive Chromium over its private debugging pipe. Only the page talks to the adapter.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createServer, createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const temp = await mkdtemp(join(tmpdir(), 'web-turn-'));
const artifacts = process.env.BROWSER_ARTIFACTS;
const children = [];
const fixturePassword = randomUUID() + '测试';
// The second fixture account: it belongs to a group with no settings-field permission at all,
// so it may open the settings surface and read every field, and write none of them.
const viewerPassword = randomUUID() + '观察';
function start(bin, args, options) {
  const child = spawn(bin, args, { detached: true, stdio: 'inherit', ...options });
  children.push(child);
  child.on('error', err => console.error(bin, err.message));
  child.on('exit', (code, signal) => console.error('child-exit', bin, code, signal));
  return child;
}
async function until(probe, label) {
  const end = Date.now() + 15000;
  do {
    for (const child of children) {
      assert.equal(child.signalCode, null, `${child.spawnfile} killed by ${child.signalCode}`);
      assert.equal(child.exitCode, null, `${child.spawnfile} exited`);
    }
    const value = await probe();
    if (value) return value;
    await delay(60);
  } while (Date.now() < end);
  throw Error(`Timed out: ${label}`);
}
async function launch() {
  if (process.env.BROWSER_TRACE) console.log('test temp', temp);
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const repos = ['eutopia', 'astra-norma', ...'cordis protocol ui-server cli tools delegation agency execution storage security rsi context extensions'.split(' ').map(s => `eutopia-${s}`)];
  const paths = repos.map(repo => resolve('..', repo, 'src'));
  const home = join(temp, 'home');
  await mkdir(home);
  await mkdir(join(home, 'config.d'), { mode: 0o700 });
  await writeFile(join(home, 'config.d', 'access.scm'),
    `(access (groups (editors (llm model)) (viewers)) (users
       (account (username "tester")
       (password "${fixturePassword}") (enabled #t) (groups (editors)))
       (account (username "watcher")
       (password "${viewerPassword}") (enabled #t) (groups (viewers)))))`, { mode: 0o400 });
  const adapter = start('guile', ['-c', `(use-modules (eutopia web-adapter))
    (web-adapter-main (list "guile" "test/browser/harness.scm") #:port ${port} #:assets "dist")`], {
    env: { ...process.env, TMPDIR: temp, EUTOPIA_HOME: home, EUTOPIA_AGENTS_HOME: home,
      GUILE_AUTO_COMPILE: '0', GUILE_LOAD_PATH: [...paths, process.env.GUILE_LOAD_PATH].filter(Boolean).join(':'),
      // The build's own statement about itself (protocol.md §Handshake): the fixture supplies
      // it the way a packaged tree does, so the surface has a version to show.
      EUTOPIA_RELEASE: '0.6.0', EUTOPIA_COMMIT: 'test0001' },
  });
  console.log('adapter spawned', adapter.pid);
  await until(() => new Promise(resolve => {
    const c = createConnection(port, '127.0.0.1');
    c.once('error', () => resolve(false));
    c.once('connect', () => { c.destroy(); resolve(true); });
  }), 'adapter');
  console.log('adapter pid', adapter.pid);
  return `http://127.0.0.1:${port}/`;
}
function connect() {
  const browser = process.env.EUTOPIA_BROWSER;
  assert.ok(browser, 'EUTOPIA_BROWSER must name the test-environment browser binary or wrapper');
  const chromeProfile = join(temp, 'profile');
  const chrome = start(browser, ['--headless', '--disable-gpu',
    '--remote-debugging-pipe', `--user-data-dir=${chromeProfile}`, '--window-size=1280,900', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe'] });
  let id = 0, buffer = '';
  const pending = new Map();
  chrome.stdio[4].setEncoding('utf8').on('data', chunk => {
    const frames = (buffer + chunk).split('\0');
    buffer = frames.pop();
    for (const frame of frames) {
      const message = JSON.parse(frame);
      if (process.env.BROWSER_TRACE && (message.id || message.method)) {
        console.log('cdp-frame', message.id ?? message.method, message.error?.message ?? '');
      }
      if (process.env.BROWSER_TRACE && message.method?.startsWith('Network.')) {
        console.log(message.method, message.params?.request?.url ?? message.params?.url ?? '',
          message.params?.response?.status ?? '', message.params?.errorText ?? '',
          message.params?.request?.postData ?? '');
      }
      pending.get(message.id)?.(message);
    }
  });
  chrome.stdio[4].on('error', err => console.error('chrome pipe', err.message));
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const key = ++id;
    const timer = setTimeout(() => reject(Error(`No reply to ${method}`)), 15000);
    pending.set(key, ({ result, error }) => {
      clearTimeout(timer);
      pending.delete(key);
      if (error) reject(Error(error.message)); else resolve(result);
    });
    chrome.stdio[3].write(JSON.stringify({ id: key, method, params, sessionId }) + '\0');
  });
  return send;
}
async function tab(cdp, url) {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => cdp(method, params, sessionId);
  async function evaluate(expression) {
    const reply = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description);
    return reply.result.value;
  }
  const wait = expr => until(() => evaluate(expr), expr);
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  async function login(negative = false, who = { username: 'tester', password: fixturePassword }) {
    // The session cookie outlives a tab (protocol.md §Admission), and the scenarios share
    // one browser profile: a scenario that follows a login starts already admitted, and
    // the surface goes straight to the app rather than showing the form again. That is the
    // behaviour under test, not a reason to wait for a form that is not coming.
    await wait(`!!document.querySelector('[name="username"]') || !!document.querySelector('[data-action="new-session"]')`);
    if (await evaluate(`!!document.querySelector('[data-action="new-session"]')`)) return;
    assert.equal(await evaluate(`!!document.querySelector('[data-action="new-session"]')`), false);
    await evaluate(`document.querySelector('[name="username"]').focus()`);
    await send('Input.insertText', { text: who.username });
    for (const text of negative ? ['invalid', who.password] : [who.password]) {
      await evaluate(`document.querySelector('[name="password"]').select()`);
      await send('Input.insertText', { text });
      await click('[data-action="login"]');
      if (text !== who.password) {
        await wait(`!!document.querySelector('[role="alert"]')`);
        assert.equal(await evaluate(`!!document.querySelector('[data-action="new-session"]')`), false);
      }
    }
    await wait(`!!document.querySelector('[data-action="new-session"]')`);
  }
  if (process.env.BROWSER_TRACE) await send('Network.enable');
  const navigation = await send('Page.navigate', { url });
  assert.ok(!navigation.errorText, navigation.errorText);
  await wait(`location.href === ${JSON.stringify(url)}`);
  // `access` drives the refusal path itself (a wrong password, then the right one); the
  // viewer scenario signs in as the unprivileged account instead of the default fixture.
  const scenarioName = process.argv[2];
  await login(scenarioName === 'access',
              scenarioName === 'access-viewer'
                ? { username: 'watcher', password: viewerPassword }
                : undefined);
  await wait(`!!document.querySelector('[data-action="new-session"]')`);
  await click('[data-action="new-session"]');
  const sid = await wait(`document.querySelector('.u-session-row-active')?.dataset.session`);
  const submit = async text => {
    await evaluate(`document.querySelector('.u-composer-input').focus()`);
    await send('Input.insertText', { text });
    await click('form button[type="submit"]');
  };
  const rows = () => evaluate(`[...document.querySelectorAll('[data-kind]:not([data-kind="conversation"])')].map(n =>
    [n.dataset.kind,n.dataset.toolId,n.dataset.status,n.innerText.trim()])`);
  const screenshot = async name => {
    if (!artifacts) return;
    const { data } = await send('Page.captureScreenshot');
    await writeFile(join(artifacts, name + '.png'), Buffer.from(data, 'base64'));
  };
  const close = () => cdp('Target.closeTarget', { targetId });
  const setFile = async (path) => {
    const { root } = await send('DOM.getDocument', { depth: -1 });
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-action="attachment-input"]' });
    await send('DOM.setFileInputFiles', { nodeId, files: [path] });
  };
  const evaluateAsync = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description);
    return reply.result.value;
  };
  return { sid, submit, rows, screenshot, wait, click, evaluate, evaluateAsync, send, close, setFile, login };
}
async function verify(page, phase) {
  await page.wait(`document.querySelector('[data-kind="done"]')?.textContent==='concluded'`);
  await page.evaluate(`document.querySelectorAll('[data-kind="tool-call"] summary').forEach(n => n.click())`);
  const rows = await page.rows();
  console.log(phase, JSON.stringify(rows));
  await page.screenshot(phase);
  assert.deepEqual(rows.map(r => r[0]), ['message','tool-call','result','tool-call','result','message','done']);
  assert.match(rows[0][3], /^write and read/);
  for (const [pos, id, command, output] of [[1,'call-1','echo browser-marker > marker && echo written','written'],[3,'call-2','cat marker','browser-marker']]) {
    assert.equal(rows[pos][1], id);
    assert.ok(rows[pos][3].includes(command));
    assert.deepEqual(rows[pos+1], ['result',id,'ok',output]);
  }
  assert.equal(rows[5][3], 'got: browser-marker');
  return rows;
}
// session-ownership.md: recipients can answer a request, but only the
// current writer may cancel. Exercise these independently on fresh turns.
async function sharedTurn(cdp, url, writer, scenario) {
  const viewer = await tab(cdp, url);
  const slow = scenario === 'slow-attach';
  // Hold consumption of one real response, without changing any request or data.
  if (slow) await viewer.evaluate(`(() => {
    const json = Response.prototype.json;
    Response.prototype.json = async function () {
      const body = await json.call(this);
      if (this.url.endsWith('/api/rpc') && Array.isArray(body.items)) {
        Response.prototype.json = json;
        await new Promise(resolve => { window.releasePage = resolve; });
      }
      return body;
    };
  })()`);
  await viewer.click(`[data-session="${writer.sid}"]`);
  const selected = `document.querySelector('.u-session-row-active')?.dataset.session==='${writer.sid}'`;
  await viewer.wait(slow ? `typeof window.releasePage === 'function'` : selected);
  const approval = '[data-request-kind="approval"]';
  await writer.submit('write and read');
  if (slow) {
    await writer.wait(`!!document.querySelector('${approval}')`);
    await viewer.evaluate('window.releasePage()');
    await viewer.wait(selected);
  }
  for (const user of [writer, viewer]) {
    await user.wait(`document.querySelector('${approval}')?.innerText.includes('echo browser-marker')`);
  }
  if (scenario === 'shared-cancel') {
    await viewer.click('[data-action="cancel-turn"]');
    await viewer.wait(`!!document.querySelector('[data-kind="done"], [role="alert"]')`);
    await viewer.screenshot('observer-cancel');
    console.log('observer after cancel', JSON.stringify(await viewer.rows()));
    assert.equal(await writer.evaluate(`document.querySelectorAll('${approval}').length`), 1,
      'an observer cancelled the writer’s turn');
    assert.ok(await viewer.evaluate(`document.querySelector('[role="alert"]')?.innerText.trim()`),
      'the observer must see a refusal');
  }
  await viewer.click(`${approval} .u-approval-accept`);
  for (const user of [viewer, writer]) {
    await user.wait(`[...document.querySelectorAll('${approval}')].some(n => n.innerText.includes('cat marker'))`);
    await user.screenshot(user === viewer ? 'observer-second' : 'writer-second');
    console.log('pending second decision', JSON.stringify(await user.rows()));
    assert.equal(await user.evaluate(`document.querySelectorAll('${approval}').length`), 1,
      'a previously answered request is still actionable');
  }
  await writer.click(`${approval} .u-approval-accept`);
  assert.deepEqual(await verify(viewer, 'observer'), await verify(writer, 'writer'));
  console.log('PASS', scenario);
}

async function disconnect(cdp, url, writer) {
  const approval = '[data-request-kind="approval"]';
  await writer.submit('close while awaiting approval');
  await writer.wait(`!!document.querySelector('${approval}')`);
  await writer.close();
  const next = await tab(cdp, url);
  await next.click(`[data-session="${writer.sid}"]`);
  await next.wait(`!!document.querySelector('[data-kind="done"]')`);
  assert.equal(await next.evaluate(`document.querySelectorAll('${approval}').length`), 0);
  const { stat } = await import('node:fs/promises');
  await assert.rejects(stat(join(temp, 'workspace', 'marker')), { code: 'ENOENT' });
  await next.submit('new turn after disconnect');
  await next.wait(`!!document.querySelector('${approval}')`);
  await next.click(`${approval} .u-approval-refuse`);
  await next.wait(`document.querySelectorAll('[data-kind="done"]').length === 2`);
  console.log('PASS disconnect');
}

async function recipientDisconnect(cdp, url, writer) {
  const viewer = await tab(cdp, url);
  const approval = '[data-request-kind="approval"]';
  await viewer.click(`[data-session="${writer.sid}"]`);
  await viewer.wait(`document.querySelector('.u-session-row-active')?.dataset.session==='${writer.sid}'`);
  await writer.submit('write and read');
  for (const user of [writer, viewer]) {
    await user.wait(`document.querySelector('${approval}')?.innerText.includes('echo browser-marker')`);
  }
  await viewer.close();
  await writer.wait(`!!document.querySelector('${approval}')`);
  await writer.click(`${approval} .u-approval-accept`);
  await writer.wait(`[...document.querySelectorAll('${approval}')].some(n => n.innerText.includes('cat marker'))`);
  await writer.click(`${approval} .u-approval-accept`);
  await verify(writer, 'writer-after-recipient-disconnect');
  console.log('PASS recipient-disconnect');
}

async function answerRace(cdp, url, writer) {
  const viewer = await tab(cdp, url);
  const approval = '[data-request-kind="approval"]';
  await viewer.click(`[data-session="${writer.sid}"]`);
  await viewer.wait(`document.querySelector('.u-session-row-active')?.dataset.session==='${writer.sid}'`);
  await writer.submit('write and read');
  for (const user of [writer, viewer]) {
    await user.wait(`document.querySelector('${approval}')?.innerText.includes('echo browser-marker')`);
  }
  await Promise.all([
    viewer.click(`${approval} .u-approval-accept`),
    writer.click(`${approval} .u-approval-accept`),
  ]);
  await writer.wait(`!!document.querySelector('${approval}') && document.querySelector('${approval}').innerText.includes('cat marker')`);
  await writer.click(`${approval} .u-approval-accept`);
  const live = await verify(writer, 'writer-after-answer-race');
  assert.deepEqual(await verify(viewer, 'viewer-after-answer-race'), live);
  console.log('PASS answer-race');
}

async function networkRecovery(cdp, url, page) {
  const approval = '[data-request-kind="approval"]';
  await page.screenshot('signed-in');
  await page.send('Network.enable');
  const errors = async () => page.evaluate(`document.body.innerText.includes('Sign-in failed')`);
  await page.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  await page.wait('navigator.onLine === false');
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await page.wait('navigator.onLine === true');
  await page.send('Page.reload');
  await page.wait('location.href === ' + JSON.stringify(url));
  // protocol.md §Admission: the login left a session cookie, so a reload resumes the
  // account instead of asking for the password again. What this scenario checks is that
  // the surface comes back signed in and reattaches; `page.login()` tolerates either.
  await page.wait(`!!document.querySelector('input[name="username"]') || !!document.querySelector('[data-action="new-session"]')`);
  console.log('alert after reload', await page.evaluate(`document.body.innerText.slice(0,600)`));
  assert.equal(await errors(), false);
  await page.screenshot('login-page');
  await page.login();
  const session = `[data-session="${page.sid}"]`;
  await page.wait(`!!document.querySelector('${session}')`);
  await page.click(session);
  await page.wait(`!!document.querySelector('${session}.u-session-row-active') &&
    !!document.querySelector('.u-composer-input:enabled')`);
  await page.screenshot('reattached');
  await page.submit('write and read');
  await page.wait(`document.querySelector('${approval}')?.innerText.includes('echo browser-marker')`);
  await page.click(`${approval} .u-approval-accept`);
  await page.wait(`[...document.querySelectorAll('${approval}')].some(n => n.innerText.includes('cat marker'))`);
  await page.click(`${approval} .u-approval-accept`);
  await verify(page, 'after-network-recovery');
  console.log('PASS network-recovery');
}

// webui.md §Version and connection facts are on the main surface: what the reader is talking
// to is visible without opening settings, and it is what the harness stated about itself — not
// a number the interface invented.
async function versionFacts(cdp, url, page) {
  const shown = await page.wait(`(() => {
    const node = document.querySelector('[data-version="harness"]');
    return node ? node.innerText : false;
  })()`);
  assert.match(shown, /0\.6\.0/, `the harness version is not shown: ${JSON.stringify(shown)}`);
  assert.match(shown, /test0001/, `the commit behind the build is not shown: ${JSON.stringify(shown)}`);
  // Reading the route directly is what the surface already did: the DOM above is that answer
  // after the server kept the handshake (a fresh EventSource in the test would need its own
  // tab handle, which is a second connection rather than this one).
  // The WebUI build names itself, on the main surface, on a host that has one.
  const build = await page.evaluate(`document.querySelector('[data-version="webui"]')?.innerText`);
  assert.ok(build && build.trim().length > 0, 'the WebUI build is not named on the main surface');
  // ui-server.md §The handshake's answer is kept as what this connection reached: the same
  // answer carries the interface server's own build version, so the surface names it rather
  // than showing `ui-server unknown` for ever. The fixture puts EUTOPIA_RELEASE in the
  // adapter's environment the way a packaged tree does.
  const server = await page.evaluate(`document.querySelector('[data-version="server"]')?.innerText`);
  assert.match(server ?? '', /0\.6\.0/, `the interface server version is not shown: ${JSON.stringify(server)}`);
  // The interface invents no version: nothing claims the harness said something it did not.
  assert.equal(await page.evaluate(`!!document.querySelector('[data-version="harness"]')?.innerText.includes('unknown')`), false);
  await page.screenshot('version-facts');
  console.log('PASS version-facts');
}

// protocol.md §Context pressure: the status bar shows the reading the deployment computed, and
// invents none. The harness states a window of 200000 (test/browser/harness.scm), so a real
// deployment must answer a real reading here — a percentage that was not answered would be a
// claim nobody made.
async function contextPressure(cdp, url, page) {
  const readShown = () => page.evaluate(`(() => {
    const node = document.querySelector('[data-slot="conversation.status.pressure"]');
    if (!node) return null;
    const parts = (node.title || '').split(' of ');
    return { text: node.innerText.trim(), fraction: Number(node.dataset.fraction), title: node.title,
             surfaceTokens: Number(String(parts[0]).replace(' tokens', '')), limit: Number(parts[1]) };
  })()`);
  // An empty session still states a reading: the window is stated, and the surface it projects
  // is whatever the record already carries. What matters is that the number is the deployment's.
  await page.wait(`!!document.querySelector('[data-slot="conversation.status.pressure"]')`);
  const before = await readShown();
  assert.ok(before, 'the status bar shows no context reading');
  assert.match(before.text, /% context$/, `the reading is not a percentage: ${JSON.stringify(before.text)}`);
  assert.ok(Number.isFinite(before.fraction) && before.fraction >= 0, `the fraction is not a number: ${before.fraction}`);
  assert.match(before.title, /of 200000 tokens$/, `the reading does not state the deployment's window: ${before.title}`);
  await page.screenshot('context-pressure-before');

  // What this asserts is that the reading the deployment computed is on the surface, with the
  // window the deployment stated. The scripted model answers without a real model behind it,
  // so the surface may not grow here; what must hold is that the reading stays the deployment's
  // — present, with its own window — rather than one the interface kept or invented.
  await page.submit('todo list this');
  await page.wait(`!!document.querySelector('[data-slot="conversation.status.pressure"]')`);
  const after = await readShown();
  assert.ok(after, 'the reading disappeared after a turn');
  assert.match(after.title, /of 200000 tokens$/, `the window changed under the reader: ${after.title}`);
  assert.ok(Number.isFinite(after.fraction) && after.fraction >= 0,
    `the reading is not a number after a turn: ${after.fraction}`);
  await page.screenshot('context-pressure-after');
  console.log('PASS context-pressure', JSON.stringify({ before, after }));
}

// protocol.md §Usage: the status bar shows what the session's calls cost, as the providers
// counted. The scripted provider reports 1200 prompt / 340 completion / 900 cache-read on
// every call (test/browser/harness.scm), so a turn with three model calls must sum to
// 3600 / 1020 / 2700 — a total that is a real sum, not one call's numbers.
async function usageTotals(cdp, url, page) {
  const readUsage = () => page.evaluate(`(() => {
    const node = document.querySelector('[data-slot="conversation.status.usage"]');
    if (!node) return null;
    return { text: node.innerText.trim(), title: node.title,
             prompt: Number(node.dataset.prompt), completion: Number(node.dataset.completion),
             cacheRead: node.dataset.cacheRead === undefined ? null : Number(node.dataset.cacheRead) };
  })()`);
  await page.wait(`!!document.querySelector('[data-slot="conversation.status.usage"]')`);
  const before = await readUsage();
  assert.ok(before, 'the status bar shows no usage line');
  // A session with no calls yet answers zeroes — the honest total of nothing — and no cache
  // figure, because no provider has counted one yet (protocol.md §Usage: `cache-read` is
  // present only when a provider reported one).
  assert.equal(before.prompt, 0, `an empty session should total zero prompt, got ${before.prompt}`);
  assert.equal(before.completion, 0, `an empty session should total zero completion, got ${before.completion}`);
  assert.equal(before.cacheRead, null, `an empty session should state no cache-read, got ${before.cacheRead}`);
  assert.match(before.text, /tokens$|cached$/, `the usage line is not a figure: ${JSON.stringify(before.text)}`);
  await page.screenshot('usage-before');

  // A turn makes the model call, and its provider reports what it cost. The totals must grow
  // to the sum of every call — if the figure were one call's numbers, three calls would leave
  // it at 1200 rather than 3600.
  await page.submit('todo list this');
  await page.wait(`!!document.querySelector('[data-slot="conversation.status.usage"]')`);
  await page.wait(`(() => {
    const node = document.querySelector('[data-slot="conversation.status.usage"]');
    return node && Number(node.dataset.prompt) >= 3600;
  })()`);
  const after = await readUsage();
  assert.equal(after.prompt, 3600, `prompt total is not the sum of the calls: ${after.prompt}`);
  assert.equal(after.completion, 1020, `completion total is not the sum of the calls: ${after.completion}`);
  assert.equal(after.cacheRead, 2700, `cache-read total is not the sum of the calls: ${after.cacheRead}`);
  // The rate is the two numbers divided: 2700 of 3600 is 75%.
  assert.match(after.text, /75% cached/, `the hit rate is not 2700/3600: ${JSON.stringify(after.text)}`);
  assert.match(after.title, /2700 of 3600 prompt tokens from cache/, `the tooltip does not state the sums: ${after.title}`);
  await page.screenshot('usage-after');
  console.log('PASS usage-totals', JSON.stringify({ before, after }));
}

// protocol.md §Queue: what is waiting in the inbox, read as it stands. An empty queue draws
// nothing — nothing is waiting, and a line saying so would be a claim about a state the
// deployment did not report. The surface reads the same wire the assertion is about, so what
// is checked here is the rule the contract states: nothing waiting is not drawn.
async function queueStatus(cdp, url, page) {
  // The totals are an answer to `session-usage`, which is fetched after the session is
  // attached: wait for the bar rather than reading it before the answer lands. The queue
  // line is then read beside it.
  await page.wait(`!!document.querySelector('[data-slot="conversation.status.usage"]')`);
  const drawn = await page.evaluate(`!!document.querySelector('[data-slot="conversation.status.queue"]')`);
  assert.equal(drawn, false, 'an empty queue must not be drawn');
  // The status bar itself is there — the reading and the totals are — and the queue line is
  // the one contribution that has nothing to say.
  assert.equal(await page.evaluate(`!!document.querySelector('[data-slot="conversation.status.usage"]')`), true,
    'the usage line should be present so the queue line is distinguishable from a missing status bar');
  await page.screenshot('queue-empty');
  console.log('PASS queue-status', JSON.stringify({ drawn }));
}

async function forkAndRewind(cdp, url, page) {
  const original = page.sid;
  await page.submit('branch first');
  await page.wait(`document.querySelectorAll('[data-role="assistant"]').length === 1`);
  await page.submit('branch second');
  await page.wait(`document.querySelectorAll('[data-role="assistant"]').length === 2`);
  const messages = await page.evaluate(`[...document.querySelectorAll('[data-role="user"]')].map(n => ({
    text: n.childNodes[0]?.textContent,
    fork: n.querySelector('[data-action="fork"]')?.dataset.at,
    rewind: n.querySelector('[data-action="rewind"]')?.dataset.at,
  }))`);
  assert.deepEqual(messages.map(m => m.text), ['branch first', 'branch second']);
  assert.ok(messages[1].fork && messages[1].rewind);
  await page.click(`[data-action="fork"][data-at="${messages[1].fork}"]`);
  const branch = await page.wait(`(() => { const id = document.querySelector('.u-session-row-active')?.dataset.session; return id && id !== '${original}' ? id : false; })()`);
  assert.equal(await page.evaluate(`document.querySelectorAll('[data-role="user"]').length`), 1);
  assert.equal(await page.evaluate(`document.querySelector('[data-role="user"]')?.childNodes[0]?.textContent`), 'branch first');
  await page.click(`[data-session="${original}"]`);
  await page.wait(`document.querySelector('.u-session-row-active')?.dataset.session==='${original}'`);
  assert.equal(await page.evaluate(`document.querySelectorAll('[data-role="user"]').length`), 2);
  const second = await page.evaluate(`[...document.querySelectorAll('[data-role="user"]')][1].querySelector('[data-action="rewind"]')?.dataset.at`);
  assert.ok(second);
  await page.click(`[data-action="rewind"][data-at="${second}"]`);
  await page.evaluate(`document.querySelector('[data-action="rewind-input"]').focus(); document.querySelector('[data-action="rewind-input"]').select()`);
  await page.send('Input.insertText', { text: 'replacement text' });
  await page.click('[data-action="rewind-confirm"]');
  const rewound = await page.wait(`(() => { const id = document.querySelector('.u-session-row-active')?.dataset.session; return id && id !== '${original}' ? id : false; })()`);
  assert.equal(await page.evaluate(`document.querySelectorAll('[data-role="user"]').length`), 2);
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('[data-role="user"]')].map(n => n.childNodes[0]?.textContent)`), ['branch first', 'replacement text']);
  console.log('PASS fork-and-rewind');
}

// protocol.md §Models: a session's model is its own choice, and the composer shows the
// choice in force for the session rather than what the last session left behind. The
// fixture's deployment names one model with three reasoning efforts (harness.scm), so the
// selector must offer exactly those and the choice must survive a reload — the session
// summary carries it.
async function modelChoice(cdp, url, page) {
  const selectModel = async value => page.evaluate(`(() => {
    const sel = document.querySelector('#model-select');
    sel.value = ${JSON.stringify(value)};
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return sel.value;
  })()`);
  const options = await page.wait(`(() => {
    const sel = document.querySelector('#model-select');
    return sel ? [...sel.options].map(o => o.value) : false;
  })()`);
  assert.deepEqual(options, ['', 'scripted'], 'the model selector offers the deployment\'s models');
  // A model that names no efforts draws no control: before a model is chosen there is no
  // reasoning selector, because no model in force names any effort.
  assert.equal(await page.evaluate(`!!document.querySelector('[aria-label="Reasoning effort"]')`), false);

  await selectModel('scripted');
  const efforts = await page.wait(`(() => {
    const sel = document.querySelector('[aria-label="Reasoning effort"]');
    return sel ? [...sel.options].map(o => o.value) : false;
  })()`);
  assert.deepEqual(efforts, ['', 'minimal', 'standard', 'heavy'],
    'the reasoning selector follows the model\'s own description');

  await page.evaluate(`(() => {
    const sel = document.querySelector('[aria-label="Reasoning effort"]');
    sel.value = 'heavy';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return sel.value;
  })()`);

  // The session's summary carries the choice, so a reload comes back to it.
  await page.send('Page.reload');
  await page.wait(`!!document.querySelector('[data-action="new-session"]')`);
  // The sidebar list is fetched after the app mounts; the row is there once it answers.
  await page.wait(`!!document.querySelector('[data-session="${page.sid}"]')`);
  await page.click(`[data-session="${page.sid}"]`);
  await page.wait(`document.querySelector('.u-session-row-active')?.dataset.session === ${JSON.stringify(page.sid)}`);
  const after = await page.wait(`(() => {
    const model = document.querySelector('#model-select');
    const effort = document.querySelector('[aria-label="Reasoning effort"]');
    if (!model || !effort) return false;
    return { model: model.value, effort: effort.value };
  })()`);
  assert.deepEqual(after, { model: 'scripted', effort: 'heavy' },
    'a reload keeps the session\'s model and effort');
  console.log('PASS model-choice');
}

async function attachmentRoundTrip(cdp, url, page) {
  const path = join(temp, 'browser-attachment.txt');
  const content = 'attachment bytes from Chromium\n' + 'x'.repeat(1_048_600);
  await writeFile(path, content);
  await page.evaluate(`(() => {
    const original = window.fetch;
    window.__fetches = [];
    window.fetch = (...args) => {
      const entry = { url: String(args[0]), requestBody: args[1]?.body ?? null, done: false };
      window.__fetches.push(entry);
      return original(...args).then(async response => {
        entry.done = true;
        entry.status = response.status;
        entry.body = await response.clone().text();
        return response;
      });
    };
  })()`);
  await page.setFile(path);
  await page.wait(`!!document.querySelector('[data-action="remove-attachment"]') || !!document.querySelector('[role="alert"]')`);
  const uploadState = await page.evaluate(`JSON.stringify({
    alert: document.querySelector('[role="alert"]')?.innerText,
    progress: document.querySelector('[data-action="attachment-progress"]')?.innerText,
    chip: document.querySelector('[data-action="remove-attachment"]')?.innerText,
    fetches: window.__fetches.map(x => ({ method: JSON.parse(x.requestBody || '{}').method, index: JSON.parse(x.requestBody || '{}').params?.index, status: x.status, body: x.body })),
  })`);
  const uploadInfo = JSON.parse(uploadState);
  if (uploadInfo.alert) throw Error(`attachment upload failed: ${uploadInfo.alert}`);
  if (!uploadInfo.chip) throw Error(`attachment upload did not finish: ${uploadState}`);
  await page.submit('attachment test');
  await delay(3000);
  const messageState = await page.evaluate(`JSON.stringify({
    alert: document.querySelector('[role="alert"]')?.innerText,
    body: document.body.innerText,
    downloads: document.querySelectorAll('[data-action="download-attachment"]').length,
    fetches: window.__fetches,
  })`);
  const messageInfo = JSON.parse(messageState);
  if (!messageInfo.downloads) throw Error(`attachment reference did not reach history: ${messageState}`);
  const shown = await page.evaluate(`document.querySelector('[data-action="download-attachment"]')?.textContent`);
  assert.ok(shown?.includes('text/plain'));
  const referenceId = await page.evaluate(`document.querySelector('[data-action="download-attachment"]')?.dataset.attachmentId`);
  const sentBody = await page.evaluate(`window.__fetches.find(x => typeof x.requestBody === 'string' && x.requestBody.includes('session-prompt'))?.requestBody`);
  assert.ok(sentBody?.includes(referenceId), `session-prompt did not carry the attachment reference; observed methods: ${JSON.stringify((await page.evaluate('window.__fetches')).map(x => ({ method: JSON.parse(x.requestBody || '{}').method, status: x.status })))}`);
  const chunks = await page.evaluate(`window.__fetches.filter(x => x.requestBody?.includes('attachment-chunk')).length`);
  assert.ok(chunks >= 2, `expected multiple upload chunks, saw ${chunks}`);
  await page.evaluate(`(() => {
    window.__downloaded = [];
    const original = URL.createObjectURL;
    URL.createObjectURL = blob => { window.__downloaded.push(blob); return original(blob); };
  })()`);
  await page.click('[data-action="download-attachment"]');
  await page.wait(`window.__downloaded?.length === 1`);
  const downloaded = await page.evaluateAsync('window.__downloaded[0].text()');
  assert.equal(downloaded, content);
  await page.evaluate('window.__beforeAttachmentReload = true');
  await page.send('Page.reload');
  await page.login();
  await page.wait(`!window.__beforeAttachmentReload && !!document.querySelector('[data-session="${page.sid}"]')`);
  await page.click(`[data-session="${page.sid}"]`);
  await page.wait(`!!document.querySelector('[data-action="download-attachment"]')`);
  console.log('PASS attachment-round-trip');
}

async function attachmentCancel(cdp, url, page) {
  const path = join(temp, 'cancelled-upload.txt');
  const content = 'x'.repeat(2_200_000);
  await writeFile(path, content);
  await page.evaluate(`(() => {
    const original = window.fetch;
    window.__fetches = [];
    window.fetch = (...args) => {
      const request = JSON.parse(args[1]?.body ?? '{}');
      const entry = { method: request.method, params: request.params, done: false };
      window.__fetches.push(entry);
      if (request.method === 'attachment-chunk' && request.params?.index === 1) {
        return new Promise((resolve, reject) => {
          const signal = args[1]?.signal;
          signal?.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')), { once: true });
        });
      }
      return original(...args).then(async response => {
        entry.done = true;
        entry.status = response.status;
        entry.body = await response.clone().text();
        return response;
      });
    };
  })()`);
  await page.setFile(path);
  await page.wait(`document.querySelector('[data-action="attachment-progress"]')?.innerText.includes('1048576/')`);
  const uploadId = await page.evaluate(`window.__fetches.find(x => x.method === 'attachment-open')?.params?.uploadId`);
  await page.click('[data-action="attachment-progress"] button');
  await page.wait(`!document.querySelector('[data-action="attachment-progress"]')`);
  const aborted = await page.evaluate(`window.__fetches.some(x => x.method === 'attachment-abort' && x.done && x.status === 200)`);
  assert.ok(aborted, 'cancelling the upload did not send attachment-abort');
  assert.equal(await page.evaluate(`document.querySelectorAll('[data-action="remove-attachment"]').length`), 0);
  const { stat } = await import('node:fs/promises');
  await assert.rejects(stat(join(temp, 'attachments', 'uploads', String(uploadId))), { code: 'ENOENT' });
  console.log('PASS attachment-cancel');
}

async function independentTurns(cdp, url, page) {
  const observer = await tab(cdp, url);
  assert.notEqual(page.sid, observer.sid);
  const approval = '[data-request-kind="approval"]';
  async function decision(target, other, command, choice) {
    await target.wait(`!!document.querySelector('${approval}') || !!document.querySelector('[data-kind="done"]')`);
    const card = await target.evaluate(`document.querySelector('${approval}')?.innerText`);
    assert.ok(card?.includes(command), `Expected approval for ${command}: ${JSON.stringify(await target.rows())}`);
    assert.equal(await target.evaluate(`document.querySelectorAll('${approval}').length`), 1, 'duplicate approval');
    assert.equal(await other.evaluate(`document.querySelectorAll('${approval}').length`), 0, 'approval reached a different session');
    await target.screenshot(choice + '-' + command.split(' ')[0]);
    await target.click(`${approval} .u-approval-${choice}`);
    await target.wait(`!document.querySelector('${approval}') || !document.querySelector('${approval}').innerText.includes(${JSON.stringify(command)})`);
  }
  const cancelled = await tab(cdp, url);
  await cancelled.submit('cancel before writing');
  await cancelled.wait(`!!document.querySelector('${approval}')`);
  await page.submit('write and read');
  await page.wait(`!!document.querySelector('${approval}')`);
  await cancelled.click('[data-action="cancel-turn"]');
  await cancelled.wait(`document.querySelector('[data-kind="done"]')?.textContent==='cancelled'`);
  assert.equal(await cancelled.evaluate(`document.querySelectorAll('${approval}').length`), 0);
  console.log('cancelled', JSON.stringify(await cancelled.rows()));
  assert.equal(await page.evaluate(`document.querySelectorAll('${approval}').length`), 1);
  await observer.submit('decline the write');
  await decision(observer, cancelled, 'echo browser-marker', 'refuse');
  await observer.wait(`!!document.querySelector('[data-kind="done"]')`);
  const refused = await observer.rows();
  console.log('refused', JSON.stringify(refused));
  assert.deepEqual(refused.filter(r => r[0] === 'result').map(r => r[2]), ['refused']);
  const { stat } = await import('node:fs/promises');
  await assert.rejects(stat(join(temp, 'workspace', 'marker')), { code: 'ENOENT' });
  assert.equal(await page.evaluate(`document.querySelectorAll('${approval}').length`), 1);
  await decision(page, observer, 'echo browser-marker', 'accept');
  await decision(page, observer, 'cat marker', 'accept');
  const live = await verify(page, 'live');
  assert.deepEqual(await observer.rows(), refused, 'the other session received updates');
  await page.evaluate('window.beforeReload = true');
  await page.send('Page.reload');
  await page.login();
  await page.wait(`!window.beforeReload && !!document.querySelector('[data-session="${page.sid}"]')`);
  await page.click(`[data-session="${page.sid}"]`);
  assert.deepEqual(await verify(page, 'history'), live);
  console.log('PASS isolated cancel, refusal without a write, two approvals and identical history');
}

// input-modes.md §Whether a turn is running decides what is available: the three modes are
// offered only while a turn runs, and with no turn running the surface offers a plain send.
// What the reader picks travels on the wire — this reads the page's own request rather than
// assuming it, because a control that renders and does not send is a control that lies.
// input-modes.md §Whether a turn is running decides what is available: the three modes are
// offered only while a turn runs, and with no turn running the surface offers a plain send.
// What the reader picks travels on the wire — this reads the page's own request rather than
// assuming it, because a control that renders and does not send is a control that lies.
async function inputModes(cdp, url, page) {
  const approval = '[data-request-kind="approval"]';
  const modes = '[data-region="composer-modes"]';

  // No turn runs, so no mode is offered: the group is absent rather than drawn with a mode
  // the loop would refuse.
  assert.equal(await page.evaluate(`!!document.querySelector('${modes}')`), false,
               'with no turn running the surface offers a plain send');

  // What the page itself puts on the wire, read off its own fetches.
  await page.evaluate(`(() => {
    window.__prompts = [];
    const original = window.fetch;
    window.fetch = function (...args) {
      const init = args[1];
      if (init && typeof init.body === 'string' && init.body.includes('session-prompt')) {
        window.__prompts.push(init.body);
      }
      return original.apply(this, args);
    };
  })()`);
  await page.submit('write and read');
  // A plain send carries no mode: an absent mode is the ordinary send, not a claim.
  await page.wait(`window.__prompts.length > 0`);
  assert.equal(await page.evaluate(`window.__prompts[0].includes('"mode"')`), false,
               'a plain send carries no mode');

  // The turn runs, so the group appears with the three modes, interrupt in force.
  await page.wait(`!!document.querySelector('${approval}')`);
  await page.wait(`!!document.querySelector('${modes}')`);
  const offered = await page.evaluate(
    `[...document.querySelectorAll('${modes} [role="radio"]')].map(b => [b.dataset.mode, b.getAttribute('aria-checked')])`);
  assert.deepEqual(offered, [['interrupt', 'true'], ['steer', 'false'], ['queue', 'false']],
                   'while a turn runs the three modes are offered, interrupt in force');

  // The reader's choice replaces it.
  await page.click('[data-action="mode-steer"]');
  await page.wait(`document.querySelector('[data-action="mode-steer"]').getAttribute('aria-checked') === 'true'`);
  assert.equal(await page.evaluate(`document.querySelector('[data-action="mode-interrupt"]').getAttribute('aria-checked')`),
               'false', 'choosing one mode releases the one it replaced');

  // It travels: the page's own next request carries the choice.
  await page.submit('second thing');
  await page.wait(`window.__prompts.some(b => b.includes('"mode":"steer"'))`);

  // Ending the turn ends the offer. Cancel stops the run at once (protocol.md §Session), and
  // a steer waits in the inbox rather than becoming a turn of its own — so nothing restarts
  // the run and the group goes with it. This is the other half of "only while a turn runs".
  await page.click('[data-action="cancel-turn"]');
  await page.wait(`!document.querySelector('${modes}')`);
  await page.screenshot('input-modes');
  console.log('PASS input-modes');
}

// protocol.md §Approval: a surface shows the approval preset the deployment runs, so a reader
// knows what will be asked of them before anything is asked (approval.md §Presets: "The
// surface may show which preset is in force"). The deployment names `manual`; the line must
// say exactly that and nothing more — a preset is a name, never a prediction about a request.
async function approvalPreset(cdp, url, page) {
  const line = '[data-slot="conversation.status.approval"]';
  await page.wait(`!!document.querySelector('${line}')`);
  assert.equal(await page.evaluate(`document.querySelector('${line}').dataset.preset`), 'manual',
               'the preset the deployment named is the one the surface shows');
  assert.equal(await page.evaluate(`document.querySelector('${line}').innerText.trim()`),
               'approval manual', 'the line names the preset and nothing else');
  await page.screenshot('approval-preset');
  console.log('PASS approval-preset');
}


// webui.md §The session list is grouped by the project a session belongs to, and §A project is
// made before a session can belong to one: the rail carries the one control that makes one,
// a session opened in a project belongs to it from the start, and a row is moved from the row
// it is listed in. An empty project draws no heading — an empty group is not information.
async function projects(cdp, url, page) {
  await page.wait(`!!document.querySelector('[data-slot="sidebar.projects"]')`);
  // The raw text: the heading is uppercased by CSS, and innerText reports that uppercasing.
  const groups = () => page.evaluate(
    `[...document.querySelectorAll('.u-group-title')].map(n => n.textContent.trim())`);
  // A row's own menu, scoped to the active row: several rows carry one, and moving the wrong
  // session is a pass that tests nothing.
  const menuOf = '[data-slot="sidebar.session"]:has(.u-session-row-active) [data-action="session-menu"]';

  // With no project in the roster yet, the ungrouped group is the only one drawn.
  assert.deepEqual(await groups(), ['No project'],
    `the ungrouped group is the only one drawn: ${JSON.stringify(await groups())}`);

  // Make a project. A controlled input cannot be set by writing `.value`: React keeps its own
  // copy, so the keystrokes have to travel the way a reader's do.
  await page.evaluate(`document.querySelector('[data-field="new-project-name"]').focus()`);
  await page.send('Input.insertText', { text: 'browser-project' });
  await page.wait(`!!document.querySelector('[data-action="create-project"]:not([disabled])')`);
  await page.click('[data-action="create-project"]');
  // An empty project draws its heading at once, so it is visible before anything is
  // filed under it (webui.md §The session list is grouped by the project the reader holds).
  await page.wait(`!!document.querySelector('[data-action="create-project"][disabled]')`);
  await page.wait(`[...document.querySelectorAll('.u-group-title')]
    .map(n => n.textContent.trim()).join('|') === 'browser-project|No project'`);
  assert.deepEqual(await groups(), ['browser-project', 'No project'],
    `an empty project draws its heading: ${JSON.stringify(await groups())}`);
  assert.equal(await page.evaluate(
    `!!document.querySelector('[data-action="new-session-in-project"][data-project]')`), true,
    'an empty project heading carries the control that opens a session in it');

  // Move the session the tab opened into the project, from the row it is listed in.
  await page.click(menuOf);
  await page.wait(`!!document.querySelector('[data-menu="session-affiliation"]')`);
  // The menu names the projects the deployment holds and nothing else: a relation to a
  // project that does not exist is refused (protocol.md §Projects).
  const offered = await page.evaluate(
    `[...document.querySelectorAll('[data-menu="session-affiliation"] [data-action="move-to-project"]')]
      .map(n => n.innerText.trim())`);
  assert.deepEqual(offered, ['Move to browser-project'],
    `the menu offers exactly the projects the deployment holds: ${JSON.stringify(offered)}`);
  await page.click('[data-menu="session-affiliation"] [data-action="move-to-project"]');
  // Moving is the caller's act: the list is re-read after a move rather than the row being
  // edited in place (webui.md §A session is moved from the row it is listed in).
  await page.wait(`(() => {
    const hit = [...document.querySelectorAll('[data-group]')]
      .find(g => (g.dataset.group ?? '').startsWith('project:'));
    return !!hit && !!hit.querySelector('.u-session-row-active');
  })()`);
  assert.ok((await groups()).some(g => /browser-project/i.test(g)),
    `the moved session is drawn under its project: ${JSON.stringify(await groups())}`);

  // Now that something is filed under it, the heading carries the control that opens a
  // session inside it (webui.md §A project is made before a session can belong to one).
  assert.equal(await page.evaluate(`!!document.querySelector(
    '[data-action="new-session-in-project"][data-project]')`), true,
    'the project heading carries the control that opens a session in it');

  // The row's own menu now says where it belongs, in the reader's language.
  await page.click(menuOf);
  await page.wait(`document.querySelector('[data-menu="session-affiliation"]')?.textContent
    .includes('Belongs to browser-project')`);
  await page.click(menuOf);
  await page.wait(`!document.querySelector('[data-menu="session-affiliation"]')`);

  // Opening a session in a project belongs to it from the start (protocol.md §Projects:
  // `session-new` may carry a project).
  const before = await page.evaluate(
    `document.querySelectorAll('[data-slot="sidebar.session"]').length`);
  await page.click('[data-action="new-session-in-project"]');
  await page.wait(`document.querySelectorAll('[data-slot="sidebar.session"]').length > ${before}`);
  await page.wait(`!!document.querySelector('.u-composer-input')`);
  const filed = await page.evaluate(`(() => {
    const rows = [...document.querySelectorAll('[data-slot="sidebar.session"]')];
    const active = rows.find(r => r.querySelector('.u-session-row-active'));
    return active ? (active.closest('[data-group]')?.dataset.group ?? '') : '';
  })()`);
  assert.ok(filed.startsWith('project:'),
    `a session opened in a project is listed in that project (group: ${filed})`);

  // Moving it back out: none is a real affiliation, so the row is drawn in its own group
  // rather than dropped (protocol.md §Projects).
  await page.click(menuOf);
  await page.wait(`!!document.querySelector('[data-menu="session-affiliation"]')`);
  await page.click('[data-menu="session-affiliation"] [data-action="move-to-no-project"]');
  await page.wait(`(() => {
    const rows = [...document.querySelectorAll('[data-slot="sidebar.session"]')];
    const active = rows.find(r => r.querySelector('.u-session-row-active'));
    return !!active && active.closest('[data-group]')?.dataset.group === 'none';
  })()`);
  assert.deepEqual(await groups(), ['browser-project', 'No project'],
    `the row moved out is drawn in its own group: ${JSON.stringify(await groups())}`);

  // Archiving a session (protocol.md §Session: Close releases the session; the record stays
  // on disk): the row leaves the default list and is reachable under "Show archived".
  const liveBefore = await page.evaluate(
    `document.querySelectorAll('[data-slot="sidebar.session"]').length`);
  await page.click(menuOf);
  await page.wait(`!!document.querySelector('[data-menu="session-affiliation"] [data-action="archive-session"]')`);
  await page.click('[data-menu="session-affiliation"] [data-action="archive-session"]');
  await page.wait(`document.querySelectorAll('[data-slot="sidebar.session"]').length === ${liveBefore - 1}`);
  await page.click('[data-action="toggle-archived"]');
  await page.wait(`!!document.querySelector('[data-group="archived"] [data-archived="true"]')`);
  assert.equal(await page.evaluate(
    `document.querySelectorAll('[data-group="archived"] [data-archived="true"]').length`), 1,
    'the archived session is reachable under Show archived');

  await page.screenshot('projects');
  console.log('PASS projects');
}

// webui.md §A state dot says something the stream carried, and §The interface infers no state
// beyond the stream: while a turn runs the surface says so where a reader looks for it — the
// dock above the composer — and the row's dot says `working`. Neither is invented: the stream
// began the turn and the session list reports `running` (protocol.md §Session list; §Updates).
// A row is one line: the session's own menu sits beside it, not under it.
async function turnState(cdp, url, page) {
  await page.wait(`!!document.querySelector('.u-session-row-active')`);
  await page.wait(`!!document.querySelector('.u-composer-input')`);

  // A row is one line: the session button and its menu share a line.
  const rowLine = await page.evaluate(`(() => {
    const li = document.querySelector('[data-slot="sidebar.session"]');
    const menu = li?.querySelector('[data-action="session-menu"]');
    const row = li?.querySelector('.u-session-row');
    if (!menu || !row) return null;
    const a = row.getBoundingClientRect(), b = menu.getBoundingClientRect();
    return { sameLine: Math.abs(a.y - b.y) < 8, rowRight: Math.round(a.right),
             menuLeft: Math.round(b.left), menuWidth: Math.round(b.width) };
  })()`);
  assert.ok(rowLine, 'the row carries its own menu');
  assert.equal(rowLine.sameLine, true,
               `the session's menu is beside it, not under it: ${JSON.stringify(rowLine)}`);
  assert.ok(rowLine.menuWidth > 0 && rowLine.menuWidth < 64,
            `the menu keeps its own square rather than filling the row: ${JSON.stringify(rowLine)}`);

  // With no turn running there is nothing to cancel: the control is absent rather than a
  // dead end (input-modes.md §Whether a turn is running decides what is available).
  assert.equal(await page.evaluate(`!!document.querySelector('[data-action="cancel-turn"]')`),
               false, 'with no turn running there is nothing to cancel');

  await page.evaluate(`document.querySelector('.u-composer-input').focus()`);
  await page.send('Input.insertText', { text: 'write and read' });
  await page.click('form button[type="submit"]');

  // The surface says the harness is working, where a reader looks for it: above the composer,
  // as a status (so assistive technology announces it), with the row's dot saying `working`.
  await page.wait(`!!document.querySelector('[data-action="turn-status"][role="status"]')`);
  const during = await page.evaluate(`(() => ({
    status: document.querySelector('[data-action="turn-status"]')?.innerText,
    dot: document.querySelector('.u-session-row-active .u-dot')?.dataset.dot,
    busy: document.querySelector('.u-workspace')?.getAttribute('aria-busy'),
    cancel: !!document.querySelector('[data-action="cancel-turn"]'),
    modes: !!document.querySelector('[data-region="composer-modes"]'),
  }))()`);
  assert.ok(during.status && during.status.trim().length > 0,
            `the surface says the harness is working: ${JSON.stringify(during)}`);
  // The dot never says less than the harness reported: a pending request is the interface's
  // own reading of an unanswered one and outranks `working` (protocol.md §Session list: it
  // is not a protocol state; webui.md §A state dot).
  assert.ok(['working', 'needs-input'].includes(during.dot),
            `the row's dot says the harness's state: ${JSON.stringify(during)}`);
  assert.equal(during.cancel, true, `a turn in flight offers cancel: ${JSON.stringify(during)}`);
  await page.screenshot('turn-running');

  // The fixture blocks the turn on approvals, so the turn is still running while they wait:
  // answer them, and only then does the turn end. A status that stays behind after the turn
  // is over is a stale claim.
  for (let i = 0; i < 6; i += 1) {
    if (!(await page.evaluate(`!!document.querySelector('[data-action="turn-status"]')`))) break;
    const pending = await page.evaluate(
      `document.querySelectorAll('[data-request-kind="approval"]').length`);
    if (pending === 0) {
      await new Promise(r => setTimeout(r, 500));
      continue;
    }
    await page.click('[data-request-kind="approval"] .u-approval-accept');
    await new Promise(r => setTimeout(r, 800));
  }
  await page.wait(`!document.querySelector('[data-action="turn-status"]')`);
  await page.wait(`!!document.querySelector('[data-kind="done"], [data-kind="result"]')`);
  const after = await page.evaluate(`(() => ({
    dot: document.querySelector('.u-session-row-active .u-dot')?.dataset.dot,
    cancel: !!document.querySelector('[data-action="cancel-turn"]'),
    modes: !!document.querySelector('[data-region="composer-modes"]'),
  }))()`);
  assert.equal(after.cancel, false, `no turn, no cancel: ${JSON.stringify(after)}`);
  assert.equal(after.modes, false, `no turn, no modes: ${JSON.stringify(after)}`);
  await page.screenshot('turn-done');
  console.log('PASS turn-state');
}

// ui-ux-tester: the surface under the conditions a happy path never visits — a narrow
// viewport, 200% zoom, an empty or oversized entry, and an entry of only whitespace.
async function responsiveAndValidation(cdp, url, page) {
  // A narrow viewport is the phone-shaped case: the rail is closed so it does not cover the
  // conversation, and the composer still fits.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true,
  });
  await page.wait(`document.querySelector('.u-shell')?.dataset.viewport === 'compact'`);
  assert.equal(await page.evaluate(`(() => {
    const rail = document.querySelector('.u-sidebar');
    return rail ? getComputedStyle(rail).position : '';
  })()`), 'fixed', 'the narrow rail is an overlay, not a column');
  assert.equal(await page.evaluate(`document.querySelector('.u-sidebar').dataset.open`), 'false',
               'the narrow rail opens closed so it does not cover the conversation');
  const overflow = await page.evaluate(`({ doc: document.documentElement.scrollWidth, win: innerWidth })`);
  assert.ok(overflow.doc <= overflow.win, `no horizontal scroll at 390px: ${JSON.stringify(overflow)}`);
  assert.ok(await page.evaluate(`!!document.querySelector('.u-composer-input')`),
            'the composer is present on a narrow viewport');
  await page.screenshot('narrow');

  // 200% zoom is the same layout question asked by a reader who zoomed in: nothing is
  // clipped and the page does not scroll sideways.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 640, height: 450, deviceScaleFactor: 2, mobile: false,
  });
  await page.wait(`document.querySelector('.u-shell')?.dataset.viewport === 'compact'`);
  const zoomOverflow = await page.evaluate(`({ doc: document.documentElement.scrollWidth, win: innerWidth })`);
  assert.ok(zoomOverflow.doc <= zoomOverflow.win, `no horizontal scroll at 200% zoom: ${JSON.stringify(zoomOverflow)}`);
  await page.send('Emulation.clearDeviceMetricsOverride');
  await page.wait(`document.querySelector('.u-shell')?.dataset.viewport === 'regular'`);

  // An empty entry sends nothing: the submit control is disabled and no message appears.
  await page.evaluate(`document.querySelector('.u-composer-input').focus()`);
  await page.send('Input.insertText', { text: '   ' });
  assert.equal(await page.evaluate(`document.querySelector('form button[type="submit"]').disabled`),
               true, 'whitespace-only input cannot be sent');
  await page.evaluate(`(() => { const n = document.querySelector('.u-composer-input'); n.value = ''; n.dispatchEvent(new Event('input', { bubbles: true })); })()`);

  // An oversized entry is kept whole: the surface does not silently truncate what the reader
  // typed, and the composer stays usable.
  const long = 'x'.repeat(2000);
  await page.evaluate(`document.querySelector('.u-composer-input').focus()`);
  await page.send('Input.insertText', { text: long });
  assert.equal(await page.evaluate(`document.querySelector('.u-composer-input').value.length`), 2000,
               'a 2000-character entry is not truncated');
  await page.evaluate(`(() => { const n = document.querySelector('.u-composer-input'); n.value = ''; n.dispatchEvent(new Event('input', { bubbles: true })); })()`);

  // A session opened from a management page leaves the page: the conversation comes forward.
  await page.click('[data-action="open-page"][data-page="mcp"]');
  await page.wait(`!!document.querySelector('div[data-page="mcp"]')`);
  await page.click('.u-session-row');
  await page.wait(`!!document.querySelector('.u-composer-input')`);
  assert.equal(await page.evaluate(`!!document.querySelector('div[data-page="mcp"]')`), false,
               'choosing a session leaves the management page');

  console.log('PASS responsive-and-validation');
}

// webui.md §The left rail: a collapsed rail keeps a narrow icon column rather than
// disappearing. The rail is still the rail — the same buttons with their words hidden — so
// navigation stays reachable by glyph instead of becoming a hole in the surface.
async function railCollapse(cdp, url, page) {
  const rail = '.u-sidebar';
  const width = () => page.evaluate(`(() => { const n = document.querySelector('${rail}'); return n ? n.offsetWidth : -1; })()`);

  assert.ok(await width() > 200, 'the rail starts open');
  await page.click('[data-action="toggle-left"]');
  await page.wait(`(() => { const n = document.querySelector('${rail}'); return n && n.offsetWidth > 0 && n.offsetWidth < 120; })()`);

  // The entries survive the collapse as glyphs: the words are hidden, the buttons are not.
  const entries = await page.evaluate(
    `[...document.querySelectorAll('${rail} [data-action="open-page"]')].map(n => n.dataset.page)`);
  assert.deepEqual([...entries].sort(), ['components', 'mcp', 'schedules', 'skills'],
                   'the collapsed rail still offers every management entry it offered open');
  assert.equal(await page.evaluate(`!!document.querySelector('${rail} [data-action="settings"]')`),
               true, 'the collapsed rail still offers settings');
  assert.equal(await page.evaluate(`(() => {
    const label = document.querySelector('${rail} .u-nav-label');
    return !label || getComputedStyle(label).display === 'none';
  })()`), true, 'the words are hidden rather than the entries');

  await page.screenshot('collapsed-rail');

  // Opening it back puts the words and the session list back.
  await page.click('[data-action="toggle-left"]');
  await page.wait(`(() => { const n = document.querySelector('${rail}'); return n && n.offsetWidth > 200; })()`);
  assert.equal(await page.evaluate(`(() => {
    const label = document.querySelector('${rail} .u-nav-label');
    return !!label && getComputedStyle(label).display !== 'none';
  })()`), true, 'the words come back when the rail opens');
  console.log('PASS rail-collapse');
}


// webui.md §The interface speaks the reader's language, and §A tab is a control: a reader
// who went to settings or to a management page reaches the conversation again by clicking
// the tab they left it in. A message is prose in the reader's own script: Chinese text
// arrives in the transcript as Chinese, not as a run of `?`.
async function languageAndNavigation(cdp, url, page) {
  // The tab's own session is open and active (tab() opened it at login); the composer is
  // ready once it is enabled.
  await page.wait(`!!document.querySelector('.u-session-row-active')`);
  await page.wait(`(() => { const n = document.querySelector('.u-composer-input'); return n && !n.disabled; })()`);

  // A message in the reader's own script round-trips through the harness unchanged.
  await page.evaluate(`document.querySelector('.u-composer-input').focus()`);
  await page.send('Input.insertText', { text: '中文测试 café 😀' });
  await page.click('form button[type="submit"]');
  await new Promise(r => setTimeout(r, 1200));
  await page.wait(`[...document.querySelectorAll('[data-kind="message"]')]
    .some(n => n.innerText.includes('中文测试'))`);
  assert.ok(await page.evaluate(`[...document.querySelectorAll('[data-kind="message"]')]
    .some(n => n.innerText.includes('中文测试'))`), 'the message carries its own script back');
  assert.ok(!(await page.evaluate(`[...document.querySelectorAll('[data-kind="message"]')]
    .some(n => n.innerText.includes('???'))`)), 'and is not a run of question marks');

  // Settings is a page a reader leaves by the tab they came from.
  await page.click('[data-action="settings"]');
  await page.wait(`!!document.querySelector('[data-page="settings"]')`);
  await page.click('[data-action="open-conversation"]');
  await page.wait(`!!document.querySelector('[data-page="settings"]') === false`);
  assert.ok(await page.evaluate(`!!document.querySelector('[data-kind="message"]')`),
            'the conversation is back after leaving settings by the tab');

  // Closing the last tab leaves an empty surface with a way to open one, not a blank page.
  await page.click('[data-action="close-tab"]');
  await page.wait(`!!document.querySelector('[data-page="empty"]')`);
  assert.ok(await page.evaluate(`!!document.querySelector('[data-page="empty"] [data-action="new-session-empty"]')`),
            'the empty surface offers a way to open a session');
  await page.click('[data-action="new-session-empty"]');
  await page.wait(`!!document.querySelector('.u-session-row-active')`);

  // The language is the reader's: a choice in settings changes every sentence on screen and
  // is written down, so a reload keeps it.
  await page.click('[data-action="settings"]');
  await page.wait(`!!document.querySelector('[data-action="settings-language"]')`);
  await page.evaluate(`(() => {
    const select = document.querySelector('[data-action="settings-language"]');
    select.value = 'zh-CN';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await page.wait(`document.querySelector('[data-action="settings-language"]').value === 'zh-CN'`);
  assert.equal(await page.evaluate(`document.documentElement.lang`), 'zh-CN',
               'the document says which language it is in');
  assert.equal(await page.evaluate(`document.querySelector('[data-page="settings"] h2').innerText`),
               '设置', 'the settings page speaks the language the reader picked');
  await page.screenshot('language-zh');
  // Back to English, so the rest of the run reads what it expects.
  await page.evaluate(`(() => {
    const select = document.querySelector('[data-action="settings-language"]');
    select.value = 'en';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);

  // A keyboard reader reaches the page past the frame: the skip link is the first stop,
  // and it is a real control, not a hidden anchor nobody can find (WCAG 2.4.1).
  // A fresh page has no focus; Tab from there is the first stop in the document.
  await page.send('Page.reload');
  await page.wait(`document.readyState === 'complete'`);
  await page.wait(`!!document.querySelector('[data-page="empty"]') || !!document.querySelector('.u-session-row-active')`);
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  assert.equal(await page.evaluate(`document.activeElement?.dataset.action`), 'skip-to-main',
               'the first tab stop is the skip link');
  const skipHeight = await page.evaluate(`document.activeElement.getBoundingClientRect().height`);
  assert.ok(skipHeight > 0, 'the skip link is on screen while it is focused');
  // The reload lands on the empty surface (a session is not restored from storage): open
  // one again, so the rest of the scenario has a conversation to look at.
  if (await page.evaluate(`!!document.querySelector('[data-page="empty"]')`)) {
    await page.click('[data-action="new-session-empty"]');
    await page.wait(`!!document.querySelector('.u-session-row-active')`);
    await page.wait(`!!document.querySelector('.u-composer-input')`);
  }

  // Every visible control has a name a reader can hear: an icon button carries its label,
  // and the composer is a field with one, not a blank box.
  const nameless = await page.evaluate(`[...document.querySelectorAll('button, input, select, textarea')]
    .filter(n => n.offsetParent !== null)
    .filter(n => !((n.getAttribute('aria-label') || n.getAttribute('title') || n.innerText || '').trim()
                   || (n.id && document.querySelector('label[for="' + n.id + '"]'))
                   || n.closest('label')))
    .map(n => n.outerHTML.slice(0, 120))`);
  assert.deepEqual(nameless, [], 'no visible control is without a name');

  // A tab stop is a target: 24px tall is the floor (WCAG 2.2 §2.5.8), and the session tab
  // was shorter than its own label.
  const tiny = await page.evaluate(`[...document.querySelectorAll('button, [role="tab"], [role="button"]')]
    .filter(n => n.offsetParent !== null)
    .map(n => ({ html: n.outerHTML.slice(0, 80), r: n.getBoundingClientRect() }))
    .filter(({ r }) => r.width < 24 || r.height < 24)
    .map(({ html, r }) => html + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))`);
  assert.deepEqual(tiny, [], 'no control is smaller than a target');

  // The right rail names a panel once: the tab is the title, and the panel does not
  // repeat the word under it.
  await page.click('[data-action="toggle-right"]');
  await page.wait(`!!document.querySelector('[data-slot="sidebar.right.tab"][data-key="subagents"]')`);
  const headings = await page.evaluate(`[...document.querySelectorAll('[data-key="subagents"] h1, [data-key="subagents"] h2, [data-key="subagents"] h3')].length`);
  assert.equal(headings, 0, 'the rail panel does not repeat the tab as a heading');
  await page.click('[data-action="toggle-right"]');

  // Settings fields are named by their labels: a label that is not tied to its control is
  // a word next to a box, not a name for it.
  await page.click('[data-action="settings"]');
  await page.wait(`!!document.querySelector('[data-page="settings"]')`);
  await new Promise(r => setTimeout(r, 600));
  const unlabelled = await page.evaluate(`[...document.querySelectorAll('[data-page="settings"] input, [data-page="settings"] select, [data-page="settings"] textarea')]
    .filter(n => !((n.getAttribute('aria-label') || n.getAttribute('title') || '').trim()
                   || (n.id && document.querySelector('label[for="' + n.id + '"]'))
                   || n.closest('label')))
    .map(n => n.outerHTML.slice(0, 100))`);
  assert.deepEqual(unlabelled, [], 'every settings field is named by its label');

  // A management page that is still reading its answer says so, rather than claiming the
  // deployment has nothing: the empty sentence is an answer, not a placeholder.
  await page.click('[data-action="open-page"][data-page="mcp"]');
  await page.wait(`!!document.querySelector('div[data-page="mcp"]')`);
  await new Promise(r => setTimeout(r, 800));
  assert.ok(await page.evaluate(`document.querySelector('div[data-page="mcp"]').innerText.includes('MCP')`),
            'the MCP page draws its heading');

  // The theme is the reader's choice: a fixed dark theme writes data-theme and changes the
  // page's background; following the system leaves the attribute off so the media query
  // decides. It is the interface's own state (webui.md §Interface settings), not the
  // deployment's, and it survives a reload.
  await page.click('[data-action="settings"]');
  await page.wait(`!!document.querySelector('[data-action="settings-theme"]')`);
  await page.evaluate(`(() => {
    const select = document.querySelector('[data-action="settings-theme"]');
    select.value = 'dark';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await page.wait(`document.documentElement.dataset.theme === 'dark'`);
  const darkBg = await page.evaluate(`getComputedStyle(document.body).backgroundColor`);
  assert.equal(darkBg, 'rgb(17, 17, 17)', 'a fixed dark theme paints the dark background');
  await page.evaluate(`(() => {
    const select = document.querySelector('[data-action="settings-theme"]');
    select.value = 'system';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await page.wait(`document.documentElement.dataset.theme === undefined`);
  await page.evaluate(`(() => {
    const select = document.querySelector('[data-action="settings-theme"]');
    select.value = 'dark';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await page.wait(`document.documentElement.dataset.theme === 'dark'`);

  // The open session, the page and the view survive a reload: the cookie resumes the
  // account, and the surface reopens the session it remembers. A session the harness no
  // longer lists is not reopened — the empty state is the honest answer.
  await page.click('[data-action="open-conversation"]');
  await page.wait(`!!document.querySelector('.u-session-row-active')`);
  await page.send('Page.reload');
  await page.wait(`document.readyState === 'complete'`);
  await page.wait(`!!document.querySelector('.u-session-row-active')`);
  assert.ok(await page.evaluate(`!!document.querySelector('.u-composer-input')`),
            'the remembered session is open after a reload');
  assert.equal(await page.evaluate(`document.documentElement.dataset.theme`), 'dark',
               'the theme choice survives a reload');

  console.log('PASS language-and-navigation');
}

try {
  if (artifacts) await mkdir(artifacts, { recursive: true });
  const url = await launch();
  const cdp = connect();
  const page = await tab(cdp, url);
  try {
    const scenario = process.argv[2];
    if (!scenario) await independentTurns(cdp, url, page);
    else if (scenario === 'reload-session') {
      // protocol.md §Admission: a login answers a token, and a later connection resumes
      // with it. The tab's own reload is that new connection: the surface must come back
      // without asking for the password again.
      await page.wait(`!!document.querySelector('[data-action="new-session"]')`);
      // Network.getAllCookies is a page-session command, not a browser-level one, and it
      // needs the Network domain enabled on the session first.
      await page.send('Network.enable');
      const cookie = await page.send('Network.getAllCookies');
      const session = cookie.cookies.find(c => c.name === 'eutopia_session');
      assert.ok(session, 'the login left a session cookie');
      assert.ok(session.httpOnly, 'the session cookie is HttpOnly');
      assert.ok(session.secure, 'the session cookie is Secure');
      await page.evaluate('window.beforeReload = true');
      await page.send('Page.reload');
      await page.wait(`!window.beforeReload && !!document.querySelector('[data-action="new-session"]')`);
      assert.equal(await page.evaluate(`!!document.querySelector('[name="username"]')`), false,
                   'the reload did not fall back to the sign-in form');
      console.log('PASS reload-session');
    }
    else if (scenario === 'access') {
      const file = join(temp, 'deployment.scm');
      const before = await readFile(file, 'utf8');
      await page.click('[data-action="settings"]');
      // One save per section (webui.md §Settings): a field is a draft until the section's
      // Save writes it, so a refusal keeps the draft and leaves the file untouched. The
      // next section load seeds the drafts from the describe answer again.
      const row = `[data-component="llm"] [data-field="endpoint"]`;
      await page.wait(`!!document.querySelector('${row} input')`);
      const original = await page.evaluate(`document.querySelector('${row} input').value`);
      async function type(field, text) {
        const input = `[data-component="llm"] [data-field="${field}"] input`;
        await page.evaluate(`document.querySelector('${input}').focus(); document.querySelector('${input}').select()`);
        await page.send('Input.insertText', { text });
      }
      async function save() {
        await page.click('[data-component="llm"] [data-action="settings-save"]');
      }
      await type('endpoint', 'memory://denied');
      await save();
      await page.wait(`document.querySelector('[data-component="llm"] [role="alert"]')?.textContent.includes('permission-denied')`);
      assert.equal(await readFile(file, 'utf8'), before, 'the refused write left the document untouched');
      // The draft survived the refusal: it is still the text the editor typed.
      assert.equal(await page.evaluate(`document.querySelector('${row} input').value`), 'memory://denied');
      await page.screenshot('denied');
      // Put the refused value back, then write the model through the same section save.
      await type('endpoint', original);
      await type('model', 'changed-by-editor');
      await save();
      await until(async () => (await readFile(file, 'utf8')).includes('changed-by-editor'), 'model saved');
      console.log('PASS access');
    }
    else if (scenario === 'access-viewer') {
      // A group with no field permissions: the settings surface opens, every field is
      // readable, and every write is refused with the document left untouched.
      const file = join(temp, 'deployment.scm');
      const before = await readFile(file, 'utf8');
      await page.click('[data-action="settings"]');
      const row = field => `[data-component="llm"] [data-field="${field}"]`;
      await page.wait(`!!document.querySelector('${row('model')} input')`);
      // The viewer reads the same describe an editor reads: the field rows are all there.
      const visible = await page.evaluate(`[...document.querySelectorAll('[data-component="llm"] [data-field]')].map(n => n.dataset.field)`);
      assert.ok(visible.includes('model') && visible.includes('endpoint'), 'the viewer sees the fields');
      for (const field of ['model', 'endpoint']) {
        await page.evaluate(`document.querySelector('${row(field)} input').select()`);
        await page.send('Input.insertText', { text: `denied-${field}` });
        await page.click('[data-component="llm"] [data-action="settings-save"]');
        await page.wait(`document.querySelector('[data-component="llm"] [role="alert"]')?.textContent.includes('permission-denied')`);
      }
      assert.equal(await readFile(file, 'utf8'), before, 'no write reached the document');
      await page.screenshot('viewer-denied');
      console.log('PASS access-viewer');
    }
    else if (scenario === 'disconnect') await disconnect(cdp, url, page);
    else if (scenario === 'recipient-disconnect') await recipientDisconnect(cdp, url, page);
    else if (scenario === 'answer-race') await answerRace(cdp, url, page);
    else if (scenario === 'network-recovery') await networkRecovery(cdp, url, page);
    else if (scenario === 'version-facts') await versionFacts(cdp, url, page);
    else if (scenario === 'context-pressure') await contextPressure(cdp, url, page);
    else if (scenario === 'usage-totals') await usageTotals(cdp, url, page);
    else if (scenario === 'queue-status') await queueStatus(cdp, url, page);
    else if (scenario === 'fork-and-rewind') await forkAndRewind(cdp, url, page);
    else if (scenario === 'attachment-round-trip') await attachmentRoundTrip(cdp, url, page);
    else if (scenario === 'attachment-cancel') await attachmentCancel(cdp, url, page);
    else if (scenario === 'model-choice') await modelChoice(cdp, url, page);
    else if (scenario === 'input-modes') await inputModes(cdp, url, page);
    else if (scenario === 'approval-preset') await approvalPreset(cdp, url, page);
    else if (scenario === 'projects') await projects(cdp, url, page);
    else if (scenario === 'turn-state') await turnState(cdp, url, page);
    else if (scenario === 'rail-collapse') await railCollapse(cdp, url, page);
    else if (scenario === 'language-and-navigation') await languageAndNavigation(cdp, url, page);
    else if (scenario === 'responsive-and-validation') await responsiveAndValidation(cdp, url, page);
    else {
      assert.ok(['shared-cancel', 'shared-answer', 'slow-attach'].includes(scenario));
      await sharedTurn(cdp, url, page, scenario);
    }
  } finally {
    await cdp('Browser.close');
  }
} finally {
  for (const child of children.reverse()) {
    if (!child.pid) continue;
    try { process.kill(-child.pid, 'SIGTERM'); } catch (err) { if (err.code !== 'ESRCH') throw err; }
  }
  await delay(250);
  if (!process.env.BROWSER_KEEP_TEMP) {
    await rm(temp, { recursive: true, force: true, maxRetries: 3 });
  } else {
    console.log('kept test temp', temp);
  }
}
