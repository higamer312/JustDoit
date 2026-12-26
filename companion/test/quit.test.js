'use strict';
// Quit must end the process. will-quit is held once so the session's minutes go
// out; after that, a second app.quit() is ignored by Electron and the process
// stayed up (every Quit and every smoke run hung from 64773b5 to 0.1.8).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('quitting stops every answer and never quits twice', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'main-companion.js'), 'utf8');
  const hold = main.slice(main.indexOf("app.on('will-quit'"), main.indexOf("app.on('window-all-closed'"));
  assert.match(hold, /leave\.finish\(\)/);
  assert.match(main, /endHelpers: \(\) => \{[\s\S]*?ai\.shutdown\(\);\s*children\.endAll\(\);/);
  assert.match(main, /if \(guardQuit\(event\)\) leave\.leaving\(\);/, 'Pip goes only once the save went through');
  assert.doesNotMatch(hold, /app\.quit\(\)/);
});

const { createLeave, relaunchOptions } = require('../../src/leave');
function rig(o = {}) {
  const did = [], timers = [];
  const app = { isPackaged: true, quit: () => did.push('quit'), exit: () => did.push('exit'), relaunch: (r) => did.push(['relaunch', r]) };
  const leave = createLeave({ app, argv: ['/A/Just Click.app/Contents/MacOS/Just Click'], execPath: '/A/Just Click.app/Contents/MacOS/Just Click', platform: 'darwin',
    beforeRestart: () => did.push('before'), hide: () => did.push('hide'), endHelpers: () => did.push('helpers'), setTimer: (fn) => timers.push(fn), ...o });
  return { did, timers, leave };
}
test('quit: Pip goes at once, and an app that will not close is closed anyway', () => {
  const { did, timers, leave } = rig({ hide: () => { throw new Error('window gone'); } });
  leave.leaving(); leave.leaving();
  assert.equal(timers.length, 1);
  timers[0]();
  assert.deepEqual(did, ['helpers', 'exit']);
  leave.finish();
  assert.deepEqual(did, ['helpers', 'exit'], 'once');
});
test('restart: remembers the place once the quit goes ahead, and opens again only on the way out', () => {
  const { did, leave } = rig();
  leave.restart();
  assert.deepEqual(did, ['quit'], 'not before the save has allowed the quit');
  leave.leaving();
  assert.deepEqual(did, ['quit', 'before', 'hide'], 'the place is remembered once the quit is going ahead');
  leave.finish();
  assert.deepEqual(did.at(-1), ['relaunch', { execPath: '/usr/bin/open', args: ['-n', '/A/Just Click.app'] }]);
});
test('restart and update: remembers the place too, once the quit goes ahead', () => {
  const { did, leave } = rig();
  leave.restartToUpdate();
  assert.deepEqual(did, ['quit']);
  leave.leaving();
  assert.deepEqual(did, ['quit', 'before', 'hide'], 'the tour and permissions card come back after an update');
});
test('restart: kept open by a failed save, nothing is remembered for a later launch', () => {
  const { did, leave } = rig();
  leave.restart(); leave.stayed(); leave.leaving(); leave.finish();
  assert.ok(!did.includes('before'), 'a cancelled restart leaves no resume armed');
  assert.ok(!did.some((d) => d[0] === 'relaunch'));
});
test('exam shut-down: the quit is forced past a failed save', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'main-companion.js'), 'utf8');
  const down = main.slice(main.indexOf('function standDown(name)'), main.indexOf('const examGuard'));
  assert.ok(down.indexOf('guardQuit.force()') > 0 && down.indexOf('guardQuit.force()') < down.indexOf('app.quit()'), 'the forced quit is armed before the first app.quit()');
});
test('restart into another copy, and with arguments', () => {
  const { did, leave } = rig();
  leave.restart('/B/Just Click.app/Contents/MacOS/Just Click'); leave.finish();
  assert.deepEqual(did.at(-1)[1].args, ['-n', '/B/Just Click.app']);
  const exe = '/B/Just Click.app/Contents/MacOS/Just Click';
  assert.deepEqual(relaunchOptions({ execPath: exe, argv: [exe, '--autostart', '--data-dir=/x'], platform: 'darwin', packaged: true }).args, ['-n', '/B/Just Click.app', '--args', '--data-dir=/x']);
  assert.deepEqual(relaunchOptions({ execPath: 'C:\\j.exe', argv: ['C:\\j.exe', '--autostart'], platform: 'win32', packaged: true }), { execPath: 'C:\\j.exe', args: [] });
});
test('helpers: ours are ended, whole groups too, and nobody else\'s', { skip: process.platform === 'win32' }, async () => {
  const { spawn } = require('node:child_process');
  const { track, endAll } = require('../../src/children');
  // Ended but not yet collected by its parent (a Z in ps) counts as ended.
  const alive = (pid) => { try { return !/^\s*(Z|$)/.test(String(require('node:child_process').execFileSync('ps', ['-o', 'stat=', '-p', String(pid)]))); } catch { return false; } };
  const theirs = spawn('sleep', ['30']);
  const plain = track(spawn('sleep', ['30']));
  const group = track(spawn('sh', ['-c', 'sleep 30 & echo $!; wait'], { detached: true }), { group: true });
  const inner = Number(await new Promise((r) => group.stdout.once('data', r)));
  const gone = [plain, group].map((c) => new Promise((r) => c.once('exit', r)));
  assert.equal(endAll(), 2);
  await Promise.all(gone);
  for (let i = 0; i < 50 && alive(inner); i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(alive(inner), false);
  assert.equal(alive(theirs.pid), true);
  const late = track(spawn('sleep', ['30']));
  await new Promise((r) => late.once('exit', r));   // started while leaving: ended at once
  theirs.kill();
});
test('every helper is started through track, and the picture helper has no Dock icon', () => {
  const root = path.join(__dirname, '..', '..');
  for (const f of ['src/stt-local.js', 'src/whisper-server.js', 'src/claude-pool.js', 'src/plans/claude.js', 'src/plans/codex.js', 'src/plans/opencode.js', 'companion/src/win/probe.js', 'companion/src/mac-hello.js', 'companion/src/guide/capture-client.js']) assert.match(fs.readFileSync(path.join(root, f), 'utf8'), /track\(/, f);
  assert.match(fs.readFileSync(path.join(root, 'companion/src/guide/capture-worker.js'), 'utf8'), /setActivationPolicy\('accessory'\)/);
  const config = require('../../electron-builder.companion.config.js');
  for (const f of ['src/leave.js', 'src/children.js']) assert.ok(config.files.includes(f), f);
});
