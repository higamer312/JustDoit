# Just Click: stop bugs

Read-only bug hunt. No code was changed.

- Base: `just-click/make-it-ours` at `2160546` ("First Mac run: see the screen switch without a restart, notice an updated Codex, update packages")
- Branch: `freebuff/stop-bug-hunt`
- Date: 2026-12-25
- Scope: the Stop button, the global Esc shortcut, Pause, Off, and the other paths that call `stopEverything` (tray menu Stop, dashboard Stop, Hide now, spoken "stop"). Also checked what happens after those actions, and what "clicking away" does.
- Code read: `src/ai.js`, `src/claude-pool.js`, `src/plans/claude.js`, `src/plans/codex.js`, `src/plans/opencode.js`, `companion/index.js`, `companion/renderer/renderer.js`, and the helper modules named below.
- Method: static reading only. The app was not run. Line numbers are from base `2160546`.

Short answer: the core model abort path is sound, but Stop is not instant everywhere. Several paths do not check the stop state, start a new model call after Stop, or send speech after the hush. 14 bugs are below.

Shared root cause for bugs 1, 2, 3, 10 and 13: `answerPlain` guards late output with `speechStoppedAt > t0` (`companion/index.js:6545,6563`) and `planLlm` captures `born = stopSeq` when it is built (`companion/index.js:3999-4007`). Both checks work for a Stop that happens **during** a call. They cannot see a Stop that happened **before** the call or the plan object was made. So any path that awaits something else first and then builds the plan, or starts a new answer, runs normally after Stop.

## Summary

| # | Bug | Trigger | Confidence |
|---|-----|---------|------------|
| 1 | Page reading ignores Stop, then asks the AI and speaks; Off/Pause fallback captures the screen | Stop, Esc, Off, Pause | high |
| 2 | Rewrite ignores Stop during the selection read, then calls the AI and pastes into the app | Stop, Esc | high |
| 3 | Careful "whole press" re-listen routes the ask after Stop | Stop, Esc | high |
| 4 | "Assignment mode off." is spoken after Stop | Stop button, tray, dashboard, Hide now | high |
| 5 | Spoken "stop" skips `stopEverything` while assignment mode is on | spoken "stop" | medium |
| 6 | Dictation can still paste and say "Typed." after Stop | Stop button, tray, dashboard | medium |
| 7 | Hands says "Okay, stopped." after Stop when the task came from voice | Stop button, tray, dashboard, Hide now | medium |
| 8 | Routine offer bubble and voice still fire after Stop | Stop button, tray, dashboard | medium |
| 9 | Reflex actions already in flight are not stopped | Esc (while key held), tray, dashboard | medium |
| 10 | Late answer after Stop during the reflex decision | Stop, tray, dashboard | medium |
| 11 | Ctrl+Shift+T selection after Stop opens the composer, takes focus and re-arms Esc | Stop, Esc | medium |
| 12 | A due reminder retry fires after Off, Pause or Stop | Off, Pause, Stop | medium |
| 13 | Clicking the Knot while the guide is reading or thinking does not abort the model call | Knot click | medium |
| 14 | Stop does not cancel warm-up, so a model process can start after Stop | Esc, tray, dashboard | low |

---

## 1. Page reading ignores Stop, then asks the AI and speaks; Off/Pause fallback captures the screen

**File and line:** `companion/index.js:6683-6705` (`answerPage`): awaits the window read at 6691-6696, `finally` at 6698, then `await answerPlain(...)` at 6703; no stop check. `companion/index.js:6425-6427`: when `answerPage` returns false, `.then` starts `getGuide().start(...)`. `companion/index.js:6544-6564`: `answerPlain` sets `t0` at 6545 and builds `llm = guideLlm()` at 6553 after the stop, so the guard at 6563 is false and `born` at 4000 equals the current `stopSeq`. `companion/index.js:2205-2208`: `stopEverything` only aborts calls that are already running. Off/Pause: `companion/index.js:2279-2298` (`setAnswersEnabled(false)` at 2282, `win.destroy()` at 2297-2298); `src/ai.js:163` (`complete` returns `{error:'off'}` at once); `companion/src/guide/session.js:152-185` (`start` → `begin` → snapshot, and `answerScreen` for the answer path).

**What the user would see:** Stop or Esc cuts the voice at once, but the window text read keeps going. When it ends, Just Click sends a fresh request to the model; the answer bubble appears later and, for a voice ask, is read out loud. New asks get "Still working on the last one." while `state.busy` is held (`6685-6686`, `6572`; the renderer text is at `companion/renderer/renderer.js:1016`). On Off/Pause the AI part is refused and the window is destroyed, so there is no answer or bubble; but if the window gives no text, `answerPage` returns false and the caller at 6427 starts `getGuide().start(...)`, which takes a screen capture after Off/Pause.

**Exact steps:**
1. Open a window with readable text.
2. Say or type "read this page aloud". This always uses `answerPage` (`screenAsk('read this page aloud')` gives `{mode:'read', page:true}`). "Summarize this page" also uses it when Draw on the screen is off (`6423`).
3. While the Knot shows the reading state, press Esc or the Stop button (or turn Off/Pause).
4. Stop/Esc: wait for the window read to finish; the answer appears and (voice ask) is spoken after the stop. Off/Pause: the screen capture fallback starts after Off/Pause.

**Confidence:** high.

---

## 2. Rewrite ignores Stop during the selection read, then calls the AI and pastes into the app

**File and line:** `companion/index.js:6635-6666` (`rewriteSelection`); `llm = guideLlm()` is inside `complete` at 6647, after the selection read; `paste` at 6656; the "Rewritten." bubble at 6666. `companion/src/rewrite.js:76-105`: `read()` at 78, `complete()` at 83, `still(sel)` at 89-92, `paste()` at 95; no stop check. `companion/index.js:6612-6618` (`selectionStill` checks only the foreground window and the selected text). `companion/index.js:3999-4007` (`born` is captured after the stop).

**What the user would see:** Stop cuts voice and removes the Stop button, but the selection read continues. When it finishes, `guideLlm()` is built fresh, so the request runs. The rewritten text is pasted into the user's app through `getHands().request('keys.text', ...)` (6656), and "Rewritten. Ctrl+Z puts it back." appears after Stop. If the stop was Off/Pause, the AI call returns `off`, so the paste does not happen, but `state.busy` is still held for the whole read (`6639`, `6659`) and new asks are refused.

**Exact steps:**
1. Select a paragraph in an editor or browser text field.
2. Say or type "make this friendlier" (or "fix my grammar", "rewrite this", "make it shorter").
3. While the Knot shows "reading" (before "thinking"), press Stop or Esc.
4. Wait. The model runs after Stop and the selection is replaced.

**Confidence:** high.

---

## 3. The careful "whole press" re-listen routes the ask after Stop

**File and line:** `companion/index.js:4946-4957` (`hearWholePress` waits for `whole()` at 4953, then calls `routeUtterance` at 4957 with no stop check). `companion/index.js:5149-5188` (`pttStop` takes `seq = stopSeq` at 5175, flushes at 5185, checks at 5186, then calls `await hearWholePress(pcm, press)` at 5187; the next check is at 5188, after the words are already routed). `companion/index.js:2222-2232` (`pttCancel` returns at 2225 because `ptt.held` was set to false at 5154). The flush path has the same gap: `joinFinal` at `4906-4930` routes with no stop check while `getListener().flush()` is awaited at 5185.

**What the user would see:** Stop or Esc during "transcribing" cuts the voice, but the held words are still sent when the second transcription ends. "Type ..." types text into the focused app after Stop; "remember ..." saves a note; "search ..." runs the search; other asks start an answer after Stop.

**Exact steps:**
1. Hold the talk key (Ctrl+Win).
2. Say "type hello world" (or "remember I parked on level 3", or "search for cats").
3. Let go of the key.
4. While the Knot shows "transcribing" (the careful second listen takes about 1.2 s), press Stop or Esc once.
5. Wait about 1-3 seconds. The text is typed, the note is saved, the search runs, or the answer starts after Stop.

**Confidence:** high.

---

## 4. "Assignment mode off." is spoken after Stop

**File and line:** `companion/index.js:2206` (`hushSpeech(why)` runs first), `2215` (`assignmentOff()` runs after it). `companion/index.js:4212` → `companion/src/guide/assignment.js:137-153`: `stop()` sends `guide:hint` with `speak: 'Assignment mode off.'` at 152. `companion/renderer/renderer.js:2837` and `2854`: the `guide:hint` handler calls `say(p.speak)`. The Stop button (`companion/index.js:2681`, renderer `3101-3104`), tray menu Stop (`2398`), dashboard Stop (`7254`) and Hide now (`2236`) do not send `stop:all`. Only the Esc path does: `companion/index.js:6784` calls `stopEverything('esc')` and then `send('stop:all', {})`, which makes the renderer call `stopHere` again (`renderer.js:3105`).

**What the user would see:** With assignment mode on, Stop button, tray Stop, dashboard Stop or Hide now cuts the current speech and then Pip says "Assignment mode off." out loud. With Ctrl+Shift+X (Hide now) the window is hidden but the renderer is still alive, so the line is heard from a hidden window. Only the Esc key avoids it. (Spoken "stop" is a separate bug, see 5.)

**Exact steps:**
1. Say "assignment mode" to turn it on.
2. Press the Stop button beside the Knot (or tray menu → "Stop what it is doing", or Home → Stop, or Ctrl+Shift+X).
3. You hear "Assignment mode off." after the stop.

**Confidence:** high.

---

## 5. Spoken "stop" skips `stopEverything` while assignment mode is on

**File and line:** `companion/index.js:6224-6227`: the dismiss check that calls `stopEverything('voice')` is skipped when `assignment.isOn()` (the comment says assignment mode reads "stop" itself). `companion/index.js:6272-6273` sends it to `assignmentRoute`; `companion/index.js:4250-4252` and `4268-4270` return false when the router passes it on (`unknown` while assignment is on; `not_for_me` outside the open mic; `next`/`back`/`done` when the tutor is not showing), and `4268` returns true and does nothing for `not_for_me` with the open mic. `companion/index.js:6306` then goes to `routeUtteranceSlow`; its dismiss branch (`6354-6364`) only calls `assignment.hide()`, `guide.dismiss('voice')`, `guideDismiss('voice')` or `restoreKnotState()`, and never `stopEverything`. `companion/src/guide/assignment.js:612-618` (`hide()` only hides the card and does not abort the request). `companion/src/guide/session.js:249-260` (dismiss has no abort) and `companion/renderer/renderer.js:3863-3875` (`onGuideDone` only hides the bubble and rewinds; it does not call `stopSpeaking`).

**What the user would see:** With assignment mode on, saying "stop" does not run the normal stop: `stopAnswers`, `hushSpeech`, dictation cancel and task cancel are skipped. If the assignment router passes the word on, a guide answer can keep being read out loud (dismiss sends `guide:done`, and `onGuideDone` does not stop speech), the guide's model request keeps running, and speech from other paths is not hushed. If the assignment card is showing, `assignment.hide()` only hides the card and does not stop its work. With the open mic on and a `not_for_me` result, nothing stops at all.

**Exact steps:**
1. Turn assignment mode on ("assignment mode").
2. Ask "where is the file menu" (starts a guide) or "walk me through this problem" (starts the card), and let it start speaking or working.
3. Say "stop".
4. If the assignment router does not take the word (Jev is off, slow or returns `not_for_me`; or the card is hidden so `done` returns false), the voice can keep reading and the request keeps running. Compare with the Stop button, which stops it.

**Confidence:** medium. The code skips `stopEverything` for this case; the visible result depends on the router result.

---

## 6. Dictation can still paste and say "Typed." after Stop

**File and line:** `companion/index.js:2208` (`dict.n++; dictStop('cancel')`). `companion/index.js:5354-5355`: `dictStop` returns at once when `!dict.held`, which is true while dictation is transcribing or pasting. `companion/index.js:5376-5381`: the only stop check is `if (dict.n !== n) return;` at 5377; after it there is `await probe.request('fg', ...)` at 5378 (800 ms timeout) and `await getHands().request('keys.text', ...)` at 5381 (10 s timeout) with no second check and no cancel. The "Typed." hint is sent at 5388. The Stop button hides after the first press because `stopEverything` calls `restoreKnotState()` (`2218`), which sends `guide:state: null` (`4993-4995`), and `stoppable` needs a busy state (`companion/renderer/renderer.js:3063-3066`); the tray and dashboard Stop stay available.

**What the user would see:** If Stop arrives after the check at 5377, the dictated words are still typed into the focused app, and the "Typed." hint appears after Stop. The hole is the foreground window lookup and the paste request (the paste itself is a quick Ctrl+V, not slow typing). One press of the on-screen Stop also removes that button; use tray or dashboard Stop for a second try.

**Exact steps:**
1. Hold Ctrl+Win, say a sentence, let go.
2. While the Knot shows "transcribing", press Stop at the moment the words are about to land, or use tray menu → "Stop what it is doing" / Home → Stop while the paste is in flight.
3. If a Stop lands after the check at 5377 (during the foreground lookup at 5378 or the paste request at 5381), the words land in the app after Stop and "Typed." appears.

**Confidence:** medium. The hole after line 5377 is clear in the code; it needs the Stop to land in that window.

---

## 7. Hands says "Okay, stopped." after Stop when the task came from voice

**File and line:** `companion/src/hands/agent.js:130-139` (`stop(reason)` calls `finish('stopped', reason === 'esc' || reason === 'voice' ? '' : 'Okay, stopped.')` at 138). `companion/src/hands/agent.js:454-459` (`finish` sends `guide:bubble` with `speak: T.source === 'voice' && !opts.quiet ? text : undefined` at 459). `companion/index.js:2206-2209` (hush first, then `stopHands(why)` at 2209). Renderer `companion/renderer/renderer.js:2624` (`showBubble` calls `say(p.speak)`).

**What the user would see:** A Hands task started by voice, stopped by the Stop button, tray Stop, dashboard Stop or Ctrl+Shift+X, says "Okay, stopped." out loud after the Stop. With Hide now, the line is spoken while the window is hidden. Esc and spoken "stop" stay silent because of the reason test at 138; this may be meant as a confirmation, but it is speech that starts during Stop.

**Exact steps:**
1. With Hands on, hold the talk key and ask Hands to do a task (for example "open notepad and type hello").
2. While the task runs, press the Stop button (or tray Stop, dashboard Stop, or Ctrl+Shift+X).
3. You hear "Okay, stopped." after the Stop.

**Confidence:** medium. The code behavior is certain; whether the confirmation line is wanted is a design call.

---

## 8. Routine offer bubble and voice still fire after Stop

**File and line:** `companion/src/reflex/index.js:167-176` (`armOffer` sets `offerTimer` with a 1500 ms delay at 176, then calls `onOffer(pendingOffer.steps)` at 175; it needs `OFFER_MIN_STEPS = 3` at 123). `companion/src/reflex/routines.js:22,31-33`: only `REPLAYABLE` actions count; volume changes (such as "turn it down") are not steps. `companion/index.js:3044-3048` (`onOffer` sends `guide:bubble` with `speak: 'Want me to save that as a routine?'` at 3047). `companion/index.js:2201-2220` (`stopEverything` does not clear this timer; it is private to the reflex closure). Also `companion/index.js:3042` sets an untracked 8 s `setTimeout(rtTryRoutineOffer)` on each reflex step; `rtFree()` at `765-768` does not check Stop, Pause or Off.

**What the user would see:** After three counted reflex steps, pressing Stop within the 1.5 s offer delay does not stop the routine offer. The bubble appears after Stop and the voice asks "Want me to save that as a routine?".

**Exact steps:**
1. With quick commands (reflex/Jev) on, say three quick commands fast: "open notepad", "type hello", "search for cats".
2. Within 1.5 s, use tray menu → "Stop what it is doing" or Home → Stop. (The on-screen Stop works only while the last acknowledgement is still sounding, because `stoppable` needs speech or a busy state: `companion/renderer/renderer.js:3063-3066`.)
3. After about 1.5 s the offer bubble appears and is spoken.

**Confidence:** medium. The timer is clearly not cleared by Stop; it needs a run of three replayable reflex steps.

---

## 9. Reflex actions already in flight are not stopped

**File and line:** `companion/src/reflex/index.js:220-275` (`fire` awaits `exec.run(d)` at 264 without a stop check). `companion/src/reflex/index.js:404-460` (`step` loops the clauses and calls `await fire(...)` at 445). `companion/index.js:2201-2220` (`stopEverything` has no reflex cancel or chain reset). `companion/index.js:3021-3034` builds the reflex object with the real Hands/probe requests and no stop state.

**What the user would see:** A reflex command that is still being decided or executed continues after Stop. Keys are typed, an app or page opens, or the volume changes after the user stopped. Example: say "type hello" or "open YouTube" and press Esc or tray Stop as soon as the words are taken; the action still lands. While the talk key is held the on-screen Stop button is hidden (`companion/renderer/renderer.js:3063-3066`), but Esc is forced on while the key is held (`renderer.js:3088`, `companion/index.js:6784`), and tray/dashboard Stop also works.

**Exact steps:**
1. Hold the talk key, say "type hello world" (or "open YouTube").
2. As soon as the words are taken (or on release, before the action shows), press Esc or tray/dashboard Stop.
3. The typing or the app launch still happens.

**Confidence:** medium. There is no stop path in the reflex code; the window is short.

---

## 10. Late answer after Stop during the reflex decision

**File and line:** `companion/index.js:6282-6306`: `out = await r.handle(...)` at 6284; there is no `stopSeq` check after it. `out.down` at 6291 calls `routeUtteranceSlow(text, ...)`; `out.brainText` at 6304 sets `text` and then `routeUtteranceSlow` runs at 6306. `companion/index.js:6287`: when the sentence opens an app and asks something (`launchesThenAsks`), it waits up to 8 s (`awaitNewWindow`) with no stop check. `routeUtteranceSlow` falls through to `routeAnswer` at 6430, which calls `answerPlain` (fresh `t0` and `llm`, 6544-6553) or `getGuide().start`; `planLlm` has `born = stopSeq` (3999-4007). `companion/src/reflex/index.js:404-460`: `step` awaits each `decideClause` (Jev) and returns `{ handled, brainText, fired, down }`.

**What the user would see:** Pressing Stop while the reflex layer is deciding does not stop the rest of the sentence. When `r.handle` returns `out.brainText`, the remaining words go to the guide or answer with a fresh stop generation; the answer bubble appears and is read out after Stop. If Jev is down (`out.down`), the whole sentence goes on as an ask and gets a fresh answer after Stop. If the sentence opened an app too, the 8 s window wait at 6287 also runs after Stop.

**Exact steps:**
1. With reflex/Jev on, say a sentence that mixes a quick command and a question (reflex fires part and passes the rest back as `brainText`), or ask any question while Jev is slow or unreachable (`down`).
2. While the reflex layer is still deciding (the Jev round trip), press Esc or tray/dashboard Stop.
3. When the Jev call returns, the rest goes to `routeUtteranceSlow` and a new answer appears and is spoken after Stop.

**Confidence:** medium. The missing check after `r.handle` is clear; it needs the Stop to land inside the Jev round trip.

---

## 11. Ctrl+Shift+T selection after Stop opens the composer, takes focus and re-arms Esc

**File and line:** `companion/index.js:6898-6941` (`selectAtCursor`). `selectionRequest = ++selectionGeneration` at 6908; the only check is `selectionRequest !== selectionGeneration` at 6915; then `selection = sel` at 6928 and a `setTimeout` at 6930 that sends `guide:target` (6932), calls `armEsc()` (6933), `win.focus()` (6937) and `send('quick:open', ...)` (6940). `companion/index.js:6878-6887` (`guideDismiss` sets `selection = null` at 6884 but does not change `selectionGeneration`). `companion/index.js:2201-2220` (`stopEverything` does not change `selectionGeneration`; the only other change is at 4241).

**What the user would see:** Press Ctrl+Shift+T, then press Esc or Stop while the capture/control lookup is running: it continues after Stop. The target appears, the composer opens, the overlay takes keyboard focus, and Esc is registered globally again.

**Exact steps:**
1. Click into an app with the overlay open.
2. Press Ctrl+Shift+T.
3. Before the target and composer appear, press Esc or the Stop button.
4. The target and composer still appear and the overlay takes focus.

**Confidence:** medium. The missing generation bump is clear; it needs a Stop during the capture/control lookup.

---

## 12. A due reminder retry fires after Off, Pause or Stop

**File and line:** `companion/index.js:6452-6467` (`fireReminder`): when the Knot is busy it schedules an untracked `setTimeout(() => fireReminder(item, tries + 1), 15000)` at 6454. Later it calls `reminderToast(item, text)` at 6462 when there is no visible window, sends a bubble at 6463, and `guide:say` at 6467 when voice is on. `companion/src/reminders.js:251` (`stop()` clears only the reminder engine's own timer). `companion/index.js:2279-2290` (`disableCompanion` calls `stopEverything('off')` at 2280 and `reminders.stop()` at 2290); Pause calls `disableCompanion` too (`2317-2318`).

**What the user would see:** If a reminder or timer became due while the Knot was busy (guide, Hands, or an answer), `fireReminder` retries 15 s later. If the user turns Just Click Off or Pause before that, the retry still runs and shows a Windows notification even though Just Click is off/paused. If the user pressed Stop instead, the reminder bubble appears and is read out after Stop.

**Exact steps:**
1. Start a long guide, Hands task or answer so the Knot is busy when a timer or reminder is due. The reminder is held and retried in 15 s.
2. Before the retry, press Off or Pause (or Stop).
3. On Off/Pause a Windows notification for the reminder appears; on Stop the reminder bubble appears and is spoken.

**Confidence:** medium. The untracked timer is plain in the code; it needs a busy-at-due-time sequence.

---

## 13. Clicking the Knot while the guide is reading or thinking does not abort the model call

**File and line:** `companion/src/guide/session.js:249-260` (`dismiss(reason)` increments `gen` and clears the session; no abort). `companion/index.js:2666-2680` (`companion:guide:dismiss` calls `guide.dismiss(reason)` at 2678, not `stopEverything` / `stopAnswers`). Renderer: `companion/renderer/renderer.js:694` (`dismissGuide('knot')` on the Knot click) and `2768-2783` (`dismissGuide` calls `stopSpeaking()` at 2770). Compare the Esc path, which calls `stopEverything` and so `hooks.stopAnswers()` (`companion/index.js:2205`, `6784`). Guide bubbles with an OK/dismiss button are sent only from `explain()` and `finish()` (`companion/src/guide/session.js:1063-1069`, `1076-1087`), after reading/thinking, so the OK click is not the trigger.

**What the user would see:** Clicking the Knot while the guide is reading or thinking hides the UI and stops local speech, but the plan request keeps running to completion (or its timeout). No late bubble appears because the session generation and `born` checks block output, but the AI process keeps working after the user stopped it.

**Exact steps:**
1. Ask a question that starts a guide read (for example "how do I turn on night light").
2. While the Knot is reading, click the Knot.
3. The UI winds back, but the model request is not aborted.

**Confidence:** medium. The UI does stop; the background request continues.

---

## 14. Stop does not cancel warm-up, so a model process can start after Stop

**File and line:** `src/ai.js:146-151` (`warm` checks only `enabled`; `still: () => enabled` at 150). `companion/index.js:3975-3991` (`warmGuideBrain`) is called from `pttStart` at `5110`. `src/claude-pool.js:197-204` (`warm` launches a spare process). `src/plans/claude.js:56-60`; `src/plans/codex.js:271-276` (`ensure()` then `modelFor`, then `if (o.still && !o.still()) close()`; `still` is true because AI is still enabled); `src/plans/opencode.js:266-271` (same). `stopEverything` only calls `hooks.stopAnswers` (`companion/index.js:2205`), which does `ai.stopAll`, not warm cancel. While the talk key is held the on-screen Stop button is hidden (`companion/renderer/renderer.js:3063-3066`), but Esc works (`renderer.js:3088`) and tray/dashboard Stop works.

**What the user would see:** A talk-key press that is cancelled with Esc or tray/dashboard Stop can still start or keep warming a Claude Code, Codex or OpenCode process after Stop. There is no answer output, so the impact is low (background process and start-up cost).

**Exact steps:**
1. Press and hold the talk key (`pttStart` calls `warmGuideBrain()` at 5110).
2. Press Esc (or tray/dashboard Stop) at once, before speaking.
3. The warm request still runs and can spawn a plan process after Stop.

**Confidence:** low.

---

## Checked and sound (no bug listed)

These parts do stop in-flight work correctly; the bugs above are about code paths around them, not in these functions.

- `src/ai.js`: `stopAll` aborts the running complete controllers; `complete` ignores `onDelta` after abort.
- `src/claude-pool.js`: abort kills the child process and resolves the turn as aborted; late results are guarded.
- `src/plans/claude.js`, `src/plans/codex.js`, `src/plans/opencode.js`: abort kills or interrupts the server and guards late turns (`done` checks).
- `companion/src/guide/session.js`: the generation checks block late targets, hints, bubbles and explains after dismiss.
- `companion/src/hands/agent.js`: `stop` aborts the model request (`136`) and `gen++` blocks later steps.
- `companion/index.js:4532`: `findOnScreen` checks `seq !== stopSeq || !isOn()` before acting.
- `companion/src/tutor/session.js`: `stop` aborts the controller and stops voice.
- Routine runner (`rtRoutineRun` / `stopSeq`, `companion/index.js:1066`): steps stop on Stop.
- Renderer `voice:hush` (`companion/renderer/renderer.js:480`) stops the speech queue at once; the leaks above are new speech or new bubbles sent after the hush.
