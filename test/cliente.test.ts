import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codigoConvite, slugValido, urlCliente } from '../src/convite.ts';
import { MATRIZ_LIMPA, MATRIZ_PADRAO } from '../src/matriz.ts';
import { sistemaCliente } from '../src/manuel.ts';

test('convite: determinístico, formato de ditar, muda com o cliente e com o segredo', async () => {
  const a = await codigoConvite('segredo', 'cliente-01');
  assert.match(a, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(a, await codigoConvite('segredo ', 'cliente-01'));   // espaço colado no segredo não muda
  assert.notEqual(a, await codigoConvite('segredo', 'cliente-02'));
  assert.notEqual(a, await codigoConvite('outro', 'cliente-01'));
  assert.ok(slugValido('cliente-01') && !slugValido('Cliente') && !slugValido('-x') && !slugValido('a'.repeat(30)));
  assert.equal(urlCliente('cliente-01'), 'https://insa-cliente-01.insa-army.workers.dev');
});

test('matriz limpa: mesma estrutura do método, nada do dono', () => {
  assert.deepEqual(MATRIZ_LIMPA.blocos.map(b => [b.id, b.alvo, b.teto]), MATRIZ_PADRAO.blocos.map(b => [b.id, b.alvo, b.teto]));
  assert.ok(MATRIZ_LIMPA.blocos.every(b => b.tickers.length === 0));
  assert.deepEqual(MATRIZ_LIMPA.capital_risco, []);
  assert.equal(MATRIZ_LIMPA.risco_tese, '');
  assert.deepEqual(MATRIZ_LIMPA.fii_tijolo, []);
});

test('Manuel do cliente: chama pelo nome, usa a matriz dele, nada da carteira ou das decisões do dono', () => {
  const m = { ...MATRIZ_LIMPA, blocos: MATRIZ_LIMPA.blocos.map(b => b.id === 'fiis' ? { ...b, tickers: ['KNRI11'] } : b) };
  const p = sistemaCliente('DOSSIE', { nome: 'Ricardo', matriz: m });
  assert.match(p, /de Ricardo na B3/);
  assert.match(p, /FIIs: alvo 30% \| teto 35% — ativos: KNRI11/);
  assert.match(p, /Bancos: alvo 20% \| teto 25% — ativos: ainda nenhum escolhido/);
  for (const proibido of ['BITC11', 'BTLG11', 'ITUB4', 'Portugal', 'Dividend Army', '20.000']) assert.ok(!p.includes(proibido), proibido);
});
