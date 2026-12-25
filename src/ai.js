// The one door for answers. Every answer comes from the person's own Claude
// Code sign-in, through a locked-down process (src/claude-pool.js). There are
// no API keys here. Stop, Pause and the off switch act here too, so nothing
// can keep answering after the person said stop.
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app } = require('electron');
const { createClaudePool, pickWindowsCli } = require('./claude-pool');

const MODEL = 'claude-sonnet-5';
const CLI_TIMEOUT_MS = 180000;
const IS_WIN = process.platform === 'win32';

// Where a Claude Code install lands on macOS and Linux. A GUI app on macOS
// starts with a bare PATH (/usr/bin:/bin:/usr/sbin:/sbin), so a plain
// `which claude` misses every normal install; these are checked directly and
// prepended to the PATH the CLI itself runs with (an npm install needs node).
const UNIX_BIN_DIRS = [
  path.join(os.homedir(), '.local', 'bin'),
  '/opt/homebrew/bin',
  '/usr/local/bin',
  path.join(os.homedir(), '.claude', 'local'),
  path.join(os.homedir(), '.npm-global', 'bin'),
  path.join(os.homedir(), '.volta', 'bin'),
];

// The CLI must use the person's plan, never a stray key or a paid cloud
// account found in the computer's environment.
const NOT_THE_PLAN = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY'];
function cliEnv() {
  const env = { ...process.env };
  for (const name of NOT_THE_PLAN) delete env[name];
  if (!IS_WIN) env.PATH = [...UNIX_BIN_DIRS, env.PATH || '/usr/bin:/bin:/usr/sbin:/sbin'].join(':');
  return env;
}

function isExecutable(file) {
  try { fs.accessSync(file, fs.constants.X_OK); return fs.statSync(file).isFile(); } catch { return false; }
}

// Only a found CLI is remembered: someone who installs Claude Code while the
// app is open should not have to restart it.
let cliPathCache = null;
async function detectCli() {
  if (process.env.NUS_DISABLE_CLI === '1') return null;
  if (!cliPathCache) cliPathCache = await (IS_WIN ? detectCliWindows() : detectCliUnix());
  return cliPathCache;
}

function detectCliWindows() {
  return new Promise((resolve) => {
    execFile('where.exe', ['claude'], { windowsHide: true }, (error, stdout) => {
      resolve(error ? null : pickWindowsCli(stdout));
    });
  });
}

async function detectCliUnix() {
  for (const dir of UNIX_BIN_DIRS) {
    const full = path.join(dir, 'claude');
    if (isExecutable(full)) return full;
  }
  // `which` sees only the bare GUI PATH plus the dirs above; the login shell
  // is the last resort for an install somewhere unusual. It may print a motd
  // first, so the path is the last non-empty line, and it must exist.
  const probe = (file, args, pick) => new Promise((resolve) => {
    execFile(file, args, { timeout: 3000, env: cliEnv() }, (error, stdout) => {
      const lines = String(stdout || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      const candidate = error || !lines.length ? null : pick(lines);
      resolve(candidate && isExecutable(candidate) ? candidate : null);
    });
  });
  return (await probe('/usr/bin/which', ['claude'], (lines) => lines[0]))
    || (await probe(process.env.SHELL || '/bin/zsh', ['-lc', 'command -v claude'], (lines) => lines[lines.length - 1]));
}

async function status() {
  return { cli: Boolean(await detectCli()), enabled };
}

function logAiError(code, detail) {
  const line = `${new Date().toISOString()} ${code}${detail ? ': ' + String(detail).slice(0, 500) : ''}\n`;
  console.error('[ai]', line.trim());
  try { fs.appendFileSync(path.join(app.getPath('userData'), 'ai-errors.log'), line); } catch {}
}

// -------- stop, pause and off --------
// running: one AbortController per answer in flight. Aborting it kills that
// answer's process at once (claude-pool.js run, signal).
const running = new Set();
let enabled = true;
function stopAll() {
  const stopped = running.size;
  for (const ctl of [...running]) ctl.abort();
  return stopped;
}
// Off: nothing in flight, no spare waiting, and every later ask is refused
// until the person turns the app back on.
function setEnabled(on) {
  enabled = on === true;
  if (!enabled) shutdown();
  return enabled;
}
function shutdown() {
  stopAll();
  closePool();
}

// -------- the warm pool --------
// Claude Code processes started ahead of the question (src/claude-pool.js):
// no tools, no MCP, safe mode, nothing persisted, an empty app-owned cwd.
// The screenshot travels as an image block on stdin, so no capture file has
// to sit where the CLI could read it.
let pool = null;
function getPool(cliPath) {
  if (!pool) {
    const base = path.join(app.getPath('userData'), 'companion');
    const cwd = path.join(base, 'claude-cwd');
    try { fs.mkdirSync(cwd, { recursive: true }); } catch {}
    pool = createClaudePool({ cliPath, cwd, env: cliEnv(), promptDir: path.join(base, 'prompts'), log: (m) => console.log('[ai] pool', m), prewarm: process.env.NUS_CLI_PREWARM !== '0' });
  }
  return pool;
}
function closePool() { if (pool) { try { pool.close(); } catch {} pool = null; } }
function poolEffort(opts) { return opts.effort ? String(opts.effort) : (opts.fast ? 'low' : undefined); }

// Start a spare for the prompt the next question will use (the guide's
// system prompt, say) while the person is still talking.
// Signed out, a warm spare is a Claude Code process (about 150 MB, a second or
// more of CPU to boot) that can only fail. After a signed-out answer no spare is
// started for a while; a real ask still tries, so signing back in is noticed.
const SIGNED_OUT_REST_MS = 10 * 60 * 1000;
let signedOutAt = 0;
function noteCliResult(result) {
  if (result && result.error === 'cli_not_logged_in') { if (!signedOutAt) console.log('[ai] Claude Code is signed out; no warm spares for a while'); signedOutAt = Date.now(); }
  else if (result && !result.error) signedOutAt = 0;
}
function signedOutResting(now = Date.now()) { return Boolean(signedOutAt) && now - signedOutAt < SIGNED_OUT_REST_MS; }

async function warm(opts = {}) {
  if (!enabled || signedOutResting()) return false;
  const cliPath = await detectCli();
  if (!cliPath || !enabled) return false;
  try { return getPool(cliPath).warm({ model: opts.model || MODEL, effort: poolEffort(opts), system: opts.system }); } catch { return false; }
}

// opts.model:   a model id to use instead of MODEL for this one call.
// opts.fast:    one short answer, at low effort.
// opts.system:  a system prompt, kept stable so it caches.
// opts.image:   a data URL screenshot, sent as an image block.
// opts.onDelta: streamed text, when the caller can use it.
// opts.signal:  the caller's own stop; stopAll() stops it too.
// -> { text, ... } or { error, detail }. 'off' and 'aborted' are not failures.
async function complete(prompt, opts = {}) {
  if (!enabled) return { error: 'off' };
  const ctl = new AbortController();
  running.add(ctl);
  try {
    const cliPath = await detectCli();
    if (ctl.signal.aborted) return { error: 'aborted' };
    if (!cliPath) return { error: 'no_ai' };
    const content = [];
    if (opts.image) content.push({ type: 'image', dataUrl: opts.image });
    content.push({ type: 'text', text: prompt });
    const model = opts.model || MODEL;
    const startedAt = Date.now();
    const result = await getPool(cliPath).run({ model, effort: poolEffort(opts), system: opts.system, content, onDelta: opts.onDelta, timeoutMs: CLI_TIMEOUT_MS,
      signal: opts.signal ? AbortSignal.any([opts.signal, ctl.signal]) : ctl.signal });
    if (result.text != null) console.log('[ai] ' + model + (result.warm ? ' warm' : ' cold') + ' wall=' + (Date.now() - startedAt) + 'ms');
    if (result.error === 'cli_spawn_failed') { cliPathCache = null; closePool(); }   // it moved or was removed: look again next time
    noteCliResult(result);
    if (result.error && result.error !== 'aborted') logAiError(result.error, result.detail);
    return result;
  } finally { running.delete(ctl); }
}
async function testConnection() {
  const result = await complete('Reply with exactly the word OK and nothing else.', { fast: true });
  if (result.error) return result;
  return /\bOK\b/i.test(result.text) ? { ok: true } : { error: 'unexpected_reply' };
}

module.exports = { status, complete, warm, testConnection, stopAll, setEnabled, shutdown, cliEnv, MODEL, noteCliResult, signedOutResting, SIGNED_OUT_REST_MS };
