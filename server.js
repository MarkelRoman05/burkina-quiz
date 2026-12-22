'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const db = require('./db');

const PORT = Number(process.env.PORT) || 3112;
const HOST = process.env.HOST || '127.0.0.1';
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const SSO_ALLOWED_USER = (process.env.SSO_ALLOWED_USER || '').trim();
const SSO_LOGOUT_URL = 'https://sso.markel05.me/logout';

const MAX_PLAYERS = 24;
const ROOM_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const EMPTY_ROOM_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const API_WINDOW_MS = 60 * 1000;
const API_MAX_REQUESTS = 180;

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS']);
const ALLOWED_ICONS = new Set(['ball', 'globe', 'columns', 'bolt', 'book', 'film', 'music', 'flask', 'gamepad', 'star', 'trophy']);
const ALLOWED_DIFFICULTIES = new Set(['facil', 'media', 'dificil']);

fs.mkdirSync(DATA_DIR, { recursive: true });
const ADMIN_CREDENTIALS_FILE = path.join(DATA_DIR, 'admin-credentials.json');

/* ------------------------------------------------------------------ */
/* Helpers & Security Utilities                                        */
/* ------------------------------------------------------------------ */

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyAdminCredentials(username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') return false;
  const envUser = process.env.ADMIN_USER || '';
  const envPass = process.env.ADMIN_PASS || '';
  if (envUser && envPass) {
    return timingSafeEqualStr(username, envUser) && timingSafeEqualStr(password, envPass);
  }
  try {
    const raw = fs.readFileSync(ADMIN_CREDENTIALS_FILE, 'utf8');
    const creds = JSON.parse(raw);
    if (!creds || typeof creds.username !== 'string' || typeof creds.salt !== 'string' || typeof creds.hash !== 'string') {
      return false;
    }
    const { hash } = hashPassword(password, creds.salt);
    return timingSafeEqualStr(username, creds.username) && timingSafeEqualStr(hash, creds.hash);
  } catch {
    return false;
  }
}

function parseCookies(header) {
  const result = {};
  if (typeof header !== 'string' || !header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isSecureRequest(req) {
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https' || IS_PROD);
}

function setCookie(res, name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path || '/'}`];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.sameSite) parts.push(`SameSite=${opts.sameSite}`);
  if (opts.secure) parts.push('Secure');
  if (typeof opts.maxAge === 'number') parts.push(`Max-Age=${opts.maxAge}`);
  const existing = res.getHeader('Set-Cookie');
  const next = Array.isArray(existing) ? [...existing, parts.join('; ')] : existing ? [existing, parts.join('; ')] : [parts.join('; ')];
  res.setHeader('Set-Cookie', next);
}

const shuffle = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const sanitizeName = (raw) => {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  return name.length >= 1 ? name : null;
};

const sanitizeTeamName = (raw) => {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
  return name.length >= 1 ? name : null;
};

const normalizeCode = (raw) => (typeof raw === 'string' ? raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) : '');

const normalizeQuestionText = (raw) =>
  typeof raw === 'string' ? raw.trim().toLowerCase().replace(/\s+/g, ' ') : '';

const sanitizeTopicKey = (raw) => {
  if (typeof raw !== 'string') return '';
  const key = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);
  return key.length >= 2 ? key : '';
};

function sanitizeQuestion(q, fallbackId) {
  if (!q || typeof q !== 'object') return null;
  const question = typeof q.question === 'string' ? q.question.trim().slice(0, 240) : '';
  if (question.length < 5) return null;
  if (!Array.isArray(q.options) || q.options.length !== 4) return null;
  const options = q.options.map((o) => (typeof o === 'string' ? o.trim().slice(0, 120) : ''));
  if (options.some((o) => o.length < 1)) return null;
  const correct = Number(q.correct);
  if (!Number.isInteger(correct) || correct < 0 || correct > 3) return null;
  const difficulty = ALLOWED_DIFFICULTIES.has(q.difficulty) ? q.difficulty : 'media';
  const explanation = typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 280) : '';
  const id = typeof q.id === 'string' && q.id.trim() ? q.id.trim().slice(0, 40) : fallbackId || `q-${crypto.randomBytes(4).toString('hex')}`;
  return { id, question, options, correct, difficulty, explanation };
}

/* ------------------------------------------------------------------ */
/* Topics & Questions Store (PostgreSQL primary, memory for tests)     */
/* ------------------------------------------------------------------ */

let topicsCache = [];

async function initTopicStore() {
  if (!db.isDbConfigured()) return;
  await db.ensureSchema();
  topicsCache = (await db.loadTopicsFromDb()) || [];
}

async function refreshDbTopicsCache() {
  if (!db.isDbConfigured()) return;
  topicsCache = (await db.loadTopicsFromDb()) || [];
}

function setTopicsForTest(topics) {
  topicsCache = Array.isArray(topics) ? topics : [];
}

function getResolvedTopics({ includeDisabled = false } = {}) {
  return includeDisabled ? topicsCache : topicsCache.filter((t) => !t.disabled);
}

function getPublicTopics() {
  return getResolvedTopics({ includeDisabled: false }).map((t) => ({
    key: t.key,
    label: t.label,
    icon: t.icon,
    questionCount: t.questions.length
  }));
}

/* ------------------------------------------------------------------ */
/* Admin Sessions & Rate Limiting                                      */
/* ------------------------------------------------------------------ */

// TODO(security): Sessions are stored in memory; for horizontal scaling across multiple instances, back with Redis.
const adminSessions = new Map(); // sessionId -> { username, csrfToken, expiresAt }
const loginAttempts = new Map(); // ip -> timestamp[]
const apiRequests = new Map(); // ip -> timestamp[]

function createAdminSession(username) {
  const sessionId = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  adminSessions.set(sessionId, {
    username,
    csrfToken,
    expiresAt: Date.now() + SESSION_TTL_MS
  });
  return { sessionId, csrfToken };
}

function getSsoUser(req) {
  if (!SSO_ALLOWED_USER) return null;
  const headerVal = req.headers['remote-user'];
  if (typeof headerVal !== 'string') return null;
  const candidate = headerVal.trim();
  if (!candidate) return null;
  return timingSafeEqualStr(candidate, SSO_ALLOWED_USER) ? candidate : null;
}

function sessionCookieName(req) {
  return isSecureRequest(req) ? '__Host-bq_admin_session' : 'bq_admin_session';
}

function getAdminSession(req) {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[sessionCookieName(req)] || cookies['__Host-bq_admin_session'] || cookies.bq_admin_session;
  if (!sid) return null;
  const session = adminSessions.get(sid);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    adminSessions.delete(sid);
    return null;
  }
  return { sessionId: sid, ...session };
}

function ensureSsoSession(req, res, ssoUser) {
  const existing = getAdminSession(req);
  if (existing && timingSafeEqualStr(existing.username, ssoUser)) {
    return existing;
  }
  const { sessionId, csrfToken } = createAdminSession(ssoUser);
  setCookie(res, sessionCookieName(req), sessionId, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecureRequest(req),
    maxAge: Math.floor(SESSION_TTL_MS / 1000)
  });
  return { sessionId, username: ssoUser, csrfToken };
}

function apiRateLimit(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const list = (apiRequests.get(ip) || []).filter((t) => now - t < API_WINDOW_MS);
  if (list.length >= API_MAX_REQUESTS) {
    apiRequests.set(ip, list);
    return res.status(429).json({ error: 'Demasiadas peticiones. Espera unos segundos.' });
  }
  list.push(now);
  apiRequests.set(ip, list);
  next();
}

function adminAuth(req, res, next) {
  if (SSO_ALLOWED_USER) {
    const ssoUser = getSsoUser(req);
    if (!ssoUser) {
      return res.status(401).json({ error: 'SSO requerido' });
    }
    const session = getAdminSession(req);
    if (!session || !timingSafeEqualStr(session.username, ssoUser)) {
      return res.status(401).json({ error: 'Sesión SSO no iniciada' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      const headerToken = req.headers['x-csrf-token'];
      if (typeof headerToken !== 'string' || !timingSafeEqualStr(headerToken, session.csrfToken)) {
        return res.status(403).json({ error: 'Token CSRF inválido' });
      }
    }
    req.adminSession = session;
    return next();
  }
  const session = getAdminSession(req);
  if (!session) {
    return res.status(401).json({ error: 'Sesión no válida o expirada' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    const headerToken = req.headers['x-csrf-token'];
    if (typeof headerToken !== 'string' || !timingSafeEqualStr(headerToken, session.csrfToken)) {
      return res.status(403).json({ error: 'Token CSRF inválido' });
    }
  }
  req.adminSession = session;
  next();
}

/* ------------------------------------------------------------------ */
/* Express App & Security Middleware                                   */
/* ------------------------------------------------------------------ */

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingInterval: 25000,
  pingTimeout: 20000,
  maxHttpBufferSize: 128 * 1024
});

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  if (!ALLOWED_METHODS.has(req.method)) {
    return res.status(405).json({ error: 'Método no permitido' });
  }
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '512kb' }));
app.use('/api', apiRateLimit);
app.use('/api/admin', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const STATIC_DIR = path.join(__dirname, 'dist', 'burkina-quiz', 'browser');

app.use(
  express.static(STATIC_DIR, {
    maxAge: IS_PROD ? '1h' : 0,
    setHeaders(res, filePath) {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  })
);

app.get('/healthz', (_req, res) => {
  res.json({
    ok: true,
    app: 'burkina-quiz',
    storage: db.isDbConfigured() ? 'postgres' : 'local',
    topics: getResolvedTopics({ includeDisabled: false }).length,
    uptime: Math.round(process.uptime())
  });
});

app.get('/api/topics', async (_req, res) => {
  if (db.isDbConfigured()) {
    try {
      await refreshDbTopicsCache();
    } catch {
      // serve cached topics if transient DB issue occurs
    }
  }
  res.json({ topics: getPublicTopics() });
});

/* ------------------------------------------------------------------ */
/* Admin API Routes                                                    */
/* ------------------------------------------------------------------ */

app.get('/api/admin/sso', (req, res) => {
  const ssoUser = getSsoUser(req);
  if (!ssoUser) {
    return res.status(401).json({ error: 'SSO requerido' });
  }
  ensureSsoSession(req, res, ssoUser);
  return res.redirect(302, '/#/admin');
});

app.get('/api/admin/csrf', (req, res) => {
  const token = crypto.randomBytes(24).toString('hex');
  setCookie(res, 'bq_login_csrf', token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecureRequest(req),
    maxAge: 900
  });
  res.json({ csrfToken: token });
});

app.get('/api/admin/me', (req, res) => {
  if (SSO_ALLOWED_USER) {
    const ssoUser = getSsoUser(req);
    if (!ssoUser) {
      return res.status(401).json({ error: 'SSO requerido' });
    }
    const session = ensureSsoSession(req, res, ssoUser);
    return res.json({
      authenticated: true,
      username: ssoUser,
      csrfToken: session.csrfToken,
      sso: true
    });
  }
  const session = getAdminSession(req);
  if (!session) return res.json({ authenticated: false });
  res.json({
    authenticated: true,
    username: session.username,
    csrfToken: session.csrfToken
  });
});

app.post('/api/admin/login', (req, res) => {
  if (SSO_ALLOWED_USER) {
    return res.status(403).json({ error: 'Usa el inicio de sesión SSO.' });
  }
  const cookies = parseCookies(req.headers.cookie);
  const headerCsrf = req.headers['x-csrf-token'];
  if (!cookies.bq_login_csrf || typeof headerCsrf !== 'string' || !timingSafeEqualStr(cookies.bq_login_csrf, headerCsrf)) {
    return res.status(403).json({ error: 'Token CSRF inválido. Recarga la página.' });
  }

  const now = Date.now();
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const attempts = (loginAttempts.get(ip) || []).filter((at) => now - at < LOGIN_WINDOW_MS);
  if (attempts.length >= LOGIN_MAX_ATTEMPTS) {
    loginAttempts.set(ip, attempts);
    return res.status(429).json({ error: 'Demasiados intentos. Inténtalo más tarde.' });
  }

  const { username, password } = req.body || {};
  if (verifyAdminCredentials(username, password)) {
    loginAttempts.delete(ip);
    const { sessionId, csrfToken } = createAdminSession(username.trim());
    setCookie(res, 'bq_admin_session', sessionId, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isSecureRequest(req),
      maxAge: Math.floor(SESSION_TTL_MS / 1000)
    });
    return res.json({ ok: true, username: username.trim(), csrfToken });
  }

  attempts.push(now);
  loginAttempts.set(ip, attempts);
  return res.status(401).json({ error: 'Credenciales incorrectas' });
});

app.post('/api/admin/logout', adminAuth, (req, res) => {
  adminSessions.delete(req.adminSession.sessionId);
  setCookie(res, '__Host-bq_admin_session', '', {
    httpOnly: true,
    sameSite: 'Lax',
    secure: true,
    maxAge: 0
  });
  setCookie(res, 'bq_admin_session', '', {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecureRequest(req),
    maxAge: 0
  });
  const rd = `${isSecureRequest(req) ? 'https' : 'http'}://${req.headers.host || 'burkinaquiz.markel05.me'}/`;
  res.json({ ok: true, logoutUrl: `${SSO_LOGOUT_URL}?rd=${encodeURIComponent(rd)}` });
});

app.get('/api/admin/topics', adminAuth, async (_req, res) => {
  if (db.isDbConfigured()) {
    try {
      await refreshDbTopicsCache();
    } catch {
      return res.status(500).json({ error: 'Error al leer los temas de la base de datos.' });
    }
  }
  res.json({ topics: getResolvedTopics({ includeDisabled: true }) });
});

app.post('/api/admin/topics', adminAuth, async (req, res) => {
  const { key, label, icon, questions } = req.body || {};
  const cleanLabel = typeof label === 'string' ? label.trim().slice(0, 36) : '';
  if (!cleanLabel) return res.status(400).json({ error: 'El nombre del tema es obligatorio' });
  const cleanKey = sanitizeTopicKey(key || cleanLabel);
  if (!cleanKey) return res.status(400).json({ error: 'Clave de tema inválida' });
  const cleanIcon = ALLOWED_ICONS.has(icon) ? icon : 'star';
  const cleanQuestions = Array.isArray(questions)
    ? questions.map((q, i) => sanitizeQuestion(q, `${cleanKey}-${i + 1}`)).filter(Boolean)
    : [];

  if (topicsCache.some((t) => t.key === cleanKey)) {
    return res.status(400).json({ error: 'Ya existe un tema con esa clave' });
  }

  if (db.isDbConfigured()) {
    try {
      await db.createTopicInDb({
        key: cleanKey,
        label: cleanLabel,
        icon: cleanIcon,
        builtIn: false,
        disabled: false,
        questions: cleanQuestions
      });
      await refreshDbTopicsCache();
    } catch {
      return res.status(500).json({ error: 'No se pudo guardar el tema en la base de datos.' });
    }
  } else {
    topicsCache.push({
      key: cleanKey,
      label: cleanLabel,
      icon: cleanIcon,
      builtIn: false,
      disabled: false,
      questions: cleanQuestions
    });
  }

  for (const room of rooms.values()) {
    if (room.phase === 'lobby') broadcastRoomState(room);
  }
  res.json({ ok: true, key: cleanKey, topics: getResolvedTopics({ includeDisabled: true }) });
});

app.put('/api/admin/topics/:key', adminAuth, async (req, res) => {
  const key = sanitizeTopicKey(req.params.key);
  const { label, icon, questions, disabled } = req.body || {};

  let cleanQuestions;
  if (Array.isArray(questions)) {
    cleanQuestions = questions.map((q, i) => sanitizeQuestion(q, `${key}-${i + 1}`)).filter(Boolean);
    if (cleanQuestions.length === 0 && questions.length > 0) {
      return res.status(400).json({ error: 'Ninguna pregunta válida en el envío (verifica pregunta, 4 opciones y respuesta correcta 0-3)' });
    }
  }

  const existing = topicsCache.find((t) => t.key === key);
  if (!existing) return res.status(404).json({ error: 'Tema no encontrado' });

  if (db.isDbConfigured()) {
    try {
      await db.updateTopicInDb(key, {
        label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 36) : undefined,
        icon: typeof icon === 'string' && ALLOWED_ICONS.has(icon) ? icon : undefined,
        disabled: typeof disabled === 'boolean' ? disabled : undefined,
        questions: cleanQuestions
      });
      await refreshDbTopicsCache();
    } catch {
      return res.status(500).json({ error: 'No se pudo actualizar el tema en la base de datos.' });
    }
  } else {
    if (typeof label === 'string' && label.trim()) existing.label = label.trim().slice(0, 36);
    if (typeof icon === 'string' && ALLOWED_ICONS.has(icon)) existing.icon = icon;
    if (Array.isArray(cleanQuestions)) existing.questions = cleanQuestions;
    if (typeof disabled === 'boolean') existing.disabled = disabled;
  }

  for (const room of rooms.values()) {
    if (disabled === true) {
      room.config.topics = room.config.topics.filter((t) => t !== key);
    }
    if (room.phase === 'lobby') broadcastRoomState(room);
  }
  res.json({ ok: true, topics: getResolvedTopics({ includeDisabled: true }) });
});

app.delete('/api/admin/topics/:key', adminAuth, async (req, res) => {
  const key = sanitizeTopicKey(req.params.key);
  const existing = topicsCache.find((t) => t.key === key);
  if (!existing) return res.status(404).json({ error: 'Tema no encontrado' });

  if (db.isDbConfigured()) {
    try {
      await db.deleteTopicInDb(key, existing.builtIn);
      await refreshDbTopicsCache();
    } catch {
      return res.status(500).json({ error: 'No se pudo eliminar el tema en la base de datos.' });
    }
  } else if (existing.builtIn) {
    existing.disabled = true;
  } else {
    topicsCache = topicsCache.filter((t) => t.key !== key);
  }

  for (const room of rooms.values()) {
    room.config.topics = room.config.topics.filter((t) => t !== key);
    if (room.phase === 'lobby') broadcastRoomState(room);
  }

  res.json({ ok: true, topics: getResolvedTopics({ includeDisabled: true }) });
});

app.get('/api/admin/rooms', adminAuth, (_req, res) => {
  const list = [...rooms.values()].map((r) => {
    const players = [...r.players.values()];
    return {
      code: r.code,
      phase: r.phase,
      players: players.length,
      connected: players.filter((p) => p.connected).length,
      teamACount: players.filter((p) => p.team === 'A').length,
      teamBCount: players.filter((p) => p.team === 'B').length,
      scoreA: r.teams.A.score,
      scoreB: r.teams.B.score,
      topics: r.config.topics,
      createdAt: r.createdAt
    };
  });
  res.json({ rooms: list });
});

app.delete('/api/admin/rooms/:code', adminAuth, (req, res) => {
  const code = normalizeCode(req.params.code);
  const room = rooms.get(code);
  if (!room) return res.status(404).json({ error: 'Sala no encontrada' });
  destroyRoom(room, 'La sala ha sido cerrada por un administrador.');
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Multiplayer Quiz Engine                                             */
/* ------------------------------------------------------------------ */

const rooms = new Map();

function generateRoomCode() {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

function createRoom(hostName) {
  const code = generateRoomCode();
  const hostId = crypto.randomBytes(8).toString('hex');
  const publicTopics = getPublicTopics().filter((t) => t.questionCount > 0).map((t) => t.key);
  const room = {
    code,
    hostId,
    phase: 'lobby',
    createdAt: Date.now(),
    lastActivityAt: Date.now(),
    emptySince: null,
    teams: {
      A: { id: 'A', name: 'Equipo 1', color: '#ffe14d', score: 0, streak: 0, bestStreak: 0, correctCount: 0 },
      B: { id: 'B', name: 'Equipo 2', color: '#ff6a55', score: 0, streak: 0, bestStreak: 0, correctCount: 0 }
    },
    players: new Map(),
    config: {
      topics: [],
      questionCount: 10,
      timePerQuestion: 20,
      difficulty: 'todas',
      autoAdvance: false,
      lifelineFifty: true,
      lifelineDouble: true
    },
    usedQuestionIds: new Set(),
    usedQuestionTexts: new Set(),
    questionLastPlayedGame: new Map(),
    gameSeq: 0,
    game: null
  };
  room.players.set(hostId, {
    id: hostId,
    name: hostName,
    team: 'A',
    connected: true,
    socketId: null,
    joinedAt: Date.now(),
    correctAnswers: 0,
    totalAnswers: 0,
    totalResponseMs: 0
  });
  rooms.set(code, room);
  return { room, hostId };
}

function pickBalancedTeam(room) {
  let connA = 0;
  let connB = 0;
  let totalA = 0;
  let totalB = 0;
  for (const p of room.players.values()) {
    if (p.team === 'A') {
      totalA++;
      if (p.connected) connA++;
    } else {
      totalB++;
      if (p.connected) connB++;
    }
  }
  if (connA !== connB) return connA < connB ? 'A' : 'B';
  return totalA <= totalB ? 'A' : 'B';
}

function ensureHost(room) {
  const current = room.players.get(room.hostId);
  if (current && current.connected) return;
  const connected = [...room.players.values()].filter((p) => p.connected);
  if (connected.length > 0) {
    room.hostId = connected[0].id;
  }
}

const START_COUNTDOWN_MS = Number(process.env.START_COUNTDOWN_MS) >= 0 ? Number(process.env.START_COUNTDOWN_MS) : 3000;
const NEXT_TRANSITION_MS = Number(process.env.NEXT_TRANSITION_MS) >= 0 ? Number(process.env.NEXT_TRANSITION_MS) : 1400;
let startCountdownMs = START_COUNTDOWN_MS;
let nextTransitionMs = NEXT_TRANSITION_MS;

function clearQuestionTimer(room) {
  if (room.game && room.game.countdownTimer) {
    clearTimeout(room.game.countdownTimer);
    room.game.countdownTimer = null;
  }
  if (room.game && room.game.transitionTimer) {
    clearTimeout(room.game.transitionTimer);
    room.game.transitionTimer = null;
  }
  if (room.game && room.game.timer) {
    clearTimeout(room.game.timer);
    room.game.timer = null;
  }
  if (room.game && room.game.autoNextTimer) {
    clearTimeout(room.game.autoNextTimer);
    room.game.autoNextTimer = null;
  }
}

function destroyRoom(room, reason) {
  clearQuestionTimer(room);
  io.to(room.code).emit('room:closed', { reason: reason || 'La sala se ha cerrado.' });
  for (const s of io.sockets.sockets.values()) {
    if (s.data.roomCode === room.code) {
      s.leave(room.code);
      s.data.roomCode = null;
      s.data.playerId = null;
    }
  }
  rooms.delete(room.code);
}

function buildStateForPlayer(room, playerId) {
  const me = room.players.get(playerId);
  const players = [...room.players.values()].map((p) => ({
    id: p.id,
    name: p.name,
    team: p.team,
    connected: p.connected,
    isHost: p.id === room.hostId,
    correctAnswers: p.correctAnswers,
    totalAnswers: p.totalAnswers,
    answered: Boolean(room.game && room.game.answers.has(p.id))
  }));

  const state = {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    meId: playerId,
    teams: {
      A: { ...room.teams.A },
      B: { ...room.teams.B }
    },
    players,
    config: { ...room.config },
    availableTopics: getPublicTopics(),
    serverNow: Date.now()
  };

  if (room.game && room.phase === 'countdown') {
    state.countdownEndsAt = room.game.countdownEndsAt || null;
    state.countdownTotal = room.game.questions.length;
  }

  if (room.game && room.phase === 'transition') {
    state.transition = room.game.transition || null;
  }

  if (room.game && (room.phase === 'question' || room.phase === 'reveal')) {
    const q = room.game.questions[room.game.currentIndex];
    state.round = {
      index: room.game.currentIndex,
      total: room.game.questions.length,
      topicKey: q.topicKey,
      topicLabel: q.topicLabel,
      difficulty: q.difficulty,
      question: q.question,
      options: q.options,
      startedAt: room.game.questionStartedAt,
      endsAt: room.game.questionEndsAt,
      timePerQuestion: room.config.timePerQuestion
    };

    if (room.phase === 'question' && me) {
      const myAns = room.game.answers.get(playerId);
      const teamVotes = [0, 0, 0, 0];
      const teammatesAnswered = [];
      for (const [pid, ans] of room.game.answers.entries()) {
        const p = room.players.get(pid);
        if (p && p.team === me.team) {
          teamVotes[ans.optionIndex]++;
          teammatesAnswered.push({ id: p.id, name: p.name, optionIndex: ans.optionIndex });
        }
      }
      const myTeamLifelines = room.game.lifelines[me.team];
      const myRoundLifelines = room.game.roundLifelines[me.team];
      state.myAnswer = myAns ? myAns.optionIndex : null;
      state.teamVotes = teamVotes;
      state.teammatesAnswered = teammatesAnswered;
      const connectedPlayersList = players.filter((p) => p.connected);
      state.answeredCount = connectedPlayersList.filter((p) => p.answered).length;
      state.connectedCount = connectedPlayersList.length;
      state.lifelines = {
        fiftyAvailable: myTeamLifelines.fifty,
        doubleAvailable: myTeamLifelines.double,
        eliminatedOptions: myRoundLifelines.eliminatedOptions,
        doubleActive: myRoundLifelines.doubleActive,
        lastUsedBy: myRoundLifelines.lastUsedBy
      };
    }

    if (room.phase === 'reveal') {
      state.reveal = room.game.lastReveal;
      state.revealEndsAt = room.game.revealEndsAt || null;
    }
  }

  if (room.phase === 'finished' && room.game) {
    state.summary = buildGameSummary(room);
  }

  return state;
}

function broadcastRoomState(room) {
  room.lastActivityAt = Date.now();
  for (const player of room.players.values()) {
    if (player.connected && player.socketId) {
      const s = io.sockets.sockets.get(player.socketId);
      if (s) {
        s.emit('room:state', buildStateForPlayer(room, player.id));
      }
    }
  }
}

function isQuestionUsed(room, q) {
  if (room.usedQuestionIds.has(q.id)) return true;
  const norm = normalizeQuestionText(q.question);
  return Boolean(norm && room.usedQuestionTexts.has(norm));
}

function markQuestionUsed(room, q) {
  if (!q) return;
  room.usedQuestionIds.add(q.id);
  const norm = normalizeQuestionText(q.question);
  if (norm) room.usedQuestionTexts.add(norm);
  room.questionLastPlayedGame.set(q.id, room.gameSeq);
}

function startGame(room) {
  const activeTopics = getResolvedTopics({ includeDisabled: false });
  const selectedSet = new Set(room.config.topics);
  const diffFilter = room.config.difficulty || 'todas';
  const seenIds = new Set();
  const seenTexts = new Set();
  const pool = [];
  for (const topic of activeTopics) {
    if (!selectedSet.has(topic.key)) continue;
    for (const q of topic.questions) {
      if (diffFilter !== 'todas' && (q.difficulty || 'media') !== diffFilter) continue;
      const norm = normalizeQuestionText(q.question);
      if (seenIds.has(q.id) || (norm && seenTexts.has(norm))) continue;
      seenIds.add(q.id);
      if (norm) seenTexts.add(norm);
      pool.push({
        ...q,
        topicKey: topic.key,
        topicLabel: topic.label
      });
    }
  }
  if (pool.length === 0) {
    return {
      error:
        diffFilter !== 'todas'
          ? 'No hay preguntas de esa dificultad en los temas seleccionados.'
          : 'No hay preguntas disponibles en los temas seleccionados.'
    };
  }

  const connectedA = [...room.players.values()].filter((p) => p.connected && p.team === 'A');
  const connectedB = [...room.players.values()].filter((p) => p.connected && p.team === 'B');
  if (connectedA.length < 1 || connectedB.length < 1) {
    return { error: 'Se necesita al menos 1 jugador conectado en cada equipo (ej. 1v1, 2v2, 3v2).' };
  }

  room.teams.A.score = 0;
  room.teams.A.streak = 0;
  room.teams.A.bestStreak = 0;
  room.teams.A.correctCount = 0;
  room.teams.B.score = 0;
  room.teams.B.streak = 0;
  room.teams.B.bestStreak = 0;
  room.teams.B.correctCount = 0;

  for (const p of room.players.values()) {
    p.correctAnswers = 0;
    p.totalAnswers = 0;
    p.totalResponseMs = 0;
  }

  room.gameSeq += 1;

  const requestedCount = Math.min(room.config.questionCount, pool.length);
  const unused = pool.filter((q) => !isQuestionUsed(room, q));
  let chosen;
  let notice = null;

  if (unused.length >= requestedCount) {
    chosen = shuffle(unused).slice(0, requestedCount);
  } else if (unused.length > 0) {
    chosen = shuffle(unused);
    notice = {
      text:
        unused.length === 1
          ? 'Solo quedaba 1 pregunta sin jugar en estos temas. Esta partida tendrá 1 pregunta para evitar repetidas.'
          : `Solo quedaban ${unused.length} preguntas sin jugar en estos temas. Esta partida tendrá ${unused.length} preguntas para evitar repetidas.`,
      tone: 'info'
    };
  } else {
    for (const q of pool) {
      room.usedQuestionIds.delete(q.id);
      const norm = normalizeQuestionText(q.question);
      if (norm) room.usedQuestionTexts.delete(norm);
    }
    const bySeq = new Map();
    for (const q of pool) {
      const seq = room.questionLastPlayedGame.get(q.id) ?? 0;
      if (!bySeq.has(seq)) bySeq.set(seq, []);
      bySeq.get(seq).push(q);
    }
    const ordered = [];
    for (const seq of [...bySeq.keys()].sort((a, b) => a - b)) {
      ordered.push(...shuffle(bySeq.get(seq)));
    }
    chosen = ordered.slice(0, requestedCount);
    notice = {
      text: 'Ya habéis jugado todas las preguntas de estos temas. Se reinicia el mazo priorizando las más antiguas.',
      tone: 'info'
    };
  }

  const selectedQuestions = chosen.map((q) => {
    const order = shuffle([0, 1, 2, 3]);
    return {
      ...q,
      options: order.map((idx) => q.options[idx]),
      correct: order.indexOf(q.correct)
    };
  });

  room.game = {
    questions: selectedQuestions,
    currentIndex: 0,
    countdownEndsAt: null,
    countdownTimer: null,
    transition: null,
    transitionTimer: null,
    questionStartedAt: 0,
    questionEndsAt: 0,
    revealEndsAt: null,
    timer: null,
    autoNextTimer: null,
    answers: new Map(),
    lifelines: {
      A: { fifty: room.config.lifelineFifty !== false, double: room.config.lifelineDouble !== false },
      B: { fifty: room.config.lifelineFifty !== false, double: room.config.lifelineDouble !== false }
    },
    roundLifelines: {
      A: { eliminatedOptions: [], doubleActive: false, lastUsedBy: null },
      B: { eliminatedOptions: [], doubleActive: false, lastUsedBy: null }
    },
    lastReveal: null,
    history: []
  };

  if (startCountdownMs > 0) {
    room.phase = 'countdown';
    room.game.countdownEndsAt = Date.now() + startCountdownMs;
    room.game.countdownTimer = setTimeout(() => {
      if (room.phase === 'countdown' && room.game) {
        launchCurrentQuestion(room);
      }
    }, startCountdownMs);
    broadcastRoomState(room);
  } else {
    launchCurrentQuestion(room);
  }
  if (notice) {
    emitRoomNotice(room, notice);
  }
  return { ok: true };
}

function launchCurrentQuestion(room) {
  clearQuestionTimer(room);
  const now = Date.now();
  const durationMs = room.config.timePerQuestion * 1000;
  room.phase = 'question';
  markQuestionUsed(room, room.game.questions[room.game.currentIndex]);
  room.game.answers = new Map();
  room.game.lastReveal = null;
  room.game.revealEndsAt = null;
  room.game.roundLifelines = {
    A: { eliminatedOptions: [], doubleActive: false, lastUsedBy: null },
    B: { eliminatedOptions: [], doubleActive: false, lastUsedBy: null }
  };
  room.game.questionStartedAt = now;
  room.game.questionEndsAt = now + durationMs;

  room.game.timer = setTimeout(() => {
    if (room.phase === 'question') {
      resolveQuestion(room);
    }
  }, durationMs + 150);

  broadcastRoomState(room);
}

function resolveTeamAnswer(room, teamId, question) {
  const durationMs = room.config.timePerQuestion * 1000;
  const entries = [];
  for (const [pid, ans] of room.game.answers.entries()) {
    const p = room.players.get(pid);
    if (p && p.team === teamId) {
      entries.push({ player: p, ...ans });
    }
  }

  if (entries.length === 0) {
    room.teams[teamId].streak = 0;
    return {
      teamId,
      choice: null,
      correct: false,
      points: 0,
      speedBonus: 0,
      streakBonus: 0,
      doubleUsed: Boolean(room.game.roundLifelines?.[teamId]?.doubleActive),
      votes: [0, 0, 0, 0],
      members: []
    };
  }

  const votes = [0, 0, 0, 0];
  const earliestByOption = [Infinity, Infinity, Infinity, Infinity];
  for (const e of entries) {
    votes[e.optionIndex]++;
    if (e.answeredAt < earliestByOption[e.optionIndex]) {
      earliestByOption[e.optionIndex] = e.answeredAt;
    }
    e.player.totalAnswers++;
    e.player.totalResponseMs += e.responseMs;
    if (e.optionIndex === question.correct) {
      e.player.correctAnswers++;
    }
  }

  // Majority vote; tie-breaker = earliest vote for the tied option
  let bestOption = 0;
  let bestVotes = -1;
  let bestEarliest = Infinity;
  for (let i = 0; i < 4; i++) {
    if (votes[i] > bestVotes || (votes[i] === bestVotes && earliestByOption[i] < bestEarliest)) {
      bestVotes = votes[i];
      bestEarliest = earliestByOption[i];
      bestOption = i;
    }
  }

  const isCorrect = bestOption === question.correct;
  const doubleUsed = Boolean(room.game.roundLifelines?.[teamId]?.doubleActive);
  let points = 0;
  let speedBonus = 0;
  let streakBonus = 0;

  if (isCorrect) {
    const winningEntries = entries.filter((e) => e.optionIndex === bestOption);
    const avgMs = winningEntries.reduce((sum, e) => sum + e.responseMs, 0) / winningEntries.length;
    speedBonus = Math.round(50 * Math.max(0, 1 - avgMs / durationMs));
    room.teams[teamId].streak += 1;
    if (room.teams[teamId].streak > room.teams[teamId].bestStreak) {
      room.teams[teamId].bestStreak = room.teams[teamId].streak;
    }
    room.teams[teamId].correctCount += 1;
    streakBonus = room.teams[teamId].streak >= 3 ? 25 : 0;
    points = (100 + speedBonus + streakBonus) * (doubleUsed ? 2 : 1);
    room.teams[teamId].score += points;
  } else {
    room.teams[teamId].streak = 0;
  }

  return {
    teamId,
    choice: bestOption,
    correct: isCorrect,
    points,
    speedBonus,
    streakBonus,
    doubleUsed,
    votes,
    members: entries.map((e) => ({
      id: e.player.id,
      name: e.player.name,
      optionIndex: e.optionIndex,
      correct: e.optionIndex === question.correct
    }))
  };
}

function completeTransition(room) {
  if (!room.game || room.phase !== 'transition') return;
  clearQuestionTimer(room);
  room.game.transition = null;
  if (room.game.currentIndex >= room.game.questions.length - 1) {
    room.phase = 'finished';
    broadcastRoomState(room);
  } else {
    room.game.currentIndex += 1;
    launchCurrentQuestion(room);
  }
}

function advanceAfterReveal(room, trigger = 'auto', by = '') {
  if (!room.game || room.phase !== 'reveal') return;
  clearQuestionTimer(room);
  const isLast = room.game.currentIndex >= room.game.questions.length - 1;
  if (trigger === 'host' && nextTransitionMs > 0) {
    const now = Date.now();
    room.phase = 'transition';
    room.game.transition = {
      kind: isLast ? 'results' : 'next-question',
      by: by || 'Anfitrión',
      nextNumber: isLast ? null : room.game.currentIndex + 2,
      total: room.game.questions.length,
      durationMs: nextTransitionMs,
      endsAt: now + nextTransitionMs
    };
    room.game.transitionTimer = setTimeout(() => {
      if (room.phase === 'transition' && room.game) {
        completeTransition(room);
      }
    }, nextTransitionMs);
    broadcastRoomState(room);
    return;
  }
  if (isLast) {
    room.phase = 'finished';
    broadcastRoomState(room);
  } else {
    room.game.currentIndex += 1;
    launchCurrentQuestion(room);
  }
}

function resolveQuestion(room) {
  if (!room.game || room.phase !== 'question') return;
  clearQuestionTimer(room);

  const q = room.game.questions[room.game.currentIndex];
  const teamA = resolveTeamAnswer(room, 'A', q);
  const teamB = resolveTeamAnswer(room, 'B', q);

  const reveal = {
    correctIndex: q.correct,
    explanation: q.explanation || '',
    teamA,
    teamB,
    isLastQuestion: room.game.currentIndex >= room.game.questions.length - 1
  };

  room.game.lastReveal = reveal;
  room.game.history.push({
    question: q.question,
    topicLabel: q.topicLabel,
    correctText: q.options[q.correct],
    correctIndex: q.correct,
    teamACorrect: teamA.correct,
    teamBCorrect: teamB.correct
  });
  room.phase = 'reveal';

  if (room.config.autoAdvance) {
    const autoMs = 6500;
    room.game.revealEndsAt = Date.now() + autoMs;
    room.game.autoNextTimer = setTimeout(() => {
      if (room.phase === 'reveal') {
        advanceAfterReveal(room);
      }
    }, autoMs);
  }

  broadcastRoomState(room);
}

function buildGameSummary(room) {
  const scoreA = room.teams.A.score;
  const scoreB = room.teams.B.score;
  const winner = scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : 'tie';
  const totalQuestions = room.game ? room.game.questions.length : 0;
  const ranking = [...room.players.values()]
    .map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      correctAnswers: p.correctAnswers,
      totalAnswers: p.totalAnswers,
      avgMs: p.totalAnswers > 0 ? Math.round(p.totalResponseMs / p.totalAnswers) : null
    }))
    .sort((a, b) => b.correctAnswers - a.correctAnswers || (a.avgMs ?? 999999) - (b.avgMs ?? 999999));

  return {
    winner,
    totalQuestions,
    mvp: ranking[0] && ranking[0].correctAnswers > 0 ? ranking[0] : null,
    ranking,
    history: room.game ? room.game.history : []
  };
}

/* ------------------------------------------------------------------ */
/* Socket.io Handlers                                                  */
/* ------------------------------------------------------------------ */

function emitRoomNotice(room, notice, { excludeSocketId = null, onlyTeam = null } = {}) {
  for (const player of room.players.values()) {
    if (!player.connected || !player.socketId) continue;
    if (excludeSocketId && player.socketId === excludeSocketId) continue;
    if (onlyTeam && player.team !== onlyTeam) continue;
    const s = io.sockets.sockets.get(player.socketId);
    if (s) {
      s.emit('room:notice', notice);
    }
  }
}

function detachSocketFromRoom(socket) {
  const prevRoom = rooms.get(socket.data.roomCode);
  const prevPlayerId = socket.data.playerId;
  if (!prevRoom || !prevPlayerId) return;

  const leavingPlayer = prevRoom.players.get(prevPlayerId);
  const prevHostId = prevRoom.hostId;
  prevRoom.players.delete(prevPlayerId);
  if (prevRoom.game) {
    prevRoom.game.answers.delete(prevPlayerId);
  }
  socket.leave(prevRoom.code);
  socket.data.roomCode = null;
  socket.data.playerId = null;

  if (prevRoom.players.size === 0) {
    clearQuestionTimer(prevRoom);
    rooms.delete(prevRoom.code);
    return;
  }

  const connectedPlayers = [...prevRoom.players.values()].filter((p) => p.connected);
  if (connectedPlayers.length === 0) {
    prevRoom.emptySince = Date.now();
  } else {
    ensureHost(prevRoom);
    if (leavingPlayer) {
      emitRoomNotice(prevRoom, { lead: leavingPlayer.name, text: 'ha salido de la sala.', tone: 'warning' });
    }
    if (prevRoom.hostId !== prevHostId) {
      const nextHost = prevRoom.players.get(prevRoom.hostId);
      if (nextHost) {
        emitRoomNotice(prevRoom, { lead: nextHost.name, text: 'es ahora el anfitrión.', tone: 'info' });
      }
    }
    if (
      prevRoom.phase === 'question' &&
      prevRoom.game &&
      connectedPlayers.every((p) => prevRoom.game.answers.has(p.id))
    ) {
      resolveQuestion(prevRoom);
    } else {
      broadcastRoomState(prevRoom);
    }
  }
}

io.on('connection', (socket) => {
  socket.on('room:create', ({ name } = {}, cb = () => {}) => {
    const cleanName = sanitizeName(name);
    if (!cleanName) return cb({ error: 'Escribe un nombre válido (1-20 caracteres).' });

    detachSocketFromRoom(socket);

    const { room, hostId } = createRoom(cleanName);
    const host = room.players.get(hostId);
    host.socketId = socket.id;
    socket.data.roomCode = room.code;
    socket.data.playerId = hostId;
    socket.join(room.code);

    cb({ ok: true, code: room.code, playerId: hostId });
    broadcastRoomState(room);
  });

  socket.on('room:join', ({ code, name } = {}, cb = () => {}) => {
    const cleanCode = normalizeCode(code);
    const cleanName = sanitizeName(name);
    if (!cleanName) return cb({ error: 'Escribe un nombre válido (1-20 caracteres).' });
    if (cleanCode.length !== 4) return cb({ error: 'El código de sala debe tener 4 caracteres.' });

    const room = rooms.get(cleanCode);
    if (!room) return cb({ error: 'No existe ninguna sala con ese código.' });
    if (room.players.size >= MAX_PLAYERS) return cb({ error: 'La sala está llena.' });

    const duplicate = [...room.players.values()].some(
      (p) => p.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase() && p.connected
    );
    if (duplicate) return cb({ error: 'Ya hay alguien con ese nombre en la sala.' });

    detachSocketFromRoom(socket);

    const playerId = crypto.randomBytes(8).toString('hex');
    const team = pickBalancedTeam(room);
    room.players.set(playerId, {
      id: playerId,
      name: cleanName,
      team,
      connected: true,
      socketId: socket.id,
      joinedAt: Date.now(),
      correctAnswers: 0,
      totalAnswers: 0,
      totalResponseMs: 0
    });
    room.emptySince = null;

    socket.data.roomCode = room.code;
    socket.data.playerId = playerId;
    socket.join(room.code);

    cb({ ok: true, code: room.code, playerId });
    broadcastRoomState(room);
    emitRoomNotice(
      room,
      { lead: cleanName, text: 'se ha unido a la sala.', tone: 'success' },
      { excludeSocketId: socket.id }
    );
  });

  socket.on('room:rejoin', ({ code, playerId } = {}, cb = () => {}) => {
    const cleanCode = normalizeCode(code);
    const room = rooms.get(cleanCode);
    if (!room || typeof playerId !== 'string') return cb({ error: 'Sala no disponible' });
    const player = room.players.get(playerId);
    if (!player) return cb({ error: 'Jugador no encontrado' });

    const wasConnected = player.connected;
    player.connected = true;
    player.socketId = socket.id;
    room.emptySince = null;
    socket.data.roomCode = room.code;
    socket.data.playerId = playerId;
    socket.join(room.code);
    ensureHost(room);

    cb({ ok: true, code: room.code, playerId });
    broadcastRoomState(room);
    if (!wasConnected) {
      emitRoomNotice(
        room,
        { lead: player.name, text: 'se ha reconectado.', tone: 'info' },
        { excludeSocketId: socket.id }
      );
    }
  });

  socket.on('room:leave', (_payload, cb = () => {}) => {
    detachSocketFromRoom(socket);
    cb({ ok: true });
  });

  socket.on('team:switch', ({ team } = {}, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.data.playerId);
    if (!room || !player || room.phase !== 'lobby') return cb({ error: 'Solo puedes cambiar de equipo en la sala.' });
    if (team !== 'A' && team !== 'B') return cb({ error: 'Equipo inválido.' });
    player.team = team;
    broadcastRoomState(room);
    cb({ ok: true });
  });

  socket.on('host:movePlayer', ({ targetId, team } = {}, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.data.playerId || room.phase !== 'lobby') {
      return cb({ error: 'Solo el anfitrión puede mover jugadores en el lobby.' });
    }
    const target = room.players.get(targetId);
    if (!target || (team !== 'A' && team !== 'B')) return cb({ error: 'Jugador o equipo inválido.' });
    target.team = team;
    broadcastRoomState(room);
    cb({ ok: true });
  });

  socket.on('host:renameTeam', ({ team, name, color } = {}, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.data.playerId || room.phase !== 'lobby') {
      return cb({ error: 'Solo el anfitrión puede editar equipos.' });
    }
    const clean = sanitizeTeamName(name);
    if (!clean || (team !== 'A' && team !== 'B')) return cb({ error: 'Nombre inválido.' });
    if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color.trim())) {
      const nextColor = color.trim().toLowerCase();
      const otherKey = team === 'A' ? 'B' : 'A';
      const otherColor = (room.teams[otherKey].color || (otherKey === 'A' ? '#ffe14d' : '#ff6a55')).toLowerCase();
      if (nextColor === otherColor) {
        return cb({ error: 'Los dos equipos no pueden tener el mismo color.' });
      }
      room.teams[team].color = nextColor;
    }
    room.teams[team].name = clean;
    broadcastRoomState(room);
    cb({ ok: true });
  });

  socket.on('host:kick', ({ targetId } = {}, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.data.playerId) return cb({ error: 'No autorizado.' });
    if (targetId === room.hostId) return cb({ error: 'No puedes expulsarte a ti mismo.' });
    const target = room.players.get(targetId);
    if (!target) return cb({ error: 'Jugador no encontrado.' });
    if (target.socketId) {
      const s = io.sockets.sockets.get(target.socketId);
      if (s) {
        s.emit('room:closed', { reason: 'El anfitrión te ha expulsado de la sala.' });
        s.leave(room.code);
        s.data.roomCode = null;
        s.data.playerId = null;
      }
    }
    room.players.delete(targetId);
    if (room.game) {
      room.game.answers.delete(targetId);
    }
    emitRoomNotice(room, { lead: target.name, text: 'ha sido expulsado de la sala.', tone: 'warning' });
    const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
    if (
      room.phase === 'question' &&
      room.game &&
      connectedPlayers.length > 0 &&
      connectedPlayers.every((p) => room.game.answers.has(p.id))
    ) {
      resolveQuestion(room);
    } else {
      broadcastRoomState(room);
    }
    cb({ ok: true });
  });

  socket.on('host:transferHost', ({ targetId } = {}, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.data.playerId) return cb({ error: 'No autorizado.' });
    if (targetId === room.hostId) return cb({ error: 'Ya eres el anfitrión.' });
    const target = room.players.get(targetId);
    if (!target) return cb({ error: 'Jugador no encontrado.' });
    if (!target.connected) return cb({ error: 'Solo puedes hacer anfitrión a un jugador conectado.' });
    room.hostId = target.id;
    broadcastRoomState(room);
    emitRoomNotice(room, { lead: target.name, text: 'es ahora el anfitrión.', tone: 'info' });
    cb({ ok: true });
  });

  socket.on('host:config', (patch = {}, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.data.playerId || room.phase !== 'lobby') {
      return cb({ error: 'Solo el anfitrión puede configurar la partida.' });
    }
    if (Array.isArray(patch.topics)) {
      const validKeys = new Set(getPublicTopics().map((t) => t.key));
      room.config.topics = [...new Set(patch.topics.filter((k) => validKeys.has(k)))];
    }
    if (typeof patch.questionCount === 'number' && [5, 10, 15, 20].includes(patch.questionCount)) {
      room.config.questionCount = patch.questionCount;
    }
    if (typeof patch.timePerQuestion === 'number' && [15, 20, 30, 45].includes(patch.timePerQuestion)) {
      room.config.timePerQuestion = patch.timePerQuestion;
    }
    if (typeof patch.difficulty === 'string' && ['todas', 'facil', 'media', 'dificil'].includes(patch.difficulty)) {
      room.config.difficulty = patch.difficulty;
    }
    if (typeof patch.autoAdvance === 'boolean') {
      room.config.autoAdvance = patch.autoAdvance;
    }
    if (typeof patch.lifelineFifty === 'boolean') {
      room.config.lifelineFifty = patch.lifelineFifty;
    }
    if (typeof patch.lifelineDouble === 'boolean') {
      room.config.lifelineDouble = patch.lifelineDouble;
    }
    broadcastRoomState(room);
    cb({ ok: true });
  });

  socket.on('game:useLifeline', ({ type } = {}, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.data.playerId);
    if (!room || !room.game || !player || room.phase !== 'question') {
      return cb({ error: 'Solo puedes usar comodines durante una pregunta.' });
    }
    if (type !== 'fifty' && type !== 'double') {
      return cb({ error: 'Comodín inválido.' });
    }
    if (
      (type === 'fifty' && room.config.lifelineFifty === false) ||
      (type === 'double' && room.config.lifelineDouble === false)
    ) {
      return cb({ error: 'Este comodín está desactivado en esta partida.' });
    }
    const teamLifelines = room.game.lifelines[player.team];
    const roundLifelines = room.game.roundLifelines[player.team];
    if (!teamLifelines[type]) {
      return cb({ error: 'Tu equipo ya gastó este comodín en la partida.' });
    }

    if (type === 'fifty') {
      const q = room.game.questions[room.game.currentIndex];
      const wrongIndices = [0, 1, 2, 3].filter((i) => i !== q.correct);
      const eliminated = shuffle(wrongIndices).slice(0, 2);
      teamLifelines.fifty = false;
      roundLifelines.eliminatedOptions = eliminated;
      roundLifelines.lastUsedBy = { type: 'fifty', name: player.name };
      // Clear any teammate vote that landed on an eliminated option
      for (const [pid, ans] of room.game.answers.entries()) {
        const p = room.players.get(pid);
        if (p && p.team === player.team && eliminated.includes(ans.optionIndex)) {
          room.game.answers.delete(pid);
        }
      }
    } else if (type === 'double') {
      teamLifelines.double = false;
      roundLifelines.doubleActive = true;
      roundLifelines.lastUsedBy = { type: 'double', name: player.name };
    }

    broadcastRoomState(room);
    emitRoomNotice(
      room,
      {
        lead: player.name,
        text: type === 'fifty' ? 'activó el comodín 50/50.' : 'activó el comodín x2 Puntos.',
        tone: 'success'
      },
      { excludeSocketId: socket.id, onlyTeam: player.team }
    );
    cb({ ok: true });
  });

  socket.on('game:start', (_payload, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.data.playerId) {
      return cb({ error: 'Solo el anfitrión puede empezar la partida.' });
    }
    if (room.phase !== 'lobby' && room.phase !== 'finished') {
      return cb({ error: 'Ya hay una partida en curso.' });
    }
    const result = startGame(room);
    if (result.error) return cb(result);
    cb({ ok: true });
  });

  socket.on('game:answer', ({ optionIndex } = {}, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    const playerId = socket.data.playerId;
    if (!room || !room.game || room.phase !== 'question') return cb({ error: 'No hay pregunta activa.' });
    if (!room.players.has(playerId)) return cb({ error: 'Jugador no válido.' });
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) {
      return cb({ error: 'Opción inválida.' });
    }

    const player = room.players.get(playerId);
    const eliminated = room.game.roundLifelines?.[player.team]?.eliminatedOptions || [];
    if (eliminated.includes(optionIndex)) {
      return cb({ error: 'Esa opción fue eliminada con el 50/50.' });
    }

    const now = Date.now();
    const responseMs = Math.max(0, now - room.game.questionStartedAt);
    room.game.answers.set(playerId, { optionIndex, answeredAt: now, responseMs });

    const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
    const allAnswered = connectedPlayers.length > 0 && connectedPlayers.every((p) => room.game.answers.has(p.id));
    if (allAnswered) {
      resolveQuestion(room);
    } else {
      broadcastRoomState(room);
    }
    cb({ ok: true });
  });

  socket.on('game:next', (_payload, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || !room.game || room.hostId !== socket.data.playerId) {
      return cb({ error: 'Solo el anfitrión puede avanzar.' });
    }
    if (room.phase === 'question') {
      resolveQuestion(room);
      return cb({ ok: true });
    }
    if (room.phase !== 'reveal') return cb({ error: 'Estado inválido.' });

    const host = room.players.get(room.hostId);
    advanceAfterReveal(room, 'host', host ? host.name : 'Anfitrión');
    cb({ ok: true });
  });

  socket.on('game:backToLobby', (_payload, cb = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.data.playerId) {
      return cb({ error: 'Solo el anfitrión puede volver al lobby.' });
    }
    clearQuestionTimer(room);
    room.phase = 'lobby';
    room.game = null;
    broadcastRoomState(room);
    emitRoomNotice(
      room,
      { text: 'El anfitrión ha vuelto a la sala de espera.', tone: 'info' },
      { excludeSocketId: socket.id }
    );
    cb({ ok: true });
  });

  socket.on('disconnect', () => {
    const room = rooms.get(socket.data.roomCode);
    const playerId = socket.data.playerId;
    if (!room || !playerId) return;
    const player = room.players.get(playerId);
    if (!player) return;
    if (player.socketId !== socket.id) return;

    const prevHostId = room.hostId;
    player.connected = false;
    player.socketId = null;
    const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
    if (connectedPlayers.length === 0) {
      room.emptySince = Date.now();
    } else {
      ensureHost(room);
      emitRoomNotice(room, { lead: player.name, text: 'se ha desconectado.', tone: 'warning' });
      if (room.hostId !== prevHostId) {
        const nextHost = room.players.get(room.hostId);
        if (nextHost) {
          emitRoomNotice(room, { lead: nextHost.name, text: 'es ahora el anfitrión.', tone: 'info' });
        }
      }
      if (room.phase === 'question' && room.game && connectedPlayers.every((p) => room.game.answers.has(p.id))) {
        resolveQuestion(room);
      } else {
        broadcastRoomState(room);
      }
    }
  });
});

// Cleanup stale rooms & expired sessions
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [sid, sess] of adminSessions.entries()) {
    if (now > sess.expiresAt) adminSessions.delete(sid);
  }
  for (const room of rooms.values()) {
    const tooOld = now - room.lastActivityAt > ROOM_MAX_AGE_MS;
    const emptyTooLong = room.emptySince && now - room.emptySince > EMPTY_ROOM_TTL_MS;
    if (tooOld || emptyTooLong) {
      destroyRoom(room, 'La sala ha expirado por inactividad.');
    }
  }
}, 60 * 1000);
cleanupInterval.unref();

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(STATIC_DIR, 'index.html'));
});

if (require.main === module) {
  initTopicStore()
    .then(() => {
      server.listen(PORT, HOST, () => {
        const mode = db.isDbConfigured() ? 'PostgreSQL' : 'local';
        console.log(`Burkina Quiz escuchando en http://${HOST}:${PORT} (almacenamiento: ${mode})`);
      });
    })
    .catch((err) => {
      console.error('Error inicializando almacenamiento de preguntas:', err.message);
      process.exit(1);
    });

  const shutdown = () => {
    server.close(() => {
      db.closePool().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

function setCountdownMsForTest(ms) {
  startCountdownMs = Math.max(0, Number(ms) || 0);
}

function setTransitionMsForTest(ms) {
  nextTransitionMs = Math.max(0, Number(ms) || 0);
}

module.exports = {
  app,
  server,
  io,
  rooms,
  hashPassword,
  initTopicStore,
  setTopicsForTest,
  setCountdownMsForTest,
  setTransitionMsForTest,
  closePool: db.closePool
};
