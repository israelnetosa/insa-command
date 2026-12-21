import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocoSugerido, passosOnboarding } from '../web/onboarding.js';

test('bloco sugerido: units de energia e bancos não viram FII', () => {
  assert.equal(blocoSugerido('TAEE11'), 'energia');
  assert.equal(blocoSugerido('SANB11'), 'bancos');
  assert.equal(blocoSugerido('itub4'), 'bancos');
  assert.equal(blocoSugerido('KNRI11'), 'fiis');
  assert.equal(blocoSugerido('WEGE3'), 'crescimento');
});

test('onboarding: 7 passos, o Manuel chama pelo nome, termos antes da carteira', () => {
  const p = passosOnboarding('Ana');
  assert.equal(p.length, 7);
  assert.match(p[0].fala, /^Olá, Ana\./);
  assert.ok(p.findIndex(x => x.id === 'termos') < p.findIndex(x => x.id === 'carteira'));
  assert.match(p[1].fala, /nunca envio ordens/);
});
