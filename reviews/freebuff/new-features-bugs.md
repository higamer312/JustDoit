# Just Click: bugs in the newest features

Read-only bug hunt. No app code was changed.

- Base: `just-click/make-it-ours` at `4610ecf` ("Merge remote-tracking branch 'origin/just-click/make-it-ours' into claude/project-thread-gz8bjh")
- Branch: `freebuff/new-features-hunt`
- Date: 2026-12-26
- Scope: the in-app updater, online lookups, Pip's arrows and the Island moving aside, Excel help, Quit and Restart, and the dashboard opening after permissions.
- Code read: `src/update/*`, `src/leave.js`, `src/children.js`, `src/quit-guard.js`, `src/main-companion.js`, `companion/index.js`, `companion/src/guide/*`, `companion/src/apps/excel.js`, `companion/src/lookup.js`, `companion/src/tour.js`, `companion/home/*`, `companion/renderer/*`, `AGENTS.md`.
- Method: static reading only. The app was not run. Line numbers are from base `4610ecf`.

Short answer: 5 bugs. The most serious is a privacy bug: online lookups are switched on for prompts that already hold folder files, notes, page words or Excel cells, which breaks the rule in `AGENTS.md`. The rest are an update restart that loses the setup resume, a stale disk image that blocks later updates, an installer lock that the app deletes at startup, and post-update permission wording that is lost after the restart.

## Summary

| # | Bug | Feature | Severity | Confidence |
|---|-----|---------|----------|------------|
| 1 | Online lookups run on prompts that hold folder files, notes, page words or Excel cells | Online lookups | High | high |
| 2 | "Restart and update" skips `beforeRestart`, so the tour and permissions card do not resume | Updater / Restart | Medium | high |
| 3 | Quit during unpack leaves the update disk image mounted and blocks every later update | Updater / Quit | Medium | high |
| 4 | `begin()` deletes the installer's lock at startup, allowing two installers to swap at once | Updater | Low | high |
| 5 | The permissions card after an update loses its "new version" wording after Restart | Dashboard after permissions | Low | high |

---

## 1. Online lookups run on prompts that hold folder files, notes, page words or Excel cells

**Severity:** High.

**File and line:**
- Rule: `AGENTS.md:10-12` — "Never pass `lookup` where the reply can act (Hands) or where the prompt holds a page, a file or notes."
- `companion/index.js:4087-4114` (`companionGuideContext`): every call through `guideLlm()` gets the user's folder context (`hooks.folderContext(ask)` at 4099, wired to `folders.context` in `src/main-companion.js:463`) and notes vault context (`getRecall().vaultContext(ask)` at 4100) added to the last user turn (4101-4107). `companion/home/folders.js:94-114` returns up to 60,000 characters of file text (`:113`). The wrapper removes `lookup` only from the params it passes on (4109), then calls `completeWithLookup` whenever the original `lookup` was true (4111-4112).
- `companion/index.js:4182` (`guideLlm = companionGuideContext(planLlm())`), used by `answerPlain` (`:6988`) and both guide entry points (`:3754`, `:4867`).
- `companion/index.js:6980, 6988, 6994` (`answerPlain`): `lookup: !opts.prompt`. A plain ask has no `opts.prompt`, so lookup is true while `companionGuideContext` has just put the folder file and/or notes into the prompt.
- `companion/src/lookup.js:84-96` (`completeWithLookup`): reads `[LOOKUP: ...]` from the model's reply, runs `cleanQuery(asked, privateWords)` (`:26-39`), and on a non-empty query calls `lookup(query, signal)`. `cleanQuery` blocks emails, URLs, 7+ digits, 30-character tokens, key-shaped strings and the person's full name or private memory words. A short phrase copied from a file, note, page or spreadsheet cell passes it unchanged.
- Guide prompt with Excel cells: `companion/src/guide/session.js:505` builds the pointing request with `app: s.appState`; `companion/src/guide/pointing.js:81` adds `app.text`; `companion/src/apps/excel.js:156-168` (`describe`) writes up to 40 rows x 16 columns of cell values and formulas; `companion/index.js:3040-3050` (`readAppState`) and `:4866` supply it for `Excel.GUIDE_RULES`. The first step of every guide passes `lookup: !s.steps.length` (`companion/src/guide/session.js:531`), which is true with the sheet text in the prompt.
- Screen answer prompt with page words and Excel cells: `companion/src/guide/session.js:660-668` reads the page words when `s.page` and calls `buildScreenAnswer` with `app: appSays`; `companion/src/guide/screen-answer.js:54, 61, 69-70` puts the page words (`<<<PAGE ... PAGE>>>`) and `app.text` into the prompt; `companion/src/guide/session.js:725` passes `lookup: (s.answer || 'ask') === 'ask'`.
- Entry that sets `page: true`: `companion/index.js:6841-6852`; at `:6851`, a page ask that is not `read` and has drawing on starts the guide with `answer: pg.mode, page: true`. Drawing is on by default where screen reading works (`:4840`: `drawOnScreen !== false`). Page questions like "what does this page say" and "what does the page say about X" are mode `ask` (`companion/src/reflex/rules.js:392-393`; `companion/src/guide/screen-ask.js:83` returns `page: true`).

**What happens:** A prompt that carries the person's own file text, notes, page words or spreadsheet cells is sent to the answerer with `lookup` enabled. The lookup rule is added to the turns, so the model can answer with `[LOOKUP: short words]`. If those words are an ordinary short phrase taken from the file, note, page or cell, `cleanQuery` lets them through and the separate lookup process sends them out; `onLookup` shows "Looking up: ..." only after the words were chosen. This relies on the model obeying the prompt rule not to copy private text, instead of the hard rule that lookup is never passed where the prompt holds a page, a file or notes. Text inside a file or page (which is treated as data) also has a path to ask the model for a lookup.

**How to see it:**
1. Folder text: add and enable a folder in Home → Files with a .txt, .md or .docx file; ask a plain general question that names that content, such as "Explain the Krebs cycle from my biology notes" (a plain ask with no `opts.prompt` goes to `answerPlain`). `companionGuideContext` prepends the file text and passes `lookup: true`. If the model replies with `[LOOKUP: ...]` using a short phrase from the file, the "Looking up:" flash shows that phrase and the lookup process receives it.
2. Notes: the same with a notes vault set in Home → Files and an ask about the person's own notes.
3. Page words: with drawing on (default), open a page with private text, ask "what does this page say?". `index.js:6851` starts the screen answer with `page: true`; `session.js:725` passes `lookup: true`; the prompt contains the page text.
4. Excel: on a Mac with Excel Automation allowed, open a sheet with data and ask a first guide question such as "how do I total column B?". The first pointing call has `lookup: true` and the prompt contains the cell values from `describe()`.

**Note on tests:** `companion/test/lookup.test.js:166-167` only counts one `lookup: !opts.prompt` in `index.js` and two `lookup:` lines in `session.js`; it does not check what else is in the prompt when lookup is on, so it does not catch this.

---

## 2. "Restart and update" skips `beforeRestart`, so the tour and permissions card do not resume

**Severity:** Medium.

**File and line:**
- `src/leave.js:57-62` (`restartToUpdate`): sets `update = true` and `restart = { execPath, argv }`, then calls `app.quit()` without calling `beforeRestart`. The plain restart does call it: `src/leave.js:49-55`, line 53 (`quietly('before restart', beforeRestart)`).
- Wiring: `src/main-companion.js:396` (`beforeRestart: () => companion?.beforeRestart()`); `companion/index.js:7869` (`beforeRestart: () => tourArmResume()`); `companion/index.js:6053` (`tourArmResume` writes `tour_resume`: `'perms'` for the tray permissions card, `true` for the tour).
- Both update paths use `restartToUpdate`: "Restart and update" from Home/Updates and the tray (`src/main-companion.js:382-392`, `:391`; tray item `companion/index.js:2424-2426`) and "Update anyway" in the same function (`:386-390`).
- Resume only happens when `tour_resume` was saved: `src/main-companion.js:532` (`companion.resumeTour()` only if `api.getPreferences().tour_resume`), `:526` (opens Home for it). `companion/index.js:7859-7865` (`resumeTour`) then reopens the saved card, or `permsOpen()` for `'perms'`. The saved tour position (`tour_step` at `companion/index.js:5856` and `:5987`) is only read with `from === 'resume'` (`:6136`); a Home "Start the introduction" starts again at the first step.

**What the user would see:** If the intro is running (including the Mac permissions card) and an update is ready, choosing "Restart and update" from the tray or Home quits and updates, but on relaunch the tour does not continue and the permissions card does not come back. Home opens (because `tour_pending` is still true) without the running state; pressing "Start the introduction" starts from the first card instead of the saved card. The same happens for "Update anyway" when the update changes the Mac signature.

**How to see it:**
1. On a Mac with a packaged build, get an update to the `ready` state (Home → Settings → Updates → Download).
2. Start the intro so a tour card or the permissions card is on screen (for example, first run: Start the introduction, reach the permissions card, leave a switch off; or any card after the first).
3. Open the menu bar icon and click "Restart and update to <version>" (or use the Home Updates card).
4. After the app reopens, the tour card is not running and the permissions card is gone. Choose the tray's plain "Restart Just Click" in the same state instead: the tour or permissions card comes back.

**Confidence:** high (code path is direct; the only caller of `beforeRestart` is `leave.restart`).

---

## 3. Quit during unpack leaves the update disk image mounted and blocks every later update

**Severity:** Medium.

**File and line:**
- `src/update/index.js:46`: `mount = path.join(dir, 'open')` (`dir` is `<userData>/updates`).
- `src/update/index.js:110-128` (`get`): downloads, then `await mac.unpack(file, place, u.version, run, mount)` (`:118`). On any error it removes the ready copy and sets `phase: 'failed'` with `FAILED[e.kind]` (`:122-126`); `FAILED.unpack` is "The new version did not pass its check, so I deleted it. Nothing was changed." (`:27`).
- `src/update/index.js:131-140` (`begin`): on the next start removes only `resultFile`, `download.dmg` and `place.lock` (`:137`). It never detaches or clears the `open` mount.
- `src/update/mac.js:38-48` (`unpack`): `fs.mkdirSync(mount, { recursive: true })` (`:41`), then `hdiutil attach ... -mountpoint mount` (`:42`). If attach fails, it throws at `:43` before the `try/finally`, so no detach runs. `ditto` copies at `:45`; detach is only in `finally` at `:47`.
- Quit kills the helpers: `src/main-companion.js:428-430` (`before-quit` → `leave.leaving()`, `will-quit` → `leave.finish()`), `:398-405` (`endHelpers` calls `children.endAll()`), `src/children.js:25-30` (SIGKILLs every tracked child and sets `ended = true`), `src/children.js:19-20` (a child started after that is killed at once). The updater's `run` tracks each `hdiutil`/`ditto` child (`src/update/index.js:54-63`, line 56).

**What happens:** Quitting while the updater is attaching the disk image or copying the app kills `hdiutil`/`ditto`. The async `finally` detach cannot save it: any detach child started after `endAll()` is killed immediately, and the process exits. The volume opened from `download.dmg` stays mounted at `<userData>/updates/open`. On the next attempt, `mac.unpack` calls `hdiutil attach` with the same `-mountpoint`, which is now already a mounted volume, so attach fails and `get()` reports "The new version did not pass its check, so I deleted it. Nothing was changed." This repeats on every retry. Only a reboot or a manual `hdiutil detach` clears it.

**How to see it:**
1. On a Mac, start an update download (Home → Settings → Updates → Download), ideally a large dmg so unpacking takes a moment.
2. While it shows "Unpacking", quit Just Click (tray → Quit Just Click, or Cmd+Q).
3. Relaunch. In a terminal, `<userData>/updates/open` is still a mounted volume (for example `mount | grep updates/open`, or Finder shows the mounted image).
4. Download again. It fails every time with "The new version did not pass its check, so I deleted it. Nothing was changed." and the log shows `hdiutil attach ... the download would not open`.
5. After a reboot (or `hdiutil detach <userData>/updates/open`), the same download works.

**Confidence:** high on the code path. The failure of `hdiutil attach` on an already-mounted mount point is the expected macOS behavior; it was not run here.

---

## 4. `begin()` deletes the installer's lock at startup, allowing two installers to swap at once

**Severity:** Low. (Unsafe install race, but the window is short: the app must be opened and quit again while an installer is between swap steps.)

**File and line:**
- Lock location: `src/update/mac.js:23` (`lock: path.join(hold, 'lock')`, inside `.just-click-update` beside the app).
- The installer takes the lock: `src/update/mac.js:72-80` — comment at 72: "Two installers can wait at once (Just Click opened and quit again meanwhile): only one may do the change." It loops until `open_still` is false and `mkdir "$lock"` succeeds (`:75`); `trap 'rmdir "$lock" 2>/dev/null' EXIT` at `:80`. It then does `rm -rf "$previous"; mv "$app" "$previous"; mv "$ready" "$app"` (`:83-86`) with no further check that the app is closed.
- The app deletes that lock on every start: `src/update/index.js:137` (`remove(place.lock)` inside `begin()`); `remove` is `fs.rmSync(p, { recursive: true, force: true })` (`:52`).

**What happens:** The lock is the only thing that stops two updater installers from running the swap at the same time. Starting Just Click while an installer holds the lock deletes `.just-click-update/lock` from under it. The running app also means the first installer's `open_still` check is bypassed, so it can rename the running app bundle (`mv "$app" "$previous"` at `mac.js:85`) while Just Click runs from it. If the person then quits, a second installer spawned at that quit can take the now-free lock and run the same `rm -rf`/`mv` sequence beside the first. That is the unsafe install state the locking was added to prevent.

**How to see it:** From the code. To hit it by hand: with an update ready, quit Just Click so the installer starts; open Just Click again during the swap window (old copy is still at the app path until `mv`); the startup `begin()` removes `.just-click-update/lock` (check with `ls .just-click-update` in the app's folder); quit again quickly. The second installer now passes `mkdir "$lock"` and both installers can move/delete the app copies. A simple check: `begin()` removes a lock directory it did not create, even while `place.lock` exists.

**Confidence:** high for the lock removal; medium for hitting the short race by hand.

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

**Confidence:** high.

---

## Checked, no code-backed bug found

- **Island moving aside / Pip's arrows:** `companion/renderer/pill.js` `stepAside` and the `renderer.js` callers (`setIslandClear`, `syncIslandAside`, `endGuide`, `notchHome`, `islandLive`, `showGuideTarget`) were traced. The offset is recomputed when the pill grows or goes live, cleared on guide end/dismiss/notch home, and `positionBubble`/`placeBesideLasso`/stop-button placement account for the moved pill. No stuck offset, crash or loop was found.
- **Excel help:** `companion/src/apps/excel.js` bounds refs, times out osascript runs, reuses one in-flight read during the macOS Automation prompt, and `watchApp` stops when the step/session changes. `editing()` uses the `ax.focused` operation that exists in the helper. No code-backed crash or unstoppable wait was found.
- **Dashboard after permissions:** the invite path (`tourInviteDue`, `tourAfterPerms`, `showIntro`, `home:view` invite, `tourInvite`) and the startup `tour_resume` path line up; only the wording bug in #5 was found.
- **Updater verification:** `src/update/verify.js` and `find.js` check the signed manifest (signature over the purpose-tagged text, version, file name, sha256, size, minSystem) and skip releases titled "DO NOT download"; the download checks size and hash before unpack. No bug found there.
- **Quit and Restart core:** `leave.js` 4-second fallback, the quit guard, `children.endAll`, and `stopAll` wiring looked sound; the missed hook in #2 is the only bug found in that path.
