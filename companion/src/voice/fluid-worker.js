'use strict';
// Fluid Speech Mini in its own process, like parakeet-worker.js and with the same
// messages, so its memory goes when the process does (voice/parakeet.js).
//
// Messages in:  { type: 'load', dir, threads }  { type: 'decode', id, pcm: Int16 bytes }
// Messages out: { type: 'hello' }  { type: 'ready', ms }
//               { type: 'text', id, text, ms, secs }  { type: 'error', id?, message }
const { pcm16ToFloat32 } = require('../wav');
const { loadFluid } = require('./fluid-decode');

const RATE = 16000;
let model = null;

function send(m) { if (process.send) process.send(m); }

async function handle(m) {
  const t0 = Date.now();
  if (m.type === 'load') {
    model = await loadFluid(m.dir, { threads: Math.max(1, Number(m.threads) || 4) });
    send({ type: 'ready', ms: Date.now() - t0 });
  } else if (m.type === 'decode') {
    if (!model) throw new Error('not loaded');
    const samples = pcm16ToFloat32(m.pcm);
    const text = await model.transcribe(samples);
    send({ type: 'text', id: m.id, text, ms: Date.now() - t0, secs: samples.length / RATE });
  }
}

process.on('message', (m) => {
  if (m) handle(m).catch((e) => send({ type: 'error', id: m.id, message: String((e && e.message) || e).slice(0, 300) }));
});
process.on('disconnect', () => process.exit(0));
send({ type: 'hello' });
