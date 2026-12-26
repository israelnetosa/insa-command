import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assinaturaLote, automaticosVivos, reconhecerProvento } from '../src/automatico.ts';
import { semDataDePagamento } from '../src/engine.ts';

const fii = (ticker: string, valor: number) => ({ ticker, data_com: '2027-01-02', valor, fii: true });
const quem = (v: number, p: any[]) => reconhecerProvento(v, p).map(a => a.map(x => [x.ticker, x.valor]));

test('provento pelo valor: um ativo, dois FIIs no mesmo dia, JCP líquido e ambíguo', () => {
  assert.deepEqual(quem(8, [fii('AAAA11', 8)]), [[['AAAA11', 8]]]);
  assert.deepEqual(quem(100, [fii('AAAA11', 8)]), []);
  assert.deepEqual(quem(13, [fii('AAAA11', 8), fii('CCCC11', 5)]), [[['AAAA11', 8], ['CCCC11', 5]]]);
  assert.deepEqual(quem(8.25, [{ ...fii('BBBB3', 10), fii: false }]), [[['BBBB3', 8.25]]]);
  assert.equal(quem(8, [fii('AAAA11', 8), fii('CCCC11', 8)]).length, 2);
});

test('proventos possíveis: cotas antes da data ex; o que já está no razão sai da lista', () => {
  const m = (id: number, data: string, tipo: string, x: any) => ({ id, data, tipo, ticker: 'AAAA11', ...x }) as any;
  const evs = [{ data: '2026-11-16', valor: 1 }, { data: '2026-12-16', valor: 1 }];
  const movs = [m(1, '2026-11-20', 'saldo_inicial', { qtd: 8, preco: 10 }), m(2, '2026-11-25', 'provento', { valor: 8 }), m(3, '2026-12-16', 'compra', { qtd: 2, preco: 10 })];
  const agora = Date.parse('2026-12-26');
  assert.deepEqual(semDataDePagamento('AAAA11', true, evs, movs, agora), [{ ticker: 'AAAA11', data_com: '2026-12-16', valor: 8, fii: true }]);
  assert.deepEqual(semDataDePagamento('AAAA11', true, evs, [...movs, m(4, '2026-12-25', 'provento', { valor: 8 })], agora), []);
});

test('lançamento reclassificado ou anulado no Livro-razão sai do "Lançado sozinho"', () => {
  const movs = [{ id: 1, anulado: 1 }, { id: 2, anulado: 0 }, { id: 3, anulado: 1 }, { id: 4, anulado: 0 }];
  const lotes = [{ ids: [1] }, { ids: [2, 3] }, { ids: [4], desfeito: 5 }];
  assert.deepEqual(automaticosVivos(lotes, movs), [{ ids: [2, 3] }]);
});

test('desfazer bloqueia aquele valor, não os próximos', () => {
  const de = (valor: number) => assinaturaLote({ lancamentos: [{ tipo: 'aporte', data: '2027-01-10', valor, nota: '' }] });
  assert.equal(de(8), de(8));
  assert.notEqual(de(8), de(500));
});
