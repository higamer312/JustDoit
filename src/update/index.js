'use strict';
// Updates. Just Click looks for a new version once a day, says so, and downloads it only when asked. The
// download is checked (verify.js), unpacked beside the app, and put in place after Just Click has fully
// closed (mac.js): at the next Quit, or at once with "Restart and update". Settings, notes and models live
// in the person's own data folder, which an update never touches.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { REPO, newer, osAtLeast, sha256File } = require('./verify');
const { findLatest } = require('./find');
const mac = require('./mac');

const DAY = 24 * 3600 * 1000;
const RETRY = 3 * 3600 * 1000;
// The installer waits two minutes at most (mac.js), so an older lock was left by one that broke off.
const LOCK_OLD = 3 * 60 * 1000;
const PAGE = REPO + '/releases';
const WHY = {
  dev: 'This copy was started from its source, so it does not update itself.',
  move: 'To get updates, quit Just Click, drag it into your Applications folder and open it from there.',
  windows: 'Updates inside the app are only on the Mac for now.',
  key: 'This copy cannot update itself. New versions are on the download page.',
};
const FAILED = {
  offline: 'I could not check for updates. Look at your internet connection and try again.',
  download: 'The download did not finish. Try again.',
  fake: 'The download did not match what we published, so I deleted it. Nothing was changed.',
  space: 'There is not enough free space for the update. Free up about 2 GB and try again.',
  unpack: 'The new version did not pass its check, so I deleted it. Nothing was changed.',
  busy: 'Part of Just Click was still open, so the update was not installed. It is still ready.',
  blocked: 'Your Mac did not let the update be installed, so the old version is still here. You can get the new one from the download page.',
  missing: 'The update went missing before it was installed. Download it again.',
};
class Said extends Error { constructor(kind, why) { super(why || kind); this.kind = kind; } }

/**
 * @param {object} o
 * @param {string} o.version     this copy's version
 * @param {string} o.dir         where the download and the notes about it go (in the data folder)
 * @param {string[]} o.keys
 * @param {(url, o) => Promise<Response>} o.fetch
 * @param {(child) => child} o.track    src/children.js, for everything that must end with the app
 * @param {() => boolean} o.auto        may it look by itself right now
 * @param {(state) => void} o.onState
 * @param {(mount) => boolean} o.mounted   is a disk image open there (tests)
 */
function createUpdates({ version, dir, keys, fetch, track = (c) => c, auto = () => true, onState = () => {}, log = () => {}, packaged = true, platform = process.platform, arch = process.arch,
  execPath = process.execPath, argv = process.argv, pid = process.pid, osVersion = '99', now = Date.now, spawnImpl = spawn, mounted = mac.isOpen, freeBytes = (p) => { const s = fs.statfsSync(p); return s.bavail * s.bsize; } }) {
  const notesFile = path.join(dir, 'state.json'), resultFile = path.join(dir, 'result'), mount = path.join(dir, 'open');
  const place = platform !== 'darwin' ? { why: 'windows' } : !packaged ? { why: 'dev' } : !keys.length ? { why: 'key' } : mac.placeOf(execPath);
  let notes = {}, found = null, job = null, held = false, timer = null, started = false;
  let state = { phase: place.why ? 'off' : 'idle', message: place.why ? WHY[place.why] : '', page: PAGE, version: '', got: 0, total: 0, permissions: '' };
  const set = (patch) => { state = { ...state, ...patch }; try { onState(state); } catch (e) { log('listener: ' + e.message); } return state; };
  const keep = (patch) => { notes = { ...notes, ...patch }; try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(notesFile, JSON.stringify(notes)); } catch (e) { log('could not write its notes: ' + e.message); } };
  const remove = (p) => { try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { log('could not remove ' + p + ': ' + e.message); } };
  // One helper program, ended with the app, by Cancel, or by its time limit.
  const run = (file, args, ms, signal) => new Promise((resolve) => {
    if (signal && signal.aborted) { resolve({ ok: false, out: 'canceled' }); return; }
    let out = '', done = false;
    const child = track(spawnImpl(file, args, { stdio: ['ignore', 'pipe', 'pipe'] }));
    const add = (d) => { if (out.length < 8000) out += d; };
    child.stdout.on('data', add); child.stderr.on('data', add);
    const late = setTimeout(() => child.kill('SIGKILL'), ms);
    const stop = () => { try { child.kill('SIGKILL'); } catch (_) { /* already gone */ } end(false); };
    const end = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(late);
      if (signal) signal.removeEventListener('abort', stop);
      if (!ok && !(signal && signal.aborted)) log(path.basename(file) + ' ' + args[0] + ': ' + (out.trim().slice(0, 300) || 'failed'));
      resolve({ ok, out: out.trim() });
    };
    if (signal) signal.addEventListener('abort', stop, { once: true });
    child.once('error', (e) => { out += e.message; end(false); });
    child.once('close', (code) => end(code === 0));
  });

  // A check stopped by Stop or Off goes back to what it said before, with no late notice.
  const stoppedLook = (byHand) => {
    if (!byHand) return state;
    return set(found ? { phase: 'available', version: found.version, page: found.page, message: '' } : { phase: 'idle', message: '' });
  };
  async function look(byHand) {
    if (place.why || job || state.phase === 'ready') return state;
    const mine = job = new AbortController();
    if (byHand) set({ phase: 'checking', message: '' });
    try {
      const u = await findLatest({ fetch, keys, platform, arch, signal: mine.signal });
      if (mine.signal.aborted) return stoppedLook(byHand);
      found = u && newer(u.version, version) ? u : null;
      if (!found) { keep({ looked: now(), found: null }); return set({ phase: 'current', version: '', message: 'You have the newest version.', page: PAGE }); }
      if (!osAtLeast(osVersion, found.minSystem)) { const need = found; found = null; keep({ looked: now(), found: null }); return set({ phase: 'current', version: '', page: need.page, message: 'Version ' + need.version + ' is out, but it needs macOS ' + need.minSystem + ' or newer.' }); }
      keep({ looked: now(), found: { version: found.version, page: found.page } });
      log('version ' + found.version + ' is out');
      return set({ phase: 'available', version: found.version, page: found.page, message: '' });
    } catch (e) {
      if (mine.signal.aborted) return stoppedLook(byHand);
      log('look: ' + e.message);
      keep({ looked: now() - DAY + RETRY });   // by itself again in three hours
      // A look nobody asked for fails quietly.
      return byHand ? set({ phase: 'failed', message: /not signed|update file/.test(e.message) ? 'The newest version has a problem on our side. Try again later.' : FAILED.offline }) : state;
    } finally { job = null; }
  }

  async function download(u, file, signal) {
    // The download, the unpacked copy and room to breathe.
    let free = Infinity; try { free = freeBytes(dir); } catch (_) { /* not known: the copy itself will say */ }
    if (free < u.size * 5) throw new Said('space');
    // A stalled connection ends after a minute without a byte; a slow one may take as long as it needs.
    const stall = new AbortController(); let quiet;
    const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => stall.abort(), 60000); };
    alive();
    let got = 0, painted = 0;
    const out = await fs.promises.open(file, 'w');
    try {
      const r = await fetch(u.url, { signal: AbortSignal.any([signal, stall.signal]) });
      if (!r.ok || !r.body) throw new Said('download', 'GitHub answered ' + r.status);
      for await (const part of r.body) {
        alive();
        got += part.length;
        if (got > u.size) throw new Said('fake', 'larger than it says');
        await out.writeFile(part);
        if (now() - painted > 300) { painted = now(); set({ got }); }
      }
    } catch (e) { throw e instanceof Said ? e : new Said('download', e.message); }
    finally { clearTimeout(quiet); await out.close(); }
    if (got !== u.size) throw new Said('download', 'only ' + got + ' of ' + u.size);
    if (await sha256File(file) !== u.sha256) throw new Said('fake', 'wrong hash');
  }
  async function get() {
    if (place.why || job || !found || state.phase === 'ready') return state;
    const mine = job = new AbortController(), file = path.join(dir, 'download.dmg');
    let u = found;
    set({ phase: 'downloading', got: 0, total: u.size || 0, message: '' });
    try {
      if (!u.url) {
        try { u = await findLatest({ fetch, keys, platform, arch, signal: mine.signal }); } catch (e) { throw new Said('offline', e.message); }
        if (mine.signal.aborted) throw new Said('download', 'canceled');
        if (!u || !newer(u.version, version) || !osAtLeast(osVersion, u.minSystem)) { found = null; keep({ found: null }); return set({ phase: 'current', version: '', message: 'You have the newest version.', page: PAGE }); }
        found = u; keep({ found: { version: u.version, page: u.page } });
        set({ version: u.version, page: u.page, total: u.size });
      }
      fs.mkdirSync(dir, { recursive: true });
      await download(u, file, mine.signal);
      if (mine.signal.aborted) throw new Said('download', 'canceled');
      set({ phase: 'unpacking', got: u.size });
      // Stop ends the copying, never hdiutil: the disk image must still be closed.
      try { await mac.unpack(file, place, u.version, (f, a, ms) => run(f, a, ms, /hdiutil$/.test(f) ? undefined : mine.signal), mount, mounted); } catch (e) { throw new Said('unpack', e.message); }
      if (mine.signal.aborted) throw new Said('download', 'canceled');
      keep({ ready: u.version, page: u.page, tried: 0 });
      return set({ phase: 'ready', message: '', permissions: await mac.signer(place, run) });
    } catch (e) {
      remove(path.dirname(place.ready)); keep({ ready: '' });
      if (mine.signal.aborted) return set({ phase: 'available', message: '' });
      log('get: ' + e.message);
      return set({ phase: 'failed', message: FAILED[e.kind] || FAILED.download });
    } finally { remove(file); job = null; }
  }

  // What the last update left behind, and one that is still waiting.
  async function begin() {
    if (place.why || started) return;
    started = true;
    try { notes = JSON.parse(fs.readFileSync(notesFile, 'utf8')) || {}; } catch (_) { notes = {}; }
    // A version found before the last quit is still offered without a new check.
    // Only its number is remembered: what to download is read from the signed update file again (get).
    if (notes.found && newer(notes.found.version, version)) found = { version: notes.found.version, page: notes.found.page || PAGE };
    else if (notes.found) keep({ found: null });
    let result = '';
    try { result = fs.readFileSync(resultFile, 'utf8').trim(); } catch (_) { /* no update was tried */ }
    remove(resultFile);
    // Before anything can be downloaded: job keeps look and get waiting.
    if (mounted(mount)) { job = new AbortController(); try { await mac.release(mount, run, mounted); } finally { job = null; } }
    remove(path.join(dir, 'download.dmg'));
    // Just Click opened again while an installer is still at work: its lock and its copies are left to it.
    let swapping = false;
    try { swapping = Math.abs(now() - fs.statSync(place.lock).mtimeMs) < LOCK_OLD; } catch (_) { /* no lock */ }
    if (!swapping) remove(place.lock);
    if (result) log('last install: ' + result);
    if (notes.ready && newer(notes.ready, version)) {
      job = new AbortController();
      const ok = await mac.inspect(place, notes.ready, run).catch(() => false);
      job = null;
      if (ok) {
        // "blocked": macOS said no. It is not tried again by itself at every quit.
        if (result === 'blocked') keep({ tried: 1 });
        set({ phase: 'ready', version: notes.ready, page: notes.page || PAGE, permissions: await mac.signer(place, run), message: FAILED[result] || '' });
      } else if (!swapping) { remove(place.hold); keep({ ready: '' }); if (result) set({ phase: 'failed', message: FAILED[result] || FAILED.missing }); }
    } else {
      if (result === 'done') { set({ phase: 'current', message: 'Updated to version ' + version + '.' }); keep({ ready: '' }); }
      // The old copy goes once this one has run for a minute.
      if (fs.existsSync(place.hold)) setTimeout(() => { if (state.phase !== 'ready' && !job) remove(place.hold); }, 60000).unref();
      if (state.phase === 'idle' && found) set({ phase: 'available', version: found.version, page: found.page, message: '' });
    }
    const tick = () => { if (auto() && state.phase !== 'ready' && now() - (Number(notes.looked) || 0) >= DAY) look(false); };
    setTimeout(tick, 30000).unref();
    timer = setInterval(tick, 30 * 60000); timer.unref();
  }
  return {
    begin, look: () => look(true), get,
    state: () => state,
    cancel: () => { if (job) job.abort(); return state; },
    // Not at this quit: an exam is starting or the Mac is shutting down.
    hold: () => { held = true; },
    // The app is on its way out. asked: "Restart and update"; without it an update goes in quietly at a
    // quit, unless it would cost permissions this copy has for good, or macOS has refused it before.
    // Returns true when the installer took over, and with it the reopening.
    install({ asked = false } = {}) {
      if (job) job.abort();
      if (state.phase !== 'ready' || held || (!asked && (state.permissions === 'lost' || notes.tried))) return false;
      const args = argv.slice(1).filter((a) => a !== '--autostart');
      const child = spawnImpl('/bin/sh', mac.swapArgs({ place, pid, result: resultFile, reopen: asked, args }), { detached: true, stdio: 'ignore', cwd: '/' });
      child.once('error', (e) => log('installer: ' + e.message));
      child.unref();   // on purpose not tracked (src/children.js): it must outlive the app
      return !!child.pid;
    },
  };
}

module.exports = { createUpdates, WHY, FAILED };
