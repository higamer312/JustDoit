# Set up Just Click on a Mac

About ten minutes. Do the steps in order.

## 1. Check your Mac

Apple menu, **About This Mac**. You need a chip that starts with **Apple M** and macOS 12 or newer.

## 2. Install Claude Code and sign in

Just Click answers through your own Claude plan, so Claude Code has to work first.

1. Follow [Claude Code's own install page](https://code.claude.com/docs/en/setup).
2. Open **Terminal**, type `claude`, press Return, and sign in with your Claude account.
3. When it greets you, you can close Terminal. Just Click finds it by itself.

## 3. Install Just Click

1. Open the downloaded `Just-Click-mac-arm64.dmg` and drag **Just Click** onto **Applications**.
2. Open **Just Click** from Applications.
3. The first time, macOS says it could not verify the app, because this build is not signed with Apple yet.
   Click **Done**, not Move to Trash.
4. Open **System Settings**, **Privacy & Security**, scroll down to **Security**, and click **Open Anyway** next
   to Just Click. Confirm with your password or Touch ID.

Only do this for a copy you got from the Just Click page itself. You do it once for each new version.

## 4. Give it permission

Pip shows the first three on one card, with the steps for each. Press **Allow**, turn on Just Click in the list that opens, and the card moves to the next one. To see it again, click Pip in the menu bar, then **Mac permissions**. You can change your mind later in **System Settings**, **Privacy & Security**.

| Permission | What it is for | If you say no |
|---|---|---|
| Screen & System Audio Recording | Seeing what you ask about | Pip answers without seeing your screen |
| Microphone | Hearing your question while you hold the talk key | You can still type |
| Accessibility | Clicking and typing, only when you ask Pip to do something for you | Pip still answers and points |
| Automation (TextEdit) | The short hello on the first start | The hello is skipped |

After you turn on the screen permission, macOS offers **Quit & Reopen**. Choose it.

## 5. Try it

Hold **Option+Shift+Space**, ask something about what is on your screen, and let go. Or click Pip and type.
To use other keys, open **Settings**, **Talking with Pip**, press **Change**, and press the new keys.

## Stop it, pause it, turn it off

| To do this | Do this |
|---|---|
| Stop right now | The Stop button beside Pip, say "stop", or **Esc** |
| Pause for an hour | Menu bar icon, **Pause for an hour** |
| Turn it off | Menu bar icon, **Turn off** |
| Quit | Menu bar icon, **Quit** |

Just Click closes by itself when LockDown Browser opens, and stays closed until you open it again. The switch is in **Settings**, **What Pip can do**, **Close for LockDown Browser**, and it starts on. Before any other test that does not allow help, turn Just Click off or quit it first.

## When something is stuck

| What you see | What to do |
|---|---|
| "Claude Code is not signed in" or not found | Do step 2 again, then Settings, **Your plan**, **Test it** |
| A permission is on, but Just Click says it is off | In that list, select Just Click, click **−**, reopen the app and allow it again. This happens after an update |
| "Just Click is damaged and can't be opened" | Click Cancel, delete it, and download it again from the Just Click page |
| Pip does not hear you | **System Settings**, **Sound**, **Input**: choose the right microphone |
