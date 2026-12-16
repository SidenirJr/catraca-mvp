import { Router } from 'express';
import { clearSessionCookie, createSession, insertUser, readCookie, setSessionCookie, verifyPassword } from '../auth.js';
import { esc, layout, send } from '../lib/views.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Só caminhos locais: evita open redirect.
const safeNext = (n) => (typeof n === 'string' && /^\/(?![\/\\])/.test(n) && !n.includes('\\') ? n : null);

function form({ user, title, action, next, error, fields }) {
  const body = `<h1>${title}</h1>${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
<form method="post" action="${action}">
<input type="hidden" name="next" value="${esc(next || '')}">${fields}
<button type="submit">${title}</button></form>`;
  return layout({ user, title, body });
}

const signupFields = (v = {}) => `
<label>Nome <input name="name" required value="${esc(v.name)}"></label>
<label>E-mail <input name="email" type="email" required value="${esc(v.email)}"></label>
<label>Senha <input name="password" type="password" required minlength="6"></label>`;
const loginFields = (v = {}) => `
<label>E-mail <input name="email" type="email" required value="${esc(v.email)}"></label>
<label>Senha <input name="password" type="password" required></label>`;

export function authRouter({ db }) {
  const r = Router();

  r.get('/signup', (req, res) => send(res, 200,
    form({ user: req.user, title: 'Cadastrar', action: '/signup', next: safeNext(req.query.next), fields: signupFields() })));

  r.post('/signup', (req, res) => {
    const str = (v) => (typeof v === 'string' ? v : ''); // campo repetido vira array
    const [name, email, password] = [str(req.body.name), str(req.body.email), str(req.body.password)];
    const next = safeNext(req.body.next);
    const fail = (status, error) => send(res, status,
      form({ user: req.user, title: 'Cadastrar', action: '/signup', next, error, fields: signupFields({ name, email }) }));
    if (!name.trim()) return fail(422, 'Informe o nome.');
    if (!EMAIL_RE.test(email.trim())) return fail(422, 'E-mail inválido.');
    if (password.length < 6) return fail(422, 'A senha precisa ter ao menos 6 caracteres.');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email.trim())) return fail(409, 'E-mail já cadastrado.');
    // O papel é sempre participante: organizadores só existem via seed (R13).
    const id = insertUser(db, { name: name.trim(), email: email.trim(), password, role: 'participant' });
    setSessionCookie(res, createSession(db, id));
    res.redirect(next || '/');
  });

  r.get('/login', (req, res) => send(res, 200,
    form({ user: req.user, title: 'Entrar', action: '/login', next: safeNext(req.query.next), fields: loginFields() })));

  r.post('/login', (req, res) => {
    const { email = '', password = '' } = req.body;
    const next = safeNext(req.body.next);
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).trim());
    if (!user || !verifyPassword(String(password), user.password_hash)) {
      return send(res, 401, form({ user: req.user, title: 'Entrar', action: '/login', next, error: 'E-mail ou senha inválidos.', fields: loginFields({ email }) }));
    }
    setSessionCookie(res, createSession(db, user.id));
    res.redirect(next || (user.role === 'organizer' ? '/organizer' : '/'));
  });

  r.post('/logout', (req, res) => {
    const token = readCookie(req, 'sid');
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    clearSessionCookie(res);
    res.redirect('/');
  });

  return r;
}
