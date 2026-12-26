'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { installer } = require('../../src/plans/opencode-install');
const Tour = require('../src/tour');
const { view } = require('../home/plans');
const { PLANS } = require('../../src/plans/catalog');

function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'just click setup-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const sha = data => createHash('sha256').update(data).digest('hex');
const mac = { skip: process.platform !== 'darwin' };

test('install verifies both pins, reuses only an intact CLI and cleans staging on failure', mac, async t => {
  const dir = tmp(t), data = 'test fixture';
  fs.writeFileSync(path.join(dir, 'opencode'), data);
  const zip = execFileSync('/usr/bin/zip', ['-q', '-', 'opencode'], { cwd: dir });
  const pin = { version: 'test', bytes: zip.length, archive: sha(zip), binary: sha(data) };
  let calls = 0;
  const download = async () => { calls++; return new Response(zip); };
  const tools = installer(dir, pin, download);
  const run = x => x.install(new AbortController().signal, () => {});
  const file = await run(tools);
  assert.equal(await tools.installed(), file);
  assert.equal(await run(tools), file);
  assert.equal(calls, 1);
  fs.writeFileSync(file, 'corrupted');
  assert.equal(await tools.installed(), null);
  await assert.rejects(run(installer(dir, { ...pin, archive: 'bad' }, download)), /verification/);
  await assert.rejects(run(installer(dir, { ...pin, binary: 'bad' }, download)), /verification/);
  await assert.rejects(run(installer(dir, pin, async () => new Response('offline', { status: 503 }))), /download/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'corrupted');
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['opencode']);
  await run(tools);
  assert.equal(await tools.installed(), file);
  assert.equal(fs.readFileSync(path.join(dir, 'opencode'), 'utf8'), data);
});

test('aborting the download leaves no partial executable', async t => {
  const dir = tmp(t), ctl = new AbortController();
  const tools = installer(dir, { version: 'test', bytes: 10 }, async () => {
    ctl.abort();
    return new Response('partial');
  });
  await assert.rejects(tools.install(ctl.signal, () => {}), { name: 'AbortError' });
  assert.equal(await tools.installed(), null);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'tools', 'opencode', 'test')), []);
});

test('the Mac tour offers explicit setup with disclosure, Settings offers cancel and retry', () => {
  const caps = { mac: true, freeSetup: true };
  assert.equal(Tour.nextStep(Tour.STEP.voice, caps), Tour.STEP.ai);
  const card = Tour.card(Tour.STEP.ai, { caps });
  assert.match(card.body, /free option with no account/);
  assert.deepEqual(card.actions.map(a => a.id), ['tour-free', 'tour-pick-plan', 'tour-next']);
  assert.equal(card.actions.some(a => a.primary), false);
  assert.match(card.actions[1].label, /Claude or ChatGPT/);
  assert.match(card.body, /screenshots/);
  assert.match(card.body, /AI can be wrong/);
  const paid = Tour.card(Tour.STEP.ai, { caps: { ...caps, cli: true, plan: 'codex' } });
  assert.ok(paid.actions.some(a => a.id === 'tour-free' && !a.primary));
  const tile = state => view({ ...PLANS.opencode, managed: true, state });
  assert.equal(tile('not_installed').buttons[0].do, 'setup');
  assert.equal(tile('setting_up').buttons[0].do, 'cancel-free');
  assert.equal(tile('limit').buttons[0].do, 'setup');
  assert.deepEqual(tile('off').buttons, []);
});

// Run the real plan manager with a private fake installer and the protocol
// stand-in. No contacts with a provider or changes to the user's settings.
function harness(t, how, offered = true) {
  const dir = tmp(t), log = path.join(dir, 'requests');
  const Module = require('node:module'), load = Module._load;
  const entry = require.resolve('../../src/ai');
  const script = path.join(__dirname, 'fake-opencode.js');
  const cli = require('../../src/plans/opencode');
  let installed = false;
  const tools = {
    installed: async () => installed ? script : null,
    install: async (signal, report) => {
      report('installing');
      signal.throwIfAborted();
      installed = true;
    }
  };
  delete require.cache[entry];
  Module._load = function (id, ...rest) {
    if (id === 'electron') return { app: { getPath: () => dir, getVersion: () => 'test' } };
    if (id === './plans/opencode-install') return { supported: true, installer: () => tools };
    if (id === './plans/opencode') return { createOpenCodePlan: options => cli.createOpenCodePlan({
      ...options, env: () => ({ LOG: log, FAKE: JSON.stringify(how) }),
      spawn: (cmd, args, opts) => require('node:child_process').spawn(process.execPath, [cmd, ...args], opts)
    }) };
    return load.call(this, id, ...rest);
  };
  let ai;
  try { ai = require(entry); } finally { Module._load = load; }
  t.after(() => { ai.shutdown(); delete require.cache[entry]; });
  if (offered) fs.writeFileSync(path.join(dir, 'try-free-option'), '');
  ai.setPlan('codex');
  return { ai, log };
}
const unix = { skip: process.platform === 'win32' };
test('only a successful fixed text probe replaces the old plan', unix, async t => {
  const { ai, log } = harness(t, { reply: 'OK' });
  const r = await ai.setupOpenCode(() => {}, ai.setPlan);
  assert.equal(r.ok, true);
  assert.equal(await ai.currentPlan(), 'opencode');
  const calls = fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
  const sent = calls.find(c => /\/prompt$/.test(c.call)).body;
  assert.deepEqual(sent, { text: 'Reply with exactly the word OK and nothing else.' });
});
test('the free option is offered only where it is being tried', unix, async t => {
  const off = harness(t, { reply: 'OK' }, false).ai;
  off.setEnabled(false);
  assert.deepEqual((await off.plans()).plans.map(p => p.id), ['claude', 'codex']);
  off.setEnabled(true);
  assert.deepEqual(await off.setupOpenCode(() => {}, off.setPlan), { ok: false, message: 'The free option is not available yet.' });
  assert.equal(await off.currentPlan(), 'codex');
  const on = harness(t, {}).ai;
  on.setEnabled(false);
  assert.ok((await on.plans()).plans.some(p => p.id === 'opencode'));
});
test('free quota, no eligible model and an invalid answer preserve the previous plan', unix, async t => {
  for (const [how, code] of [[{ retry: 'Free usage exceeded' }, 'cli_spend_limit'], [{ models: [] }, 'no_free_model'], [{ reply: 'no' }, 'unexpected_reply']]) {
    const { ai } = harness(t, how);
    const r = await ai.setupOpenCode(() => {}, ai.setPlan);
    assert.equal(r.error, code);
    assert.equal(await ai.currentPlan(), 'codex');
  }
});
test('concurrent clicks, Stop and Off never start another installation or change the plan', async t => {
  const { ai, log } = harness(t, {});
  let count = 0;
  const start = () => ai.setupOpenCode(() => count++, ai.setPlan);
  const first = start(), other = start();
  ai.stopAll();
  assert.equal((await other).ok, false);
  assert.equal((await first).ok, false);
  ai.setEnabled(false);
  assert.equal((await start()).ok, false);
  assert.equal(count, 1);
  assert.equal(await ai.currentPlan(), 'codex');
  assert.equal(fs.existsSync(log), false);
});
