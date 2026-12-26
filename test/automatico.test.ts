import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assinaturaLote, automaticosVivos, decidir } from '../src/automatico.ts';
import { semDataDePagamento } from '../src/engine.ts';

const base = { hoje: '2027-01-10', linhas: [] as any[], precos: { AAAA11: 10, BBBB3: 20 } as Record<string, number>, movimentos_banco: {}, ultima_data_app: {},
  conhecidos: ['AAAA11', 'BBBB3'], eventos: {}, caixa_app: 1, caixa_banco: 1, rf: { app: 2000, banco: 2000 }, proventos: [] as any[] };
const q = (t: string, a: number, b: number) => ({ ticker: t, status: 'quantidade', app: { qtd: a }, banco: { qtd: b, cotacao: null } });

test('tudo batendo: nada a fazer', () => {
  assert.deepEqual(decidir(base), { lotes: [], em_dia: true });
});

test('depósito e compra no mesmo dia (caixa parado): aporte + compra entram sozinhos', () => {
  const r = decidir({ ...base, linhas: [q('AAAA11', 10, 60)] });
  const l = r.lotes[0];
  assert.equal(l.auto, true);
  assert.deepEqual(l.lancamentos.map(x => [x.tipo, x.ticker ?? null, x.qtd ?? x.valor]), [['aporte', null, 500], ['compra', 'AAAA11', 50]]);
});

test('compra paga com o caixa: preço real absorve a diferença pequena', () => {
  const r = decidir({ ...base, caixa_app: 1000, caixa_banco: 497, linhas: [q('AAAA11', 10, 60)] });
  const l = r.lotes[0];
  assert.equal(l.auto, true);
  assert.equal(l.lancamentos.length, 1);
  assert.equal(l.lancamentos[0].preco, 10.06);
});

test('negociação informada pelo banco: data, preço e taxas reais', () => {
  const r = decidir({ ...base, caixa_app: 1000, caixa_banco: 499.5, linhas: [q('AAAA11', 10, 60)],
    movimentos_banco: { AAAA11: [{ tipo: 'BUY', sentido: 'DEBIT', data: '2027-01-08', quantidade: 50, preco: 10, valor: 500, taxas: 0.5 }] } });
  const c = r.lotes[0].lancamentos[0];
  assert.deepEqual([c.tipo, c.data, c.preco, c.custos, c.estimado], ['compra', '2027-01-08', 10, 0.5, undefined]);
  assert.equal(r.lotes[0].auto, true);
});

test('bonificação: mais cotas sem dinheiro não vira compra automática', () => {
  const r = decidir({ ...base, linhas: [q('BBBB3', 100, 110)], eventos: { BBBB3: ['2027-01-05'] } });
  assert.equal(r.lotes[0].auto, false);
  assert.match(r.lotes[0].motivo!, /bonificação/);
});

test('venda sem os dados do banco e ativo desconhecido esperam confirmação', () => {
  assert.equal(decidir({ ...base, caixa_banco: 201, linhas: [q('BBBB3', 10, 0)] }).lotes[0].auto, false);
  assert.match(decidir({ ...base, precos: { ZZZZ3: 5 }, linhas: [q('ZZZZ3', 0, 10)] }).lotes[0].motivo!, /não está na carteira/);
});

test('freio: lançamento acima de R$ 5 mil pede confirmação', () => {
  const r = decidir({ ...base, caixa_banco: 6001 });
  assert.equal(r.lotes[0].auto, false);
  assert.match(r.lotes[0].motivo!, /freio/);
});

test('provento da B3 e rendimento da renda fixa entram sozinhos; caixa explicado', () => {
  const r = decidir({ ...base, caixa_banco: 4, rf: { app: 2000, banco: 2010 }, proventos: [{ ticker: 'AAAA11', pagamento: '2027-01-09', valor_estimado: 3 }] });
  const l = r.lotes[0];
  assert.equal(l.auto, true);
  assert.deepEqual(r.lotes.map(x => x.lancamentos.map(y => y.tipo)), [['rendimento_rf'], ['provento']]);
  assert.ok(r.lotes.every(x => x.auto));
});

test('aplicação em renda fixa sai do caixa', () => {
  const r = decidir({ ...base, caixa_app: 1001, caixa_banco: 1, rf: { app: 2000, banco: 3000 } });
  assert.deepEqual(r.lotes[0].lancamentos.map(x => [x.tipo, x.valor]), [['aplicacao_rf', 1000]]);
  assert.equal(r.lotes[0].auto, true);
});

test('saída de caixa sem explicação: não lança nada sozinho', () => {
  const r = decidir({ ...base, caixa_app: 100, caixa_banco: 1 });
  assert.equal(r.lotes[0].auto, false);
  assert.match(r.lotes[0].motivo!, /uso pessoal/);
  assert.deepEqual(r.lotes[0].lancamentos.map(x => [x.tipo, x.valor]), [['retirada', 99]]);
});

test('resgate da reserva usado fora da carteira: resgate + retirada, esperando o Comandante', () => {
  const r = decidir({ ...base, caixa_app: 1, caixa_banco: 1, rf: { app: 2000, banco: 1700 } });
  assert.deepEqual(r.lotes[0].lancamentos.map(x => [x.tipo, x.valor]), [['resgate_rf', 300], ['retirada', 300]]);
  assert.equal(r.lotes[0].auto, false);
});

test('rendimento da renda fixa entra sozinho mesmo com retirada esperando; provento junto da retirada', () => {
  const r = decidir({ ...base, caixa_app: 200, caixa_banco: 5, rf: { app: 1000, banco: 1003 }, proventos: [{ ticker: 'AAAA11', pagamento: '2027-01-09', valor_estimado: 5 }] });
  assert.equal(r.lotes[0].auto, true); assert.equal(r.lotes[0].lancamentos[0].valor, 3);
  assert.equal(r.lotes[1].auto, false);
  assert.deepEqual(r.lotes[1].lancamentos.map(x => [x.tipo, x.valor]), [['provento', 5], ['retirada', 200]]);
});

const fii = (ticker: string, valor: number) => ({ ticker, data_com: '2027-01-02', valor, fii: true });
const tipos = (r: ReturnType<typeof decidir>) => r.lotes[0].lancamentos.map(x => [x.tipo, x.ticker ?? null, x.valor]);

test('crédito igual ao provento de um ativo sem data de pagamento entra como provento, não como aporte', () => {
  const r = decidir({ ...base, caixa_banco: 9, proventos_possiveis: [fii('AAAA11', 8)] });
  assert.equal(r.lotes[0].auto, true);
  assert.deepEqual(tipos(r), [['provento', 'AAAA11', 8]]);
});

test('depósito que não bate com nenhum provento continua aporte', () => {
  assert.deepEqual(tipos(decidir({ ...base, caixa_banco: 101, proventos_possiveis: [fii('AAAA11', 8)] })), [['aporte', null, 100]]);
});

test('dois FIIs pagos no mesmo dia; JCP de ação pelo valor líquido', () => {
  assert.deepEqual(tipos(decidir({ ...base, caixa_banco: 14, proventos_possiveis: [fii('AAAA11', 8), fii('CCCC11', 5)] })), [['provento', 'AAAA11', 8], ['provento', 'CCCC11', 5]]);
  assert.deepEqual(tipos(decidir({ ...base, caixa_banco: 9.25, proventos_possiveis: [{ ...fii('BBBB3', 10), fii: false }] })), [['provento', 'BBBB3', 8.25]]);
});

test('mesmo valor em dois ativos: espera o Comandante', () => {
  const r = decidir({ ...base, caixa_banco: 9, proventos_possiveis: [fii('AAAA11', 8), fii('CCCC11', 8)] });
  assert.equal(r.lotes[0].auto, false);
  assert.match(r.lotes[0].motivo!, /AAAA11 ou de CCCC11/);
  assert.equal(decidir({ ...base, caixa_banco: 9, proventos_possiveis: [fii('AAAA11', 8), { ...fii('AAAA11', 8), data_com: '2026-12-02' }] }).lotes[0].auto, true);
});

test('centavos que já sobravam no caixa não escondem o provento', () => {
  assert.equal(decidir({ ...base, caixa_banco: 1.3 }).sobra, 0.3);
  const r = decidir({ ...base, caixa_banco: 9.3, sobra_anterior: 0.3, proventos_possiveis: [fii('AAAA11', 8)] });
  assert.deepEqual(tipos(r), [['provento', 'AAAA11', 8]]);
  assert.equal(r.sobra, 0.3);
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

test('desfazer um aporte bloqueia aquele valor, não os próximos aportes', () => {
  const de = (caixa: number) => assinaturaLote(decidir({ ...base, caixa_banco: caixa }).lotes[0]);
  assert.equal(de(9), de(9));
  assert.notEqual(de(9), de(501));
});
