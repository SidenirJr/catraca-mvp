import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCode, newId } from '../src/lib/ids.js';
import { formatBRL, parseBRL } from '../src/lib/money.js';
import { formatBr, parseLocalDateTime, toInputValue, toIsoBr } from '../src/lib/time.js';

test('money: formatBRL e parseBRL', () => {
  assert.equal(formatBRL(35000), 'R$ 350,00');
  assert.equal(formatBRL(0), 'R$ 0,00');
  assert.equal(formatBRL(123456), 'R$ 1.234,56');
  assert.equal(parseBRL('100,00'), 10000);
  assert.equal(parseBRL('100.5'), 10050);
  assert.equal(parseBRL('1.234,56'), 123456);
  assert.equal(parseBRL('R$ 20'), 2000);
  for (const bad of ['', 'abc', '-5', '1,234', null, undefined]) assert.equal(parseBRL(bad), null);
});

test('time: fuso -03:00 e ida e volta', () => {
  const ms = parseLocalDateTime('2026-12-05T21:00');
  assert.equal(toIsoBr(ms), '2026-12-05T21:00:00-03:00');
  assert.equal(new Date(ms).toISOString(), '2026-12-06T00:00:00.000Z');
  assert.equal(toInputValue(ms), '2026-12-05T21:00');
  assert.equal(formatBr(ms), '05/12/2026 21:00');
  assert.equal(parseLocalDateTime('2026-02-31T10:00'), null);
  assert.equal(parseLocalDateTime('ontem'), null);
});

test('ids: formato e unicidade de código', () => {
  assert.match(newId('evt'), /^evt_[0-9a-f]{8}$/);
  const codes = new Set(Array.from({ length: 2000 }, newCode));
  assert.equal(codes.size, 2000);
  for (const c of codes) assert.match(c, /^[A-HJ-NP-Z2-9]{8}$/);
});
