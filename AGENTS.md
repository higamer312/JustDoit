# Working on Just Click

- Names: people see **Just Click** (the app) and **Pip** (the character). "Just Click AI Companion" is only for
  technical spots: the package name and the data folder. Internal names from the original (`nus`, `knot`) may
  stay in code and comments, never in words a person reads.
- Answers go through one door, `src/ai.js`, which runs the person's own Claude Code. No API keys, no accounts,
  no usage counting, and no server of ours or of the original's.
- Anything that acts, speaks or asks must stop: `stopEverything()` in `companion/index.js` is the one stop, and
  nothing may start while `isOn()` is false.
- Colours come from the Just Click palette: gold `#FEC63A` for the one main action, charcoal text on gold.
  State colours live in `companion/renderer/knot-spec.js`; a test keeps the CSS equal to them.
- Keep `LICENSE`, `THIRD-PARTY.md` and the credit to the original in the README and in Settings.
- Tests: `npm test`. Run the app without its first hello: `npm run smoke`.
