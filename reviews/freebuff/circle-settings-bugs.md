# Just Click: circle tool and saved settings bugs

Read-only bug hunt. No code was changed.

- Base: `just-click/make-it-ours` at `af15b8d` ("Settings test: a Mac says ENOTSUP when a folder is in the way"). Upstream moved to `62b9df9` after this branch was cut (`b26c2fa`, `4e12b56`, `62b9df9`); those commits do not touch the circle or settings files, but they add 4 lines to `companion/index.js` before the circle code, so every `companion/index.js` line below is +4 on `62b9df9`. Line numbers in this report are from `af15b8d`.
- Branch: `freebuff/circle-settings-hunt`
- Date: 2026-12-25
- Scope: Part 1, the circle tool: `companion/src/circle.js`, `companion/renderer/circle.js`, `companion/test/circle.test.js`, and where `companion/index.js` and `companion/preload.js` use them. Part 2, saved settings: `companion/src/store.js` and `companion/test/store-save.test.js`.
- Code read: the files above, plus `companion/renderer/renderer.js` (circle wiring, Esc, click-through, speech, bubbles), `companion/renderer/styles.css`, `companion/src/screen-points.js`, `companion/src/screen.js`, `companion/src/overlay-mouse.js`, `companion/src/guide/{capture-model,capture-client,marks,verify,session}.js`, `src/main-companion.js`, `package.json`, `electron-builder.companion.config.js`.
- Method: static reading of base `af15b8d`, plus small probes run in a scratch folder outside the repo: `Circle.aim` against fake OCR pages (1000 x 600), the store over a fake electron (same rig style as `store-save.test.js`), and `createScreenPoints` with two fake Mac displays. The app was not run on a Mac. Line numbers are from `af15b8d`.

Short answer: the circle's coordinates, click-through state and Stop/Pause/Off paths hold up. The real problems are in edge cases: a slanted underline, a circle that cuts through numbered lines, starting a circle while Pip is talking or listening, a spoken pick at "Which one do you mean?", a lost pointerup, a mixed-scale Mac with two displays, and ways the settings store can lose data or expose it (a plain-text downgrade and a non-atomic write). 11 bugs are below: 2 high, 7 medium, 2 low.

## Summary

| # | Bug | Part | Severity | Confidence |
|---|-----|------|----------|------------|
| 1 | Encrypted settings are replaced with plain text if encryption becomes unavailable after a good read | Settings | high | confirmed |
| 2 | Saves overwrite the settings file in place; a crash or kill mid-save loses the settings on the next start | Settings | high | confirmed |
| 3 | A slanted underline is not treated as an underline, so the words on it are not read | Circle | medium | confirmed |
| 4 | A circle through parts of numbered lines gets choices built from the whole lines, with words outside the circle | Circle | medium | confirmed |
| 5 | Starting a circle while Pip is talking leaves Pip talking over the circle | Circle | medium | confirmed |
| 6 | Starting a circle while Pip is listening does not stop the listening; the late words cancel or answer the circle | Circle | medium | confirmed |
| 7 | A spoken reply to "Which one do you mean?" is saved as the question and sent to the model after the click | Circle | medium | confirmed |
| 8 | A stroke whose pointerup is lost holds the mouse with no timeout; pointercancel leaves the dim and click capture on for up to 20 s | Circle | medium | confirmed |
| 9 | Settings are decrypted with the synchronous safeStorage API on the main thread at startup, which can block on a macOS Keychain prompt | Settings | medium | suspected |
| 10 | Pip's ring for a circle answer lands on the wrong display on a Mac with a Retina display and a 1x display | Circle | low | confirmed |
| 11 | On a Mac with a locked Keychain, first-run and legacy plain-text saves fall back to plain text instead of waiting | Settings | low | confirmed |

Counts: high 2, medium 7, low 2.

---

## 1. Encrypted settings are replaced with plain text if encryption becomes unavailable after a good read

**Severity:** high

**File and line:** `companion/src/store.js:292-310` (`save`): the guard is line 296, the plain-text write is lines 303-305. `sealed` is only set in `load()` at line 242 (on a failed read) and cleared in `reopen()` at line 274 and `save()` at line 307. `getSettings`/`setSettings` are at lines 323-328.

**Steps:**
1. Start Just Click when the settings file is encrypted and the Keychain is available, so `load()` reads it and `sealed` stays `false`.
2. Without restarting the app, let encryption become unavailable (on a Mac the Keychain locks while the app runs; or Electron's `isEncryptionAvailable()` starts returning `false` for the rest of the run).
3. Change any setting (or type an API key).

**What happens:** `save()` calls `reopen()` (it returns at once because `sealed` is `false`), skips the guard at line 296, sees `safeStorage.isEncryptionAvailable() === false` at line 299, and writes the whole in-memory `data` as plain JSON at line 304. There is no error and no message (`saveError()` stays empty). The settings file, including any saved API keys, is now readable in any text editor. Probe with the store's fake-electron rig: a good read of an encrypted file, then availability off, then `setSettings({ tasks: true })` rewrote the file as plain JSON with the stored key in clear.

**What should happen:** a file that was loaded as encrypted must stay encrypted. If encryption is unavailable, the save is refused or held, the file on disk is untouched, and the person is told it was not saved. The plain-text branch is only for a file that is known to be plain text (first run, or a legacy plain-text file).

**Suggested fix:** remember that the file is encrypted (set a flag when an encrypted file is read and/or check the file on disk) and refuse the write whenever that flag is set and `safeStorage.isEncryptionAvailable()` is false; allow the plain-text branch only when the file on disk is not encrypted.

**Confirmed by reading the code.**

---

## 2. Saves overwrite the settings file in place; a crash or kill mid-save loses the settings on the next start

**Severity:** high

**File and line:** `companion/src/store.js:292-310`: writes at lines 301 and 304 (`fs.writeFileSync(FILE, ...)`, no temp file, no fsync, no backup). `keepUnreadable` is lines 283-290. The failed read is `load()` lines 236-246, and the first save after it is `setSettings` line 328.

**Steps:**
1. Change any setting, and have the app killed (Force Quit), crash, lose power, or hit a full disk while `fs.writeFileSync` is writing (it truncates the file before it writes the new bytes). A normal quit waits for the synchronous write, but the bytes are not flushed with fsync, so a power loss soon after a save can also leave the file empty or torn.
2. Start the app again. `load()` cannot parse the torn or empty file (lines 236-246): it runs on the defaults, with only a log line.
3. Change any setting. `save()` copies the torn file to `companion-settings.json.unreadable-<time>` (lines 283-290) and writes defaults plus that one change over `companion-settings.json`.

**What happens:** every other setting (plan, API keys, switches, vault path, and so on) is gone from the live file. Only the torn `.unreadable-*` copy holds what was left of it, and nothing reads that copy or offers it back. Probe: starting from a truncated file, `setSettings({ tasks: true })` left the main file with defaults and `plan` empty; the only other file was the `.unreadable-*` copy.

**What should happen:** a save replaces the file in one step (write a temp file in the same folder, fsync, rename it over the original), so a crash, a kill or a power loss leaves either the old file or the new one, never a torn file. The last good file should be kept as a backup and used in `load()` before defaults when the main file cannot be read.

**Suggested fix:** write to `FILE + '.tmp'`, call `fs.fsyncSync` on it, then `fs.renameSync` it over `FILE`; keep the previous good file as `.bak` and fall back to it in `load()` before starting on defaults.

**Confirmed by reading the code.**

---

## 3. A slanted underline is not treated as an underline, so the words on it are not read

**Severity:** medium

**File and line:** `companion/src/circle.js:92` (`aim`): `const reach = drawn.h * 3 < drawn.w / aspect ? grow(...) : drawn;`. `aspect` is width / height (default 1.6). `drawn.w` is in screen-width fractions and `drawn.h` in screen-height fractions.

**Steps:**
1. On a page with a line of text (for example "Find the slope please" on a 1000 x 600 screen), draw a straight stroke under the words that is not perfectly level: rising or falling by more than about 7 degrees at 16:10 (for example 35 px of rise over 250 px).
2. Let go of the mouse.

**What happens:** the test at line 92 is false (35 px rise: 0.0583 * 3 = 0.175, while 0.25 / 1.667 = 0.15), so the stroke is not treated as a flat underline and the 3% upward reach that adds "the words standing on it" is skipped. No word centre falls inside the stroke's own box, so `aim` returns `words: false`, text empty, label "this part of your screen". `circleDone` then finds ink in the box (the stroke itself) and treats the underline as a picture: the question goes with no words. Probe: 35 px drift gave `{ words: false, text: "" }`; a 20 px drift on the same stroke gave the whole line. The current test in `circle.test.js:47-50` only uses a perfectly level line, where `drawn.h` is 0, so it passes either way.

**What should happen:** the flat test is a physical one: height x 3 < width. In these units that is `drawn.h * 3 < drawn.w * aspect` (a rise/run up to 1/3, about 18 degrees). A straight underline under words should read the words above it. At 16:10 the current code only accepts a rise/run below 1/(3 * aspect^2), about 0.12 or 7 degrees.

**Suggested fix:** replace `drawn.w / aspect` with `drawn.w * aspect` on line 92. (With a scratch copy of `circle.js` patched this way, the 35 px stroke read "Find the slope please" and the flat-line case still reads its words.)

**Confirmed by reading the code.**

---

## 4. A circle through parts of numbered lines gets choices built from the whole lines, with words outside the circle

**Severity:** medium

**File and line:** `companion/src/circle.js:102-116` (`found`): `starts` at line 106 tests `problemNumber(o.l.text)` against the whole OCR line; `mine` at line 112 and the choices at lines 108-117 use `o.l.text` and `o.l.box` (the full line box and full line text). The choices become the "Which one do you mean?" dialog in `companion/index.js:7315-7318`.

**Steps:**
1. Show a page with numbered lines, for example "3. Solve x + 4 = 9" and "4. Find the slope" on the lines below each other.
2. Draw a circle that cuts through the ends of two numbered lines, for example around only "= 9" and "slope" (the numbers "3." and "4." are outside the circle).
3. Let go. If the dialog appears, pick one of the choices.

**What happens:** `pick()` keeps only the words inside the loop, and the overall `text`/`label` use only those ("= 9\nslope"). But `found()` tests `problemNumber()` on the full OCR line, so both lines count as numbered problem starts even though the numbers are outside the circle. The choices then use the full line: the dialog offers "Number 3: Solve x + 4 = 9" and "Number 4: Find the slope" with boxes over the whole lines. Picking one sets `sel.text` to those full lines, which `askText` then sends as "Words read inside the circle", and `sel.box` to the full-line box, which is what the close-up shows. Probe: circling only the tails produced exactly those two choices with `t: "3. Solve x + 4 = 9"` and `t: "4. Find the slope"`, and choice boxes from x = 0.10 (the start of the line) to 0.30.

**What should happen:** only the circled words define a problem. A line is a numbered start only when its number word is inside the circle, and each choice's label, text and box are built from the words inside the circle (the rest of the line may be used for layout, not as content sent to the model).

**Suggested fix:** in `found()`, derive `starts` from the inside words (`problemNumber(o.text) != null`) and build each choice's label and text from `o.text` and its box from the union of the inside word boxes (`union(o.ws)`), extending the box only as lines 115-117 already do for the graph area.

**Confirmed by reading the code.**

---

## 5. Starting a circle while Pip is talking leaves Pip talking over the circle

**Severity:** medium

**File and line:** `companion/index.js:7245-7255` (`circleStart` calls `guide.dismiss('circle')` and `guideDismiss('circle')`, never `hushSpeech`); `guideDismiss` is `companion/index.js:7106-7117`; the renderer's `guide:done` handler is `companion/renderer/renderer.js:3906-3918` (`onGuideDone` does not call `stopSpeaking`; `hideBubble` at 2666-2674 does not stop speech either). Compare `dismissGuide` at `companion/renderer/renderer.js:2811-2813`, which does call `stopSpeaking`. `circle-again` at `companion/index.js:7343` goes through the same `circleStart`.

**Steps:**
1. Ask something by voice and let Pip read the answer out loud.
2. While Pip is still reading, press Control+Shift+T (or, on a circle answer that is being read, click "Circle something else").
3. Draw the circle and ask the circle question by voice (talk key or open mic), or type it.

**What happens:** the bubble hides and the circle layer opens, but the speech keeps playing over the dimmed screen. The old answer is only cut when the new answer's `say()` runs. If the person asks the circle question by voice, the microphone hears Pip's voice as well; `heardBack` only filters the short acknowledgement lines (`companion/src/voice/lines.js:38-42`; it never matches a spoken answer), so the echo is not filtered out. If the circle question is typed, the new answer is not spoken either (`speak` is only set for voice asks, `companion/index.js:7393`), so the old speech runs to its end.

**What should happen:** opening a circle stops Pip's speech first, exactly as `dismissGuide` does for a dismissed bubble.

**Suggested fix:** call `hushSpeech('circle')` in `circleStart()` before `guideDismiss('circle')` (it is already defined and used by `stopEverything`), or make `guideDismiss` hush speech when the reason is a new ask or a circle.

**Confirmed by reading the code.**

---

## 6. Starting a circle while Pip is listening does not stop the listening; the late words cancel or answer the circle

**Severity:** medium

**File and line:** `companion/index.js:7245-7255` (`circleStart` does not call `pttCancel()` and does not bump `stopSeq`); `pttStop` is `companion/index.js:5204-5263` (`seq = stopSeq` is taken after the key comes up, transcription is awaited, `routeUtterance` is called at line 5262); the circle branch of `routeUtterance` is `companion/index.js:6413-6420`; `answerCircle` stores a question said too early at `companion/index.js:7358-7364`. On a Mac without the probe, the talk key toggles listening on and off (`companion/index.js:5141-5144`).

**Steps:**
1. Press the talk key once so Pip is listening (Mac toggle, or open mic is on).
2. While Pip is listening, press Control+Shift+T and draw the circle.
3. Stop the listening (press the talk key again, or just finish the utterance) while the circle is still being drawn, or after the stroke is done.

**What happens:** the listening session is still running; only the Knot state is cleared (`circleDraw` sends `guide:state null`, line 7287). When the words arrive, `routeUtterance` handles them like this:
- If the circle is in `opening` or `drawing` (not in `circleWaiting()`), line 6420 runs `guideDismiss('new ask')`: the new circle is ended and its selection cleared, and the old words go on to be routed as an ordinary ask with no picture.
- If the circle is in `aiming`, `choosing` or `ready`, lines 6416-6417 take those same words as the circle's question (`answerCircle` keeps them in `sel.pending` at line 7362, or asks at once when `ready`), so the question is whatever was said before the circle was opened.

**What should happen:** pressing the circle keys cancels an active talk session, and a transcription that was already in flight is dropped instead of cancelling or answering the new circle.

**Suggested fix:** in `circleStart()`, after the busy checks, call `pttCancel()` and bump `stopSeq` (or record the circle's start time and have `routeUtterance` ignore voice words whose capture began before it).

**Confirmed by reading the code.**

---

## 7. A spoken reply to "Which one do you mean?" is saved as the question and sent to the model after the click

**Severity:** medium

**File and line:** `companion/index.js:7244` (`circleWaiting()` includes `'choosing'`); `companion/index.js:7315-7318` (sets stage `'choosing'` and sends a bubble whose choices are click-only buttons, `circle-pick:<n>` at 7344-7346); `companion/index.js:6416-6417` (any voice words while `circleWaiting()` go to `answerCircle`); `companion/index.js:7361-7362` (`answerCircle` stores them in `sel.pending` while the stage is `'aiming'` or `'choosing'`); `companion/index.js:7331` (`circleReady` then answers with that pending text).

**Steps:**
1. Draw a circle that holds two or more numbered problems, so the bubble "Which one do you mean?" appears.
2. Answer by voice, for example "number three" or "the first one".
3. Click the choice you meant (or say the question again, then click).

**What happens:** the spoken reply is not taken as a pick: nothing selects a choice, the bubble does not change, and the words are stored in `sel.pending` as if they were the question. When a choice is clicked, `circleReady()` finds the pending text and calls `answerCircle('number three', 'voice')` at line 7331, so the model gets `Question: number three` about the picked problem. If the person says "number three" and then says nothing else, the dialog simply waits, and every further utterance overwrites `pending` the same way.

**What should happen:** while the stage is `'choosing'`, a spoken "number N", "the first one" or "all of it" (or just the number) picks that choice, the same as clicking it; words that are a real question (said before the choices appeared) still wait as the question for the picked choice. The bubble should say that a choice can be clicked or named.

**Suggested fix:** in `answerCircle()`, before storing `pending` while `sel.stage === 'choosing'`, match the words against `sel.choices` (number words, "first/second/...", "all of it") and call `circleReady(sel, sel.choices[i])` on a match; only store `pending` when the words are not a pick.

**Confirmed by reading the code.**

---

## 8. A stroke whose pointerup is lost holds the mouse with no timeout; pointercancel leaves the dim and click capture on for up to 20 s

**Severity:** medium

**File and line:** `companion/renderer/circle.js:56` (`pointercancel` handler sets `held = null; draw([]); wait();` but never calls `rest()`), lines 65-71 (`down` clears the idle timer at line 68 and never re-arms it), line 64 (`wait` is the only timeout), line 88 (`rest`). The click capture is `overUIAt` in `companion/renderer/renderer.js:1326` and `.drawing` in `companion/renderer/styles.css:1049`.

**Steps:**
- A: Press Control+Shift+T, press the mouse button on the page and drag; let the stroke end without a `pointerup` reaching the layer (for example `setPointerCapture` throws, as the comment on line 70 expects, and the button is released outside the overlay window; the window covers the work area only, so the Dock and menu bar are outside).
- B: Any system pointer cancel while drawing (`pointercancel`).

**What happens:** A: `drawing` stays true, so `.drawing` keeps the dim and `pointer-events: auto`, and `overUIAt` keeps the overlay taking every click. `held` stays set, so further pointer downs are ignored (line 66), and the idle timer was cleared at line 68 and never re-armed: the circle holds the mouse with no timeout until Esc or the hotkey is pressed. B: after `pointercancel` the layer removes the stroke and re-arms the 20 s timer but does not leave the drawing state, so the dim and click capture stay for up to 20 s with the "Circle one thing" hint showing.

**What should happen:** the layer always leaves the drawing state when the pointer is gone. The timeout should not be dropped for the whole stroke, and a lost capture or a missing pointerup should end the stroke.

**Suggested fix:** in the `pointercancel` handler call `rest()` as well (and `wait()`), and in `down()` re-arm a watchdog or listen for `lostpointercapture` (and `blur`) so a stroke without a pointerup restores `drawing = false` and the idle timer.

**Confirmed by reading the code.**

---

## 9. Settings are decrypted with the synchronous safeStorage API on the main thread at startup, which can block on a macOS Keychain prompt

**Severity:** medium

**File and line:** `companion/src/store.js:212-246` (`load()` calls `safeStorage.decryptString` at line 232 and `safeStorage.isEncryptionAvailable` indirectly through `reopen`/`isSealed`); `readSettingsFile` at lines 202-208; `reopen` at lines 267-281; `getSettings` at lines 323-327; `save` at lines 299-300. At boot, `load()` is first reached through `companion/index.js:7583` (`routeLog(store.statusLine())`).

**Steps:**
1. On a Mac, start Just Click while the login Keychain is locked, or while macOS wants to ask the person to allow Keychain access for Just Click (for example after an app update, or with a build whose signature changed: Electron's docs say an app without a consistent signature can be asked again on every update).
2. Just Click starts without a window, and the first settings read runs `safeStorage.decryptString()` synchronously in the main process.

**What happens:** Electron's docs for `safeStorage` say that on macOS access to the system Keychain is required and these synchronous calls can block the current thread to collect user input. Because the call is on the main process thread, the app cannot show a window or handle any event until the dialog is answered. If nobody is there to answer it, or the prompt cannot be shown on a locked screen, Just Click is stuck at startup instead of coming up on defaults or waiting. The existing locked-Keychain handling in `store.js` only works when the call throws; a blocking call never reaches it.

**What should happen:** a locked or unavailable Keychain is treated as "try again later", as the `sealed` / `pending` code already intends, and the window comes up while the read waits.

**Suggested fix:** move the Keychain read off the startup path and off the main thread's blocking call (the async `safeStorage` API where the bundled Electron has it; the synchronous API is deprecated since Electron 45), or at least run the first decrypt after the window is shown and only when a prompt can be answered.

**Suspected.** This is from Electron's documented macOS behavior; it was not reproduced here (this hunt ran on Linux).

---

## 10. Pip's ring for a circle answer lands on the wrong display on a Mac with a Retina display and a 1x display

**Severity:** low

**File and line:** `companion/index.js:3212-3217` (`physRectToWindow` calls `screenPoints().screenToDip(pt)` with no display to prefer); the guide dependencies pass the display at `companion/index.js:4761-4762`; `circleMark` uses the helper at `companion/index.js:7397-7404` (line 7403); the Mac mapping and the `prefer` parameter are in `companion/src/screen-points.js:30-41` (the comment there describes this exact overlap).

**Steps:**
1. Mac with the built-in Retina display (scale 2, 1512 x 982 points) as the main display and a second display (scale 1) to its right; the overlay is on the second display.
2. Circle something on the second display and ask a question.
3. The answer includes a short `mark` (Pip copies a piece of the answer to ring it).

**What happens:** the ring's physical rect (pixels of the second display's capture) is converted with `screenToDip` and no `prefer`. `screenToDip` falls back to the first display whose physical range holds the point (`screen-points.js:37`). The Retina display's physical range (0 to 3024 px) overlaps the second display's point range (1512 and up), so a mark in the left part of the second display is mapped as if it were on the Retina display: half size and shifted left. Probe with these displays: a mark 300 points into the second display mapped to `{ x: -606, y: 100, w: 60, h: 15 }` in the overlay window (outside the window, so clipped) instead of `{ x: 300, y: 200, w: 120, h: 30 }`. The answer text, speech and bubble are unaffected; only the ring is misplaced or invisible.

**What should happen:** the ring lands on the words, as guide marks do through the dependency at line 4762.

**Suggested fix:** give `physRectToWindow` an optional display preference and pass `sel.capture.display` from `circleMark` (on macOS; the same display the pixels were read from). Other marks that map capture pixels (for example line 4395) need the same argument.

**Confirmed by reading the code.** Note this helper is shared with other marks, so the same ring may be misplaced outside the circle flow.

---

## 11. On a Mac with a locked Keychain, first-run and legacy plain-text saves fall back to plain text instead of waiting

**Severity:** low

**File and line:** `companion/src/store.js:298-305` (`save`): the plain-text branch is lines 302-305, chosen only on `safeStorage.isEncryptionAvailable()`; there is no platform or backend check. The header comment at lines 2-4 says the store falls back to plain text only where no system encryption exists (some Linux).

**Steps:**
1. On a Mac whose login Keychain is locked (so `safeStorage.isEncryptionAvailable()` returns `false`), start Just Click when `companion-settings.json` does not exist yet (first run, or the file was removed) or is an old plain-text file.
2. Change any setting, or type an API key in Settings, while the Keychain is still locked.

**What happens:** `save()` takes the plain-text branch on a Mac. The settings file is created as plain JSON (one log line, "encryption is not available: saving as plain text"), and if the person types an API key before the Keychain unlocks, the key is written to disk in clear text. On a later start with an unlocked Keychain, `load()` treats the file as legacy plain text and re-saves it encrypted, so it eventually heals; until then it stays plain.

**What should happen:** plain text is only for platforms where no system keychain exists (on Linux, `safeStorage.getSelectedStorageBackend() === 'basic_text'`, per Electron's docs). On macOS and Windows an unavailable Keychain is "locked for now": hold the changes in `pending`, refuse the write, tell the person, and save when encryption is available.

**Suggested fix:** allow the plain-text branch only when `process.platform === 'linux'` and `safeStorage.getSelectedStorageBackend() === 'basic_text'`; otherwise throw as the sealed path does at line 296 so the change stays in `pending` and is retried.

**Confirmed by reading the code.** The trigger uses the project's own locked-Keychain model (see the test "a locked Keychain never puts plain text over encrypted settings").

---

## Checked and not listed

- **Hotkey pressed twice or repeated.** `circleStart` ignores a second press within 700 ms (`companion/index.js:7247-7249`), the same keys during drawing cancel the circle by design (line 7251), and a press while an answer is running is refused with "Still working on the last one." (line 7252). A press during the answer bubble starts a fresh circle (which then hits bug 5 if the answer is still being spoken).
- **Clicks after a stroke, cancel or answer.** `circleDraw` takes the mouse (`overlayMouse.set(false)`, line 7288), and the 120 ms cursor probe (`companion/index.js:7547-7560`, `renderer.js:1360-1368`) hands it back as soon as `drawing` is false, because `overUIAt` only blocks for the drawing layer (`renderer.js:1326`) and the finished layer is `pointer-events: none` (`styles.css:1048`).
- **Stop, Pause, Off.** All three end in `stopEverything` (`companion/index.js:2222-2243`; Off and Pause go through `disableCompanion` at 2304-2305), which calls `guideDismiss`; `guideDismiss` sends `circle { type: 'end' }` (line 7115) and the renderer removes the layer (`renderer.js:465`). Off and Pause also destroy the window.
- **Esc.** While the circle is drawing, choosing or waiting for the typed question, the renderer's Esc sends `circle-cancel` (`renderer.js:1300`, `index.js:7342`) and it is accepted; while Pip is thinking, reading or speaking, the global Esc shortcut registered by `armEsc` (line 7010) is held by `escBusy` and runs `stopEverything`. While a selection exists the global Esc also stays registered (`releaseEsc`, lines 7027-7029). Caveat: this holds only if `globalShortcut.register('Escape')` succeeded (`armEsc` stores the result in `harness.esc` and does not log a failure); with no global Esc, the only Esc path left during the `'asked'` stage is the renderer's `circle-cancel`, which `circleAction` refuses while the stage is `'asked'` (line 7342).
- **Two copies of the app.** `src/main-companion.js:22` calls `app.requestSingleInstanceLock()` after setting the user data folder from `--data-dir`/`NUS_COMPANION_DATA_DIR` (lines 16-21) and before requiring the store (line 39); a second copy on the same profile quits at once. The packaged entry is the same file (`package.json:5`, `electron-builder.companion.config.js:42`).
- **Locked Keychain at start, encrypted file.** The `sealed` / `pending` path does not overwrite the file, merges later changes on top after the 5 s retry (`getSettings`, lines 323-327), and is covered by the existing tests.
- **Damaged encrypted file with encryption available.** `keepUnreadable` copies the file aside before the first save, and a failure to copy stops the save (tested). Not listed as a bug; it is the intended behaviour.
- **Zoom.** The bundled renderer reports zoom level 0 (`renderer.js:4000`), so the CSS-pixel to DIP conversion in the circle path (`done` in `renderer.js:455`, `markRect` at 425) has no zoom mismatch today.
- **Circle coordinates on a second display or a notch window.** `circleFraction` and `circleWindowRect` (`index.js:7292-7293`) use the overlay window bounds and the captured display's bounds; both are in DIPs. Notch mode only widens the window to `display.bounds` (`index.js:282`).
- **Whole screen / full-screen app.** On macOS the overlay is created with `setAlwaysOnTop(true, 'screen-saver', 1)` and `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })` (`index.js:460-461`), and `restoreTopmost` (`index.js:7516-7536`) puts it back on top when it is not; the capture is of the same display the overlay is on (`knotDisplayId`).
- **Tiny circle, edge circle, very large circle.** Probes: a tiny loop over blank space returns `words: false` and a small box (then the ink test decides between "Nothing there to read" and a picture); a loop off the top-left edge clamps to the screen and reads the clipped words; `layout()` caps the close-up at 600 px high and the screen at 1280 px wide.

Baseline on base `af15b8d` (node v24.22.1): `node --test companion/test/circle.test.js` passes 15 of 15, and `node --test companion/test/store-save.test.js` passes 10 of 10 (the store test carries its own fake-electron rig, so it runs without electron installed).
