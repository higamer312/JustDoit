# Just Click: bugs in the newest features

Read-only bug hunt. No app code was changed.

- Base: `just-click/make-it-ours` at `4610ecf` ("Merge remote-tracking branch 'origin/just-click/make-it-ours' into claude/project-thread-gz8bjh")
- Branch: `freebuff/new-features-hunt`
- Date: 2026-12-26
- Scope: the in-app updater, online lookups, Pip's arrows and the Island moving aside, Excel help, Quit and Restart, and the dashboard opening after permissions.
- Code read: `src/update/*`, `src/leave.js`, `src/children.js`, `src/quit-guard.js`, `src/main-companion.js`, `companion/index.js`, `companion/src/guide/*`, `companion/src/apps/excel.js`, `companion/src/lookup.js`, `companion/src/tour.js`, `companion/home/*`, `companion/renderer/*`, `AGENTS.md`.
- Method: static reading only. The app was not run. Line numbers are from base `4610ecf`.

Short answer: 7 bugs. The most serious is a privacy bug: online lookups stay switched on for prompts that already hold folder files, notes, page words, Excel cells, the screen and the names of its controls. That breaks the rule in `AGENTS.md` and the lookup module's own promise. The rest are update/restart resume and install housekeeping bugs, plus two Quit edge cases found in review.

## Summary

| # | Bug | Feature | Severity | Confidence |
|---|-----|---------|----------|------------|
| 1 | Online lookups run on prompts that hold the screen and its controls, files, notes, page words or Excel cells | Online lookups | High | high |
| 2 | "Restart and update" skips `beforeRestart`, so the tour and permissions card do not resume | Updater / Restart | Medium | high |
| 3 | Quit during unpack leaves the update disk image mounted and blocks every later update | Updater / Quit | Medium | high |
| 4 | `begin()` deletes the installer's lock at startup, allowing two installers to swap at once | Updater | Low | high |
| 5 | The permissions card after an update loses its "new version" wording after Restart | Dashboard after permissions | Low | high |
| 6 | The quit guard can stop the proctored-exam shut-down from quitting | Quit | Low–Medium | high |
| 7 | A cancelled Restart leaves `tour_resume` armed, so a later launch reopens the tour or permissions card | Quit / Restart | Low | high |

---

## 1. Online lookups run on prompts that hold the screen and its controls, files, notes, page words or Excel cells

**Severity:** High.

**File and line:**
- Rule: `AGENTS.md:10-12` — "Never pass `lookup` where the reply can act (Hands) or where the prompt holds a page, a file or notes." The lookup module says the same: "only the search words leave, never the screen, files or notes" (`companion/src/lookup.js:7`).
- `companion/index.js:4087-4114` (`companionGuideContext`): a call through `guideLlm()` can get the user's folder context (`hooks.folderContext(ask)` at 4099, wired to `folders.context` in `src/main-companion.js:463`) and notes vault context (`getRecall().vaultContext(ask)` at 4100) added to the last user turn: the folder reference at 4106 and the notes at 4109. `companion/home/folders.js:94-114` returns up to 60,000 characters of file text (`:113`) when a folder is enabled; the notes need matching words and "my/our/mine" (`companion/src/recall/vault.js:170-174`). The wrapper removes `lookup` only from the params it passes on (4110), then calls `completeWithLookup` whenever the original `lookup` was true (4111-4112).
- `companion/index.js:4182` (`guideLlm = companionGuideContext(planLlm())`), used by `answerPlain` (`:6988`) and both guide entry points (`:3754`, `:4867`).
- `companion/index.js:6980, 6988, 6994` (`answerPlain`): `lookup: !opts.prompt`. A plain ask has no `opts.prompt`, so lookup is true while `companionGuideContext` can have put the folder file and/or notes into the prompt.
- `companion/src/lookup.js:84-96` (`completeWithLookup`): reads `[LOOKUP: ...]` from the model's reply, runs `cleanQuery(asked, privateWords)` (`:26-39`), and on a non-empty query calls `lookup(query, signal)` (`:88`). `cleanQuery` blocks emails, URLs, 7+ digits, 30-character tokens, key-shaped strings and the person's full name or private memory words. A short phrase copied from a file, note, page, screen control or spreadsheet cell passes it unchanged.
- Every guide's first pointing call: `companion/src/guide/session.js:531` sends the screenshot (`imageDataUrl: cap.dataUrl`) with `lookup: !s.steps.length`, which is true. The prompt names the front window's controls (`session.js:505`, `companion/src/guide/pointing.js:79-80`). With Excel in front, it also holds the sheet text: `pointing.js:81` adds `app.text`, `companion/src/apps/excel.js:156-168` (`describe`) writes up to 40 rows x 16 columns of cell values and formulas, and `companion/index.js:3040-3050` (`readAppState`) and `:4866` supply it.
- Screen answers of mode `ask`: `companion/src/guide/session.js:725` sends the screenshot with `lookup: (s.answer || 'ask') === 'ask'`, which is true. The prompt names the controls (`companion/src/guide/screen-answer.js:66-68`) and, when `s.page` is set, holds the window's page words and `app.text` (`session.js:660-668`, `screen-answer.js:56, 61, 69-70`). `companion/index.js:6841-6852` sets `answer: pg.mode, page: true` at `:6851` for page asks that are not `read` when drawing is on; drawing is on by default where screen reading works (`:4840`: `drawOnScreen !== false`). Page questions like "what does this page say" are mode `ask` (`companion/src/reflex/rules.js:392-393`; `companion/src/guide/screen-ask.js:83` returns `page: true`). "What does this error mean" is mode `ask` (`screen-ask.js:71`) with the screen and control names.

**What happens:** A prompt that carries the person's own file text, notes, page words, spreadsheet cells or the screen and its control names is sent to the answerer with `lookup` enabled. The lookup rule is added to the turns, so the model can reply `[LOOKUP: short words]`. If those words are an ordinary short phrase taken from that content, `cleanQuery` lets them through and the separate lookup process sends them out; `onLookup` shows "Looking up: ..." only after the words were chosen. This relies on the model obeying the prompt rule not to copy private or screen text, instead of the hard rule that lookup is never passed where the prompt holds a page, a file, notes or the screen. It also weakens the protection against text in a file or page that tries to steer the answer: if the model emits a short lookup phrase from that content, `cleanQuery` does not stop it.

**How to see it:**
1. Folder text: add and enable a folder in Home → Files with a .txt, .md or .docx file; ask a plain general question that names that content, such as "Explain the Krebs cycle from my biology notes" (a plain ask with no `opts.prompt` goes to `answerPlain`). `companionGuideContext` prepends the file text and passes `lookup: true`. If the model replies with `[LOOKUP: ...]` using a short phrase from the file, the "Looking up:" flash shows that phrase and the lookup process receives it.
2. Notes: the same with a notes vault set in Home → Files and an ask about the person's own notes ("my ...").
3. Screen and controls: on any guide's first step (ask "where is Save" in a window with named controls), or the screen answer for "what does this error mean", the model call has `lookup: true` with the screenshot and control names in the prompt; a short `[LOOKUP: ...]` phrase from a control name passes `cleanQuery`.
4. Page words: with drawing on (default), open a page with private text and ask "what does this page say?". `index.js:6851` starts the screen answer with `page: true`; `session.js:725` passes `lookup: true`; the prompt contains the page text.
5. Excel: on a Mac with Excel Automation allowed, open a sheet with data and ask a first guide question such as "how do I total column B?". The first pointing call has `lookup: true` and the prompt contains the cell values from `describe()`.

**Note on tests:** `companion/test/lookup.test.js:166-167` only counts one `lookup: !opts.prompt` in `index.js` and two `lookup:` lines in `session.js`; it does not check what else is in the prompt when lookup is on, so it does not catch this.

---

## 2. "Restart and update" skips `beforeRestart`, so the tour and permissions card do not resume

**Severity:** Medium.

**File and line:**
- `src/leave.js:57-62` (`restartToUpdate`): sets `update = true` and `restart = { execPath, argv }`, then calls `app.quit()` without calling `beforeRestart`. The plain restart does call it: `src/leave.js:50-55`, line 53 (`quietly('before restart', beforeRestart)`).
- Wiring: `src/main-companion.js:396` (`beforeRestart: () => companion?.beforeRestart()`); `companion/index.js:7869` (`beforeRestart: () => tourArmResume()`); `companion/index.js:6053` (`tourArmResume` writes `tour_resume`: `'perms'` for the tray permissions card, `true` for the tour).
- Both update paths use `restartToUpdate`: "Restart and update" from Home/Updates and the tray (`src/main-companion.js:382-392`, `:391`; tray item `companion/index.js:2424-2426`) and "Update anyway" in the same function (`:386-390`).
- Resume happens only when `tour_resume` was saved: `src/main-companion.js:532` (`companion.resumeTour()` only if `api.getPreferences().tour_resume`), `:526` (opens Home for it). `companion/index.js:7859-7865` (`resumeTour`) then reopens the saved card, or calls `permsOpen()` for `'perms'`. The saved tour position (`tour_step` at `companion/index.js:5856` and `:5987`) is only read with `from === 'resume'` (`:6136`); a Home "Start the introduction" starts again at the first step (`:6133-6136`).

**What the user would see:** If the intro is running (including the Mac permissions card) and an update is ready, choosing "Restart and update" from the tray or Home quits and updates, but on relaunch the tour does not continue and the permissions card does not come back. On a first-run profile Home opens (because `tour_pending` is set by `tour.onFirstWindow`, `companion/src/tour.js:122`, and `shouldShow` at `:121` is true; `src/main-companion.js:524`); the tour shows as not running, and pressing "Start the introduction" starts from the first card instead of the saved card. On a profile where Home had already been seen before this update (`home_seen` true, so `tour_pending` was never set), no window opens at all; the tour or permissions card simply disappears. The same happens for "Update anyway" when the update changes the Mac signature.

**How to see it:**
1. On a Mac with a packaged build, get an update to the `ready` state (Home → Settings → Updates → Download).
2. Start the intro so a tour card or the permissions card is on screen (for example, first run: Start the introduction, reach the permissions card, leave a switch off; or any card after the first).
3. Open the menu bar icon and click "Restart and update to <version>" (or use the Home Updates card).
4. After the app reopens, the tour card is not running and the permissions card is gone. Choose the tray's plain "Restart Just Click" in the same state instead: the tour or permissions card comes back.

---

## 3. Quit during unpack leaves the update disk image mounted and blocks every later update

**Severity:** Medium.

**File and line:**
- `src/update/index.js:46`: `mount = path.join(dir, 'open')` (`dir` is `<userData>/updates`).
- `src/update/index.js:110-128` (`get`): downloads, then `await mac.unpack(file, place, u.version, run, mount)` (`:118`). On any error it removes the ready copy and sets `phase: 'failed'` with `FAILED[e.kind]` (`:122-126`); `FAILED.unpack` is "The new version did not pass its check, so I deleted it. Nothing was changed." (`:27`).
- `src/update/index.js:131-140` (`begin`): on the next start removes only `resultFile`, `download.dmg` and `place.lock` (`:137`). It never detaches or clears the `open` mount.
- `src/update/mac.js:38-48` (`unpack`): `fs.mkdirSync(mount, { recursive: true })` (`:41`), then `hdiutil attach ... -mountpoint mount` (`:42`). If attach fails, it throws at `:43` before the `try/finally`, so no detach runs. `ditto` copies at `:45`; detach is only in `finally` at `:47`.
- Quit kills the helpers: `src/main-companion.js:428-430` (`before-quit` → `leave.leaving()`, `will-quit` → `leave.finish()`), `:398-405` (`endHelpers` calls `children.endAll()`), `src/children.js:25-30` (SIGKILLs every tracked child and sets `ended = true`), `src/children.js:21` (a child started after that is killed at once). The updater's `run` tracks each `hdiutil`/`ditto` child (`src/update/index.js:54-63`, line 56).

**What happens:** Quitting while the updater is attaching the disk image or copying the app kills `hdiutil`/`ditto`. The async `finally` detach cannot save it: any detach child started after `endAll()` is killed immediately, and the process exits. The volume opened from `download.dmg` stays mounted at `<userData>/updates/open`. On the next attempt, `mac.unpack` calls `hdiutil attach` with the same `-mountpoint`, which is now already a mounted volume, so attach fails and `get()` reports "The new version did not pass its check, so I deleted it. Nothing was changed." This repeats on every retry. Only a reboot or a manual `hdiutil detach` clears it. The stale mount only happens if the Quit lands after `hdiutil attach` has mounted the image (during the `ditto` copy or the end of attach); quitting during the download itself leaves no mount.

**How to see it:**
1. On a Mac, start an update download (Home → Settings → Updates → Download), ideally a large dmg so the copy takes a moment.
2. While Settings → Updates shows "Checking <version>" ("This takes a minute." — the `unpacking` state, `companion/home/updates.js:15`), quit Just Click (tray → Quit Just Click, or Cmd+Q).
3. Relaunch. In a terminal, `<userData>/updates/open` is still a mounted volume (for example `mount | grep updates/open`, or Finder shows the mounted image).
4. Download again. It fails every time with "The new version did not pass its check, so I deleted it. Nothing was changed." and the log shows `hdiutil attach ... the download would not open`.
5. After a reboot (or `hdiutil detach <userData>/updates/open`), the same download works.

The failure of `hdiutil attach` on an already-mounted mount point is the expected macOS behavior; it was not run here.

---

## 4. `begin()` deletes the installer's lock at startup, allowing two installers to swap at once

**Severity:** Low. (Unsafe install race, but the window is short: the app must be opened and quit again while an installer is between swap steps.)

**File and line:**
- Lock location: `src/update/mac.js:23` (`lock: path.join(hold, 'lock')`, inside `.just-click-update` beside the app).
- The installer takes the lock: `src/update/mac.js:72-80` — comment at 72: "Two installers can wait at once (Just Click opened and quit again meanwhile): only one may do the change." It loops until `open_still` is false and `mkdir "$lock"` succeeds (`:75`); `trap 'rmdir "$lock" 2>/dev/null' EXIT` at `:80`. It then does `rm -rf "$previous"; mv "$app" "$previous"; mv "$ready" "$app"` (`:83-86`) with no further check that the app is closed.
- The app deletes that lock on every start: `src/update/index.js:137` (`remove(place.lock)` inside `begin()`); `remove` is `fs.rmSync(p, { recursive: true, force: true })` (`:52`).

**What happens:** The lock is the only thing that stops two updater installers from running the swap at the same time. Starting Just Click while an installer holds the lock deletes `.just-click-update/lock` from under it. The running app also means the first installer's `open_still` check is bypassed, so it can rename the running app bundle (`mv "$app" "$previous"` at `mac.js:85`) while Just Click runs from it. If the person then quits, a second installer spawned at that quit can take the now-free lock and run the same `rm -rf`/`mv` sequence beside the first. That is the unsafe install state the locking was added to prevent.

Note for a fix: `begin()` removing `place.lock` also clears a lock left behind by a crashed installer; a stale lock would otherwise block installs for the installer's wait limit (`limit = 240` x 0.5 s) and end with `busy`. The cleanup should remove only a stale lock (no live installer), not be dropped.

**How to see it:** From the code. To hit it by hand: with an update ready, quit Just Click so the installer starts; open Just Click again during the swap window (old copy is still at the app path until `mv`); the startup `begin()` removes `.just-click-update/lock` (check with `ls .just-click-update` in the app's folder); quit again quickly. The second installer now passes `mkdir "$lock"` and both installers can move/delete the app copies. A simple check: `begin()` removes a lock directory it did not create, even while `place.lock` exists.

---

## 5. The permissions card after an update loses its "new version" wording after Restart

**Severity:** Low.

**File and line:**
- After an update, the card is opened with the update wording: `companion/index.js:5908-5918` (`macPermsAfterUpdate`), line 5917 `permsOpen({ updated: true })`.
- `permsOpen` stores it as `permsUpdated: updated` (`companion/index.js:6073-6077`), and `tourPermsView` passes `updated: !!T.permsUpdated` to `Tour.permsCard` (`:5934-5936`). `companion/src/tour.js:314-354` uses `info.updated` for the title "Allow the new version" (`:345`), the body explaining that macOS treats the new version as a new app (`:346`), its spoken line (`:347`) and the "Off for this version" row text (`:334`).
- Restarting from that card arms `tour_resume = 'perms'` (the card is `permsOnly: true`, so `tourArmResume` at `companion/index.js:6053` writes `'perms'`; `tourPermsRestart` at `:6054-6056` calls `hooks.restartApp()` = `leave.restart()` at `src/main-companion.js:453`).
- On the next launch, `resumeTour` sees `'perms'` and calls `permsOpen()` with no argument (`companion/index.js:7859-7864`), so `updated` defaults to `false` (`:6073`). The saved state is not restored.

**What the user would see:** After an update, the permissions card says "Allow the new version" and explains that the switches can look on but belong to the old version. The card tells the person to press "Restart Just Click" (or macOS's "Quit & Reopen"). After the restart the card comes back with the first-run wording "Let Pip see and hear" / "macOS asks you to allow each one..." and rows lose "Off for this version", so the reason it is asking again is gone. The grant flow still works; only the explanation is lost.

**How to see it:**
1. On a packaged Mac where the update changes the signature (or an ad-hoc build, `signer()` returns `each`), finish the tour (`tour_done` true) and install a ready update. At startup `macPermsAfterUpdate()` opens the card with `updated: true`.
2. On that card, press "Restart Just Click" (or macOS's "Quit & Reopen" after turning the screen switch on) before completing the permissions.
3. After relaunch, the card is shown again through `resumeTour` → `permsOpen()` and its title/body/row wording are the first-run ones.

---

## 6. The quit guard can stop the proctored-exam shut-down from quitting

**Severity:** Low–Medium. (Needs a failed save, such as a full disk or a database error, while a proctored exam is detected.)

**File and line:**
- `src/main-companion.js:418-428`: comment at 418-419 says a lockdown browser can cover the box and "the quit happens either way"; `standDown` at `:420-426` calls `updates.hold()`, shows the exam box, calls `app.quit()` when it is dismissed (`:424`) and again from an 8 s timer (`:425`). Every quit goes through `app.on('before-quit', ... guardQuit(event) ...)` at `:428`.
- `src/quit-guard.js:5-36`: `guardQuit` calls `flush()` (`:14`, wired to `api.flushPersist()` in `src/main-companion.js:366`); on a failed save it prevents the quit (`:25`), sets `promptOpen = true` (`:26`) and opens the save warning dialog (`:27`; the `ask` at `src/main-companion.js:367`). While that dialog is unanswered, every later quit is prevented again: `if (promptOpen) { event.preventDefault(); return false; }` (`src/quit-guard.js:7-10`).
- `src/db.js:398-412` (`flushPersist`): a failed write returns `{ ok: false, ... }` (`:404-411`).

**What happens:** A proctored exam is detected (`examGuard`, `src/main-companion.js:427`) while saving fails. The "Just Click will close" box opens, but a lockdown browser covers it. The first `app.quit()` (`:424`) is cancelled by `guardQuit`, which opens the save warning dialog and sets `promptOpen`. The 8-second fallback (`:425`) calls `app.quit()` again, but `guardQuit` sees `promptOpen` and cancels it too. Nobody can answer the save dialog under the lockdown browser, so Just Click stays running during the exam, contrary to the comment and the exam-shutoff setting.

**How to see it:** From the code; the failed-save precondition can be made on a test profile (for example, make the data folder read-only or fill the disk), then open a proctored exam page so `examGuard` calls `standDown`. The exam box appears; after it is dismissed, the save-failure dialog takes the quit; the 8 s retry is also prevented; after 8 s the app is still running (check the process list or menu bar). If the save succeeds, `guardQuit` returns true and the shutdown works.

---

## 7. A cancelled Restart leaves `tour_resume` armed, so a later launch reopens the tour or permissions card

**Severity:** Low.

**File and line:**
- `src/leave.js:50-55` (`restart`): calls `beforeRestart` at `:53` before `app.quit()` at `:54`. (This is the Restart path; `restartToUpdate` skips `beforeRestart`, which is bug 2.)
- `companion/index.js:6053` (`tourArmResume`): writes `tour_resume` (`'perms'` or `true`) as soon as a restart is started while a tour or the tray permissions card is up.
- `src/leave.js:47` (`stayed`): when the person picks "Keep open" in the save warning, it resets only `restart` and `update`, not the saved `tour_resume` preference. Wired at `src/main-companion.js:367` (`leave.stayed()` when the dialog response is not "Quit without saving").
- Later launch: `src/main-companion.js:526` opens Home when `tour_resume` is set, and `:532` calls `companion.resumeTour()`; `companion/index.js:7859-7864` then resumes the tour (`tourStart('resume')`) or reopens the tray permissions card (`permsOpen()`), even though no restart was requested at that later quit.

**What happens:** On a Mac, press "Restart Just Click" (tray, or the permissions card's Restart button) while the tour or tray permissions card is up. `beforeRestart` saves `tour_resume` before `app.quit()`. If the quit is then blocked by a failed save and the person chooses "Keep open", the restart is cancelled but `tour_resume` stays in preferences. At a later ordinary quit and next launch, the leftover flag makes startup open Home and resume the tour or reopen the permissions card. (Finishing or closing the tour/card through its own end/skip path clears the flag, so this shows when the card or tour is still owed at the later launch.)

**How to see it:**
1. On a Mac, open the intro (a tour card) or the tray's "Mac permissions" card.
2. Start a restart ("Restart Just Click" from the tray or the card) in a state where saving fails (test profile with a read-only or full data folder).
3. In the "Just Click could not save" dialog, choose "Keep open".
4. Quit Just Click normally (tray → Quit Just Click) and launch it again. Home opens and the previous tour step or the tray permissions card comes back by itself; `tour_resume` in the preferences was left set by the cancelled restart.

---

## Checked, no code-backed bug found

- **Island moving aside / Pip's arrows:** static review of `companion/renderer/pill.js` `stepAside` and the `renderer.js` callers (`setIslandClear`, `syncIslandAside`, `endGuide`, `notchHome`, `islandLive`, guide target placement). No bug found in that read.
- **Excel help:** static review of `companion/src/apps/excel.js` (bounded refs, osascript timeouts, one in-flight read during the Automation prompt) and `watchApp` in `companion/src/guide/session.js`. No bug found in that read; the Excel content in the lookup prompt is part of bug 1.
- **Updater verification:** `src/update/verify.js` and `find.js` check the signed manifest (signature over the purpose-tagged text, version, file name, sha256, size, minSystem) and skip releases titled "DO NOT download"; the download checks size and hash before unpack. No bug found there.
- **Dashboard after permissions:** the invite path (`tourInviteDue`, `tourAfterPerms`, `showIntro`, `home:view` invite, `tourInvite`) and the startup `tour_resume` path line up in the code; only the wording bug in #5 was found.
