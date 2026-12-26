import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classificar, lerMovimentos, memoriaInicial, novos, registrar, type Entrada, type Mov } from '../src/extrato.ts';

let n = 0;
const mov = (data: string, valor: number, descricao: string, operacao = 'OUTROS'): Mov => ({ id: `t${++n}`, data, valor, descricao, operacao, status: 'POSTED' });
const PIX = 'Transferência Recebida|Fulano', INV = 'Dinheiro resgatado de Saldo de Investimentos', TROCO = 'Valor recebido de Investimentos', ORDEM = 'Compra de Renda Variável';
const renda = (ticker: string, data: string, valor: number) => ({ id: `r${ticker}${data}`, ticker, tipo: 'INTEREST', data, quantidade: null, preco: null, valor });
const negocio = (ticker: string, tipo: string, data: string, quantidade: number, preco: number) => ({ id: `n${ticker}${data}${quantidade}`, ticker, tipo, data, quantidade, preco, valor: quantidade * preco });
const linha = (ticker: string, a: number, b: number) => ({ ticker, status: a === b ? 'ok' : 'quantidade', app: { qtd: a }, banco: { qtd: b, cotacao: null } });
const vazia = { vistos: [], inv: [], ligados: [], espera: {} };
/** O saldo do banco acompanha os movimentos, salvo quando o teste diz outra coisa. */
const ler = (x: Partial<Entrada>) => {
  const movs = x.movs ?? [], caixa_app = x.caixa_app ?? 100;
  return lerMovimentos({ hoje: '2027-01-10', movs, ativos: [], razao: [], memoria: vazia, linhas: [linha('AAAA11', 10, 10), linha('BBBB3', 20, 20)], precos: { AAAA11: 10, BBBB3: 20 },
    conhecidos: ['AAAA11', 'BBBB3'], fiis: ['AAAA11'], eventos: {}, caixa_app, caixa_banco: Math.round((caixa_app + movs.reduce((s, m) => s + m.valor, 0)) * 100) / 100, rf: null, possiveis: [], ...x });
};
const lancs = (r: ReturnType<typeof ler>) => r.lotes.flatMap(l => l.lancamentos.map(y => [y.tipo, y.ticker ?? null, y.qtd ?? y.valor]));

test('descrições do banco: cada uma é uma coisa', () => {
  const c = (v: number, d: string, o = 'OUTROS') => classificar({ valor: v, descricao: d, operacao: o });
  assert.deepEqual([c(100, PIX), c(5, INV), c(1, TROCO), c(1, TROCO, 'RESGATE_APLIC_FINANCEIRA'), c(50, 'Resgate RDB'), c(9, 'Crédito em conta')], ['deposito', 'credito_inv', 'troco', 'credito_inv', 'resgate', 'desconhecido']);
  assert.deepEqual([c(-50, ORDEM), c(-50, 'Aplicação em CDB'), c(-50, 'Transferência enviada pelo Pix'), c(-50, 'Pagamento de fatura'), c(-1, 'Tarifa'), c(-1, 'Algo novo')], ['ordem', 'aplicacao', 'saida', 'saida', 'taxa', 'desconhecido']);
});

test('nada novo: nada a fazer', () => {
  const r = ler({});
  assert.deepEqual([r.lotes, r.aguardando, r.sobra], [[], [], 0]);
});

test('rendimento: o banco diz o ativo; nunca vira aporte, mesmo com depósito no mesmo dia', () => {
  const r = ler({ movs: [mov('2027-01-10', 500, PIX), mov('2027-01-10', 8, INV)], ativos: [renda('AAAA11', '2027-01-09', 8)] });
  assert.ok(r.lotes.every(l => l.auto));
  assert.deepEqual(lancs(r), [['provento', 'AAAA11', 8], ['aporte', null, 500]]);
});

test('um crédito com dois rendimentos e centavos de troco; crédito de centavos também entra', () => {
  const r = ler({ movs: [mov('2027-01-10', 10.03, INV), mov('2027-01-10', 0.15, INV)], ativos: [renda('AAAA11', '2027-01-08', 8), renda('BBBB3', '2027-01-08', 2), renda('BBBB3', '2027-01-10', 0.15)] });
  assert.deepEqual(lancs(r).sort(), [['ajuste_caixa', null, 0.03], ['provento', 'AAAA11', 8], ['provento', 'BBBB3', 0.15], ['provento', 'BBBB3', 2]].sort());
  assert.equal(r.sobra, 0);
});

test('crédito dos investimentos sem ativo: espera o banco, depois pergunta', () => {
  const m = mov('2027-01-10', 7, INV);
  const r = ler({ movs: [m] });
  assert.deepEqual([r.lotes.length, r.aguardando.length], [0, 1]);
  const d = ler({ movs: [m], hoje: '2027-01-15' });
  assert.equal(d.lotes[0].auto, false);
  assert.deepEqual(d.lotes[0].lancamentos, []);
  assert.ok(d.lotes[0].opcoes!.some(o => o.rotulo === 'Rendimento de AAAA11'));
  const p = ler({ movs: [m], hoje: '2027-01-15', possiveis: [{ ticker: 'BBBB3', data_com: '2027-01-02', valor: 7, fii: false }] });
  assert.deepEqual([p.lotes[0].auto, ...lancs(p)], [true, ['provento', 'BBBB3', 7]]);
});

test('entrada não identificada espera o Comandante e não vira aporte', () => {
  const r = ler({ movs: [mov('2027-01-10', 300, 'Crédito em conta')] });
  assert.equal(r.lotes[0].auto, false);
  assert.deepEqual(r.lotes[0].lancamentos, []);
  assert.equal(r.lotes.length, 1);
});

test('compra: preço do banco e taxas pelo dinheiro que saiu (ordem menos troco)', () => {
  const r = ler({ movs: [mov('2027-01-10', -51, ORDEM), mov('2027-01-10', 0.9, TROCO)], ativos: [negocio('AAAA11', 'BUY', '2027-01-10', 5, 10)], linhas: [linha('AAAA11', 10, 15)] });
  assert.equal(r.lotes[0].auto, true);
  const c = r.lotes[0].lancamentos[0];
  assert.deepEqual([c.tipo, c.qtd, c.preco, c.custos, r.sobra], ['compra', 5, 10, 0.1, 0]);
});

test('compra sem a negociação informada: preço pelo valor da conta; outra ordem em aberto espera com o seu troco', () => {
  const r = ler({ movs: [mov('2027-01-09', -106, ORDEM), mov('2027-01-10', 5, TROCO), mov('2027-01-10', 0.06, TROCO), mov('2027-01-10', -21, ORDEM)], linhas: [linha('AAAA11', 10, 20), linha('BBBB3', 20, 20)] });
  assert.deepEqual([r.lotes.length, r.lotes[0].lancamentos[0].preco], [1, 10.1]);
  assert.equal(r.aguardando.length, 2);
  assert.equal(r.sobra, 0);
});

test('ordem cancelada e dinheiro que só passou pela conta não mexem na carteira', () => {
  const r = ler({ movs: [mov('2027-01-10', -90, ORDEM), mov('2027-01-10', 90, TROCO), mov('2027-01-10', 200, 'Valor adicionado na conta por cartão de crédito'), mov('2027-01-10', -200, 'Transferência enviada')] });
  assert.deepEqual([r.lotes, r.aguardando, r.memoria.vistos.length], [[], [], 4]);
});

test('bonificação não vira compra; venda sem negociação e ativo desconhecido esperam', () => {
  assert.match(ler({ linhas: [linha('BBBB3', 100, 110)], eventos: { BBBB3: ['2027-01-05'] } }).lotes[0].motivo!, /bonificação/);
  const v = ler({ movs: [mov('2027-01-10', 199, TROCO)], linhas: [linha('BBBB3', 20, 10)] });
  assert.deepEqual([v.lotes[0].auto, v.lotes[0].lancamentos[0].tipo], [false, 'venda']);
  const s = ler({ movs: [mov('2027-01-10', 199.9, TROCO)], linhas: [linha('BBBB3', 20, 10)], ativos: [negocio('BBBB3', 'SELL', '2027-01-08', 10, 20)] });
  assert.deepEqual([s.lotes[0].auto, s.lotes[0].lancamentos[0].custos], [true, 0.1]);
  assert.match(ler({ movs: [mov('2027-01-10', -50, ORDEM)], linhas: [{ ...linha('ZZZZ3', 0, 5), status: 'so_no_banco' }], precos: { ZZZZ3: 10 } }).lotes[0].motivo!, /não está na carteira/);
});

test('renda fixa: aplicação, resgate total com rendimento e rendimento do dia', () => {
  const r = ler({ movs: [mov('2027-01-10', -200, 'Aplicação em CDB')], rf: { app: 1000, banco: 1203 } });
  assert.deepEqual(lancs(r), [['aplicacao_rf', null, 200], ['rendimento_rf', null, 3]]);
  assert.deepEqual(lancs(ler({ movs: [mov('2027-01-10', 101, 'Resgate RDB')], rf: { app: 100, banco: 0 } })), [['rendimento_rf', null, 1], ['resgate_rf', null, 101]]);
});

test('Pix enviado é retirada pronta, nunca sozinha', () => {
  const r = ler({ movs: [mov('2027-01-10', -50, 'Transferência enviada pelo Pix|Fulano')] });
  assert.deepEqual([r.lotes[0].auto, ...lancs(r)], [false, ['retirada', null, 50]]);
  assert.doesNotMatch(r.lotes[0].texto, /Fulano/);
});

test('saldo que muda sem movimento no extrato: avisa, espera e pergunta; nunca deduz', () => {
  const r = ler({ caixa_banco: 160 });
  assert.deepEqual([r.lotes.length, r.aguardando.length], [0, 1]);
  const d = ler({ caixa_banco: 160, hoje: '2027-01-14', memoria: r.memoria });
  assert.deepEqual([d.lotes[0].auto, d.lotes[0].lancamentos], [false, []]);
  const f = ler({ rf: { app: 1000, banco: 700 } });
  const g = ler({ rf: { app: 1000, banco: 700 }, hoje: '2027-01-14', memoria: f.memoria });
  assert.deepEqual(g.lotes[0].opcoes![0].lancamentos.map(x => [x.tipo, x.valor]), [['resgate_rf', 300], ['retirada', 300]]);
});

test('já lançado à mão: liga o movimento ao lançamento e não repete', () => {
  const razao = [{ id: 1, data: '2027-01-09', tipo: 'resgate_rf', valor: 60 }, { id: 2, data: '2027-01-10', tipo: 'resgate_rf', valor: 40 }, { id: 3, data: '2027-01-10', tipo: 'compra', ticker: 'AAAA11', qtd: 5, preco: 10, custos: 0.1 }, { id: 4, data: '2027-01-10', tipo: 'provento', ticker: 'AAAA11', valor: 8 }];
  const movs = [mov('2027-01-10', 100, 'Resgate RDB'), mov('2027-01-10', -51, ORDEM), mov('2027-01-10', 0.9, TROCO), mov('2027-01-10', 8.02, INV)];
  const r = ler({ movs, razao, ativos: [renda('AAAA11', '2027-01-09', 8)], caixa_banco: 100 });
  assert.deepEqual(lancs(r), [['ajuste_caixa', null, 0.02]]);
  assert.deepEqual([...r.memoria.ligados].sort(), [1, 2, 3, 4]);
});

test('um movimento nunca entra duas vezes, nem com a conexão refeita', () => {
  const movs = [mov('2027-01-10', 100, PIX), mov('2027-01-10', 100, PIX)];
  const r = ler({ movs });
  for (const l of r.lotes) registrar(r.memoria, l, [9], movs);
  assert.deepEqual(ler({ movs, memoria: r.memoria, caixa_banco: 100 }).lotes, []);
  const outros = [...movs.map(m => ({ ...m, id: `x${m.id}` })), mov('2027-01-10', 100, PIX)];
  assert.equal(novos(outros, r.memoria).length, 1);
});

test('primeira leitura: o passado já está no razão; movimento atrasado encontra o seu lançamento', () => {
  const velho = mov('2027-01-02', 100, PIX);
  const razao = [{ id: 1, data: '2027-01-02', tipo: 'aporte', valor: 100 }, { id: 2, data: '2027-01-03', tipo: 'retirada', valor: 70 }];
  const memoria = memoriaInicial([velho], [], razao, '2027-01-08');
  assert.deepEqual(memoria.ligados, [1]);
  const r = ler({ movs: [velho, mov('2027-01-03', -70, 'Pagamento de fatura')], razao, memoria, caixa_banco: 100 });
  assert.deepEqual([r.lotes, r.memoria.ligados], [[], [1, 2]]);
});

test('freio: valor alto pede confirmação', () => {
  assert.match(ler({ movs: [mov('2027-01-10', 6000, PIX)] }).lotes[0].motivo!, /freio/);
});
