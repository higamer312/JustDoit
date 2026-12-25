'use strict';
// Quit and restart, one way out for both. Pip leaves the screen at once, every helper is ended, and if
// something still holds the app open (a file dialog, a stuck window) it is closed anyway after LIMIT_MS.
const LIMIT_MS = 4000;

// Restarting a Mac app goes through `open`, so macOS starts it the way Finder does and its permissions
// belong to it. -n: macOS may still count the closing copy as running. --autostart means "start
// quietly", which a restart the person asked for is not.
function relaunchOptions({ execPath, argv, platform, packaged }) {
  const args = argv.slice(1).filter((a) => a !== '--autostart');
  const bundle = platform === 'darwin' && packaged ? (/^(.+?\.app)\/Contents\/MacOS\//.exec(execPath) || [])[1] : '';
  if (!bundle) return { execPath, args };
  return { execPath: '/usr/bin/open', args: ['-n', bundle].concat(args.length ? ['--args', ...args] : []) };
}

/**
 * @param {object} o
 * @param {object} o.app         Electron's app
 * @param {() => boolean} o.packaged
 * @param {() => void} o.beforeRestart   remember where the person was
 * @param {() => void} o.hide    take Pip off the screen
 * @param {() => void} o.endHelpers
 */
function createLeave({ app, argv = process.argv, execPath = process.execPath, platform = process.platform, beforeRestart = () => {}, hide = () => {}, endHelpers = () => {}, log = () => {}, limitMs = LIMIT_MS, setTimer = setTimeout }) {
  let restart = null, leaving = false, finished = false;
  const quietly = (what, fn) => { try { fn(); } catch (e) { log('[quit] ' + what + ': ' + ((e && e.message) || e)); } };
  function finish() {
    if (finished) return;
    finished = true;
    quietly('helpers', endHelpers);
    if (restart) quietly('restart', () => app.relaunch(relaunchOptions({ ...restart, platform, packaged: app.isPackaged })));
  }
  return {
    // Everything is saved and the quit is going ahead (before-quit).
    leaving() {
      if (leaving) return;
      leaving = true;
      quietly('hide', hide);
      setTimer(() => { log('[quit] still open after ' + limitMs + ' ms, closing now'); finish(); app.exit(0); }, limitMs);
    },
    // The person chose to keep the app open (a failed save): no restart waits for a later quit.
    stayed() { restart = null; },
    finish,
    // other: start this copy of the app instead (the one the person just opened).
    restart(other) {
      if (leaving) return;
      restart = other ? { execPath: other, argv: [other] } : { execPath, argv };
      quietly('before restart', beforeRestart);
      app.quit();
    },
  };
}

module.exports = { createLeave, relaunchOptions, LIMIT_MS };
