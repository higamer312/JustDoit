'use strict';
// A normal, unmodified OpenCode, one documented setting changed at a time: which one does its free service refuse?
// run from the cloned folder: node stock.js
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const RED = /const RED = '([^']+)'/.exec(fs.readFileSync('scripts/check-opencode.js', 'utf8'))[1];
const BIN = process.env.OC || '/opt/homebrew/bin/opencode', wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rule = (effect) => ({ permissions: [{ action: '*', resource: '*', effect }] });
const CASES = [['stock', {}], ['stock, asks before any tool', rule('ask')], ['stock, all tools denied', rule('deny')], ['stock again', {}]];
async function one(name, extra) {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'jc-stock-')), work = path.join(T, 'work'); fs.mkdirSync(work);
  const env = { ...process.env, HOME: T, XDG_CONFIG_HOME: T + '/config', XDG_DATA_HOME: T + '/data', XDG_STATE_HOME: T + '/state', XDG_CACHE_HOME: T + '/cache', OPENCODE_PASSWORD: 'check', OPENCODE_CONFIG_CONTENT: JSON.stringify({ update: 'disable', share: 'disabled', ...(process.env.OCX ? JSON.parse(process.env.OCX) : {}), ...extra }) };
  const c = spawn(BIN, ['serve', '--hostname', '127.0.0.1', '--port', '0'], { cwd: work, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const base = await new Promise((ok, no) => { let o = ''; const f = (d) => { o += d; const m = /http:\/\/127\.0\.0\.1:\d+/.exec(o); if (m) ok(m[0]); }; c.stdout.on('data', f); c.stderr.on('data', f); c.on('close', () => no(new Error(o))); setTimeout(() => no(new Error('slow start')), 20000); });
    const headers = { authorization: 'Basic ' + Buffer.from('opencode:check').toString('base64'), 'content-type': 'application/json' };
    const call = async (m, r, b) => { const x = await fetch(base + r, { method: m, headers, body: b && JSON.stringify(b) }); const t = await x.text(); if (!x.ok) throw new Error(r + ' ' + x.status + ' ' + t); return t ? JSON.parse(t) : null; };
    await call('GET', '/api/model'); await wait(2500);
    for (const [what, system, text, files] of [['one word', '', 'Reply with exactly the word OK and nothing else.', null], ['picture', 'You are Pip. Answer in plain words. Use no tools.', 'What color fills this picture? One word.', [{ uri: RED, name: 'screen' }]]]) {
      const id = (await call('POST', '/api/session', { title: 'check', model: { providerID: 'opencode', id: 'deepseek-v4.1-flash-free' } })).data.id, t = Date.now();
      if (system) await call('PUT', '/api/experimental/session/' + id + '/instructions/entries/pip', { value: system });
      const ev = await fetch(base + '/api/event', { headers }), said = []; let text2 = '', end = '';
      const read = (async () => { let buf = ''; const d = new TextDecoder(); for await (const ch of ev.body) { buf += d.decode(ch, { stream: true }); const bl = buf.split('\n\n'); buf = bl.pop(); for (const b of bl) { let e; try { e = JSON.parse(b.replace(/^data:/gm, '')); } catch { continue; } const p = e.data || {}; if (p.sessionID !== id) continue; if (e.type === 'session.text.delta') text2 += p.delta; else if (/tool|permission|retry/.test(e.type)) said.push(e.type + ' ' + (p.name || p.action || (p.error && p.error.message) || '')); if (/execution\.(succeeded|failed)/.test(e.type) || /retry\.scheduled|permission\.asked/.test(e.type)) { end = e.type + ' ' + ((p.error && (p.error.status + ' ' + p.error.message)) || ''); return; } } } })();
      await call('POST', '/api/session/' + id + '/prompt', { text, ...(files ? { files } : {}) });
      await Promise.race([read, wait(45000)]);
      console.log(name, '|', what, '|', JSON.stringify(text2), '|', end || 'no end in 45 s', '|', said.join('; '), '|', Date.now() - t + 'ms');
      await call('POST', '/api/session/' + id + '/interrupt').catch(() => {}); await call('DELETE', '/api/session/' + id).catch(() => {});
    }
  } catch (e) { console.log(name, 'FAILED', e.message.slice(0, 300)); }
  finally { try { process.kill(-c.pid, 'SIGKILL'); } catch {} await wait(300); fs.rmSync(T, { recursive: true, force: true }); }
}
(async () => { for (const [n, x] of CASES) await one(n, x); process.exit(); })();
