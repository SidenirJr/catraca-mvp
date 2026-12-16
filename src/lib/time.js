// Fuso fixo -03:00 (decisão do PRD): o brief declara fuso fora de escopo.
const OFFSET_MS = -3 * 3600 * 1000;
const pad = (n) => String(n).padStart(2, '0');

function parts(ms) {
  const d = new Date(ms + OFFSET_MS);
  return {
    y: d.getUTCFullYear(), mo: pad(d.getUTCMonth() + 1), d: pad(d.getUTCDate()),
    h: pad(d.getUTCHours()), mi: pad(d.getUTCMinutes()), s: pad(d.getUTCSeconds()),
  };
}

export function parseLocalDateTime(input) {
  const m = typeof input === 'string' && input.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0));
  const ms = Date.UTC(y, mo - 1, d, h, mi, s) - OFFSET_MS;
  const back = parts(ms);
  if (Number(back.mo) !== mo || Number(back.d) !== d) return null; // data inexistente (ex.: 31/02)
  return ms;
}

export function toIsoBr(ms) {
  const p = parts(ms);
  return `${p.y}-${p.mo}-${p.d}T${p.h}:${p.mi}:${p.s}-03:00`;
}
export function formatBr(ms) {
  const p = parts(ms);
  return `${p.d}/${p.mo}/${p.y} ${p.h}:${p.mi}`;
}
export function toInputValue(ms) {
  const p = parts(ms);
  return `${p.y}-${p.mo}-${p.d}T${p.h}:${p.mi}`;
}
