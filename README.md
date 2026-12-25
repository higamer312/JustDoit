# Just Click

A screen companion for schoolwork on the Mac. Pip, a small golden eagle, sits on your screen. Hold a key
and ask about what you see: Pip answers, points at the right place, or walks you through it step by step.

Just Click runs on **your own AI plan**: Claude through Claude Code, or ChatGPT through Codex. With neither, it can
use free models through OpenCode. There is no Just Click account to make, no API key to paste, and no usage tracking.

> **Early test version.** There is no ready-made download yet, and some parts are still being fixed. If you are
> comfortable in Terminal, you can [build it from source](#build-from-source).

## What you need

- A Mac with Apple Silicon (M1 or newer) and macOS 13 or newer
- One of these. Just Click helps you install it and sign in, under Settings, **What Pip runs on**:
  - [Claude Code](https://code.claude.com/docs/en/setup), with a paid Claude plan
  - [ChatGPT Codex](https://learn.chatgpt.com/docs/cli), with a ChatGPT plan
  - [OpenCode](https://opencode.ai/docs), free. Its free models change and have limits

The three Mac permissions, picking your AI, and what to do when something is stuck:
[the setup guide](setup/macos.md). Its download step starts to work once there is a first release.

## You are in charge of it

| To do this | Do this |
|---|---|
| Stop what Pip is doing right now | The Stop button beside Pip, say "stop", or Esc |
| Pause for an hour | Menu bar icon, **Pause for an hour** |
| Turn it off | Menu bar icon, **Turn off**, or **On or off** in Settings |
| Quit | Menu bar icon, **Quit** |

Off means off: no listening, no looking at the screen, no clicking and no questions to your plan until you
turn it back on. Just Click closes by itself when LockDown Browser opens (**Settings**, **What Pip can do**
has the switch). Before any other test that does not allow help, turn it off or quit it first.

## What leaves your Mac

When you ask something, your question and, if it is about your screen, a picture of it go to the
company behind the plan you picked: Anthropic for Claude, OpenAI for ChatGPT, or, through OpenCode, the company
running the free model. Just Click only uses free models that OpenCode says keep nothing and do not train on it. Turning speech into text, Pip's voice, and searching your own notes all happen on the Mac.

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
