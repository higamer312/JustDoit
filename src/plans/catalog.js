'use strict';
// The three ways to get an answer, and what people are told about each. Pure data.
//
// install and update are the tools' own official commands (code.claude.com/docs/en/setup,
// learn.chatgpt.com/docs/cli, opencode.ai/docs), read 2026-12-25. company is who gets the
// question and the screenshot.
const PLANS = {
  claude: { id: 'claude', name: 'Claude Code', short: 'Claude', command: 'claude', company: 'Anthropic', needs: 'Needs a paid Claude plan',
    install: 'curl -fsSL https://claude.ai/install.sh | bash', update: 'claude update', terminalSignIn: 'claude auth login', help: 'https://code.claude.com/docs/en/setup' },
  codex: { id: 'codex', name: 'ChatGPT Codex', short: 'ChatGPT', command: 'codex', company: 'OpenAI', needs: 'Uses your ChatGPT plan',
    install: 'curl -fsSL https://chatgpt.com/codex/install.sh | sh', update: 'codex update', terminalSignIn: 'codex login', help: 'https://learn.chatgpt.com/docs/cli' },
  opencode: { id: 'opencode', name: 'OpenCode', short: 'The free option', command: 'opencode', company: 'the company running the free model', needs: 'Free, with no paid plan. Free models change and have limits',
    install: 'curl -fsSL https://opencode.ai/install | bash', update: 'opencode upgrade', terminalSignIn: '', help: 'https://opencode.ai/docs' },
};

module.exports = { PLANS };
