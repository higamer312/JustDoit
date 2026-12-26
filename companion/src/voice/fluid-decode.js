'use strict';
// Fluid Speech Mini by FluidVoice, from sound to words. sherpa-onnx has no shape
// for this model, so the steps around its four graphs are written out here:
// the log mel picture of the sound, the encoder, and the greedy word loop. They
// follow transcribe.py in the model's own repository (CC BY 4.0, THIRD-PARTY.md),
// step for step, and the graphs run on the onnxruntime-node the app already has.
//
// No Electron and no process here: fluid-worker.js is the process around it.
const fs = require('fs');
const path = require('path');

const LOG_ZERO_GUARD = 2 ** -24;
const NORM_EPS = 1e-5;

// A little-endian float32 .npy, as numpy writes it: { shape, data }.
function readNpy(buf) {
  if (buf.toString('latin1', 1, 6) !== 'NUMPY') throw new Error('not an npy file');
  const wide = buf[6] >= 2;
  const headLen = wide ? buf.readUInt32LE(8) : buf.readUInt16LE(8);
  const start = (wide ? 12 : 10) + headLen;
  const head = buf.toString('latin1', wide ? 12 : 10, start);
  if (!/'descr': '<f4'/.test(head) || !/'fortran_order': False/.test(head)) throw new Error('an npy layout this does not read');
  const shape = /'shape': \(([^)]*)\)/.exec(head)[1].split(',').map((s) => s.trim()).filter(Boolean).map(Number);
  const n = shape.reduce((a, b) => a * b, 1);
  const data = new Float32Array(n);
  for (let i = 0; i < n; i++) data[i] = buf.readFloatLE(start + i * 4);
  return { shape, data };
}

// In-place radix-2 FFT of n points (n a power of two).
function createFft(n) {
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  const bits = Math.log2(n);
  if (!Number.isInteger(bits)) throw new Error('the FFT size must be a power of two');
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r = (r << 1) | ((i >> b) & 1); rev[i] = r; }
  return function fft(re, im) {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b; }
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let at = 0; at < n; at += size) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * step], s = sin[k * step], p = at + k, q = p + half;
          const tr = re[q] * c + im[q] * s, ti = im[q] * c - re[q] * s;
          re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        }
      }
    }
  };
}

// The sound as frames of mel bands, each band brought to mean 0 and spread 1.
// -> { data: Float32Array(frames * mels), frames, valid }
function createLogMel(cfg, filters) {
  const { n_fft: nFft, hop_length: hop, win_length: win } = cfg;
  const [mels, bins] = filters.shape;
  if (bins !== nFft / 2 + 1) throw new Error('the mel filters do not fit the FFT size');
  const window = new Float64Array(nFft), left = (nFft - win) >> 1;
  for (let i = 0; i < win; i++) window[left + i] = Math.fround(0.5 - 0.5 * Math.cos(2 * Math.PI * i / (win - 1)));
  // A band touches few bins; the rest of its row is zeros.
  const spans = [];
  for (let m = 0; m < mels; m++) {
    let from = 0, to = bins;
    while (from < bins && !filters.data[m * bins + from]) from++;
    while (to > from && !filters.data[m * bins + to - 1]) to--;
    spans.push([from, to]);
  }
  const fft = createFft(nFft), re = new Float64Array(nFft), im = new Float64Array(nFft), power = new Float64Array(bins);
  return function logMel(wav) {
    const n = wav.length, pre = cfg.preemphasis || 0;
    const frames = 1 + Math.floor(n / hop), valid = Math.min(Math.floor(n / hop), frames), pad = nFft >> 1;
    const out = new Float32Array(frames * mels);
    for (let f = 0; f < frames; f++) {
      for (let i = 0; i < nFft; i++) {
        const at = f * hop + i - pad;
        const x = at < 0 || at >= n ? 0 : at === 0 ? wav[0] : wav[at] - pre * wav[at - 1];
        re[i] = x * window[i]; im[i] = 0;
      }
      fft(re, im);
      for (let b = 0; b < bins; b++) power[b] = re[b] * re[b] + im[b] * im[b];
      for (let m = 0; m < mels; m++) {
        let sum = 0;
        for (let b = spans[m][0]; b < spans[m][1]; b++) sum += power[b] * filters.data[m * bins + b];
        out[f * mels + m] = Math.log(sum + LOG_ZERO_GUARD);
      }
    }
    for (let m = 0; m < mels; m++) {
      let mean = 0, spread = 0;
      for (let f = 0; f < valid; f++) mean += out[f * mels + m];
      mean /= valid;
      for (let f = 0; f < valid; f++) spread += (out[f * mels + m] - mean) ** 2;
      const scale = Math.sqrt(spread / Math.max(valid - 1, 1)) + NORM_EPS;
      for (let f = 0; f < frames; f++) out[f * mels + m] = f < valid ? (out[f * mels + m] - mean) / scale : 0;
    }
    return { data: out, frames, valid };
  };
}

function createTokenizer(json, cfg) {
  const pieces = new Map(Object.entries(json.model.vocab).map(([s, i]) => [i, s]));
  const skip = new Set([cfg.blank_token_id, cfg.pad_token_id]);
  for (const a of json.added_tokens || []) { pieces.set(a.id, a.content); if (a.special) skip.add(a.id); }
  const space = (json.decoder && json.decoder.replacement) || '\u2581';
  return (ids) => ids.filter((i) => !skip.has(i)).map((i) => pieces.get(i) || '').join('').split(space).join(' ').replace(/^ /, '');
}

// Frames left after the front end, which halves them a few times.
function subsampled(cfg, frames) {
  const k = cfg.subsampling_kernel, pad = Math.floor((k - 1) / 2) * 2 - k;
  for (let i = 0; i < cfg.subsampling_layers; i++) frames = Math.floor((frames + pad) / cfg.subsampling_stride + 1);
  return frames;
}

// Sound longer than one pass takes, cut at the quietest spot near every 30 s.
function splitLong(wav, cfg, target = 30, search = 10) {
  const rate = cfg.sampling_rate, hop = Math.floor(rate / 50), energy = [];
  for (let at = 0; at < wav.length; at += hop) {
    let sum = 0;
    for (let i = at; i < Math.min(at + hop, wav.length); i++) sum += wav[i] * wav[i];
    energy.push(Math.sqrt(sum / hop));
  }
  const loud = energy.map((_, i) => { let s = 0; for (let k = i - 5; k < i + 5; k++) s += energy[k] || 0; return s; });
  const pieces = [];
  let start = 0;
  while (wav.length - start > cfg.max_single_pass_seconds * rate) {
    const lo = Math.floor((start + (target - search / 2) * rate) / hop), hi = Math.floor((start + (target + search / 2) * rate) / hop);
    let best = lo;
    for (let i = lo; i < hi; i++) if (loud[i] < loud[best]) best = i;
    pieces.push(wav.subarray(start, best * hop));
    start = best * hop;
  }
  pieces.push(wav.subarray(start));
  return pieces;
}

function argmax(a, from, to) { let best = from; for (let i = from + 1; i < to; i++) if (a[i] > a[best]) best = i; return best; }

// Loads the model from its folder. -> { transcribe(Float32Array at 16 kHz) -> Promise<words> }
async function loadFluid(dir, { threads = 4, ort = require('onnxruntime-node') } = {}) {
  const file = (name) => path.join(dir, name);
  const cfg = JSON.parse(fs.readFileSync(file('config.json'), 'utf8'));
  const mels = cfg.num_mel_bins, hidden = cfg.encoder_hidden_size;
  const logMel = createLogMel(cfg, readNpy(fs.readFileSync(file('mel_filters.npy'))));
  const words = createTokenizer(JSON.parse(fs.readFileSync(file('tokenizer.json'), 'utf8')), cfg);
  // Without the arena the front end's large scratch memory is given back between runs.
  const open = (name, n) => ort.InferenceSession.create(file(name), { executionProviders: ['cpu'], intraOpNumThreads: n, interOpNumThreads: 1, enableCpuMemArena: false, enableMemPattern: false });
  const [frontend, encoder, decoder, joint] = [await open('frontend.onnx', threads), await open('encoder.onnx', threads), await open('decoder.onnx', 1), await open('joint.onnx', 1)];
  const floats = (data, dims) => new ort.Tensor('float32', data, dims);
  const ints = (list, dims) => new ort.Tensor('int64', BigInt64Array.from(list, BigInt), dims);

  // The front end runs in short stretches, each with one frame of its neighbours, so memory stays flat.
  async function encode({ data, frames, valid }) {
    const factor = cfg.subsampling_stride ** cfg.subsampling_layers, total = subsampled(cfg, frames);
    const joined = new Float32Array(total * hidden);
    for (let a = 0; a < total; a += cfg.frontend_chunk_frames) {
      const b = Math.min(a + cfg.frontend_chunk_frames, total);
      const s = a ? factor * (a - 1) : 0, e = Math.min(frames, factor * (b + 1));
      const mask = Array.from({ length: e - s }, (_, i) => (s + i < valid ? 1 : 0));
      const out = (await frontend.run({ input_features: floats(data.slice(s * mels, e * mels), [1, e - s, mels]), attention_mask: ints(mask, [1, e - s]) }))[frontend.outputNames[0]];
      const skip = a ? 1 : 0;
      joined.set(out.data.subarray(skip * hidden, (skip + b - a) * hidden), a * hidden);
    }
    const length = subsampled(cfg, valid);
    const out = (await encoder.run({ hidden_states: floats(joined, [1, total, hidden]), length: ints([length], [1]) }))[encoder.outputNames[0]];
    return { data: out.data, frames: total, valid: length };
  }

  // Greedy: at each frame the likeliest token, and how many frames to move on.
  async function greedy(enc) {
    const vocab = cfg.vocab_size, blank = cfg.blank_token_id;
    const next = async (token, h, c) => {
      const r = await decoder.run({ token: ints([token], [1, 1]), h_in: h, c_in: c });
      return decoder.outputNames.map((n) => r[n]);
    };
    const zero = () => floats(new Float32Array(cfg.decoder_layers * cfg.decoder_hidden_size), [cfg.decoder_layers, 1, cfg.decoder_hidden_size]);
    let [out, h, c] = await next(blank, zero(), zero());
    const tokens = [], budget = cfg.max_symbols_per_step * enc.frames - 1;
    for (let t = 0; ;) {
      const at = Math.min(t, enc.frames - 1);
      const logits = (await joint.run({ encoder_frame: floats(enc.data.slice(at * hidden, (at + 1) * hidden), [1, hidden]), decoder_out: out }))[joint.outputNames[0]].data;
      const token = argmax(logits, 0, vocab);
      let step = cfg.durations[argmax(logits, vocab, logits.length) - vocab];
      if (token === blank && step === 0) step = 1;
      tokens.push(token);
      t += step;
      if (t >= enc.valid || tokens.length >= budget || token === cfg.eos_token_id) return tokens;
      if (token !== blank) [out, h, c] = await next(token, h, c);
    }
  }

  async function transcribe(wav) {
    if (wav.length < cfg.hop_length * 2) return '';
    const parts = wav.length <= cfg.max_single_pass_seconds * cfg.sampling_rate ? [wav] : splitLong(wav, cfg);
    const said = [];
    for (const p of parts) { const text = words(await greedy(await encode(logMel(p)))).trim(); if (text) said.push(text); }
    return said.join(' ');
  }
  return { transcribe };
}

module.exports = { loadFluid, readNpy, createFft, createLogMel, createTokenizer, subsampled, splitLong };
