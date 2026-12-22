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

test('onboarding: 8 passos, o Manuel chama pelo nome, termos antes da carteira', () => {
  const p = passosOnboarding('Ana');
  assert.equal(p.length, 8);
  assert.equal(p[1].id, 'conta');
  assert.match(p[0].fala, /^Olá, Ana\./);
  assert.ok(p.findIndex(x => x.id === 'termos') < p.findIndex(x => x.id === 'carteira'));
  assert.match(p.find(x => x.id === 'termos')!.fala, /nunca envio ordens/);
});

test('colar carteira: uma linha por ativo, vírgula decimal e bloco sugerido', async () => {
  const { lerColagem } = await import('../web/onboarding.js');
  const r = lerColagem('ITUB4 100 31,50\nMXRF11\t250\tR$ 9,72\n\nTAEE11;40;35,10');
  assert.deepEqual(r.map(x => [x.ticker, x.qtd, x.pm, x.bloco]), [['ITUB4', '100', '31,50', 'bancos'], ['MXRF11', '250', '9,72', 'fiis'], ['TAEE11', '40', '35,10', 'energia']]);
});

test('começo do zero: com a carteira vazia, o núcleo da matriz recebe a primeira compra', async () => {
  const { ordemAporte, MATRIZ_LIMPA } = await import('../src/matriz.ts');
  const MZ = { ...MATRIZ_LIMPA, blocos: MATRIZ_LIMPA.blocos.map(b => ({ ...b, tickers: ({ fiis: ['MXRF11'], bancos: ['ITUB4'], energia: ['TAEE11'], crescimento: ['WEGE3'] } as any)[b.id] ?? [] })) };
  const o = ordemAporte([], 2000, 0, 1000, MZ, { MXRF11: 10, ITUB4: 30, TAEE11: 35, WEGE3: 50 });
  assert.ok(o.compra, 'há compra no primeiro aporte');
  assert.ok(['MXRF11', 'ITUB4', 'TAEE11', 'WEGE3'].includes(o.compra!.ticker));
});
