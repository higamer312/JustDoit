#!/usr/bin/env node
'use strict';
// A stand-in for `opencode serve`: the routes and events the app relies on, as opencode 1.19.6 sends
// them. Like the real one, it does not end when asked politely.
const fs = require('fs');
const how = JSON.parse(process.env.FAKE || '{}');
process.on('SIGTERM', () => {});
const log = (o) => fs.appendFileSync(process.env.LOG, JSON.stringify(o) + '\n');
log({ env: { HOME: process.env.HOME, CONFIG: JSON.parse(process.env.OPENCODE_CONFIG_CONTENT), KEY: process.env.OPENCODE_API_KEY || '' }, args: process.argv.slice(2) });
const auth = 'Basic ' + Buffer.from('opencode:' + process.env.OPENCODE_SERVER_PASSWORD).toString('base64');
const free = { cost: { input: 0, output: 0 }, capabilities: { input: { image: true } } };
const pieces = how.reply ? how.reply.match(/[\s\S]{1,7}/g) : ['w1 ', 'w2 ', 'w3 ', 'w4 ', 'w5 '];
let events = null, n = 0;
const say = (type, properties) => events && events.write('data: ' + JSON.stringify({ type, properties }) + '\n\n');
require('http').createServer((q, s) => {
  let body = '';
  q.on('data', (d) => { body += d; }).on('end', () => {
    if (q.headers.authorization !== auth) { s.writeHead(401).end(); return; }
    const json = (o) => s.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(o));
    const id = (/session\/([^/]+)/.exec(q.url) || [])[1];
    log({ call: q.method + ' ' + q.url, body: body ? JSON.parse(body) : null });
    if (q.url === '/event') { s.writeHead(200, { 'content-type': 'text/event-stream' }); events = s; say('server.connected', {}); return; }
    if (q.url === '/config/providers') { json({ providers: [{ id: 'opencode', models: how.models || { 'trains-on-you-free': free, 'hy4-flash-free': free } }] }); return; }
    if (q.url === '/session') { json({ id: 'ses_' + ++n }); return; }
    if (/abort$/.test(q.url)) { json(true); say('session.error', { sessionID: id, error: { name: 'MessageAbortedError', data: { message: 'Aborted' } } }); say('session.idle', { sessionID: id }); return; }
    if (q.method === 'DELETE') { json(true); return; }
    s.writeHead(204).end();
    if (how.error) { say('session.error', { sessionID: id, error: how.error }); return; }
    if (how.retry) { say('session.status', { sessionID: id, status: { type: 'retry', attempt: 1, message: how.retry } }); return; }
    say('message.part.updated', { sessionID: id, part: { id: 'r', sessionID: id, type: 'reasoning' } });
    say('message.part.delta', { sessionID: id, partID: 'r', field: 'text', delta: 'thinking' });
    say('message.part.updated', { sessionID: id, part: { id: 't', sessionID: id, type: 'text' } });
    let i = 0;
    const timer = setInterval(() => {
      if (i < pieces.length) { say('message.part.delta', { sessionID: id, partID: 't', field: 'text', delta: pieces[i++] }); return; }
      clearInterval(timer); say('session.idle', { sessionID: id });
    }, how.reply ? 1 : 15);
  });
}).listen(0, '127.0.0.1', function () { console.log('opencode server listening on http://127.0.0.1:' + this.address().port); });
