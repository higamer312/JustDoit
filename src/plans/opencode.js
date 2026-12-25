'use strict';
// OpenCode, the free option: no paid plan and no sign-in. `opencode serve` runs
// on this computer only, behind a password made for each start.
//
// Lock-down: every permission is denied, so the model is offered no tools; and
// the tool lives in a home folder of the app's own, because with the person's
// own one it started their MCP servers and read their instruction files
// (checked on opencode 1.19.6, 2026-12-25). OpenCode 1 and 2 are spoken to in
// different ways: opencode-api.js. Each conversation is deleted once it
// is answered.
//
// Pure Node: spawn and fetch are injected for tests.
const { spawn: nodeSpawn, execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { apiFor } = require('./opencode-api');

const IS_WIN = process.platform === 'win32';
const FIRST_OUTPUT_MS = 60000;
const TIMEOUT_MS = 180000;
const START_MS = 30000;
const REQUEST_MS = 15000;
const VERSION_MS = 15000;
// OpenCode 2 answers before its list of models is ready.
const MODELS_MS = 10000;
const IDLE_MS = 10 * 60 * 1000;

// The only free models offered: the ones https://opencode.ai/docs/zen says keep
// nothing and do not train on what is sent (read 2026-12-25). Other free models
// do train on it, so a model is added here only after reading that page again.
const ALLOWED_MODELS = ['deepseek-v4.1-flash-free', 'hy4-flash-free'];
const PROVIDER = 'opencode';

function classify(error) {
  const data = (error && error.data) || {};
  const text = String(data.message || (error && error.message) || '');
  const status = Number(data.statusCode || (error && error.status)) || 0;
  if (/free usage|usage limit|limit (reached|exceeded)|quota|FreeUsageLimit/i.test(text) || status === 402) return 'cli_spend_limit';
  if (status === 429 || /rate.?limit|too many requests/i.test(text)) return 'cli_too_many';
  if (/ModelNotFound|model.*(not found|disabled|not supported|unavailable)/i.test(text + ' ' + (error && (error.name || error.type)))) return 'no_free_model';
  if (status === 401 || status === 403 || (error && error.name) === 'ProviderAuthError') return 'no_free_model';
  if (status >= 500 || /overloaded/i.test(text)) return 'cli_busy';
  if (/fetch failed|unable to connect|ECONN|ENOTFOUND|network|socket/i.test(text)) return 'cli_offline';
  return 'cli_failed';
}

// The first allowed model that is there now, costs nothing and reads pictures.
function pickModel(models, allowed = ALLOWED_MODELS) {
  return allowed.find((id) => (models || []).some((m) => m.id === id && m.free && m.sees)) || null;
}

function createOpenCodePlan({ finder, baseDir, env, log = () => {}, spawn = nodeSpawn, fetch = globalThis.fetch, provider = PROVIDER, allowed = ALLOWED_MODELS, extraConfig = {} }) {
  const home = path.join(baseDir, 'opencode-home');
  const pidFile = path.join(baseDir, 'opencode.pid');
  let server = null, starting = null, idle = null;
  const fail = (code, detail) => Object.assign(new Error(code), { code, detail: String(detail || '').slice(0, 300) });

  function ensure() {
    if (server) return Promise.resolve(server);
    if (!starting) starting = start().finally(() => { starting = null; });
    return starting;
  }

  // It ignores a polite quit, and an npm install runs it under a wrapper, so
  // the whole process group is ended by force.
  function killGroup(child) {
    if (!child || !child.pid) return;
    if (IS_WIN) { execFile('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true }, () => {}); return; }
    try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch {} }
  }

  // It also outlives an app that crashed. The one this app left behind is ended
  // before another is started; the command is checked, since a pid is reused.
  function endLeftover() {
    let pid = 0;
    try { pid = Number(fs.readFileSync(pidFile, 'utf8')); fs.unlinkSync(pidFile); } catch { return Promise.resolve(); }
    if (!(pid > 1) || IS_WIN) return Promise.resolve();
    return new Promise((resolve) => execFile('/bin/ps', ['-o', 'command=', '-p', String(pid)], (_e, out) => {
      if (/opencode\b.*\bserve\b/.test(String(out))) { try { process.kill(-pid, 'SIGKILL'); } catch {} }
      resolve();
    }));
  }

  // On its first start OpenCode installs a plugin package (about 150 MB) into its
  // settings folder, and answers nothing until that ends: over a minute, seen on
  // 1.19.6. This app uses no plugins. A folder that says the package is already
  // there is left alone (packages/core/src/npm.ts, install).
  function noPluginInstall() {
    const dir = path.join(home, 'config', 'opencode');
    fs.mkdirSync(path.join(dir, 'node_modules'), { recursive: true });
    const lock = path.join(dir, 'package-lock.json');
    if (!fs.existsSync(lock)) fs.writeFileSync(lock, JSON.stringify({ name: 'just-click', lockfileVersion: 3, packages: { '': { dependencies: { '@opencode-ai/plugin': '*' } } } }));
  }

  // Which OpenCode this is, asked before each start: an update can change everything.
  function versionOf(cliPath, cwd, e) {
    return new Promise((resolve) => {
      let out = '';
      const child = launch(cliPath, ['--version'], cwd, e);
      const timer = setTimeout(() => { killGroup(child); resolve(out); }, VERSION_MS);
      child.stdout.on('data', (d) => { out = (out + d).slice(-500); }); child.stderr.on('data', () => {});
      child.on('error', () => { clearTimeout(timer); resolve(''); });
      child.on('close', () => { clearTimeout(timer); resolve(out); });
    });
  }
  function launch(cliPath, args, cwd, e) {
    const shim = /\.(cmd|bat)$/i.test(cliPath);
    return spawn(shim ? 'cmd.exe' : cliPath, [...(shim ? ['/c', cliPath] : []), ...args], { cwd, env: e, windowsHide: true, detached: !IS_WIN, stdio: ['ignore', 'pipe', 'pipe'] });
  }

  async function start() {
    const cliPath = await finder.path();
    if (!cliPath) throw fail('cli_missing');
    await endLeftover();
    const cwd = path.join(home, 'empty');
    fs.mkdirSync(cwd, { recursive: true });
    noPluginInstall();
    const password = crypto.randomBytes(24).toString('hex');
    const own = { ...env(), HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: path.join(home, 'config'), XDG_DATA_HOME: path.join(home, 'data'), XDG_STATE_HOME: path.join(home, 'state'), XDG_CACHE_HOME: path.join(home, 'cache'),
      OPENCODE_DISABLE_PROJECT_CONFIG: '1', OPENCODE_DISABLE_CLAUDE_CODE: '1', OPENCODE_DISABLE_EXTERNAL_SKILLS: '1' };
    const { api, version, old, newer } = apiFor(await versionOf(cliPath, cwd, own));
    log('version ' + (version || 'unknown'));
    if (old) throw fail('cli_unsupported', 'OpenCode ' + version);
    // It does not understand this app: updating it only helps when it is the older of the two.
    const strange = newer ? 'cli_too_new' : 'cli_unsupported';
    const e = { ...own, ...api.env(password), OPENCODE_CONFIG_CONTENT: JSON.stringify({ ...api.config(provider, allowed), ...extraConfig }) };
    const child = launch(cliPath, api.args, cwd, e);
    const s = { child, asks: new Set(), dead: false, events: new AbortController(), model: null, api };
    try { if (child.pid) fs.writeFileSync(pidFile, String(child.pid)); } catch {}
    let out = '';
    const base = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { killGroup(child); reject(fail('cli_timeout', 'OpenCode did not start in time')); }, START_MS);
      const read = (d) => { out = (out + d).slice(-4000); const m = /http:\/\/127\.0\.0\.1:\d+/.exec(out); if (m) { clearTimeout(timer); resolve(m[0]); } };
      child.stdout.on('data', read); child.stderr.on('data', read);
      child.on('error', (err) => { clearTimeout(timer); finder.forget(); reject(fail('cli_spawn_failed', err.message)); });
      child.on('close', () => { clearTimeout(timer); s.kill && s.kill('cli_failed', 'OpenCode closed'); reject(fail(/(unknown|unrecognized) (argument|command|flag|option)/i.test(out) ? strange : 'cli_spawn_failed', 'OpenCode ' + version + ' did not start: ' + out.trim().slice(-240))); });
    });
    const headers = { authorization: 'Basic ' + Buffer.from('opencode:' + password).toString('base64'), 'content-type': 'application/json' };
    s.kill = (code, detail) => {
      if (s.dead) return;
      s.dead = true;
      if (server === s) { server = null; clearTimeout(idle); }
      s.events.abort();
      killGroup(child);
      try { fs.unlinkSync(pidFile); } catch {}
      for (const a of [...s.asks]) a.end({ error: code, detail });
    };
    s.call = async (method, route, body) => {
      let r;
      try { r = await fetch(base + route, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(REQUEST_MS) }); }
      catch (err) {
        // No reply at all: it is stuck, so the next question gets a new one.
        if (/timeout/i.test(err.name)) s.kill('cli_timeout', 'OpenCode stopped replying');
        throw fail(/timeout/i.test(err.name) ? 'cli_timeout' : 'cli_failed', 'OpenCode: ' + err.message);
      }
      const raw = await r.text();
      let json = null; try { json = raw ? JSON.parse(raw) : null; } catch {}
      if (!r.ok) throw fail(r.status === 404 && !json ? strange : 'cli_failed', 'OpenCode ' + version + ' ' + method + ' ' + route.replace(/ses_\w+/, 'id') + ' ' + r.status + ': ' + raw);
      return json;
    };
    try {
      const events = await fetch(base + api.events, { headers, signal: s.events.signal });
      if (!events.ok) throw fail(strange, 'OpenCode ' + version + ': no event stream');
      listen(s, events.body);
    } catch (err) { s.kill('cli_failed', ''); throw err.code && err.detail != null ? err : fail('cli_failed', err.message); }
    server = s;
    rest();
    log('opencode started');
    return s;
  }

  async function listen(s, body) {
    const utf8 = new TextDecoder();
    let buf = '';
    const kinds = new Map();
    try {
      for await (const chunk of body) {
        buf += utf8.decode(chunk, { stream: true });
        const blocks = buf.split(/\r?\n\r?\n/);
        buf = blocks.pop();
        for (const block of blocks) {
          const data = block.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
          let ev; try { ev = JSON.parse(data); } catch { continue; }
          const said = s.api.read(ev, kinds);
          for (const a of [...s.asks]) if (said && said.id && a.id === said.id) a.event(said);
        }
      }
    } catch { /* ended with the server */ }
    s.kill('cli_failed', 'OpenCode closed');
  }

  function rest() {
    clearTimeout(idle);
    idle = setTimeout(() => { if (server && !server.asks.size) { log('opencode idle, closed'); server.kill('cli_failed', 'idle'); } else if (server) rest(); }, IDLE_MS);
    if (idle.unref) idle.unref();
  }

  async function modelFor(s) {
    const until = Date.now() + MODELS_MS;
    while (!s.model) {
      const models = await s.api.models(s.call, provider);
      s.model = pickModel(models, allowed);
      if (s.model || models.length || Date.now() > until) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    return s.model;
  }

  function ask(prompt, o = {}) {
    const { signal, onDelta } = o;
    if (signal && signal.aborted) return Promise.resolve({ error: 'aborted' });
    return new Promise((resolve) => {
      const wasUp = Boolean(server), a = { id: '', end, event };
      let done = false, s = null, text = '', first = null;
      const total = setTimeout(() => end({ error: 'cli_timeout', detail: 'the answer did not finish in time' }), TIMEOUT_MS);
      const waitForWord = () => { clearTimeout(first); first = setTimeout(() => { if (!text) end({ error: 'cli_timeout', detail: 'no answer started in time' }); }, FIRST_OUTPUT_MS); };
      const stop = () => end({ error: 'aborted' });

      // The caller hears at once. The conversation is stopped, then deleted, answered or not.
      function end(result) {
        if (done) return;
        done = true;
        clearTimeout(total); clearTimeout(first);
        if (signal) signal.removeEventListener('abort', stop);
        if (s) { s.asks.delete(a); if (a.id) clear(s, a.id); rest(); }
        resolve({ warm: wasUp, ...result });
      }
      if (signal) signal.addEventListener('abort', stop, { once: true });
      (async () => {
        waitForWord();
        s = await ensure();
        if (done) return;
        s.asks.add(a);
        const model = await modelFor(s);
        if (done) return;
        if (!model) { end({ error: 'no_free_model' }); return; }
        const id = await s.api.create(s.call, { provider, model });
        if (done) { clear(s, id); return; }
        a.id = id;
        await s.api.send(s.call, id, { prompt: String(prompt), system: o.system, image: o.image, provider, model });
        // Stopped while it was being sent: it may have started after the first stop.
        if (done) clear(s, id);
      })().catch((e) => end({ error: e.code || 'cli_failed', detail: e.detail || e.message }));

      function event(e) {
        if (done) return;
        const words = String((e.error && ((e.error.data && e.error.data.message) || e.error.message || e.error.name)) || '').slice(0, 300);
        if (e.kind === 'text') { clearTimeout(first); text += e.delta; if (onDelta) onDelta(e.delta); }
        else if (e.kind === 'thinking') { if (!text) waitForWord(); }
        else if (e.kind === 'tool') end({ error: 'cli_ran_tools' });
        else if (e.kind === 'failed') end({ error: classify(e.error), detail: words });
        else if (e.kind === 'retry') {
          // It retries by itself. A used-up limit will not come back while the person waits.
          const code = classify(e.error);
          if (code === 'cli_spend_limit' || code === 'cli_too_many' || e.attempt >= 3) end({ error: code === 'cli_failed' ? 'cli_busy' : code, detail: words });
        } else if (e.kind === 'done') end(text ? { text, model: '' } : { error: 'cli_failed', detail: 'no answer' });
      }
    });
  }
  async function clear(s, id) {
    if (s.dead) return;
    try { await s.api.stop(s.call, id); } catch { if (!s.dead) { s.kill('cli_failed', 'did not stop'); return; } }
    try { await s.api.remove(s.call, id); } catch { /* the next start is clean either way */ }
  }

  async function status() {
    if (!(await finder.path())) return { installed: false, signedIn: false };
    try { const model = await modelFor(await ensure()); return { installed: true, signedIn: true, planName: '', model: model || '', ...(model ? {} : { error: 'no_free_model' }) }; }
    catch (e) { return { installed: true, signedIn: true, error: e.code || 'cli_failed', detail: e.detail || e.message }; }
  }
  async function warm(o = {}) {
    if (o.still && !o.still()) return false;
    try { await modelFor(await ensure()); } catch { return false; }
    if (o.still && !o.still()) { close(); return false; }
    return true;
  }
  function close() {
    clearTimeout(idle);
    if (server) server.kill('aborted', '');
    else if (starting) starting.then((s) => s.kill('aborted', ''), () => {});
  }

  return { id: 'opencode', status, ask, warm, close };
}

module.exports = { createOpenCodePlan, classify, pickModel, ALLOWED_MODELS };
