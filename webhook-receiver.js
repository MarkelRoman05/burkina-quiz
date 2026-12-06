'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { execFile } = require('child_process');

const PORT = Number(process.env.WEBHOOK_PORT) || 9877;
const HOST = process.env.WEBHOOK_HOST || '172.18.0.1';
const SECRET_FILE = process.env.WEBHOOK_SECRET_FILE || path.join(__dirname, '.webhook-secret');
const DEPLOY_SCRIPT = path.join(__dirname, 'deploy.sh');
const LOG_FILE = '/home/ubuntu/scripts/burkinaquiz-webhook.log';

function loadSecret() {
  if (process.env.WEBHOOK_SECRET) return process.env.WEBHOOK_SECRET.trim();
  try {
    return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  } catch {
    return '';
  }
}

const WEBHOOK_SECRET = loadSecret();
if (!WEBHOOK_SECRET) {
  console.error(`Error: WEBHOOK_SECRET no configurado ni encontrado en ${SECRET_FILE}`);
  process.exit(1);
}

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  fs.appendFileSync(LOG_FILE, line);
}

function verifySignature(payloadBuf, signature) {
  if (typeof signature !== 'string' || !signature.startsWith('sha256=')) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', WEBHOOK_SECRET).update(payloadBuf).digest('hex');
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', app: 'burkina-quiz-webhook', uptime: Math.round(process.uptime()) }));
    return;
  }

  if (req.method !== 'POST' || req.url !== '/webhook') {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const chunks = [];
  let totalBytes = 0;
  req.on('data', (chunk) => {
    totalBytes += chunk.length;
    if (totalBytes > 2 * 1024 * 1024) {
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    const bodyBuf = Buffer.concat(chunks);
    const signature = req.headers['x-hub-signature-256'];

    if (!verifySignature(bodyBuf, signature)) {
      log('Invalid signature');
      res.writeHead(403);
      res.end('Invalid signature');
      return;
    }

    let payload;
    try {
      payload = JSON.parse(bodyBuf.toString('utf8'));
    } catch {
      log('Invalid JSON');
      res.writeHead(400);
      res.end('Invalid JSON');
      return;
    }

    const event = req.headers['x-github-event'];
    if (event === 'ping') {
      log('GitHub ping received');
      res.writeHead(200);
      res.end('pong');
      return;
    }

    if (event !== 'push') {
      log(`Ignoring event: ${event}`);
      res.writeHead(200);
      res.end('OK (ignored)');
      return;
    }

    const branch = payload.ref?.replace('refs/heads/', '');
    if (branch !== 'main') {
      log(`Ignoring push to branch: ${branch}`);
      res.writeHead(200);
      res.end('OK (ignored)');
      return;
    }

    log('Push to main detected - starting deploy');
    res.writeHead(200);
    res.end('Deploy started');

    execFile('/bin/bash', [DEPLOY_SCRIPT], { timeout: 300000 }, (error) => {
      if (error) {
        log(`Deploy failed: ${error.message}`);
      } else {
        log('Deploy completed successfully');
      }
    });
  });
});

server.listen(PORT, HOST, () => {
  log(`Webhook receiver listening on http://${HOST}:${PORT}`);
  console.log(`Webhook receiver listening on http://${HOST}:${PORT}`);
});
