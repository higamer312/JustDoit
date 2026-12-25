'use strict';
// How to talk to `opencode serve`. OpenCode 2 changed all of it: the flags, the
// settings, the addresses and the events. Both are written down here, so
// opencode.js is the same for either. Checked on 1.19.6 and 2.6.7, 2026-12-25.
//
// Each has: args and env for the start, config (the lock-down: no tools, no
// sharing, one company), events (where the event stream is), models, create,
// send, stop, remove, and read, which turns one event into
//   { id, kind: 'text', delta } | 'thinking' | 'tool' | 'retry' (error, attempt) | 'failed' (error) | 'done'
//
// A model with no price given is not taken for a free one.
//
// Pure: no Node, no Electron.

const NO_TOOLS = 'You have no tools here. Reply in exactly the format the instructions ask for, and nothing else.';
const HOST = ['--hostname', '127.0.0.1', '--port', '0'];
const PICTURE = /^data:(image\/[a-z+]+);base64,/i;

const V1 = {
  args: ['serve', '--pure', ...HOST],
  env: (password) => ({ OPENCODE_SERVER_PASSWORD: password, OPENCODE_DISABLE_LSP_DOWNLOAD: '1' }),
  config(provider, allowed) {
    const deny = { '*': 'deny' }, model = provider + '/' + allowed[0];
    return { share: 'disabled', autoupdate: false, enabled_providers: [provider], model, small_model: model,
      permission: deny, agent: { pip: { mode: 'primary', prompt: NO_TOOLS, permission: deny } } };
  },
  events: '/event',
  async models(call, provider) {
    const r = await call('GET', '/config/providers');
    const p = ((r && r.providers) || []).find((x) => x && x.id === provider);
    return Object.entries((p && p.models) || {}).map(([id, m]) => {
      const c = m.cost || {}, input = m.capabilities && m.capabilities.input;
      return { id, free: c.input === 0 && c.output === 0, sees: Boolean(input ? input.image : m.attachment) };
    });
  },
  create: async (call) => (await call('POST', '/session', { title: 'question' })).id,
  send(call, id, { prompt, system, image, provider, model }) {
    const parts = [{ type: 'text', text: prompt }], mime = PICTURE.exec(image || '');
    if (mime) parts.push({ type: 'file', mime: mime[1].toLowerCase(), filename: 'screen', url: image });
    return call('POST', '/session/' + id + '/prompt_async', { agent: 'pip', model: { providerID: provider, modelID: model }, ...(system ? { system } : {}), parts });
  },
  stop: (call, id) => call('POST', '/session/' + id + '/abort'),
  remove: (call, id) => call('DELETE', '/session/' + id),
  // Thinking arrives the same way as the answer; kinds remembers which part is which.
  read(ev, kinds) {
    const p = ev.properties || {};
    const id = p.sessionID || (p.part && p.part.sessionID) || (p.info && p.info.sessionID);
    if (ev.type === 'message.part.updated' && p.part) { kinds.set(p.part.id, p.part.type); return { id, kind: p.part.type === 'tool' ? 'tool' : 'thinking' }; }
    if (ev.type === 'message.part.delta') return kinds.get(p.partID) === 'text' && p.delta ? { id, kind: 'text', delta: p.delta } : { id, kind: 'thinking' };
    if (ev.type === 'session.error') return { id, kind: 'failed', error: p.error };
    if (ev.type === 'session.status' && p.status && p.status.type === 'retry') return { id, kind: 'retry', error: { message: p.status.message }, attempt: p.status.attempt };
    if (ev.type === 'session.idle') return { id, kind: 'done' };
    return null;
  },
};

const DENY = [{ action: '*', resource: '*', effect: 'deny' }];
const V2 = {
  args: ['serve', ...HOST],
  env: (password) => ({ OPENCODE_PASSWORD: password }),
  // policies stand above permissions: even a rule that allows something cannot bring it back.
  config(provider, allowed) {
    const never = (action) => ({ action, resource: '*', effect: 'deny' });
    return { share: 'disabled', update: 'disable', model: provider + '/' + allowed[0], snapshots: false, websearch: false, automations: false, warming: false,
      policies: [never('provider.use'), { action: 'provider.use', resource: provider, effect: 'allow' }, never('tool.use'), never('mcp.use'), never('skill.use')],
      permissions: DENY, agents: { pip: { mode: 'primary', system: NO_TOOLS, permissions: DENY } } };
  },
  events: '/api/event',
  async models(call, provider) {
    const r = await call('GET', '/api/model');
    return ((r && r.data) || []).filter((m) => m.providerID === provider && m.enabled !== false).map((m) => ({
      id: m.id, free: Boolean(m.cost && m.cost.length) && m.cost.every((c) => c.input === 0 && c.output === 0), sees: ((m.capabilities && m.capabilities.input) || []).includes('image') }));
  },
  create: async (call, { provider, model }) => (await call('POST', '/api/session', { title: 'question', agent: 'pip', model: { providerID: provider, id: model }, permissions: DENY })).data.id,
  async send(call, id, { prompt, system, image }) {
    if (system) await call('PUT', '/api/experimental/session/' + id + '/instructions/entries/pip', { value: system });
    return call('POST', '/api/session/' + id + '/prompt', { text: prompt, ...(PICTURE.test(image || '') ? { files: [{ uri: image, name: 'screen' }] } : {}) });
  },
  stop: (call, id) => call('POST', '/api/session/' + id + '/interrupt'),
  remove: (call, id) => call('DELETE', '/api/session/' + id),
  read(ev) {
    const p = ev.data || {}, id = p.sessionID, type = String(ev.type || '');
    if (type === 'session.text.delta') return p.delta ? { id, kind: 'text', delta: p.delta } : null;
    if (/^session\.(reasoning|step|text)\./.test(type) && type !== 'session.step.failed') return { id, kind: 'thinking' };
    if (/^session\.tool\./.test(type) || type === 'permission.asked') return { id, kind: 'tool' };
    if (type === 'session.retry.scheduled') return { id, kind: 'retry', error: p.error, attempt: p.attempt };
    if (type === 'session.execution.failed') return { id, kind: 'failed', error: p.error };
    if (type === 'session.execution.interrupted') return { id, kind: 'failed', error: { message: 'interrupted: ' + p.reason } };
    if (type === 'session.execution.succeeded') return { id, kind: 'done' };
    return null;
  },
};

// The oldest that starts the way V1 above does (1.2.27 quits at once, 1.3.17 starts).
const OLDEST = [1, 3];
// From what `opencode --version` says ("1.19.6", "opencode v2.6.7") -> { api, version, old, newer }.
// newer: a later number than any this was checked with; tried the V2 way.
function apiFor(said) {
  const m = /(\d+)\.(\d+)\.\d+\S*/.exec(String(said || ''));
  if (!m) return { api: V2, version: '', old: false, newer: false };
  const major = Number(m[1]), minor = Number(m[2]);
  return { api: major >= 2 ? V2 : V1, version: m[0], old: major < OLDEST[0] || (major === OLDEST[0] && minor < OLDEST[1]), newer: major > 2 };
}

module.exports = { V1, V2, apiFor };
