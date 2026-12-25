# Working on Just Click

- Names: people see **Just Click** (the app) and **Pip** (the character). "Just Click AI Companion" is only for
  technical spots: the package name and the data folder. Internal names from the original (`nus`, `knot`) may
  stay in code and comments, never in words a person reads.
- Answers go through one door, `src/ai.js`, which runs a tool the person already has: Claude Code, ChatGPT Codex
  or OpenCode (`src/plans/`). No API keys, no accounts, no usage counting, and no server of ours or of the original's.
- Each tool may only send words back: no tools, no commands, none of the person's own tool setup. Codex must confirm
  its isolated mode or it is refused; OpenCode runs in a home folder of the app's own. Never switch plans for the person.
- Adding a tool: a file in `src/plans/`, its entry in `catalog.js`, its line in `src/ai.js`, and a stand-in in
  `companion/test/plans-contract.test.js`, which runs every feature's prompt and reply through it.
- That AI can be wrong is said once, on the setup tour's plan card (`tour.js`). Do not repeat it by answers or say it aloud.
- OpenCode's free models: only the ones in `ALLOWED_MODELS`. Read https://opencode.ai/docs/zen before adding one.
- Anything that acts, speaks or asks must stop: `stopEverything()` in `companion/index.js` is the one stop, and
  nothing may start while `isOn()` is false.
- Colours come from the Just Click palette: gold `#FEC63A` for the one main action, charcoal text on gold.
  State colours live in `companion/renderer/knot-spec.js`; a test keeps the CSS equal to them.
- Keep `LICENSE`, `THIRD-PARTY.md` and the credit to the original in the README and in Settings.
- Tests: `npm test`. Run the app without its first hello: `npm run smoke`.
