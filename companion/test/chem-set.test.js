'use strict';
// The chemistry runner with someone's own problems (chem-problems/run.js --set). No AI is asked.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { readSet, inRepo, runAll, mark } = require('./chem-problems/run');

const shot = path.join(__dirname, 'chem-problems', 'shots', 'sn2.png');
function folder(t, list) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jc-set-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'problems.json'), JSON.stringify(list));
  return dir;
}

test('a set says what is wrong with it before anything is asked', async (t) => {
  const dir = folder(t, [{ id: 'a', answer: 'CC(C)(C)(C)C' }, { id: 'a', says: 'S' }, { id: '../b', says: 'S' }, { id: 'c' }, { id: 'd', verdict: 'mistake' }]);
  const all = (await readSet(dir)).wrong.join('\n');
  for (const part of ['not a structure', 'used twice', '../b: needs an id', 'c: has no key', 'd: a verdict needs work', 'a: has no picture']) assert.ok(all.includes(part), part);
});

test('its own pictures go to the tutor, and a used-up plan ends the run', async (t) => {
  const dir = folder(t, [{ id: 'a', answer: 'C[C@H](C#N)CCC' }, { id: 'b', says: 'S' }]);
  for (const id of ['a', 'b']) fs.copyFileSync(shot, path.join(dir, id + '.png'));
  const { list, wrong } = await readSet(dir), seen = [];
  assert.deepStrictEqual(wrong, []);
  const rows = await runAll({ list, dir, once: true, ask: async (r) => { seen.push(r); throw new Error('cli_spend_limit'); } });
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].none, true, 'no answer is not a wrong answer');
  assert.strictEqual(seen[0].closeUp, undefined);
  assert.strictEqual(seen[0].image, 'data:image/png;base64,' + fs.readFileSync(shot).toString('base64'));
});

test('a set or its results are never kept in the repository', (t) => {
  assert.ok(inRepo(__dirname) && inRepo(path.join(__dirname, 'new', 'results.json')));
  const dir = folder(t, []);
  assert.ok(!inRepo(path.join(dir, 'results.json')));
  fs.symlinkSync(__dirname, path.join(dir, 'link'));
  assert.ok(inRepo(path.join(dir, 'link', 'x.json')));
});

test('a part of a question: the student\'s words go along, and each result is kept as it comes', async (t) => {
  const dir = folder(t, [{ id: 'a', says: 'S', ask: 'part b' }, { id: 'b', says: 'S', ask: 'part c', work: true }]);
  for (const id of ['a', 'b']) fs.copyFileSync(shot, path.join(dir, id + '.png'));
  const seen = [], kept = [], { list } = await readSet(dir);
  await runAll({ list, dir, done: (rows) => kept.push(rows.length), ask: async (r) => { seen.push(r.text); throw new Error('cli_busy'); } });
  assert.match(seen[0], /Their words: "part b"/);
  assert.match(seen[1], /Their words: "part c"/);
  assert.deepStrictEqual(kept, [1, 2]);
});

test('marking: any one key, or all of them, and an R is not an r', async () => {
  const s = (smiles) => ({ name: '', role: 'answer', smiles, drawn: [], trace: [] });
  const lesson = (...list) => ({ answer: 'It is r', verdict: 'none', chem: { structures: list.map(s), steps: [], claims: [], mechanism: [] } });
  const p = { answer: ['CC=C', 'CCO'] };
  assert.strictEqual((await mark(p, lesson('CCO'))).right, true);
  assert.strictEqual((await mark({ ...p, all: true }, lesson('CCO'))).right, false);
  assert.strictEqual((await mark({ ...p, all: true }, lesson('CCO', 'CC=C'))).right, true);
  assert.strictEqual((await mark({ answer: ['CCO.CC=C'] }, lesson('CCO', 'CC=C'))).right, true, 'a key of two pieces');
  assert.strictEqual((await mark({ answer: [], says: '\\bR\\b' }, lesson())).right, false);
});
