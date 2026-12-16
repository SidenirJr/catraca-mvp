import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { newId } from './lib/ids.js';
import { layout, send } from './lib/views.js';

export function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(password, salt, 32).toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const [saltHex, hashHex] = String(stored).split(':');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

export function createSession(db, userId) {
  const token = randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, Date.now());
  return token;
}

export function setSessionCookie(res, token) {
  res.append('Set-Cookie', `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`);
}

export function clearSessionCookie(res) {
  res.append('Set-Cookie', 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

export function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

export function loadUser(db) {
  const query = db.prepare(
    `SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
  );
  return (req, res, next) => {
    const token = readCookie(req, 'sid');
    req.user = (token && query.get(token)) || null;
    next();
  };
}

export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
    if (req.user.role !== role) {
      return send(res, 403, layout({ user: req.user, title: 'Acesso negado', body: '<h1>Acesso negado</h1><p>Você não tem permissão para acessar esta área.</p>' }));
    }
    next();
  };
}

export function insertUser(db, { name, email, password, role }) {
  const id = newId('usr');
  db.prepare('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, name, email, hashPassword(password), role, Date.now());
  return id;
}
