'use strict';

// A failed ask, in one sentence the person can act on. The raw text goes to
// the log; only this goes on the screen. Every answer comes from the person's
// own plan (src/ai.js), so every fix is about that plan.
//
// Pure, no Electron: the guide, Hands, the assignment helper, Settings and
// index.js all call it.

const NO_AI_COPY = 'I need Claude Code to answer. Install it, open Terminal, type claude and sign in with your plan, then ask again.';

const NET = /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|fetch failed|getaddrinfo|socket hang up|no response from Claude/i;
const SIGNED_OUT = /cli_not_logged_in|not logged in|\/login|failed to authenticate|oauth|session expired|authentication|unauthori[sz]ed|\b401\b/i;

function plainAskError(raw) {
  const text = String((raw && raw.message) || raw || '');
  if (text === NO_AI_COPY) return text;
  if (/^off\b/i.test(text)) return 'Just Click is off. Turn it on from the menu bar icon to ask something.';
  if (/aborted|AbortError/i.test(text)) return 'Stopped.';
  if (/no_ai|not installed|cli_missing/i.test(text)) return NO_AI_COPY;
  if (/cli_unsupported/i.test(text)) return 'Your Claude Code is too old for me. Open Terminal, type claude update, then ask again.';
  if (/cli_spawn_failed/i.test(text)) return 'I could not start Claude Code. Open Terminal, type claude to check that it runs, then ask again.';
  if (SIGNED_OUT.test(text)) return 'Claude Code is signed out. Open Terminal, type claude, sign in with your plan, then ask again.';
  if (/cli_spend_limit|usage limit|spend limit|credit|billing|\b402\b/i.test(text)) return 'Your Claude plan is out of usage for now. It comes back when your limit resets.';
  if (/\b429\b|quota|rate.?limit|too many requests/i.test(text)) return 'Claude is getting too many asks from your plan. Wait a minute and ask again.';
  if (/\b50[234]\b|\b529\b|overloaded|high demand|temporarily/i.test(text)) return 'Claude is busy right now. Ask again in a few seconds.';
  if (NET.test(text)) return 'I could not reach Claude. Check your internet and ask again.';
  if (/did not start within/i.test(text)) return 'Claude Code did not start in time. Ask again.';
  if (/timed? ?out|cli_timeout|deadline|kept retrying/i.test(text)) return 'Claude took too long to answer. Ask again.';
  if (/SAFETY|blocked|content policy|refus/i.test(text)) return 'Claude would not answer that one. Try asking another way.';
  if (/incomplete model reply|max_tokens/i.test(text)) return 'The answer got cut off. Ask again, or ask for less at once.';
  if (/empty reply|no answer/i.test(text)) return 'Claude sent back nothing. Ask again.';
  return 'Something went wrong getting an answer from Claude. Ask again.';
}

module.exports = { plainAskError, NO_AI_COPY };
