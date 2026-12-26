'use strict';
// The speech models a person can add in Settings, and the one they picked.
// Whisper base comes with the app and needs nothing here: it answers whenever no
// other model is chosen, installed and loaded. Each optional model has its own
// download, pin and process (voice/parakeet.js); at most the chosen one is loaded.
//
// The listener and dictation see one engine: name, ready(), wanted(), warm(),
// transcribe(). Which model is behind it follows the setting.
const { createParakeet, PARAKEET_MODEL } = require('./parakeet');

// Fluid Speech Mini by FluidVoice (CC BY 4.0, THIRD-PARTY.md), the ONNX build, English only.
// Compared 2026-12-26 on 73 voices reading aloud (LibriSpeech), words wrong in quiet and with a
// second voice mixed in: Whisper base 7.1% and 20.6%, Parakeet 2.3% and 23.3%, this 2.4% and 3.7%.
// The address names one commit of the model's repository, so the files cannot change under the pin.
const FLUID_MODEL = {
  id: 'fluid', label: 'Fluid Speech Mini', worker: 'fluid-worker.js',
  url: 'https://huggingface.co/FluidVoice-Labs/fluid-speech-mini-onnx/resolve/fc592620325027419883cf272e70588d8a788c0a/',
  folder: 'fluid-speech-mini-onnx',
  files: { 'config.json': 508, 'mel_filters.npy': 131712, 'tokenizer.json': 1159959, 'encoder.onnx': 426102, 'frontend.onnx': 8697130, 'joint.onnx': 11840320, 'decoder.onnx': 24461296, 'encoder.onnx.data': 253429760 },
  hashes: {
    'config.json': '0c4d0c84dadc0d439dfe3c843a4b482bf3ebb50421f781fcbafc7236903234f4',
    'mel_filters.npy': 'ce607f7ae1ce68fd01c02e1177fb1d11ee209c6176d35e47011917ca7d9cd4f2',
    'tokenizer.json': '7c200d88ac60da4de246cbd38e981a732f2e82580fdd285cb757d8d1f4af9627',
    'encoder.onnx': 'f8b3a45e71a33b44179a21ef6d6474779747846c4b01c9fd690abcebb88bea86',
    'frontend.onnx': 'cdbea06631920f25f6183e1389129e9c37106a766c6e130b7f0389b9531b43b7',
    'joint.onnx': '2e704908834b9f8cc7db88757b8966bac266e19bc00a527c46e9950281205253',
    'decoder.onnx': '9ac7e6c22952c242d56df0992ba19489a05b87a8ed37e23798469b9316099af8',
    'encoder.onnx.data': 'f865c582bec1bd57aa7f2242f3739f38987b7bf471fee4dca7d5c2714eec0747',
  },
};
FLUID_MODEL.bytes = Object.values(FLUID_MODEL.files).reduce((a, b) => a + b, 0);

const SPEECH_MODELS = [FLUID_MODEL, PARAKEET_MODEL];
// What the speechModel setting may hold. Unset means whisper.
const SPEECH_CHOICES = ['whisper', ...SPEECH_MODELS.map((m) => m.id)];

// The options are createParakeet's; onState gets status() below.
function createSpeechModels({ settings, onState = () => {}, log = () => {}, models = SPEECH_MODELS, createFn = createParakeet, ...rest }) {
  const engines = new Map();
  for (const model of models) engines.set(model.id, createFn({ ...rest, settings, model, log: (m) => log(model.id, m), onState: () => announce() }));
  function announce() { if (engines.size === models.length) onState(status()); }
  function current() { const s = settings.get(); return engines.get(s && s.speechModel) || null; }

  function status() {
    const list = models.map((m) => engines.get(m.id).status()), now = list.find((s) => s.on);
    return { choice: now ? now.id : 'whisper', loading: Boolean(now && now.loading), models: list };
  }
  function install(id) {
    const engine = engines.get(id);
    return engine ? engine.install() : Promise.reject(new Error('no such speech model'));
  }
  return {
    get name() { const e = current(); return e ? e.name : 'whisper'; },
    status, install,
    wanted: () => { const e = current(); return Boolean(e && e.wanted()); },
    ready: () => { const e = current(); return Boolean(e && e.ready()); },
    warm: () => { const e = current(); return e ? e.warm() : Promise.resolve(false); },
    transcribe: (pcm) => { const e = current(); return e ? e.transcribe(pcm) : Promise.reject(new Error('not loaded')); },
    settingChanged: () => { for (const e of engines.values()) e.settingChanged(); },
    close: () => { for (const e of engines.values()) e.close(); },
  };
}

module.exports = { createSpeechModels, FLUID_MODEL, SPEECH_MODELS, SPEECH_CHOICES };
