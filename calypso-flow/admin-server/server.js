const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = Number(process.env.ADMIN_PORT || 4050);
const ADMIN_USER = process.env.ADMIN_USER || 'pulsar';
const ADMIN_PASS = process.env.ADMIN_PASS || 'pulsar123';

const DATA_DIR = process.env.ADMIN_DATA_DIR || path.join(__dirname, '..', 'data');
const DATA_PATH = path.join(DATA_DIR, 'config.json');
const DEFAULT_PATH = path.join(__dirname, 'config.default.json');
const UI_PATH = path.join(__dirname, '..', 'admin-ui', 'index.html');

function ensureConfigExists() {
  if (fs.existsSync(DATA_PATH)) return;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DEFAULT_PATH)) {
    fs.copyFileSync(DEFAULT_PATH, DATA_PATH);
    return;
  }
  const emptyConfig = { version: 1, draft: {}, published: {} };
  fs.writeFileSync(DATA_PATH, JSON.stringify(emptyConfig, null, 2), 'utf8');
}

function readConfig() {
  ensureConfigExists();
  const raw = fs.readFileSync(DATA_PATH, 'utf8');
  return JSON.parse(raw);
}

function writeConfig(nextConfig) {
  ensureConfigExists();
  const tmpPath = `${DATA_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(nextConfig, null, 2), 'utf8');
  fs.renameSync(tmpPath, DATA_PATH);
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendText(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function parseBasicAuth(header) {
  if (!header || !header.startsWith('Basic ')) return null;
  const encoded = header.slice('Basic '.length).trim();
  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  const idx = decoded.indexOf(':');
  if (idx === -1) return null;
  return { user: decoded.slice(0, idx), pass: decoded.slice(idx + 1) };
}

function requireAuth(req, res) {
  const creds = parseBasicAuth(req.headers.authorization);
  if (!creds || creds.user !== ADMIN_USER || creds.pass !== ADMIN_PASS) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Pulsar Admin"' });
    res.end('Unauthorized');
    return false;
  }
  return true;
}

function collectBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function nowIso() {
  return new Date().toISOString();
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (pathname === '/health') {
      sendJson(res, 200, { ok: true, ts: nowIso() });
      return;
    }

    const isGetConfig = req.method === 'GET' && pathname === '/api/config';
    const needsAuth = !isGetConfig;

    if (needsAuth && !requireAuth(req, res)) {
      return;
    }

    if (isGetConfig) {
      const env = (url.searchParams.get('env') || 'published').toLowerCase();
      if (env !== 'draft' && env !== 'published') {
        sendJson(res, 400, { error: 'Invalid env' });
        return;
      }
      const config = readConfig();
      sendJson(res, 200, { env, config: config[env] });
      return;
    }

    if (pathname === '/api/config' && req.method === 'PUT') {
      const env = (url.searchParams.get('env') || 'draft').toLowerCase();
      if (env !== 'draft') {
        sendJson(res, 403, { error: 'Only draft can be updated' });
        return;
      }
      const body = await collectBody(req);
      const nextConfig = JSON.parse(body || '{}');
      const config = readConfig();
      config[env] = {
        ...nextConfig,
        updatedAt: nowIso(),
      };
      writeConfig(config);
      sendJson(res, 200, { ok: true, env });
      return;
    }

    if (pathname === '/api/config/publish' && req.method === 'POST') {
      const config = readConfig();
      const next = deepClone(config.draft || {});
      config.published = { ...next, updatedAt: nowIso() };
      writeConfig(config);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      const html = fs.readFileSync(UI_PATH, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    sendText(res, 404, 'Not found');
  } catch (err) {
    sendJson(res, 500, { error: 'Server error', details: String(err) });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`Admin server listening on ${PORT}`);
});
