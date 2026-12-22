import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditar } from '../src/auditoria.ts';

const base = { hoje: '2026-12-22', caixa_app: 0.09, caixa_banco: 0.10, esperados: [], creditos: [], proventos_lancados: [],
  conferencia: { linhas: [{ ticker: 'MXRF11', status: 'ok', app: { qtd: 90 }, banco: { qtd: 90 } }], renda_fixa: { app: 1014.43, banco: 1014.43, diferenca: 0, status: 'ok' } } };

test('tudo batendo: carteira em dia', () => {
  const r = auditar(base as any);
  assert.equal(r.em_dia, true); assert.equal(r.pendencias.length, 0);
});

test('o banco prevalece: renda fixa e quantidade divergentes viram pendência com correção', () => {
  const r = auditar({ ...base, conferencia: { linhas: [{ ticker: 'CMIG4', status: 'quantidade', app: { qtd: 70 }, banco: { qtd: 79 } }],
    renda_fixa: { app: 1114.11, banco: 1014.43, diferenca: 99.68, status: 'divergente' } } } as any);
  assert.equal(r.em_dia, false);
  assert.match(r.pendencias[0].texto, /compra de 9/);
  const rf = r.pendencias.find(p => p.tipo === 'renda_fixa')!;
  assert.deepEqual([rf.proposta!.tipo, rf.proposta!.valor], ['rendimento_rf', -99.68]);
});

test('provento pago: usa o valor do crédito do banco quando ele aparece na conta', () => {
  const r = auditar({ ...base, esperados: [{ ticker: 'TAEE11', pagamento: '2026-11-26', valor_estimado: 3.95 }],
    creditos: [{ data: '2026-11-27', valor: 3.71, descricao: 'Dividendos TAEE11' }, { data: '2026-11-27', valor: 500, descricao: 'Pix recebido' }] } as any);
  const p = r.pendencias[0];
  assert.equal(p.proposta!.valor, 3.71); assert.equal(p.proposta!.data, '2026-11-27');
  assert.match(p.texto, /creditado em 27\/11/);
});

test('provento sem dinheiro novo: com o caixa batendo, reclassifica (provento + estorno do mesmo valor)', () => {
  const r = auditar({ ...base, esperados: [{ ticker: 'RADL3', pagamento: '2026-12-01', valor_estimado: 0.6 }] } as any);
  const l = r.pendencias[0].lancamentos!;
  assert.deepEqual(l.map(x => [x.tipo, x.valor]), [['provento', 0.6], ['ajuste_caixa', -0.6]]);
});
