import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditar } from '../src/auditoria.ts';

const base = { hoje: '2026-12-22', caixa_app: 1.00, caixa_banco: 1.01, esperados: [], creditos: [], proventos_lancados: [],
  conferencia: { linhas: [{ ticker: 'MXRF11', status: 'ok', app: { qtd: 50 }, banco: { qtd: 50 } }], renda_fixa: { app: 2000, banco: 2000, diferenca: 0, status: 'ok' } } };

test('tudo batendo: carteira em dia', () => {
  const r = auditar(base as any);
  assert.equal(r.em_dia, true); assert.equal(r.pendencias.length, 0);
});

test('o banco prevalece: renda fixa e quantidade divergentes viram pendência com correção', () => {
  const r = auditar({ ...base, conferencia: { linhas: [{ ticker: 'CMIG4', status: 'quantidade', app: { qtd: 40 }, banco: { qtd: 49 } }],
    renda_fixa: { app: 2100, banco: 2000, diferenca: 100, status: 'divergente' } } } as any);
  assert.equal(r.em_dia, false);
  assert.match(r.pendencias[0].texto, /compra de 9/);
  const rf = r.pendencias.find(p => p.tipo === 'renda_fixa')!;
  assert.deepEqual([rf.proposta!.tipo, rf.proposta!.valor], ['rendimento_rf', -100]);
});

test('provento pago: usa o valor do crédito do banco quando ele aparece na conta', () => {
  const r = auditar({ ...base, esperados: [{ ticker: 'TAEE11', pagamento: '2026-11-26', valor_estimado: 5.00 }],
    creditos: [{ data: '2026-11-27', valor: 4.70, descricao: 'Dividendos TAEE11' }, { data: '2026-11-27', valor: 500, descricao: 'Pix recebido' }] } as any);
  const p = r.pendencias[0];
  assert.equal(p.proposta!.valor, 4.70); assert.equal(p.proposta!.data, '2026-11-27');
  assert.match(p.texto, /creditado em 27\/11/);
});

test('provento sem dinheiro novo: com o caixa batendo, reclassifica (provento + estorno do mesmo valor)', () => {
  const r = auditar({ ...base, esperados: [{ ticker: 'RADL3', pagamento: '2026-12-01', valor_estimado: 0.8 }] } as any);
  const l = r.pendencias[0].lancamentos!;
  assert.deepEqual(l.map(x => [x.tipo, x.valor]), [['provento', 0.8], ['ajuste_caixa', -0.8]]);
});
