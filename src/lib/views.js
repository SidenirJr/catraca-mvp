export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export function layout({ user, title, body }) {
  const nav = [
    '<a href="/">Vitrine</a>',
    user?.role === 'participant' ? '<a href="/my-tickets">Meus ingressos</a>' : '',
    user?.role === 'organizer' ? '<a href="/organizer/events">Área do organizador</a>' : '',
    user
      ? `<span>${esc(user.name)}</span><form method="post" action="/logout" style="display:inline"><button type="submit">Sair</button></form>`
      : '<a href="/login">Entrar</a> <a href="/signup">Cadastrar</a>',
  ].join(' ');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — Catraca</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem}nav{display:flex;gap:1rem;align-items:center;border-bottom:1px solid #ccc;padding-bottom:.75rem;margin-bottom:1.5rem}label{display:block;margin:.6rem 0}.error{color:#b00020}.ok{color:#0a6b2d}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:.3rem .6rem}</style>
</head><body><nav><strong>Catraca</strong> ${nav}</nav><main>${body}</main></body></html>`;
}

export function send(res, status, html) {
  res.status(status).type('html').send(html);
}

export function notFound(req, res, message = 'Página não encontrada') {
  send(res, 404, layout({ user: req.user, title: message, body: `<h1>${esc(message)}</h1>` }));
}
