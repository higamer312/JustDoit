'use strict';
// Tries the tutor on the organic chemistry problems with a real AI plan, and marks the answers
// against the keys. It uses the plan signed in on this computer: 12 asks, plus a second look at
// each one whose chemistry does not hold, so it only runs with --yes.
//
//   node companion/test/chem-problems/run.js --yes [--plan claude|codex|opencode] [--model a-free-model] [--only sn2,rs] [--once] [--out file.json]
//
// Someone's own problems, kept outside this repository:
//   node companion/test/chem-problems/run.js --set /path/to/folder --look     reads the folder and asks nothing
//   node companion/test/chem-problems/run.js --set /path/to/folder --yes --plan codex --once --only p1,p2 --out /path/to/folder/results.json
// The folder holds problems.json and a picture for each problem: <id>.png, the page as it looks on the
// screen, and <id>-close.png, only that problem and sharp (left out, the page is sent alone). problems.json
// is a list like problems.js: { id, topic, answer: [SMILES, any one counts], all: true when every one of
// them must be there, says: a pattern the final answer must match, verdict: 'done' | 'mistake', work: true
// when it is "check my work", mechanism: true, ask: what the student says, like "part b" }.
// A question with parts is one entry for each part: the same page, its own ask, close picture and key.
// Without --once this asks as the app does: again, once, when the chemistry does not hold. With --once
// that second look is left out, so an answer the app might have put right is marked as it first came.
// Either way the words the app reads off the screen itself are not sent, only the pictures.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Tutor } = require('../../src/tutor/session');
const { checkChem } = require('../../src/chem/check');
const { load } = require('../../src/chem/kit');
const problems = require('./problems');
const SHOTS = path.join(__dirname, 'shots');
const REPO = path.join(__dirname, '..', '..', '..');

// A folder of someone's own problems. -> { list, wrong: what must be put right first }
async function readSet(dir) {
  const list = JSON.parse(fs.readFileSync(path.join(dir, 'problems.json'), 'utf8')), wrong = [], ids = new Set(), kit = await load();
  if (!Array.isArray(list) || !list.length) return { list: [], wrong: ['problems.json is not a list of problems'] };
  for (const [i, p] of list.entries()) {
    const say = (why) => wrong.push((p && p.id ? p.id : 'number ' + (i + 1)) + ': ' + why);
    if (!p || typeof p !== 'object' || !/^[a-z0-9][a-z0-9-]*$/i.test(p.id || '')) { say('needs an id of letters, numbers and dashes'); continue; }
    if (ids.has(p.id)) say('this id is used twice');
    ids.add(p.id);
    p.answer = [].concat(p.answer || []);
    if (!p.answer.length && !p.says && !p.verdict) say('has no key: give answer, says or verdict');
    for (const a of p.answer) { const m = kit.read(String(a)); if (!m.ok) say('the key ' + a + ' is not a structure' + (m.why ? ': ' + m.why : '')); }
    if (p.ask != null && typeof p.ask !== 'string') say('ask must be words');
    if (p.says) { try { new RegExp(p.says); } catch { say('says is not a pattern'); } }
    if (p.verdict && !['done', 'mistake'].includes(p.verdict)) say('verdict must be done or mistake');
    if (p.verdict && !p.work) say('a verdict needs work: true');
    if (!fs.existsSync(path.join(dir, p.id + '.png'))) say('has no picture ' + p.id + '.png');
  }
  return { list, wrong };
}
// Resolves links too, so a set or its results never land in the repository by a side door.
function inRepo(p) {
  let at = path.resolve(p), rest = '';
  while (!fs.existsSync(at) && path.dirname(at) !== at) { rest = path.join(path.basename(at), rest); at = path.dirname(at); }
  const rel = path.relative(fs.realpathSync(REPO), path.join(fs.realpathSync(at), rest));
  return !rel || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}

// lesson: what the tutor ended with. -> { right, why }
async function mark(p, lesson) {
  if (!lesson) return { right: false, why: 'no lesson' };
  const kit = await load(), key = (s) => { const r = kit.read(s); return r.ok ? kit.canon(r.graph) : ''; };
  const why = [];
  if (p.answer.length) {
    const got = lesson.chem ? (await checkChem(lesson.chem, { verdict: lesson.verdict })).answers.flatMap((a) => a.smiles.split('.')) : [];
    const keys = p.answer.map((a) => key(a).split('.')), there = (k) => k.every((x) => got.includes(x));
    if (!(p.all ? keys.every(there) : keys.some(there))) why.push('answer structure ' + (got.join(' / ') || 'missing') + ', wanted ' + p.answer.join(p.all ? ' and ' : ' or '));
  }
  if (p.says && !new RegExp(p.says, /\\b[RSEZ]\\b/.test(p.says) ? '' : 'i').test(lesson.answer)) why.push('answer says "' + lesson.answer + '"');
  if (p.verdict && lesson.verdict !== p.verdict) why.push('verdict ' + lesson.verdict + ', wanted ' + p.verdict);
  if (p.mechanism && !(lesson.chem && lesson.chem.mechanism.length)) why.push('no mechanism');
  return { right: !why.length, why: why.join('; ') };
}

// ask: ({ system, text, image, effort, signal }) -> the reply text
// once: no second look, so one ask for each problem.
// list, dir: someone's own problems and where their pictures are.
// done: called with every row so far after each problem, so a run that is cut short keeps them.
async function runAll({ ask, only = null, once = false, log = () => {}, done = () => {}, list = problems, dir = SHOTS }) {
  const rows = [];
  for (const p of list.filter((x) => !only || only.includes(x.id))) {
    const image = 'data:image/png;base64,' + fs.readFileSync(path.join(dir, p.id + '.png')).toString('base64');
    const closeFile = path.join(dir, p.id + '-close.png');
    const close = fs.existsSync(closeFile) ? 'data:image/png;base64,' + fs.readFileSync(closeFile).toString('base64') : undefined;
    const row = { id: p.id, asks: 0, found: [] }, started = Date.now();
    const t = new Tutor({
      settings: () => ({ level: 'college' }), front: async () => ({ title: 'Problem Set 6' }), capture: async () => ({ dataUrl: image, closeUp: close, cursor: null }),
      // When there is first something to read on the card.
      send: (channel, v) => { if (channel === 'tutor:view' && v && (v.body.length || v.lines) && row.first == null) row.first = Math.round((Date.now() - started) / 1000); },
      complete: async (r) => { if (once && r.careful) throw new Error('no second look in this run'); row.asks++; try { return await ask({ system: r.system, text: r.text, image: r.image, closeUp: r.closeUp, onDelta: (d) => { if (row.began == null) row.began = Math.round((Date.now() - started) / 1000); if (r.onDelta) r.onDelta(d); }, effort: r.careful ? 'high' : 'medium', signal: r.signal }); } catch (e) { row.error = e.message; throw e; } },
      checkChem: async (chem, o) => { const c = await checkChem(chem, o); row.found.push(c.problems); return c; }, log: (m) => { row.log = (row.log || []).concat(m); },
    });
    await (p.work ? t.check(p.ask && dir !== SHOTS ? p.ask : '') : t.help(p.ask && dir !== SHOTS ? p.ask : ''));
    Object.assign(row, await mark(p, t.lesson), { seconds: Math.round((Date.now() - started) / 1000), answer: t.lesson && t.lesson.answer, verdict: t.lesson && t.lesson.verdict, unsure: Boolean(t.lesson && /could not confirm/.test(t.lesson.check)), note: t.note && t.note.text, lesson: t.lesson });
    // The plan never answered: that says nothing about the chemistry.
    row.none = Boolean(row.error && !t.lesson);
    log((row.none ? 'NO ANSWER  ' : row.right ? 'right  ' : 'WRONG  ') + p.id + '  ' + row.seconds + ' s (began writing ' + row.began + ' s, first hint ' + row.first + ' s), ' + row.asks + ' ask' + (row.asks > 1 ? 's' : '') + (row.found[0] && row.found[0].length ? ', first look: ' + row.found[0].join('; ') : '') + (row.why ? '  ' + row.why : '') + (row.error ? '  (' + row.error + ')' : ''));
    rows.push(row);
    done(rows);
    // The next one would fail the same way.
    if (/^cli_(spend_limit|not_logged_in|unsupported|missing|too_many)$/.test(row.error)) { log('Stopped: ' + row.error + '. ' + rows.length + ' tried.'); break; }
  }
  return rows;
}

async function main() {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : ''; };
  const dir = arg('--set'), only = arg('--only') ? arg('--only').split(',') : null;
  if (process.argv.includes('--set') && !dir) throw new Error('--set needs a folder.');
  const set = dir ? await readSet(dir) : null;
  if (dir) {
    if (inRepo(dir) || (arg('--out') && inRepo(arg('--out')))) throw new Error('Keep your own problems and their results outside this repository.');
    if (set.wrong.length) throw new Error('Put these right first:\n  ' + set.wrong.join('\n  '));
    const strange = (only || []).filter((id) => !set.list.some((p) => p.id === id));
    if (strange.length) throw new Error('Not in problems.json: ' + strange.join(', '));
    if (process.argv.includes('--look')) { console.log(set.list.length + ' problems, all with a key and a picture. Nothing was asked.'); return; }
  }
  if (!process.argv.includes('--yes')) { console.error('This uses the AI plan signed in on this computer. Add --yes to go ahead.'); process.exit(2); }
  const id = ['codex', 'opencode'].includes(arg('--plan')) ? arg('--plan') : 'claude';
  const { createFinder, toolEnv } = require('../../../src/plans/find');
  const make = id === 'opencode' ? require('../../../src/plans/opencode').createOpenCodePlan : id === 'codex' ? require('../../../src/plans/codex').createCodexPlan : require('../../../src/plans/claude').createClaudePlan;
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jc-chem-'));
  const plan = make({ finder: createFinder(id), baseDir, env: toolEnv, version: '0', log: () => {}, prewarm: false, ...(arg('--model') ? { allowed: [arg('--model')] } : {}) });
  const ask = async (r) => {
    const a = await plan.ask(r.text, { system: r.system, image: r.image, closeUp: r.closeUp, onDelta: r.onDelta, model: 'careful', effort: r.effort, signal: r.signal });
    if (!a || a.error) throw new Error((a && a.error) || 'no reply');
    return a.text;
  };
  try {
    const rows = await runAll({ ask, ...(set ? { list: set.list, dir } : {}), only, once: process.argv.includes('--once'), log: console.log,
      done: (all) => { if (arg('--out')) fs.writeFileSync(arg('--out'), JSON.stringify(all, null, 1)); } });
    const answered = rows.filter((r) => !r.none);
    console.log(answered.filter((r) => r.right).length + ' of ' + answered.length + ' right, ' + (rows.length > answered.length ? rows.length - answered.length + ' got no answer, ' : '') + rows.filter((r) => r.asks > 1).length + ' needed a second look, ' + rows.filter((r) => r.unsure).length + ' said unsure');
  } finally { plan.close(); fs.rmSync(baseDir, { recursive: true, force: true }); }
}
if (require.main === module) main().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
module.exports = { runAll, mark, readSet, inRepo };
