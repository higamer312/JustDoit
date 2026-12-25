# Just Click

A screen companion for schoolwork on the Mac. Pip, a small golden eagle, sits on your screen. Hold a key
and ask about what you see: Pip answers, points at the right place, or walks you through it step by step.

Just Click runs on **your own Claude plan**, through the Claude Code you already have. There is no account
to make, no API key to paste, and no usage tracking. ChatGPT plans, through Codex, are the next thing to be
added and do not work yet.

> Early build. The Mac app has not been released yet.

## What you need

- A Mac with Apple Silicon (M1 or newer) and macOS 12 or newer
- [Claude Code](https://code.claude.com/docs/en/setup), installed and signed in with your Claude plan

Installing, the three Mac permissions, and what to do when something is stuck:
[the setup guide](setup/macos.md).

## You are in charge of it

| To do this | Do this |
|---|---|
| Stop what Pip is doing right now | The Stop button beside Pip, say "stop", or Control+Shift+X |
| Pause for an hour | Menu bar icon, **Pause for an hour** |
| Turn it off | Menu bar icon, **Turn off**, or **On or off** in Settings |
| Quit | Menu bar icon, **Quit** |

Off means off: no listening, no looking at the screen, no clicking and no questions to your plan until you
turn it back on. Just Click closes by itself when LockDown Browser opens (**Settings**, **What Pip can do**
has the switch). Before any other test that does not allow help, turn it off or quit it first.

## What leaves your Mac

When you ask something, your question and, if it is about your screen, a picture of it go to Claude through
your own Claude Code. Turning speech into text, Pip's voice, and searching your own notes all happen on the Mac.

## Build from source

```
npm install
npm run setup:voice
npm run setup:embed
npm start
```

`npm test` runs the tests. The Mac app is built on GitHub: Actions, **build-mac**, **Run workflow**.

## Credit and licence

Just Click is a fork of [Nūs Companion](https://github.com/potlakai/nus-companion) by Pranav Desu, used under
the Apache License 2.0, and most of the code here is theirs. This version is changed: a new name and character,
only your own plan for answers, no accounts or statistics, and an off switch. "Nūs" and the Knot are trademarks
of Pranav Desu; Just Click is not made or endorsed by them.

The code is under the same licence, in [`LICENSE`](LICENSE). Third-party parts are listed in
[`THIRD-PARTY.md`](THIRD-PARTY.md). Pip, the Just Click name and the logo belong to Just Incorporated.
