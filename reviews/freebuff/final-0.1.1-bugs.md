# Just Click 0.1.1: final bug hunt

Read-only bug hunt. No app code, tests or `website/` were changed. Only this report is added.

- Base: `just-click/make-it-ours` at `a805106` ("Download page text: voices, drawings and talk keys (#36)")
- Branch: `freebuff/final-hunt`
- Date: 2026-12-26
- Scope: everything after `v0.1.0-test.2` (`a805106` is 117 commits after it), in the order asked: talk key, Stop and Off, closer screen reading, drawings / worked examples / chemistry, OpenCode setup, Pip's voice, updates / Quit / Restart. Private data was treated as the first priority.
- Method: reading the code, then small throwaway Node 24 scripts in `/tmp` (not committed; full paths are given where they are named) to run the real functions. The app itself was not launched: no Mac or Windows desktop was available.
- Rules checked against: `AGENTS.md:10-12` (a lookup gets only search words, never the screen, files or notes; never pass `lookup` where the prompt holds a page, a file or notes), `AGENTS.md:42` (Excel reads only the cells on screen), and the school rules in `companion/src/tutor/rules.js:20-22` (Explain only "Never works your own problem"; Hints only "Never the full working").

Short answer: **23 bugs**. The worst are one privacy bug (online lookup stays on while the prompt already holds the person's saved notes and name), two chemistry bugs that show a wrong answer as checked, and Stop / Off not stopping the new update and voice downloads.

Three findings (marked †) are in code that also shipped in `v0.1.0-test.2`: #2 and #8 in the tutor card/hint filter, and #19 in OpenCode setup. 0.1.1 changes or extends the same areas (drawings and chemistry in the card, compound names in the filter, the setup flow), and all three still happen in 0.1.1. #15's existence-only voice check also predates 0.1.1; its body says so. They are included because school-rule leaks and the new setup/download flows were explicitly in scope.

## Summary

| # | Bug | Area | Severity | Confidence |
|---|-----|------|----------|------------|
| 1 | Online lookup stays on while the prompt holds saved notes and the person's full name; those words can leave in the search | Privacy / lookup | High | high |
| 2 | Switching a class to "Explain only" mid-lesson shows the worked answer to the person's own problem † | Worked examples / class rules | High | high |
| 3 | A mechanism whose arrows give the E product accepts a drawn Z product as checked | Chemistry | High | high |
| 4 | If the chemistry check cannot run (error), the lesson is still shown as "That holds / Finished, and right" | Chemistry / checked work | Medium | high |
| 5 | Stop and Off do not stop an update check or update download; "new version is out" can appear after Stop | Stop / Off, updates | Medium | high |
| 6 | Stop and Off do not stop Pip's voice download or unpack; the voice can finish and notify after Stop or Off | Stop / Off, voice | Medium | high |
| 7 | While Off, Settings says the talk key is "Unavailable", but Change saves and registers a global talk key anyway | Talk key / Off | Medium | high |
| 8 | Hints-only filter misses "It's 9.", "9 is your answer.", "B is correct." and short formulas such as CO2 † | Hints / class rules | Medium | high |
| 9 | With the person's own OpenCode, "Try again" after a free-model limit says "OpenCode is not on this computer" | OpenCode setup | Medium | high |
| 10 | Closer drops a numbered question that starts with a minus or plus ("2. −5 + 8 = 3") | Closer screen reading | Medium-Low | high |
| 11 | Closer reads a wrapped line starting "(2)" as a second question 2; real question 2 is then refused as "twice" | Closer screen reading | Medium-Low | high |
| 12 | Closer takes the first number in "I did number 1, now help with number 2" and explains question 1 | Closer screen reading | Low-Medium | high |
| 13 | Closer finds no questions in "Q1. / Q2. / Q3." worksheets | Closer screen reading | Low | high |
| 14 | A low-confidence reply celebrates "That holds / Finished, and right" through Help, while Check refuses to guess | Checked work | Low | high |
| 15 | A voice folder with the right file names but empty or cut-off files counts as installed and is never repaired | Voice download | Low | high |
| 16 | Offline voice download shows the raw `getaddrinfo ENOTFOUND …` error in Home | Voice download | Low | high |
| 17 | A found update is forgotten after a restart; Settings says "Just Click has not looked yet." | Updates | Low | high |
| 18 | "Restart and update" that reaches the installer's busy timeout closes the app and never opens it again | Update / Restart | Low | high |
| 19 | Quitting or crashing during OpenCode setup leaves `.setup-*` folders (part of the zip) behind † | OpenCode setup | Low | high |
| 20 | A graph point whose `on` formula is bad silently vanishes, and the drawing still counts as ok | Drawings | Low | high |
| 21 | Excel sends the names of hidden worksheets to the AI, though only on-screen cells are read | Privacy / Excel | Low | high |
| 22 | Codex lookup source sites are not checked against what was actually searched (unlike Claude) | Lookup | Low | high |
| 23 | With press-once or a single-key talk key, the dashboard strip and dictation note still say "Hold … to talk" | Talk key | Low | high |

---

## 1. Online lookup stays on while the prompt holds saved notes and the person's full name

**Severity:** High. **Confidence:** high.

**File and line:**
- Rule: `AGENTS.md:10-12`: a lookup "gets a few search words, never the screen, files or notes", and "Never pass `lookup` where the reply can act (Hands) or where the prompt holds a page, a file or notes."
- `companion/index.js:4130` (`guideSystemPrompt`) always adds `memoryBlock()` (saved facts, name, notes).
- `companion/index.js:4156-4157`: `notesFor(said …)` returns the saved notes that fit the question and puts them into the last user turn. With many notes, `companion/src/memory.js:300-336` puts a standing block in the system prompt and matching notes in the user turn.
- `companion/index.js:4158`: the prompt sent on is built with `guideSystemPrompt(params.system)`, so it still holds the memory block.
- `companion/index.js:4160`: the guard is `if (!lookup || reference || !(await lookupsOn())) return llm.complete(asked);`. It never checks `notes` or the memory block that was just put into `asked`.
- `companion/index.js:4174-4175` (`lookupPrivateWords`) only returns sensitive facts and multi-word `name.*` values. It does not include note values or a name saved only as `name.first` / `name.last`.
- `companion/src/lookup.js:26-39` (`cleanQuery`) only blocks emails, URLs, long digit runs, 30-character tokens, key-like strings and the words in `privateWords`. An ordinary short phrase from a note or a name passes unchanged. `completeWithLookup` (`companion/src/lookup.js:76-104`) then runs the model's `[LOOKUP: …]` words through `cleanQuery` and calls the search.

**What the person sees:** With web look-ups on and a Claude or Codex plan, a person with any saved memory asks a plain question. Pip's status line can show "Looking up: Ocean Acidification presentation Friday" (a phrase taken from a saved note) or "Looking up: Jane Doe" (the full name), and those words go to the separate search process. The rule says lookup must not be passed at all on such a prompt. When the memory block is in the system prompt on every plain ask, lookups remain enabled for every person who has saved anything, relying only on the model choosing not to copy from it.

**How to see it:** Run the real `companionGuideContext` with a spy in place of `completeWithLookup` to capture the exact prompt it passes on; then feed those captured params to the real `completeWithLookup` twice, with a fake `complete` that first answers `[LOOKUP: Ocean Acidification presentation Friday]` and then `[LOOKUP: Jane Doe]`, and a fake `lookup` that records what it is asked to send. The memory holds first/last name "Jane Doe" and a saved note; the ask is a plain question (`/tmp/privacy-lookup-proof.js`). Output:

```
lookup path used: true
system prompt has full name "Jane Doe": true
user turn has saved note "My debate topic is Ocean Acidification and I present on Friday": true
notesFor(ask): "More of the user's own saved details ... - My debate topic is Ocean Acidification ..."
lookupPrivateWords: []
cleanQuery("Ocean Acidification presentation Friday") = "Ocean Acidification presentation Friday"
cleanQuery("Jane Doe") = "Jane Doe"
real completeWithLookup with [LOOKUP: Ocean Acidification presentation Friday] sent: ["Ocean Acidification presentation Friday"]
real completeWithLookup with [LOOKUP: Jane Doe] sent: ["Jane Doe"]
```

**Smallest fix:** Make lookup follow the actual prompt contents, not just `reference`: in `companionGuideContext` compute whether the memory block or notes were added and return `llm.complete(asked)` without passing `lookup` when either is present (`if (!lookup || reference || notes || memoryBlock() || …)`), or send lookup requests with no memory block and no notes in the prompt at all. As defence in depth, add every saved fact value in the prompt, every note value and the full name (including `name.first` + `name.last`) to `lookupPrivateWords()`, so they are blocked from `cleanQuery` even if the model tries to copy them.

---

## 2. Explain-only rule is bypassed when a class is switched mid-lesson †

**Severity:** High. **Confidence:** high.

**File and line:**
- Rule: `companion/src/tutor/rules.js:22`: Explain only "Teaches the idea on a different example. Never works your own problem." `own: false`.
- `companion/src/tutor/session.js:384` (`refresh`): a rule change only clears `full` and redraws the open card.
- `companion/src/tutor/session.js:434-445`: when the phase is not `checked`, `phase === 'lesson'` and `rule.id === 'explain'`, the card says the lesson is "on another problem", then draws `L.steps.flatMap((st) => st.work)` plus drawings. It never checks whether this lesson was made for the person's own problem or as an example.
- `companion/index.js:2582`: every tutor settings patch (class rule, default rule) calls `tutor.refresh()`, so changing the class rule in Settings updates the open card at once.
- `companion/src/tutor/session.js:398-402`: `shown()` hides steps only while the rule is not explain; the stored lesson still has the real steps of the person's own problem.

**What the person sees:** They ask for help on their own problem while the class is Full help or Hints only; Pip shows the nudge (and maybe one step). They then set the class (or default) rule to Explain only in Settings. The same open card instantly becomes an "example" and shows the full working for their own problem — e.g. `2x = 18`, `x = 9` — with the actions "Got it" and "Another example". That is the answer to their own homework, which the rule explicitly forbids.

**How to see it:** Drive the real `Tutor`: class "Calculus II" set to `hints`, a fake reply for `Solve 2x + 5 = 23` (`answer: x = 9`, steps with `2x = 18`, `x = 9`), call `t.help('')`, then switch the class rule to `explain` and call `t.refresh()`. Output (`/tmp/final-proof.js`):

```
EXPLAIN SWITCH body: [{"type":"say","role":"now","text":["Undo the 5 first."]},
  {"type":"math","lines":["2x = 18","x = 9"]}]
actions: close, example
```

**Smallest fix:** Mark lessons generated as an example (when the request carried `otherThan`, as at `session.js:289`) and show the worked steps in the explain branch only for those. When `refresh()` sees the rule become `explain` while the open lesson is about the person's own problem, drop the steps and show the rule note instead (`this.note = { rule: true, text: this.ruleLine() }`), or immediately request an example with `this.help('', { otherThan: L.example })`.

---

## 3. Mechanism check accepts the wrong E/Z product as checked

**Severity:** High. **Confidence:** high.

**File and line:**
- `companion/src/chem/arrows.js:148-152` (`checkStep`): the three-dimensional check only rejects when `wrong.length && r.turned.length && !r.loose.length && kit.facts(to.graph).hasStereo`. Here `wrong` is the product structure that does not match what the arrows give, `turned` lists stereocentres inverted by the arrows, and `loose` lists centres whose stereo is not tracked.
- `companion/src/chem/arrows.js:98-108`: `push` leaves `turned` empty when the arrows do not invert a centre, and marks `loose` for atoms that are not stereocentres (e.g. the CH2OH carbon). A double bond whose E/Z geometry differs from the arrows' product is not in `turned` or `loose`.
- `companion/src/chem/check.js:113-121`: a step that returns `ok: true` adds no problem, even when `settled: false`.
- `companion/src/tutor/session.js:199-217`: `fit` only downgrades the verdict when `found.ok` is false, so the lesson stays "done".

**What the person sees:** For an E-allylic bromide + hydroxide mechanism whose arrows give the E alcohol `C/C=C/CCO.[Br-]`, if the AI writes the Z alcohol `C/C=C\CCO.[Br-]` as the product, the check returns ok with `settled: false` and raises no problem. The checked card celebrates "That holds / Finished, and right." with the Z product accepted as the checked result; `drawIt` also returns `ok: true` for that Z structure if it is drawn.

**How to see it:** With RDKit available (`NODE_PATH=/tmp/rd/node_modules`, or install `@rdkit/rdkit` in `/tmp`), call `checkStep`/`checkChem` with `from: 'C/C=C/CCBr.[OH-]'`, arrows from the E bromide to the E alcohol, and `to: 'C/C=C\\CCO.[Br-]'` (`/tmp/t14.js`):

```
from facts: C/C=C/CCBr.[OH-]  stereo E
C/C=C/CCO.[Br-] => {"ok":true,"why":"","gives":["C/C=C/CCO","[Br-]"],"turned":[],"loose":[4],"settled":true}
C/C=C\CCO.[Br-] => {"ok":true,"why":"","gives":["C/C=C/CCO","[Br-]"],"turned":[],"loose":[4],"settled":false}
checkChem ok: true problems: []
drawIt ok: true drawn
```

**Smallest fix:** Do not require `r.turned.length` for a stereochemistry mismatch. When `wrong.length && !r.loose.length && kit.facts(to.graph).hasStereo`, the product differs in stereo from what the arrows give even if the step did not invert a centre; reject it. Word the message for that case ("the arrows keep …", instead of "a backside attack turns … over"). Alternatively, make `checkChem` add a problem whenever a step returns `ok` but `settled === false` and the verdict is `done`/`right`, so the lesson is asked again or shown as unsure.

---

## 4. A failed chemistry check is treated as a pass

**Severity:** Medium. **Confidence:** high.

**File and line:**
- `companion/src/tutor/session.js:178`: `const look = async (lesson) => { try { return await this.d.checkChem(...) } catch (e) { log(...); return null; } };` — an exception from the code check (RDKit failed to load, a crash, a bad input) becomes `null`.
- `companion/src/tutor/session.js:199` → `fit(lesson, null)`.
- `companion/src/tutor/session.js:202-217`: `fit` only sets `lesson.check` and downgrades the verdict when `found` is truthy and `found.ok` is false. `null` leaves the AI's verdict (`done`) untouched.
- `companion/src/tutor/session.js:159-163` (`holds`): the early-render path calls `checkChem` with no catch at all, so a check error there can reject instead of holding the card back.

**What the person sees:** On a chemistry question where the AI's answer is marked `done` and the code check cannot run, the card says "That holds / Finished, and right" and speaks it, with no "I could not confirm this by calculating it again" note. A wrong structure is shown as checked.

**How to see it:** Give the real `Tutor` a chemistry lesson with `verdict: 'done'` and a `checkChem` that throws `Error('RDKit did not load')`, then call `t.help()` (`/tmp/t2.js`):

```
phase: checked verdict: done
view pose: celebrating
won: {"head":"That holds","sub":"Finished, and right."}
check: "2*9 + 5 = 23"
```

**Smallest fix:** Have the `look` catch return a failed result object shaped like `checkChem`'s output, e.g. `{ ok: false, problems: ['the chemistry check could not run: ' + e.message], facts: [], read: [], hidden: [], answers: [] }`. Then `fit` takes the `!found.ok` branch, sets `lesson.check` and downgrades `done`/`right`/`mistake` to `unsure`. Wrap `holds()` in the same try/catch so the early card never passes without the check.

---

## 5. Stop and Off do not stop an update check or update download

**Severity:** Medium. **Confidence:** high.

**File and line:**
- `companion/index.js:2249-2272` (`stopEverything`): stops answers, speech, talk key, dictation, reflex, Hands, tasks, routine, greeting, tutor, assignment, guide, lookup note and capture. It never cancels updates (or voice). `stopEverything` is the one path for Stop (`companion:stop`, menu, dashboard, voice) and for Off (`disableCompanion` at `2333-2334`).
- `src/update/index.js:170`: `cancel: () => { if (job && state.phase === 'downloading') job.abort(); return state; }`. It does nothing while `phase === 'checking'` or `'unpacking'`.
- `src/update/index.js:68-85` (`look`): after the check resolves, it saves `looked`, sets `found`, and returns `phase: 'available'` even if the request was aborted meanwhile. The catch does not check `mine.signal.aborted` either; it saves a failure/offline and (by hand) sets `failed`.
- `src/update/index.js:113-131` (`get`): checks `mine.signal.aborted` only after `unpack`, so an abort during unpacking still lets the unpack finish (then it removes the ready copy and returns `available`).
- `src/main-companion.js:375-382`: when phase `available` arrives, `companion.updateWord(s.version)` is called when Home is not focused; `companion/index.js:8019` flashes "Just Click X is out. You can get it in Settings, Updates." whenever `isOn()` and `nothingGoingOn()` are true — which Stop just made true.
- `companion/home/updates.js:13-14`: Home's tiles follow the same state, so Stop during a check still turns the tile to "X is out", and a download keeps going with its Cancel button being the only stop.

**What the person sees:** They press "Check now" or "Download" in Settings, then press Stop (overlay/menu) or turn Pip Off. The network check or download keeps running. If the check returns after Stop while Pip is still on, the overlay is visible, nothing else is going on, and Home is not focused, the overlay flashes "Just Click X is out…" after the Stop. Off does not stop the download either, and the update state still moves on (the download can finish while Off).

**How to see it:**
- `/tmp/jc-final-a1a2/stop-everything.js` extracts the real `stopEverything` body and calls it with spies: `voice cancel calls: 0 update cancel calls: 0` (`stopEverything body mentions updates: false`).
- `/tmp/jc-final-a1a2/update-cancel.js` starts a real `updates.look()` with a delayed release response, calls `updates.cancel()` during `checking`, then lets GitHub answer:

```
during check: phase = checking  signal aborted before cancel = false
after cancel(): signal aborted = false  phase = checking
check ends: phase = available  version = 0.1.1  states = checking -> available
```

**Smallest fix:** Wire a stop hook from `stopEverything` to `updates.cancel()` (e.g. `hooks.stopUpdates` set in `src/main-companion.js`, since `updates` lives in main), and make `cancel()` abort the active job in every phase (`if (job) job.abort()`), not only `downloading`. In `look`, check `mine.signal.aborted` before saving `looked` or showing a failure, and return to `idle` when `byHand` had set `checking`. In `unpack`, pass the signal to `hdiutil`/`ditto` or check it before and after the unpack/rename so an unpack stops during Stop/Off (the `get` catch at `src/update/index.js:126` already removes the partial ready copy when line 122 throws on abort). This makes Stop and Off stop both the network and the notice.

---

## 6. Stop and Off do not stop Pip's voice download or unpack

**Severity:** Medium. **Confidence:** high.

**File and line:**
- `companion/index.js:2249-2272`: `stopEverything` never calls `getVoice().cancel()`. The only caller of `cancel()` on a voice setting change is `companion/index.js:2578` (`voice: 'system'`), and `cancel` itself is `companion/src/voice/index.js:246`.
- `companion/src/voice/index.js:204-246` (`install`): while downloading, `cancel()` aborts the fetch (that part works). During unpack, the abort is checked only at line 225 before unpacking; after `unpackFn`, `renameSync` (line 232) moves the model into place and line 234 only checks that the files exist. A cancel during unpacking therefore still installs; `cancel()` sets the abort but nothing looks at it again until the `finally` clears `downloading`.
- `companion/home/home.js:102-106`: Home's `voiceGet` awaits `voiceInstall()` and then shows `notice("Pip's voice is on.")` when installed, even if Stop/Off happened meanwhile.
- `companion/index.js:2807`: the tour's `voice-get` handler attaches `.then((st) => { if (st.own.installed && st.voice !== 'system') flash('My own voice is in.', 4000); })`, which also runs after Stop/Off.
- `companion/index.js:2808` / `2578`: Off does not change `settings.voice`, so a download that began before Off still finishes and is installed while Off.

**What the person sees:** They start the one-time voice download (setup, Home offer or settings). They press Stop or turn Pip Off. The download / extraction keeps using network and disk. When it finishes, "Pip's voice is on." (Home) or "My own voice is in." (tour) appears afterwards, and the voice is installed even while Off. Turning the voice switch off during "Unpacking it now." does not stop the unpack either.

**How to see it:**
- The real `stopEverything` body: `voice cancel calls: 0` (`/tmp/jc-final-a1a2/stop-everything.js`).
- `/tmp/jc-hunt/voice-cancel-unpack.js` starts `v.install()` with fake download and an unpack that waits; calls `v.cancel()` (the switch-off path) during unpack, then lets unpack finish:

```
after Stop during unpack: installed: true voice: system saved: system
```

**Smallest fix:** Add `quietly('voice', () => getVoice().cancel())` to `stopEverything`, and make `install()` honour the abort after `unpackFn` and before/after the rename: if `abort.signal.aborted`, delete the unpacked folder (and the model folder if the rename already happened), call `dropParts()`, and return status without setting installed. If possible pass the abort signal into `unpackFn` so the tar process is killed at once. In the UI, skip the completion notices when the request's stop sequence changed or when `!isOn()`.

---

## 7. While Off, Change still saves and registers a global talk key

**Severity:** Medium. **Confidence:** high.

**File and line:**
- `companion/index.js:2322`: `companionStatus()` reports `ptt.accelerator` — after Off this is `null`.
- `companion/index.js:2333-2340` (`disableCompanion`): Unregisters all global shortcuts and sets `ptt.accelerator = null; dict.accelerator = null`, with the module comment at `2329-2331`: "Off means off: everything stops, the plan is not asked, the keys go back to the computer".
- `companion/index.js:2613-2633` (`setPttShortcut`): has no `isOn()` check. It saves `shortcuts.ptt` and calls `registerPttShortcut()` (which registers the global shortcut at `7349`) even while Off.
- `src/main-companion.js:340`: `handle('home:ptt:set', value => companion.setPttShortcut(value))` — no Off gate.
- `companion/home/home.js:495` / `:31-33` (`chord`): a null accelerator is shown as "Unavailable" while Off; `companion/home/index.html:143` still shows the "Change" button. `home.js:504-515` records keys and calls `api.setPtt(accel)`.

**What the person sees:** With Pip switched Off, Settings → Talking with Pip says the talk key is "Unavailable". If they press Change and enter new keys (or a single function key), the note says "Saved." The keys are saved and registered as a global shortcut even though Just Click is Off, so another app cannot use that combination. That contradicts "Off means off … the keys go back to the computer". (Pressing the key while Off will usually do nothing visible because the overlay window is hidden, but the key is still captured.)

**How to see it:** Run the real `setPttShortcut` and `registerPttShortcut` in a VM with `isOn: () => false` and a fake `globalShortcut` (`/tmp/jc-final-a1a2/stop-off-register.js`):

```
isOn() = false  saved = {"shortcuts":{"ptt":"Control+Shift+K","pttChosen":true}}
result = {"ok":true,"accelerator":"Control+Shift+K",...}
globalShortcut.register calls while Off: ["Control+Shift+K"]
registered while off? true
```

**Smallest fix:** In `setPttShortcut`, save the setting but skip `registerPttShortcut()` when `!isOn()` (return `{ ok: true, accelerator: next, requested: next, fallback: false, warn }` or similar). In `companionStatus`, when Off, report the stored `shortcuts.ptt` (normalized) so Home shows the saved keys instead of "Unavailable" (or hide Change while Off and say it applies when On). `enableCompanion` → `startCompanion` → `registerShortcuts` already registers the stored key when turned back on.

---

## 8. Hints-only filter misses several ways of giving the final answer †

**Severity:** Medium. **Confidence:** high.

**File and line:**
- `companion/src/tutor/leak.js:16`: `GIVES` is `(?:=|\\b(?:is|are|be|equals|get|gets|gives|makes|leaves|to|answer|result|total)[: ]*)`. It has no contraction (`'s`) and no pattern for the value coming before "is the/your answer".
- `companion/src/tutor/leak.js:44`: for a multiple-choice answer (`B) mitochondria`), a bare letter is caught only when a word like answer/choice/option/choose/pick/select comes before it within 16 characters. "B is correct." has no such word, and bare letters are skipped at line 48.
- `companion/src/tutor/leak.js:41`: other names (`also`) are checked only when `tight(norm(name)).length >= 5`, so a short formula such as `CO2` or `H2O` is never treated as the answer.
- `companion/src/tutor/leak.js:54`: a small whole number is "ordinary" and only leaks when `GIVES` precedes it; "It's 9." and "9 is your answer." do not match.
- Used by `companion/src/tutor/session.js:393-394` (`shown` → `withoutAnswer` / `leaks`), `:398-402`, `:219-228` (`fit` removes drawings that give the answer) and `:511`.

**What the person sees:** In a class set to Hints only, the nudge card and Pip's voice can say "Undo the 5 first. It's 9.", "So 9 is your answer.", "B is correct." or "The product is CO2." — the final answer in a rule that says "Never the full working". The worked-example drawings checked by `gives` have the same gap for short formulas.

**How to see it:** Run `leaks()` / `withoutAnswer()` and the real `Tutor.help()` with a Hints-only class (`/tmp/final-proof4.js`, `/tmp/final-proof.js`):

```
hints-only card: [{"type":"say","role":"now","text":["Undo the 5 first.","It's 9."],"n":0}]
said: ["Undo the 5 first.","It's 9."]
leaks("It's 9.", 'x = 9', 'Solve 2x + 5 = 23') -> false
leaks("So 9 is your answer.", 'x = 9', ...) -> false
leaks("B is correct.", 'B) mitochondria', ...) -> false
leaks("The product is CO2.", 'carbon dioxide', ..., ['CO2','O=C=O']) -> false
```

**Smallest fix:** (a) Add `(?:'s|’s)` to `GIVES` and a second test for `<value> is/are (the|your) (final )?answer/result`. (b) For choice letters, also cut `\b<letter>\b\s+(is|are)\s+(the\s+)?(correct|right|answer)` and "correct is <letter>" / "the answer is <letter>". (c) Check every `also` name regardless of length when it looks like a formula or short name (e.g. contains a digit/uppercase pattern, or length ≥ 2 and not present in the problem), using the same `alone()` boundaries. Add these sentences to the leak tests.

---

## 9. Own OpenCode: "Try again" says OpenCode is not on this computer

**Severity:** Medium. **Confidence:** high.

**File and line:**
- `companion/home/plans.js:30-40`: for a tile that is not ready and not private, the button is `download` when a download is offered, `setup` when `p.state === 'installed'`, else `b(p.private ? 'setup' : 'test', 'Try again')`. With the person's own copy (`p.own.fits === ''`, `p.private === false`) after a lasting free-model error, the button is `test`.
- `companion/home/plans.js:111-120` (`test`): calls `api.planTest(id)`.
- `src/main-companion.js:154-158` (`testPlan`): calls `ai.testConnection(id)` directly.
- `src/ai.js:55-63`: `finder('opencode').path()` returns the person's own copy only when `chosen === id || (setup && setup.own)`. `setupOpenCode` (`:287-319`) is what sets `job.own = true` and keeps `setup` alive while it tests; after a limit error, `finally` clears `setup` and `chosen` is still another plan. `planTest` never sets either, so `testConnection('opencode')` returns `cli_missing`.
- `src/ai.js:111` (`LASTING`) includes `no_free_model`, so `planState` (`:120-133`) keeps the tile in `failed` with `error: 'no_free_model'`, and the tile shows "Not working" and a "Try again" button.

**What the person sees:** They have their own OpenCode 2.6.x installed and fitting. They pick Try free option / Set up and use OpenCode; the free models answer "None of the free models that keep your questions private are available right now. Try again later" (or a spend limit). The tile has a "Try again" button. Pressing it shows "OpenCode is not on this computer. Open Settings to install it or pick another plan." — even though it is on the computer and was just used.

**How to see it:** Use the real `src/ai.js` with a fake own OpenCode CLI (version 2.6.3, models `[]`) and the fake OpenCode server returning the no-free-model error (`/tmp/jc-hunt/own-retry.js`):

```
tile: { state: 'failed', error: 'no_free_model', own: { version: '2.6.3', fits: '' }, private: false }
tile view: { word: 'Not working', buttons: [['test','Try again']] }
pressing Try again (ai.testConnection): { error: 'cli_missing',
  shown: 'OpenCode is not on this computer. Open Settings to install it or pick another plan.' }
```

**Smallest fix:** When a tile has no private copy but the person's own copy fits, make "Try again" run the same `setup` action (`b('setup', 'Try again')`, i.e. `setup(id, false)`) instead of `test`. That path sets up `job.own` and `setup.own`, so `finder().path()` returns the own copy while it tests, and a real failure/limit is reported again. Alternatively, make `testPlan('opencode')` go through `setupOpenCode`/use the own copy when it fits.

---

## 10. Closer drops a numbered question that starts with "−" or "+"

**Severity:** Medium-Low. **Confidence:** high.

**File and line:**
- `companion/src/guide/closer.js:32-33`: `sum = /^\\s*\\(?\\d{1,3}[.)]\\s*[/*+=^×÷−–-]/`. A line "2. −5 + 8 = 3" matches because the first non-space character after "2." is a minus, so `questionsIn` treats it as a line of working and discards it.
- `companion/src/circle.js:63-66` (`problemNumber`) does recognize `2. −5 + 8 = 3` as question 2; the closer's `sum` guard removes it.
- `companion/src/guide/closer.js:61-67` (`focusOf`): with question 2 missing, the named number falls to `elsewhere` and the pointer falls to question 1's box.

**What the person sees:** A worksheet has "1. Solve 2x + 5 = 9" and "2. −5 + 8 = 3" (and maybe 3 after it). Asking "help me with number 2" gets "number 2 … was not found among the numbers on the screen (1, 3) … Do not take another one." With the pointer on question 2, Pip reads question 1's text and focuses the wrong part of the screen.

**How to see it:** `node /tmp/closer-probe.js` (calls the real `questionsIn` / `lookCloser` with two OCR lines). Output: `questions found: [{n:1}, {n:3}]`; `"help me with number 2" -> 2` but `named 2 focus: null elsewhere | reading: "They named number 2, which was not found among the numbers on the screen (1, 3)…"`; `cursor on Q2 -> focus: 1 cursor`.

**Smallest fix:** Do not treat a minus/plus immediately before a digit as an arithmetic operator in this guard. Either drop `−–-` and `+` from the class (`[/*=^×÷]`), or add `(?![−–+-]\\d)` so "2. −5 …" and "2. +5 …" stay questions while "2. / 5" and "(84)/9" are still skipped.

---

## 11. Closer invents a question from a wrapped line starting "(2)"

**Severity:** Medium-Low. **Confidence:** high.

**File and line:**
- `companion/src/guide/closer.js:29-56` (`questionsIn`): every line whose `problemNumber` returns a number becomes a question start. The `sum` guard does not reject "(2) on the yield…", and `problemNumber` accepts a parenthesized number.
- `companion/src/guide/closer.js:41-44`: the comment says "Numbers that do not go up are not a list of questions (“2. ” at the start of a wrapped line)", but the code only sorts the starts — it never removes a wrapped or duplicate start before cutting boxes.
- `companion/src/guide/closer.js:61-67`: a duplicate number becomes `by: 'twice'` and `question: null`.

**What the person sees:** A question's text wraps, so the next line begins "(2) on the yield of the reaction." (or "(2 marks)" cut similarly). That line is treated as a new question 2 extending to the next real question. With the pointer or selection on it, Pip reads "(2) on the yield…" as "number 2". Asking "help me with number 2" then gets "There is more than one number 2 on the screen. Say which one you took." and no close-up of the asked question is made; the whole-window fallback is sent instead (`closer-look.js:23-26`, where `lost` is false for `twice`).

**How to see it:** `node /tmp/closer-probe2.js` (real `questionsIn` / `lookCloser` with OCR lines "1. Explain how concentration changes the rate:", "(2) on the yield of the reaction.", "2. Name the product.", "3. Draw the mechanism."). Output:

```
questions: [{n:1}, {n:2, text:'(2) on the yield of the reaction.'}, {n:2, text:'2. Name the product.'}, {n:3}]
cursor on line "(2) ..." -> focus 2 cursor | "... number 2 (\"(2) on the yield of the reaction.\") ..."
named number 2 -> focus null twice | "There is more than one number 2 on the screen. Say which one you took."
```

**Smallest fix:** Do not accept a wrapped continuation as a question start. For a parenthesized marker, require the text after it to look like a question start (e.g. an uppercase word or a command like "Solve/Name/Draw"), or skip a candidate that sits directly under a previous line at line spacing and continues the sentence. At minimum, make `questionsIn` skip a line matching `^\\s*\\(\\d+\\)\\s*[a-z]`; also remove a candidate that overlaps the previous question's box (or de-duplicate a same-number candidate found at line spacing under its owner). Do not simply drop numbers that fail to increase: in the example, the real Q2 comes after the fake one and would be dropped too.

---

## 12. Closer takes the first number named, even if it is the one they finished

**Severity:** Low-Medium. **Confidence:** high.

**File and line:**
- `companion/src/guide/closer.js:20-24` (`namedNumber`): uses `new RegExp(...).exec(ask)`, so only the first match is returned.
- `companion/src/guide/closer.js:61-67` (`focusOf`): the named number wins over the pointer, typing and selection; the reading then says "because their own words say so".

**What the person sees:** They say or type "I did number 1, now help with number 2" with the pointer on question 2. Pip reads "The problem they are on: number 1 … because their own words say so." and explains the wrong question.

**How to see it:** `node /tmp/closer-probe2.js` with questions 1 and 2 and that sentence: `two numbers named -> focus 1 named`.

**Smallest fix:** Ignore numbers in references to finished work (`did|done|finished|completed|answered` followed by `number|question|#|no.` and a number), or take the last number named when there are several; when what is left does not single out a question, fall back to the pointer/typing/selection.

---

## 13. Closer finds no questions labelled "Q1." / "Q2."

**Severity:** Low. **Confidence:** high.

**File and line:**
- `companion/src/circle.js:63-66` (`problemNumber`): `/^\\s*(?:(?:problem|question|exercise)\\s+(\\d{1,3})\\b|\\(?(\\d{1,3})[.)](?!\\d))/i`. It does not accept a `Q` prefix or a colon ("Q2.", "Q2)", "2:").
- `companion/src/guide/closer.js:33` uses that function for every line.

**What the person sees:** A worksheet whose questions are "Q1. Solve…", "Q2. Solve…", "Q3. Solve…" has no questions found by the closer. Asking "help me with question 2" produces "They named number 2, which was not found among the numbers on the screen (none)"; no close-up of the asked question is made (only the whole-window fallback) and cursor focus cannot pick a question.

**How to see it:** With OCR/app lines `Q1. Solve 2x + 5 = 9`, `Q2. Solve 3x - 2 = 7`, `Q3. Solve x/2 = 5`, the real `questionsIn` returns `[]`, and `lookCloser` reads: `They named number 2, which was not found among the numbers on the screen (none) …` (small Node check with `questionsIn`/`lookCloser`).

**Smallest fix:** Extend `problemNumber` to accept `q` (or `Q`) directly before the number (`q\\s*(\\d{1,3})[.):]?\\b`) and a colon after a number (`(\\d{1,3}):(?!\\d)`), keeping the existing forms and tests.

---

## 14. Low-confidence replies celebrate through Help

**Severity:** Low. **Confidence:** high.

**File and line:**
- `companion/src/tutor/session.js:30`: `SURE = 0.6` — below this a check claims nothing.
- `companion/src/tutor/session.js:166-168` (`judged`, the check path): downgrades `done`/`right` to `unsure` when `confidence < SURE`.
- `companion/src/tutor/session.js:261` (`took`, non-check path): `else this.put(lesson, lesson.verdict === 'done' || !lesson.nudge.say ? 'checked' : 'lesson');` — no confidence downgrade. `put` (`:268-276`) stores the verdict as it came.
- `companion/src/tutor/session.js:488-493` (`checkedView`): a `done` verdict gets pose `celebrating` and "That holds / Finished, and right."
- `companion/src/tutor/request.js:190`: confidence is exposed for every lesson, and a missing value becomes `0` (`Number(obj.confidence) || 0`), so a reply that omits it is also "low confidence".

**What the person sees:** They ask for help (not "Check my work") and the AI returns `verdict: done` with low confidence (0.2, or no confidence field). The card celebrates "That holds / Finished, and right." The identical reply through "Check my work" would instead be downgraded to "I can't read your work well enough to be sure" / ask rather than guess.

**How to see it:** Use the real `Tutor` with one fake reply (`confidence: 0.2`, `verdict: 'done'`) and call `t.check('')` vs `t.help('')` (`/tmp/t13.js`, `/tmp/final-proof.js`):

```
check: {"phase":"checked","verdict":"unsure","won":null}
help : {"phase":"checked","verdict":"done","won":{"head":"That holds","sub":"Finished, and right."}}
```

**Smallest fix:** Apply the `confidence < SURE` downgrade in `fit`/`put` for every kind, not only in `judged`: when `['done','right'].includes(lesson.verdict) && lesson.confidence < SURE`, set `verdict = 'unsure'` and set the same `ask` question/options used by `judged`, before the card is drawn. (Or call the same helper from `judged` and `took`.)

---

## 15. A half-finished voice folder counts as installed

**Severity:** Low. **Confidence:** high.

**File and line:**
- `companion/src/voice/index.js:166`: `hasModel(d, m) { return m.files.every((f) => fs.existsSync(path.join(d, f))); }` — only names are checked, never sizes or content.
- `companion/src/voice/index.js:184` (`installed`), `:207`: `install()` returns `status()` at once when `installed(v)` is true.
- The same existence-only check existed before 0.1.1 (`091ce9a5`), and the older `install()` extracted straight into the model folder, so an interrupted unpack could leave all seven names with a truncated or empty last file. The new 0.1.1 comment at lines 226 and 234 says an unpack "never passes for installed", but the check still cannot tell a complete folder from a damaged one.

**What the person sees:** A voice folder with all file names present but one file empty or short (e.g. `vocoder.int8.onnx` 0 bytes) is reported as "On this computer", never downloaded again, and not repaired when the switch is retried. The voice worker then fails or crashes when it loads it.

**How to see it:** `node /tmp/jc-hunt/voice-half.js` creates the model folder with the seven files, empties `vocoder.int8.onnx`, and calls the real `createVoice().status()` / `.install()`:

```
own.installed: true voice: supertonic-male-3 file sizes: 0 vs a real one is MBs
install fetched: 0 unpacked: 0 own.installed: true
```

**Smallest fix:** In `hasModel`, require each file to exist with size above a non-zero minimum (and, where known, a total size at least `m.unpacked`; add per-file sizes or hashes to `catalog.js`). If a model folder is incomplete, treat it as not installed and download/extract again (the current code already removes and replaces the folder on install).

---

## 16. Offline voice download shows the raw network error in Home

**Severity:** Low. **Confidence:** high.

**File and line:**
- `companion/src/voice/index.js` (download around lines 49-129): a connection failure rejects with the raw Node error (e.g. `getaddrinfo ENOTFOUND github.com`); `install` (`:204-242`) rethrows non-abort errors unchanged.
- `companion/home/home.js:102-106` (`voiceGet`) → `api.voiceInstall()`; the Home `run()` catch (`:24-27`) writes `String(e.message || e)` into the row/notice. There is no mapping to plain words.
- The tour path already has a friendly message: `companion/index.js:2807` catches and flashes `Tour.VOICE_FAILED_LINE`.

**What the person sees:** With no internet, turning on Pip's own voice or pressing the offer's Download shows the raw technical error ("getaddrinfo ENOTFOUND github.com" / "connect ETIMEDOUT") under the switch instead of a sentence about the connection.

**How to see it:** `node /tmp/jc-hunt/voice-offline.js` calls the real exported `download()` with `https://nonexistent.invalid/voice.tar.bz2`; output: `Home shows raw error: "getaddrinfo ENOTFOUND nonexistent.invalid"`.

**Smallest fix:** In `install`'s catch (or in `voiceGet`), map network errors (`ENOTFOUND`, `EAI_AGAIN`, `ECONNREFUSED`, `ETIMEDOUT`, `ENETUNREACH`, `EHOSTUNREACH`, HTTP errors) to a plain message such as "Could not download Pip's voice. Check your internet connection and try again." while logging the raw error. Keep the existing friendly tour line as the shared wording.

---

## 17. A found update is forgotten after a restart

**Severity:** Low. **Confidence:** high.

**File and line:**
- `src/update/index.js:74-79` (`look`): `keep({ looked: now() })` persists only the looked-at time; `found = u` and the resulting `state.phase = 'available'` live only in memory.
- `src/update/index.js:134-165` (`begin`): on the next launch it restores only `ready` (from `notes.ready`) or `current` (from a `done` result). `available` is never restored; state stays `idle`.
- `src/update/index.js:163-165`: the auto look tick only runs when `now() - notes.looked >= DAY`; since `looked` was saved a minute ago, no automatic check happens for up to a day.
- `companion/home/updates.js:18`: `default` (idle) displays "Just Click has not looked yet." even though it did look.

**What the person sees:** Just Click finds version X and tells/shows it. The person quits and opens it again a minute later: Settings → Updates says "Just Click has not looked yet." and there is no tray/menu "update ready" hint; the update will not be offered again until the next day (or a manual "Check now").

**How to see it:** `node /tmp/jc-hunt/remember.js` runs a real `createUpdates` on a fake signed feed (version 0.2.0), then a new instance one minute later with the same data dir:

```
first launch look: available 0.2.0
state.json: {"looked":1000000}
after relaunch begin(): {"phase":"idle","version":"","message":""}
auto look due after relaunch? false ms since look 60000
```

**Smallest fix:** Persist the found version and page with `keep({ looked: …, found: { version: u.version, page: u.page } })` and restore `available` (or `current` when the OS is too old) in `begin()` when it is newer than the running version. (A quieter alternative: when `begin()` finds `state.phase === 'idle'` and `notes.looked` is recent, start a quiet `look(false)` so the found state is rebuilt without waiting a day.)

---

## 18. "Restart and update" that reaches the installer busy timeout closes and never reopens the app

**Severity:** Low. **Confidence:** high.

**File and line:**
- `src/update/mac.js:77-86` (`SWAP`): `open_still` waits for the old pid and any process whose command path contains `$app/Contents/`, and for the lock directory; on timeout (`n > limit`, default `limit = 240` × `sleep 0.5` = about 120 s) it does only `say busy; exit 1` — no `start`.
- Other failure branches (`missing`, `blocked`) call `start "$@"` before exiting (`:88-96`), because `reopen=yes` was passed for "Restart and update".
- `src/leave.js:38-39`: when the installer was taken over (`taken = install({ asked: update })`), `finish()` does not call `app.relaunch()`, because it assumes the installer reopens the app; the busy branch breaks that assumption.
- `src/update/index.js:176-183`: spawns the installer detached with `reopen: asked`.

**What the person sees:** In Settings → Updates they press "Restart and update". Just Click closes. If, for about two minutes, the installer sees another process running from inside the app bundle (a helper still finishing) or a fresh lock left by a crashed installer, it writes `busy`, exits 1, and never opens Just Click. The person is left with no app open; the next manual launch reads the result and shows "Part of Just Click was still open, so the update was not installed. It is still ready." (`FAILED.busy` at `src/update/index.js:30`), but they must launch it themselves.

**How to see it:** `node /tmp/jc-hunt/busy.js` runs the real `mac.swapArgs(..., reopen: true, limit: 2)` with a fake `ps` reporting a helper inside the app bundle and a fake `open`; output:

```
exit 1 result busy opened null app version unchanged
ready still there: true
```

**Smallest fix:** In the busy-timeout branch, if the original app pid is gone (`! kill -0 "$pid" 2>/dev/null`) and `reopen=yes`, call `start "$@"` before exiting (and optionally clear a lock only when no installer owns it). Alternatively, don't include a lock as busy when the original pid is gone; only other live app processes should block.

---

## 19. Quitting or crashing during OpenCode setup leaves `.setup-*` folders †

**Severity:** Low. **Confidence:** high (from the code; not run through a full quit).

**File and line:**
- `src/plans/opencode-install.js:50-57`: `install()` creates `stage = await fsp.mkdtemp(path.join(root, '.setup-'))` under `tools/opencode/<version>/` and downloads the release zip into it.
- `src/plans/opencode-install.js:58-89`: cleanup is only `finally { await fsp.rm(stage, { recursive: true, force: true }); }`. If the app is quit or crashes while the 113 MB download or unzip is still running, the main process exits without running `finally`, leaving the `.setup-*` folder (and the downloaded zip) behind.
- Nothing removes old `.setup-*` folders at startup or at the next `install()`; each attempt creates a new `mkdtemp` name.

**What the person sees:** Repeated setup attempts after quitting mid-download leave several hidden `.setup-*` folders in Just Click's data folder (`tools/opencode/<version>/.setup-*`), holding parts of the zip (tens of MB each) that are never cleaned up. The `mkdtemp(root, '.setup-')` pattern and `finally`-only cleanup were already in `v0.1.0-test.2` (old lines 51 and 81), so this one predates 0.1.1; it is marked † for that reason.

**How to see it:** From the code: `finally` cannot run on `app.quit()`/process exit while `pipeline(response.body, …)` is in flight, and `root` is only touched by `mkdir`/`mkdtemp` in `install`; `grep -n "\\.setup-" src/plans/opencode-install.js` shows only the mkdtemp and the rm.

**Smallest fix:** At the start of `install()` (or once at app start), remove any existing `root/.setup-*` directories older than a few minutes / not owned by a currently running setup; keep the existing `finally` for normal errors and cancellation.

---

## 20. A graph point with a bad `on` formula silently disappears

**Severity:** Low. **Confidence:** high.

**File and line:**
- `companion/src/draw/graph.js:34`: `const points = spec.points.map((p) => { const f = p.on ? compile(p.on, ['x']) : null; return { ...p, y: f ? f(p.x) : p.y }; }).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));` — a point whose `on` formula throws/returns `NaN` gets `y: NaN` and is silently filtered out; no error is raised.
- `companion/src/draw/index.js:38-44`: `drawIt` sees a valid non-null graph scene and returns `ok: true`, so the AI is not asked to fix the formula and the card shows the graph with the point missing.

**What the person sees:** A card asks for a graph with a marked point A placed by a formula (e.g. `{ x: 0, on: 'x++', label: 'A' }`). `compile('x++', ['x'])` returns `null` (or the computed value would be non-finite), so `y` falls back to the missing `p.y` and `.filter` drops the point. The drawing shows the curve but no dot and no "A"; no failure is reported. A broken drawing is presented as valid.

**How to see it:** `/tmp/final-proof.js` part 5 calls the real `drawIt`:

```
5 GRAPH bad on: true dots: 0 labels A: 0
```

**Smallest fix:** Validate a point's `on` expression explicitly: if `p.on` is present, compile it and require a finite result at `p.x`; if compilation returns `null` or the value is not finite, return `null` from the graph builder (so `drawIt` returns `{ ok: false, why: 'a formula in the graph cannot be read' }`). Keep the filter only for points without `on` that genuinely lack a finite coordinate.

---

## 21. Excel sends hidden worksheet names to the AI

**Severity:** Low (privacy: names only; cell contents stay limited to the visible range). **Confidence:** high.

**File and line:**
- `companion/src/apps/excel.js:67` (`STATE` AppleScript): asks Excel for `my joined({name of worksheets of active workbook})` — all worksheets, including hidden ones.
- `companion/src/apps/excel.js:140` (`parseState`): stores that list in `s.sheets`.
- `companion/src/apps/excel.js:159` (`describe`): writes `Sheet "<active>" of "<name1>", "<name2>", …` into the text sent to the AI, up to 12 names. The rule is "only the cells on the screen are read" (`AGENTS.md:42`, `excel.js:10`), and a hidden sheet's name is not on screen.

**What the person sees / what leaves:** Asking about a workbook with visible "Sheet1" and hidden "Hidden Salary 2025" sends `Sheet "Sheet1" of "Sheet1", "Hidden Salary 2025"` in the Excel text given to the model (and the lookup), although only the visible cells A1:C1 were read.

**How to see it:** Run the real `parseState` + `describe` with a state whose `sheets` are `Sheet1` and `Hidden Salary 2025`:

```
Sheet "Sheet1" of "Sheet1", "Hidden Salary 2025". Active cell A1. On screen true. Cells in use 3. …
A1: Jane Doe | B1: Engineer | C1: 120000
```

**Smallest fix:** Ask only for visible sheet names in the AppleScript (`name of (worksheets of active workbook whose visible is true)`), or return each sheet's `visible` and filter `s.sheets` to visible ones in `parseState`. Keep `s.sheet` (the active sheet is visible by definition).

---

## 22. Codex lookup source sites are not checked against what was searched

**Severity:** Low. **Confidence:** high (the difference is in the code).

**File and line:**
- `src/plans/lookup.js:52`: `sites(urls)` turns any cited URL into up to three host names.
- `src/plans/lookup.js:62-76` (`createGate`): Claude's gate records `found` URLs from `WebSearch` results and `opened` URLs that were actually fetched; `gate.sources(cited)` only accepts cited URLs that are in `found` (or falls back to `opened`).
- `src/plans/lookup.js:148`: Claude path calls `report(ev.result, gate.sources)`.
- `src/plans/lookup.js:120-123` (`report`) calls `sourcesFor(cited)`; `:207` Codex path calls `report(words, sites)` — the raw `sites` function, with no check that a cited address ever came up in search.
- `AGENTS.md:12`: "A page is opened only if the search returned that address." Codex does not open pages, so the risk is the source labels shown to the person, not a page open.

**What the person sees:** On a Codex look-up, the "Sources" shown under the answer can name a site that the model wrote on its `SOURCES:` line but that never appeared in the search results (a hallucinated address, or one supplied by text in a page). Claude's path filters such addresses out. A made-up or unrelated domain is shown as the source.

**How to see it:** `readReport` extracts any URL on the `SOURCES:` line and `sites()` turns it into a host, with no allow-list (`src/plans/lookup.js:52, 55-59`); the contrast with `gate.sources` at `:76` and its use at `:148` versus `:207` is direct. A tiny check:

```js
const L = require('./src/plans/lookup');
const { cited } = L.readReport('Carbon dioxide is a gas.\nSOURCES: https://evil-not-returned.test/page');
console.log(cited.map(L.siteOf));   // [ 'evil-not-returned.test' ] — accepted; Claude's gate would drop it
```

**Smallest fix:** For Codex, collect the URLs returned in `web_search` events (or, if the events do not carry result URLs, do not show source chips at all), and pass a filter like `gate.sources` that keeps only cited URLs that match those results. Never derive source labels from the model's `SOURCES:` line alone.

---

## 23. Press-once and single-key talk keys still say "Hold … to talk"

**Severity:** Low. **Confidence:** high.

**File and line:**
- `companion/home/now.js:54-63` (`paintStrip`): always builds `Hold` + `<key>` + `to talk`; `state.once` is available (set at `:293`/`:321`) and is already used correctly in the empty-state line at `:147` ("Press … press again."), but `paintStrip` ignores it.
- `companion/home/home.js:153` (`paintDictation`): appends `' To ask Pip a question instead, hold ' + talkKeys + '.'` regardless of press-once. The same file's `pttNote` at `:491` correctly switches wording using `currentStatus.ptt.once`.
- Single-key talk keys are always press-once (`companion/index.js:5143`: `pttOnce()` is true when `TalkKey.alone(...)`), and the Mac setting "Press once" (`pttOnce`) makes any chosen combo press-once.

**What the person sees:** They choose press-once in Settings (or pick a single function key / one-key shortcut, which is always press-once). The dashboard strip still says "Hold [key] to talk", and the dictation note says "To ask Pip a question instead, hold [key]." A person who follows "Hold … to talk" holds the key, speaks and lets go — the microphone stays listening until they press the key again (up to the 60 s `PTT_ONCE_MAX_MS` timeout) instead of sending, which looks like a stuck listening key.

**How to see it:** From the code: `state.once` is true (`now.js:293,321`) but line 60 emits the literal `'Hold'`; `home.js:153` hardcodes `'hold '` while `home.js:491` uses `p.ptt.once ? 'Press' : 'Hold'` (via `currentStatus.ptt.once`). The UI text is the only wrong part; the key logic itself (`pttOnce`, `pttStart`/`pttStop`) behaves as press-once.

**Smallest fix:** In `paintStrip`, build the label from `state.once`: `(state.once ? 'Press' : 'Hold')` … `(state.once ? 'to talk, press again to send' : 'to talk')`. In `paintDictation`, pass whether the talk key is press-once (the status already has `ptt.once`) and write "press" instead of "hold" in that sentence, matching `pttNote()`.

---

## Checked and found fine

- **Talk key choices and key logic:** `TalkKey.check` on a Mac refuses plain typing keys, Shift + typing keys and macOS shortcuts (Cmd+C/V/X/Z/A/S/Q/W/Space/Tab etc.), warns for allowed desktop shortcuts, allows single keys only from function keys / Home / End / Page Up/Down / backquote / backslash, and returns clear warnings. The Mac recorder is guarded by `keyRecording()` in `pttPressMac` (`companion/index.js:5343-5345`), and `disableCompanion` cancels held listening and resets recording (`:2333-2341`). Stored keys are reloaded through `registerShortcuts`/`registerPttShortcut`; an unavailable requested key falls back and is rejected in Home/tour when it is a fallback. `pttCancel` and `pttStop('toggle')` release the microphone. No stuck-listening case was found beyond the wrong "Hold" wording (#23).
- **Stop/Off for everything else new:** `stopEverything` stops answers (including lookups/OpenCode via `stopAnswers`), speech, PTT, dictation, quick commands, Hands, tasks, routine, greeting, tutor, assignment, guide, lookup note and capture; `disableCompanion` also unregisters shortcuts and stops focus guard/reminders/import watcher. The gaps are the update and voice jobs (#5, #6) and the Off key registration (#7).
- **Lookup privacy besides the memory path:** folder/vault `reference` suppresses lookup; screen answers check `!pageText && !s.appSays && !(look && look.reading)`; page/recall/watch prompts disable lookup; Hands has no lookup; Claude/Codex/OpenCode tool lockdowns are intact; `opencode-api.js` rejects tools; `cleanQuery` blocks emails, URLs, long digit runs, token-shaped and key-shaped strings, and the supplied private words. `cleanQuery` blocks the full name and sensitive facts; the gap is that saved notes/name are not supplied to it and `lookup` is not disabled (#1), and Excel hidden names (#21). **Caveat, possibly by design:** pointing still passes `lookup` on its first steps when no Excel state is present (`companion/src/guide/session.js:534`: `lookup: !s.steps.length && !s.appState`). `appState` comes only from Excel (`companion/index.js:3057-3058`: `if (!IS_MAC || !isOn() || !Excel.isExcel(fg)) return null;`), so for every other front window the prompt holds the screenshot, window title and control names (`companion/src/guide/pointing.js:75-86`) while a lookup can be requested. Excel cells (`appState`), page words (`pageText`), app text (`appSays`) and screen-answer reading are guarded. The earlier report raised the pointing prompt; the fix commit (`1237ebd`) guarded only `appState` there, so this is not counted as a new bug, but if AGENTS.md's "never the screen" is meant to cover window titles and control labels too, this is still an open gap.
- **Closer screen reading, other cases:** normal numbered questions, named numbers ("number 2", "problem 3", "question three"), selection > typing > cursor precedence, "not found" and "twice" readings, close-up box bounds and `lost` (no misleading close-up when no questions matched) work as intended. Problems found are the four closer cases (#10-#13).
- **Worked examples / drawings / chemistry, other cases:** normal 3D stereochemistry at a stereocentre (backside attack flipping R/S) is checked correctly; a mismatch with a turned stereocentre is rejected; RDKit structures/claims are rechecked; a chemistry check that returns `ok:false` triggers the second look and then downgrades to unsure with the "could not confirm" text (`session.js:180-217`); drawings with valid formulas render; `drawIt` rejects bad SMILES, bad structures and oversized drawings. The bugs are #2, #3, #4, #8, #14, #20.
- **OpenCode setup, other cases:** using the person's own copy when it fits works (tested with a fake CLI); old/newer/unknown-version copies are refused with their own message; the free option stays hidden until `try-free-option`; download size and free-space check (114 MB download / 235 MB unpacked, 549 MB needed) happen before any download; the downloaded zip's SHA-256 and the unzipped binary's digest are checked; `unzip` failure and verification failure clean the stage in `finally` and show a plain message; cancel stops the download; installing to the private copy with no own copy is handled. Also note the `.setup-*` leftovers (#19).
- **Pip's voice, other cases:** the choice is only offered after showing its size; turning the voice off during download aborts the fetch and drops parts (tested with fake fetch); an interrupted download resumes with a `Range` request (`/tmp/jc-hunt/voice-resume.js`: request 1 no range, request 2 `bytes=400-`, final file ok); the archive hash is checked; the unpack is staged and moved in whole; space is checked first; the tour shows a friendly failure line (`Tour.VOICE_FAILED_LINE`). Bugs are #6, #15, #16.
- **Updates / Quit / Restart, other cases:** the newest fixes in `src/leave.js`, `src/quit-guard.js` and `src/update/` hold under their existing tests and scripts: update manifest signature/hash/verify; download chunk size limit, stall timeout and cancel during download; unpack/space/fake/missing outcomes; `SWAP` quoting, lock handling, blocked/missing restart paths and reopening on those paths; permissions `same`/`each`/`lost`; `stayed()` disarms a restart/update; exam shut-off calls `leave.stayed()` and holds updates; `beforeRestart` tour/permissions resume; the previous-hunt fixes (signature before unpack, save-quit guard with update, held updates during exams, permissions wording, `tour_resume` cleanup on cancelled restart) are present. Existing update/quit/quit-guard/mac-permissions/intro tests were run earlier in this hunt: 75 pass, 2 skipped. Bugs found are #5, #17, #18 (plus #16 voice notice).
- **No changes:** `git status` at the base was clean; no app code, test, or `website/` file was touched.

## Needs a Mac / Windows / real run (could not check here)

- **Mac desktop:** real global-shortcut registration and key capture while Off (#7 in a real app), macOS permission prompts, real `hdiutil`/`codesign`/`open` behavior for updates, the real update swap across a full quit, and `osVersion` from `process.getSystemVersion()` (code looks right: it returns the macOS product version; not run on a Mac here).
- **Real Excel + AppleScript:** whether AppleScript accepts the proposed `whose visible is true` filter and how Excel behaves with hidden sheets (#21 was proven with `parseState`/`describe` only); also the first-run Automation prompt.
- **Real RDKit / chemistry inputs:** the checks were run with `@rdkit/rdkit` installed in `/tmp` and Node 24; a real homework screenshot with E/Z drawings and wedge/dash cases should be tried to confirm the proposed rejection does not fail valid E/Z retention steps (#3). RDKit failing to load (#4) is simulated.
- **Real OpenCode download / unzip / free-model limit:** own-copy retry was proven with a fake CLI and fake server (#9); space failure, a broken download, and a real OpenCode 2.6.x free-model limit should be tried on a Mac. `.setup-*` cleanup on an actual quit mid-download (#19) was read from code only.
- **Real voice download off network / cancel mid-unpack:** cancellation during unpack (#6) and the offline message (#16) were proven with a fake download/unpack and a real `download()` against an invalid host; a real 128 MB download with a dropped connection and a real disk-full unpack were not run.
- **Windows:** the Windows talk-key rules (shorter list in `setPttShortcut`), Windows global-shortcut behavior, and the Windows recorder path were not run. Nothing new was changed in Windows-only code in 0.1.1 except shared talk-key/strip wording (#23), which is proven from the shared files.
- **Screenshots / visual layout:** the card/closer wording and the dashboard strip text were read from the code and rendered strings in the pure functions; the actual overlay/Home windows were not opened or viewed.
