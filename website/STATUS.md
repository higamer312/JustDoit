AGENT: Codex
TASK: Prepare the Mac 0.1.1 website for release day
STATUS: Done
BRANCH AND LAST COMMIT: codex/website-0.1.1 — Prepare the Mac 0.1.1 download, setup and privacy pages
FILES ADDED: None. Updated website/index.html, setup.html, privacy.html, style.css and STATUS.md.
WHAT I CHECKED: Chrome at 320, 390, 768 and 1280 px on each page. No horizontal overflow with troubleshooting expanded. All local links, anchors, images and fonts resolved. No scripts or outside requests on load. Tab reached all 21 controls per width with a solid pale focus ring. Both buttons have the exact requested release address. No matches for the three stale strings.
PROBLEMS OR QUESTIONS: The release asset is intentionally untested until publication. No app install or network audit was performed.

## Release evidence at 5cc9896

Read only from just-click/make-it-ours. The website base is 5a0054d. The pre-existing local redesign is outside this worktree.

| Website claim | App file and lines |
| --- | --- |
| Early test build, version, Apple M chip, macOS 13+, DMG name | package.json:3, companion/home/updates.js:7, setup/macos.md:7–14, scripts/make-update-file.js:31–35. The release owner supplied the exact tag and download URL. |
| Paid Claude or ChatGPT plan | setup/macos.md:42–51. The future free option is release-owner copy. |
| Hold Control + Shift + Space and release to send | setup/macos.md:55–56, companion/index.js:5018–5026 |
| Open Anyway lasts about an hour. Retry opening if missing | setup/macos.md:13–19 |
| Permission card, Works and microphone Test it | setup/macos.md:23–32 |
| Quit & Reopen returns to the card. Restart if deferred | setup/macos.md:36 |
| New app after updating this unsigned build, repeat Allow despite old switches, menu bar fix and damaged app retry | setup/macos.md:34,80–81, src/update/mac.js:50–55, companion/home/updates.js:7–8 |
| Settings → Updates, Check now, Download, Restart and update or install on quit when eligible | companion/home/index.html:118–121, companion/home/updates.js:12–18, src/update/index.js:110–121,158–170 |
| Default daily checks while enabled, earlier retry on failure, Look for new versions switch | companion/src/store.js:86, src/main-companion.js:373, companion/home/index.html:121, src/update/index.js:13–14,65–81,153–155 |
| GitHub sees the network address. Checks fetch release information and signed metadata. The app download waits for the button | src/update/find.js:6–7,18–24,29–38, src/update/index.js:85–121, companion/home/updates.js:13–16. The visible address can be shared. |
| Online lookups default on, Settings → What Pip can do → Look things up online | companion/src/store.js:82–84, companion/home/index.html:149–159, companion/index.js:4127 |
| Fact searches show and send a short phrase separately from the screenshot, files and notes | companion/index.js:4120, companion/src/lookup.js:84–88, src/plans/lookup.js:5–7,129–136,163–165 |
| Common private details filtered, limited pattern checks | companion/src/lookup.js:25–37,84–88 |
| Claude Code can visit up to three returned pages from this Mac. Codex uses OpenAI’s saved copies | src/plans/lookup.js:10–17,28,59–72,139–144,153–165 |
| Excel in front, Automation permission and settings path | companion/index.js:3043–3051,3677,4873, companion/src/apps/excel.js:117 |
| Visible used cells, formulas, displayed values, sheet names, active cell, selection, ranges and chart count | companion/src/apps/excel.js:51–67,136–149,156–167 |
| Excel details can go to the AI alongside the screen image | companion/index.js:3046–3051,4873, companion/src/guide/screen-answer.js:23,63–73, companion/src/guide/pointing.js:82, companion/src/hands/prompt.js:73 |

## Release notes and limits

The daily schedule can retry after three hours on failure. The update check itself retrieves metadata. Only the app download waits for a click. Permission advice applies to this unsigned test build. The installer can defer installation on quit. Excel descriptions are bounded, so the page describes what can be shared without promising every cell is sent.

## Historical evidence from the previous website revision

Paths and line numbers refer to the read-only app snapshot on just-click/make-it-ours at 8a03c05. These are code checks, not a network audit of the providers.

| Claim | Evidence |
| --- | --- |
| Spoken questions are transcribed locally. The question goes to the AI as text, not microphone audio. | companion/src/stt.js 3–17, src/stt-local.js 137–181, companion/src/voice/parakeet-worker.js 21–26, companion/index.js 5251–5262, 6775–6781 |
| Claude Code uses Anthropic and Codex uses OpenAI. The chosen plan is preferred, otherwise installed tools are checked in that order. | src/plans/catalog.js 13–19, src/ai.js 64–74, 207–220, companion/home/index.html 115–117 |
| A general question can use text alone. Screen questions can include an image and follow-ups can include earlier messages. | companion/index.js 2025–2079, 4057–4059, 4071–4077, 6739–6751, 6775–6781 |
| Hands can send screen images while performing actions. | companion/index.js 3583–3590, 3663–3668, companion/src/hands/agent.js 229 |
| Homework mode can send a new screen image on a detected change without a new question. | companion/src/guide/assignment.js 345–376, companion/index.js 4224, 4360–4370, companion/src/tutor/session.js 53–65, 109–128 |
| Circle sends the full screen with the marked area and a close-up when asked. | companion/src/circle.js 2–7, companion/index.js 7350–7376 |
| Saved facts and passages from linked folders or notes can be included in prompts. | companion/index.js 3442–3451, 3992–4020, src/main-companion.js 397 |
| Asking about imported chats can send matching excerpts. | companion/src/recall/recall.js 56–79, companion/index.js 3406–3423, 6775–6781 |
| Questions about dropped files send the name and up to 30,000 characters of text or an image. | companion/index.js 7034–7055, 7084–7093 |
| Test it requests OK without a screenshot. | src/main-companion.js 144–150, src/ai.js 225–228 |
| Reminders, diary entries, facts and imported chats are stored locally. | companion/index.js 1011–1012, 3316–3317, 3335–3337, 6653–6660 |
| Save transcripts defaults on. Save session audio defaults off. Both are in Settings under Privacy. | companion/src/store.js 39–42, companion/home/index.html 168–174, companion/home/home.js 516–517, src/main-companion.js 383–389, 437–439, companion/index.js 636 |
| Downloads is watched by default for supported export ZIPs, including Claude and ChatGPT. Users can disable automatic imports. | companion/src/store.js 118–120, companion/index.js 2385, 3355–3365, 7687, companion/src/recall/watcher.js 39–57, 69–75, companion/src/recall/ingest.js 6–10, companion/home/index.html 183–187, companion/home/home.js 645 |
| Screen recording lets Pip see the screen. Microphone enables speaking. Holding and tapping behave differently. Typing is available. | companion/src/tour.js 295–301, companion/index.js 2025, 5056–5058, 5083–5105, 5860–5879 |
| Optional Accessibility enables clicking and typing. Automation lets the first greeting use a new TextEdit document. | companion/home/index.html 143–145, companion/index.js 3547, 5879, 6002–6012, companion/src/mac-hello.js 30–46, electron-builder.companion.config.js 91–92 |
| The small Whisper model and default voice are bundled. Missing voice files can be downloaded when enabled. | electron-builder.companion.config.js 33–37, 75–87, companion/home/home.js 80–86, companion/src/voice/index.js 175–190 |
| Optional Parakeet download is about 465 MB as displayed by the app. Missing files can be fetched at startup if enabled. | companion/home/home.js 99–114, companion/src/voice/parakeet.js 17–23, 97–125, companion/index.js 7618–7620 |
| Terminal shows the selected tool's installer and waits for Return. | src/plans/catalog.js 14–17, src/plans/terminal.js 18–26, src/main-companion.js 169–175 |
| Menu bar offers Turn off Just Click and Pause for an hour. Disabling stops work and leaves saved stores in place. | companion/index.js 2304–2328, 2340–2348, 2420–2423 |
| Saved → List → Diary → Delete all clears diary entries after confirmation. | companion/home/index.html 78–96, companion/home/home.js 193–206, 551, companion/index.js 7713, companion/src/diary.js 240–248, 322 |
| Forget removes a saved fact from the memory list. | companion/home/index.html 176–179, companion/home/notes-list.js 26, companion/home/home.js 635, companion/index.js 7673 |
| Forget all imported chats removes the app’s chat store and search vectors, leaving facts and original ZIPs. | companion/home/index.html 183–187, companion/home/home.js 643, companion/index.js 3317, 3336, 7688, companion/src/recall/chats.js 283–289 |
| Delete all tasks and projects clears those stores after confirmation. | companion/home/index.html 140–147, companion/home/home.js 642, companion/index.js 3761–3769 |

## Other page checks

- Circle shortcut, drawing, question and Esc are in companion/index.js 2493, 7342–7376, companion/renderer/renderer.js 1300 and setup/macos.md section 5.
- The public plans and Mac requirements match setup/macos.md sections 1 and 4 and src/plans/catalog.js 14–17. Public availability is gated in src/ai.js 32, 126, 237. The future availability sentence comes from the requested copy.

## Unsure

- I could not verify a single in-app wipe or a complete deletion procedure for saved session transcripts, recordings, logs and backups. Only confirmed category controls are described.
- The app cannot establish the providers’ retention, training or deletion practices. No promises about those or about every network request made by installed tools.
- The Mac permission label includes system audio. I verified screen capture, but not the full behavior of system audio capture in the standalone Mac build.
