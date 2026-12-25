const base = require('./electron-builder.config.js');
const path = require('path');
const { execFileSync } = require('child_process');
// The base config's afterPack leaves a bundle alone when `codesign -dv` finds any signature, and
// Electron's executable arrives linker-signed (the executable only, no sealed resources). So the Mac
// app went out with a bundle signature that does not verify ("code has no resources but signature
// indicates they must be present"), and a downloaded copy was "damaged and can't be opened", with no
// Open Anyway (a MacBook Air, 2026-12-01). The Companion seals the whole bundle ad hoc unless it
// already verifies whole (a Developer ID run, or a pass already made), and checks the seal after.
// Windows builds go to the base hook as before (it does nothing off darwin).
function sealMacApp(context) {
  if (context.electronPlatformName !== 'darwin') return base.afterPack(context);
  const appPath = path.join(context.appOutDir, context.packager.appInfo.productFilename + '.app');
  try {
    execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], { stdio: 'ignore' });
    console.log('[electron-builder] ' + path.basename(appPath) + ' verifies whole; leaving it.');
    return;
  } catch (_) { /* not sealed yet: seal it */ }
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], { stdio: 'inherit' });
  console.log('[electron-builder] ad-hoc sealed ' + path.basename(appPath) + ' (no Developer ID in the environment).');
}
// The version of this app, its own count from the fork on. package.json holds the same number.
const VERSION = require('./package.json').version;
// A Mac app can only be packed on macOS (the build-companion-mac workflow), and a Windows one only
// on Windows, so the host decides which native binaries go in the asar.
const MAC = process.platform === 'darwin';
const ONNX_KEEP = MAC
  ? ['!node_modules/onnxruntime-node/bin/napi-v*/win32/**', '!node_modules/onnxruntime-node/bin/napi-v*/linux/**', '!node_modules/onnxruntime-node/bin/napi-v*/darwin/x64/**']
  : ['!node_modules/onnxruntime-node/bin/napi-v*/darwin/**', '!node_modules/onnxruntime-node/bin/napi-v*/linux/**', '!node_modules/onnxruntime-node/bin/napi-v*/win32/arm64/**',
    // CPU only: the GPU (DirectML) libraries are not loaded for this model.
    '!node_modules/onnxruntime-node/bin/napi-v*/win32/x64/DirectML.dll', '!node_modules/onnxruntime-node/bin/napi-v*/win32/x64/dx*.dll'];
module.exports = {
  appId: 'com.justincorporated.justclick',
  productName: 'Just Click',
  copyright: 'Based on Nus Companion, Copyright 2026 Pranav Desu (Apache-2.0). Changes by Just Incorporated.',
  extraMetadata: { name: 'just-click-ai-companion', version: VERSION, main: 'src/main-companion.js',
    description: 'Just Click: Pip sits on your screen, answers what you ask and points at the right place.' },
  directories: { output: 'dist-companion', buildResources: 'build' },
  // LICENSE and THIRD-PARTY.md go in the app itself: the credit travels with every copy.
  files: ['companion/**/*', 'src/main-companion.js', 'src/ai.js', 'src/claude-pool.js', 'src/stt-local.js', 'src/whisper-server.js',
    'src/crash.js', 'src/quit-guard.js', 'src/autostart.js', 'src/db.js', 'package.json', 'LICENSE', 'THIRD-PARTY.md',
    '!**/*.test.js', '!**/*.bak-*', '!companion/test/**', '!docs/**', '!scripts/**', '!supabase/**',
    // Developer-only checks and the unused 3D Knot stay out of the asar.
    '!companion/verify-focus-guard.cjs', '!companion/renderer/knot3d.js', '!companion/installer/**',
    // The Mac's Hands helper ships compiled (Resources/hands), never as source.
    '!companion/src/mac/**',
    '!renderer/**', '!src/config.js', '!electron-builder*.config.js',
    // Local embeddings (companion/src/recall/embed.js): this host's runtime only (Windows x64, or Mac arm64).
    ...ONNX_KEEP,
    // The Mac beta has no Windows helpers and no Windows voice runtime.
    ...(MAC ? ['!companion/src/win/*.ps1', '!companion/src/reflex/hands.ps1', '!node_modules/sherpa-onnx-win-*/**'] : [])],
  // The voice runtime (sherpa-onnx, N-API) must sit on disk, not inside the asar, to load.
  asarUnpack: MAC
    ? ['node_modules/onnxruntime-node/**', 'node_modules/sherpa-onnx-node/**', 'node_modules/sherpa-onnx-darwin-arm64/**', 'companion/src/voice/engine-worker.js', 'companion/src/voice/parakeet-worker.js']
    : ['companion/src/win/ocr.ps1', 'node_modules/onnxruntime-node/**', 'node_modules/sherpa-onnx-node/**', 'node_modules/sherpa-onnx-win-x64/**', 'companion/src/voice/engine-worker.js', 'companion/src/voice/parakeet-worker.js'],
  afterPack: sealMacApp,
  // The Mac beta: an ad-hoc signed dmg (sealMacApp above), arm64 first.
  // No Developer ID yet, so Gatekeeper asks once (Open Anyway). No zip and no latest-mac.yml:
  // the updater is off on a Mac. Fable's voice files and whisper are not bundled yet.
  mac: {
    target: [{ target: 'dmg', arch: ['arm64'] }],
    icon: 'build/icon.png',
    category: 'public.app-category.education',
    artifactName: 'Just-Click-mac-${arch}.${ext}',
    darkModeSupport: true,
    hardenedRuntime: false,
    gatekeeperAssess: false,
    identity: null,
    // Speech to text on the Mac: whisper.cpp (MIT) built on the macOS runner from the same release
    // as the Windows binaries (b4938, CPU only), and the base English model (MIT). The workflow
    // puts them in vendor/whisper-mac and vendor/whisper-models before this build runs.
    extraResources: [
      { from: 'vendor/whisper-mac', to: 'whisper', filter: ['whisper-cli', 'whisper-server', 'LICENSE'] },
      { from: 'vendor/whisper-models', to: 'whisper-models', filter: ['ggml-base.en-q5_1.bin'] },
      // Hands on a Mac: the Swift helper that clicks and types (companion/src/mac/nus-hands), built and
      // ad-hoc signed by the workflow into vendor/hands-mac. A build whose compile failed has an empty
      // folder there, and Hands then says it is not in this build.
      { from: 'vendor/hands-mac', to: 'hands', filter: ['nus-hands'] },
      // Fable, the Knot's own voice, as on Windows (Kokoro v1.0 through sherpa-onnx; the English files
      // only). Proved on Apple Silicon in run 43778103154. a tester, 2026-11-15: the Mac spoke in the
      // system voice and he expected the Knot's own.
      { from: 'vendor/voice/kokoro-multi-lang-v1_0', to: 'voice/kokoro-multi-lang-v1_0', filter: ['model.onnx', 'voices.bin', 'tokens.txt', 'lexicon-gb-en.txt', 'lexicon-us-en.txt', 'LICENSE', 'espeak-ng-data/**'] }],
    extendInfo: {
      // The words in macOS's microphone question, asked on the first press of the talk key.
      NSMicrophoneUsageDescription: 'Just Click listens only while you use the talk key, and turns your words into text on this Mac.',
      // The first-run hello types into a new TextEdit document (companion/src/mac-hello.js): macOS asks once.
      NSAppleEventsUsageDescription: 'Just Click opens one new TextEdit document on your first start and types a hello into it. It does not read or change your other documents.',
      NSCameraUsageDescription: 'Just Click does not use the camera. macOS asks because screen capture shares the permission group.',
      NSAudioCaptureUsageDescription: 'Just Click can hear a lecture or meeting only while you turn it on.',
    },
  },
  dmg: {
    artifactName: 'Just-Click-mac-${arch}.${ext}',
    contents: [{ x: 130, y: 220 }, { x: 410, y: 220, type: 'link', path: '/Applications' }],
  },
  win: {
    target: base.win.target, icon: 'build/icon.ico', artifactName: 'Just-Click-Setup.${ext}',
    extraResources: [...base.win.extraResources,
      { from: 'companion/src/reflex', to: 'win', filter: ['hands.ps1'] },
      // Fable, the Knot's own voice (Kokoro v1.0 via sherpa-onnx, Apache-2.0; espeak-ng-data is
      // GPL-3.0, see THIRD-PARTY.md), so the first word is Fable with no download. The English files only.
      { from: 'vendor/voice/kokoro-multi-lang-v1_0', to: 'voice/kokoro-multi-lang-v1_0', filter: ['model.onnx', 'voices.bin', 'tokens.txt', 'lexicon-gb-en.txt', 'lexicon-us-en.txt', 'LICENSE', 'espeak-ng-data/**'] },
      // The Knot's fixed lines in Fable, made at build time (scripts/make-voice-lines.js, which
      // dist:companion runs first), so a new install makes none of them on its own processor.
      { from: 'vendor/voice-lines', to: 'voice-lines', filter: ['*.wav', 'lines.json'] },
      { from: 'vendor/whisper-models', to: 'whisper-models', filter: ['ggml-base.en-q5_1.bin'] },
      // all-MiniLM-L6-v2, int8 ONNX (Apache-2.0): search by meaning. npm run setup:embed fetches it.
      { from: 'vendor/embed-models', to: 'embed-models', filter: ['all-MiniLM-L6-v2/model_quantized.onnx', 'all-MiniLM-L6-v2/vocab.txt'] }],
  },
  portable: { artifactName: 'Just-Click-Portable.${ext}' },
  nsis: { ...base.nsis, shortcutName: 'Just Click', uninstallDisplayName: 'Just Click' },
  // Nothing is published by a build. A release is made by hand.
  publish: null,
};
