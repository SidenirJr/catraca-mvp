// Registro das seções da página de gestão (R04). F05, F06 e F07 registram as suas.
const sections = new Map();

export function registerSection({ id, order, render }) {
  sections.set(id, { id, order, render });
}

// ctx: {db, event, user, req, flash}; flash[idDaSeção] é o valor que o POST da seção quer exibir.
export function renderSections(ctx) {
  return [...sections.values()]
    .sort((a, b) => a.order - b.order)
    .map((s) => s.render({ ...ctx, flash: ctx.flash?.[s.id] }))
    .join('\n');
}

// Só para testes: remove uma seção registrada.
export function unregisterSection(id) {
  sections.delete(id);
}
