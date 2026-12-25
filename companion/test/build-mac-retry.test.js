// The Mac build asks for a Mac again when GitHub has none, and never hides a real failure.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wf = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'build-mac.yml'), 'utf8').replace(/\r\n/g, '\n');
const job = (name) => { const at = wf.indexOf(`\n  ${name}:\n`); assert.notEqual(at, -1, name); return wf.slice(at + 1).split(/\n(?=  \S)/)[0]; };
const TRIES = ['mac', 'mac-2', 'mac-3', 'mac-4'];

test('a later try runs only when no Mac took any earlier one', () => {
  TRIES.slice(1).forEach((name, i) => {
    for (const earlier of TRIES.slice(0, i + 1)) assert.ok(job(name).includes(`needs.${earlier}.outputs.picked_up != 'true'`), `${name} looks at ${earlier}`);
    assert.match(job(name), /steps: \*mac-steps/, 'the same steps');
  });
});

test('the first step says a Mac took it, the last that everything passed, and only that passes the run', () => {
  const steps = job('mac').split('\n      - ').slice(1);
  assert.match(steps[0], /id: picked_up/);
  assert.match(steps[steps.length - 1], /id: built/);
  for (const name of TRIES) {
    assert.match(job(name), /continue-on-error: true/);
    assert.ok(job('result').includes(`needs.${name}.outputs.built`), `result looks at ${name}`);
  }
  assert.match(job('result'), /if \[ "\$BUILT" = true \]; then[^\n]*exit 0; fi\n[\s\S]*exit 1/);
});
