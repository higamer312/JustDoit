'use strict';
// The optional speech models: which one answers, the file-by-file download, and
// the steps around Fluid Speech Mini. The model itself is not here (300 MB): its words
// were compared with its authors' own transcribe.py on 146 clips, all the same (2026-12-26).
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSpeechModels, FLUID_MODEL, SPEECH_MODELS, SPEECH_CHOICES } = require('../src/voice/speech-models');
const { createParakeet } = require('../src/voice/parakeet');
const { readNpy, createFft, createLogMel, createTokenizer, subsampled, splitLong } = require('../src/voice/fluid-decode');

const root = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jc-speech-'));

function fakeWorker(text) {
  const w = new EventEmitter();
  w.killed = false;
  w.send = (m) => setImmediate(() => w.emit('message', m.type === 'load' ? { type: 'ready', ms: 1 } : { type: 'text', id: m.id, text, ms: 1, secs: 1 }));
  w.kill = () => { w.killed = true; setImmediate(() => w.emit('exit', 0)); };
  setImmediate(() => w.emit('message', { type: 'hello' }));
  return w;
}
const tiny = SPEECH_MODELS.map((m) => ({ ...m, files: Object.fromEntries(Object.keys(m.files).map((f) => [f, 1])) }));
function rig(speechModel, have = tiny) {
  const userData = tmp(), settings = { speechModel }, spawned = [], states = [];
  for (const m of have) { const d = path.join(userData, 'speech', m.folder); fs.mkdirSync(d, { recursive: true }); for (const f of Object.keys(m.files)) fs.writeFileSync(path.join(d, f), 'x'); }
  const s = createSpeechModels({ userData, models: tiny, settings: { get: () => settings }, onState: (v) => states.push(v),
    spawnFn: (_, args) => { const w = fakeWorker(path.basename(args[0])); w.file = path.basename(args[0]); spawned.push(w); return w; } });
  return { s, settings, spawned, states };
}

test('Whisper is the start: with nothing picked, no model loads even when both are on disk', async () => {
  for (const pick of [undefined, 'whisper', 'something else']) {
    const r = rig(pick);
    assert.equal(await r.s.warm(), false);
    assert.deepEqual([r.s.name, r.s.wanted(), r.s.ready(), r.s.status().choice], ['whisper', false, false, 'whisper']);
    await assert.rejects(r.s.transcribe(Buffer.alloc(4)), /not loaded/);
    assert.equal(r.spawned.length, 0);
  }
  assert.deepEqual(SPEECH_CHOICES, ['whisper', 'fluid', 'parakeet']);
});

test('the picked model answers from its own worker, and a new pick lets the old one go', async () => {
  const r = rig('fluid');
  assert.equal(await r.s.warm(), true);
  assert.equal(r.s.name, 'fluid');
  assert.equal(await r.s.transcribe(Buffer.alloc(4)), 'fluid-worker.js');
  r.settings.speechModel = 'parakeet';
  r.s.settingChanged();
  assert.equal(r.spawned[0].killed, true);
  assert.equal(r.s.ready(), false);
  await r.s.warm();
  assert.equal(await r.s.transcribe(Buffer.alloc(4)), 'parakeet-worker.js');
  assert.equal(r.spawned.length, 2);
  const last = r.states.at(-1);
  assert.deepEqual([last.choice, last.models.map((m) => m.id)], ['parakeet', ['fluid', 'parakeet']], 'the page always gets every model');
  r.s.close();
});

test('someone who already chose Parakeet keeps it', async () => {
  const r = rig('parakeet', [tiny[1]]);
  assert.equal(await r.s.warm(), true);
  assert.equal(r.s.name, 'parakeet');
  r.s.close();
});

test('an unknown model is never fetched', async () => {
  await assert.rejects(rig(undefined).s.install('https://example.invalid'), /no such speech model/);
});

test('the Fluid pin: one commit of the authors\' repository, a hash for every file, a size people are told', () => {
  assert.match(FLUID_MODEL.url, /^https:\/\/huggingface\.co\/FluidVoice-Labs\/fluid-speech-mini-onnx\/resolve\/[0-9a-f]{40}\/$/);
  assert.deepEqual(Object.keys(FLUID_MODEL.hashes).sort(), Object.keys(FLUID_MODEL.files).sort());
  for (const h of Object.values(FLUID_MODEL.hashes)) assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(Math.round(FLUID_MODEL.bytes / 1e6), 300);
  for (const f of ['THIRD-PARTY.md', 'companion/home/home.js']) assert.match(read(f), /Fluid Speech Mini by FluidVoice/, 'the credit its license asks for');
  assert.ok(require('../../electron-builder.companion.config').asarUnpack.includes('companion/src/voice/fluid-worker.js'));
});

const FILES = { id: 'fluid', label: 'F', worker: 'w.js', url: 'https://example.invalid/', folder: 'f', files: { 'a.bin': 2, 'b.bin': 3 }, hashes: { 'a.bin': 'AA', 'b.bin': 'BBB' }, bytes: 5 };
test('a model of separate files: each is checked before it gets its name, and a second try keeps what is in', async () => {
  const at = tmp(), asked = [], states = [];
  let bad = true;
  const p = createParakeet({ root: at, model: FILES, settings: { get: () => ({}) }, onState: (s) => states.push(s), hashFn: async (f) => fs.readFileSync(f, 'utf8'), unpackFn: async () => assert.fail('nothing to unpack'),
    fetchFn: async (url, file, onProgress) => { asked.push(url); const body = url.endsWith('a.bin') ? 'AA' : bad ? 'NOT' : 'BBB'; onProgress(body.length, body.length); fs.writeFileSync(file, body); } });
  await assert.rejects(p.install(), /expected hash/);
  assert.deepEqual(fs.readdirSync(path.join(at, 'f')), ['a.bin'], 'the bad file is gone, the good one stays');
  assert.equal(p.status().installed, false);
  bad = false;
  assert.equal((await p.install()).installed, true);
  assert.deepEqual(asked, ['https://example.invalid/a.bin', 'https://example.invalid/b.bin', 'https://example.invalid/b.bin']);
  assert.ok(states.filter((s) => s.downloading).every((s) => s.downloading.total === 5 && s.downloading.got <= 5), 'progress is of the whole model');
});

test('a busy download site is said in plain words', async () => {
  const p = createParakeet({ root: tmp(), model: FILES, settings: { get: () => ({}) }, fetchFn: async () => { throw new Error('download failed: HTTP 429'); } });
  await assert.rejects(p.install(), /busy right now\. Try again in about five minutes/);
  assert.equal(p.status().downloading, null);
});

test('the sound picture: the FFT is a Fourier transform, and bands come out even', () => {
  const re = Float64Array.from([1, 2, 3, 4, 0, -1, 2, 5]), im = new Float64Array(8), src = [...re];
  createFft(8)(re, im);
  for (let k = 0; k < 8; k++) {
    let a = 0, b = 0;
    src.forEach((x, n) => { a += x * Math.cos(2 * Math.PI * k * n / 8); b -= x * Math.sin(2 * Math.PI * k * n / 8); });
    assert.ok(Math.abs(a - re[k]) < 1e-9 && Math.abs(b - im[k]) < 1e-9);
  }
  const mel = createLogMel({ n_fft: 8, hop_length: 2, win_length: 6, preemphasis: 0.97 }, { shape: [2, 5], data: Float32Array.from([0, 1, 1, 0, 0, 0, 0, 0, 1, 1]) });
  const out = mel(Float32Array.from({ length: 40 }, (_, i) => Math.sin(i * i)));
  assert.deepEqual([out.frames, out.valid], [21, 20]);
  let mean = 0; for (let f = 0; f < 20; f++) mean += out.data[f * 2] / 20;
  assert.ok(Math.abs(mean) < 1e-5);
  assert.equal(out.data[40], 0, 'past the end is blank');
});

test('reading the filters, the words and the lengths', () => {
  const head = "{'descr': '<f4', 'fortran_order': False, 'shape': (1, 2), }".padEnd(117) + '\n';
  const buf = Buffer.concat([Buffer.from([0x93]), Buffer.from('NUMPY'), Buffer.from([1, 0, 118, 0]), Buffer.from(head, 'latin1'), Buffer.from(Float32Array.from([1.5, -2]).buffer)]);
  assert.deepEqual([readNpy(buf).shape, [...readNpy(buf).data]], [[1, 2], [1.5, -2]]);
  assert.throws(() => readNpy(Buffer.from('nothing like it')), /not an npy/);
  const words = createTokenizer({ model: { vocab: { '\u2581Hel': 5, lo: 6, '\u2581you': 7 } }, added_tokens: [{ id: 3, content: '<eos>', special: true }] }, { blank_token_id: 9, pad_token_id: 2 });
  assert.equal(words([9, 5, 6, 9, 7, 3]), 'Hello you');
  assert.equal(subsampled({ subsampling_kernel: 3, subsampling_stride: 2, subsampling_layers: 3 }, 500), 63);
});

test('long sound is cut in the quiet, and nothing is lost', () => {
  const cfg = { sampling_rate: 1000, max_single_pass_seconds: 40 };
  const wav = new Float32Array(70000).fill(0.5);
  wav.fill(0, 31000, 31600);
  const parts = splitLong(wav, cfg);
  assert.equal(parts.reduce((n, p) => n + p.length, 0), wav.length);
  assert.ok(parts[0].length >= 31000 && parts[0].length <= 31600, 'cut at ' + parts[0].length);
  assert.ok(parts.every((p) => p.length <= 40000));
});
