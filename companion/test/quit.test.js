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
  assert.match(hold, /ai\.shutdown\(\);/);
  assert.doesNotMatch(hold, /app\.quit\(\)/);
});
