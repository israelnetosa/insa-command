import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidir } from '../src/automatico.ts';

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
