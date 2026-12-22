import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replay, buildState, zona, bolaDeNeve, planoAporte, LedgerError, type Movement } from '../src/engine.ts';
import { matrizDe } from '../src/matriz.ts';
import { seedMovements } from '../src/seed.ts';

test('preço médio: custos entram, venda não altera o PM e realiza resultado', () => {
  const r = replay([
    { data: '2026-01-02', tipo: 'aporte', valor: 1000 },
    { data: '2026-01-03', tipo: 'compra', ticker: 'ITUB4', qtd: 10, preco: 30, custos: 1 },
    { data: '2026-02-03', tipo: 'compra', ticker: 'ITUB4', qtd: 10, preco: 40 },
    { data: '2026-03-03', tipo: 'venda', ticker: 'ITUB4', qtd: 5, preco: 50 },
  ]);
  const l = r.lots.get('ITUB4')!;
  assert.equal(l.qtd, 15);
  assert.equal(Math.round(l.pm * 100) / 100, 35.05);
  assert.equal(Math.round(l.realizado * 100) / 100, 74.75);
  assert.equal(r.caixa, 1000 - 301 - 400 + 250);
});

test('desdobramento e grupamento preservam o custo total', () => {
  const r = replay([
    { data: '2026-01-01', tipo: 'saldo_inicial', ticker: 'WEGE3', qtd: 10, preco: 40 },
    { data: '2026-02-01', tipo: 'desdobramento', ticker: 'WEGE3', qtd: 2 },
  ]);
  const l = r.lots.get('WEGE3')!;
  assert.equal(l.qtd, 20); assert.equal(l.pm, 20);
  const g = replay([
    { data: '2026-01-01', tipo: 'saldo_inicial', ticker: 'X', qtd: 100, preco: 1 },
    { data: '2026-02-01', tipo: 'grupamento', ticker: 'X', qtd: 10 },
  ]).lots.get('X')!;
  assert.equal(g.qtd, 10); assert.equal(g.pm, 10);
});

test('venda acima da posição é rejeitada', () => {
  assert.throws(() => replay([
    { data: '2026-01-01', tipo: 'saldo_inicial', ticker: 'X', qtd: 1, preco: 1 },
    { data: '2026-01-02', tipo: 'venda', ticker: 'X', qtd: 2, preco: 1 },
  ]), LedgerError);
});

test('movimentos anulados são ignorados', () => {
  const r = replay([
    { data: '2026-01-01', tipo: 'aporte', valor: 100 },
    { data: '2026-01-02', tipo: 'aporte', valor: 999, anulado: 1 },
  ]);
  assert.equal(r.caixa, 100);
});

test('importação: saldo inicial + caixa geram estado e plano coerentes (carteira fictícia)', () => {
  const ficticia = {
    data_base: '2026-01-10', caixa: 300, posicoes: [
      { ticker: 'AAAA11', qtd: 10, preco_medio: 100, div_mes_cota: 0.8 },
      { ticker: 'BBBB3', qtd: 50, preco_medio: 20, div_mes_cota: 0.1 },
    ],
  };
  const st = buildState({
    movements: seedMovements(ficticia) as Movement[], quotes: [],
    assets: [{ ticker: 'AAAA11', div_mes_cota: 0.8 }, { ticker: 'BBBB3', div_mes_cota: 0.1 }],
    fases: [{ id: 'f1', nome: 'Fase 1', ate: null, dy: 7, pesos: { AAAA11: 60, BBBB3: 40 } }],
    missao: { meta_mensal: 1000, dy_missao: 7, marcos: [25, 100], teto_concentracao: 60 }, aporte_mensal: 500,
    agora: new Date('2026-02-01T12:00:00Z'),
  });
  assert.equal(st.totais.investido, 2000);
  assert.equal(st.totais.caixa, 300);
  assert.equal(st.totais.renda_mes_estimada, 13);
  const o = st.plano;   // sem aporte: a ordem usa só o caixa, nunca passa dele
  assert.ok((o.compra?.valor ?? 0) <= 300 && o.destinos <= 2 && st.matriz.blocos.length === 5);
});

test('zona de ataque', () => {
  const a = { ticker: 'T', teto_bazin: 50, hi52: 60, lo52: 40 };
  assert.equal(zona(45, 46, a), 'ataque');
  assert.equal(zona(55, 46, a), 'espera');
  assert.equal(zona(49, 40, { ...a, lo52: 30, hi52: 50 }), 'neutra');
});


import { pregao, emPregao } from '../src/market.ts';
test('relógio do pregão (horário de Brasília)', () => {
  // segunda 02/11/2026 21:00 UTC = 18:00 BRT → fechado, abre terça 10:00 BRT (13:00 UTC)
  const p = pregao(new Date('2026-11-02T21:00:00Z'));
  assert.equal(p.aberto, false); assert.equal(p.evento, 'abertura');
  assert.equal(new Date(p.em).toISOString(), '2026-11-03T13:00:00.000Z');
  // terça 14:00 UTC = 11:00 BRT → aberto, fecha 17:00 BRT (20:00 UTC)
  const q = pregao(new Date('2026-11-03T14:00:00Z'));
  assert.equal(q.aberto, true); assert.equal(new Date(q.em).toISOString(), '2026-11-03T20:00:00.000Z');
  // sexta 21:00 UTC → abre segunda
  assert.equal(new Date(pregao(new Date('2026-11-06T21:00:00Z')).em).toISOString(), '2026-11-09T13:00:00.000Z');
  assert.equal(emPregao(new Date('2026-11-07T15:00:00Z')), false);
});

import { magicNumber } from '../src/engine.ts';
test('Magic Number: cotas para o provento de um mês comprar uma cota', () => {
  // TAEE11 a R$ 45,87 pagando R$ 0,2505/mês por cota → 184 cotas (igual ao INSA Wallet)
  const t = magicNumber(45.87, 0.2505, 11)!;
  assert.equal(t.magic, 184); assert.equal(t.faltam, 173); assert.equal(t.ativo, false);
  assert.equal(t.custo_faltante, 7935.51);
  // BTLG11 a 104,80 com 0,8024 → 131 (igual ao INSA Wallet)
  assert.equal(magicNumber(104.8, 0.8024, 2)!.magic, 131);
  // atingido
  const m = magicNumber(10, 0.1, 100)!;
  assert.equal(m.magic, 100); assert.equal(m.ativo, true); assert.equal(m.faltam, 0); assert.equal(m.progresso, 100); assert.equal(m.cotas_por_mes, 1);
  // não pagador
  assert.equal(magicNumber(66.9, 0, 2), null);
});

test('bitcoin em reais: BTC-USD × dólar no Yahoo, CoinGecko de reserva', async () => {
  const { fetchQuote } = await import('../src/market.ts');
  const orig = globalThis.fetch;
  const chart = (preco: number, ant: number, serie: number[]) => new Response(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: preco, chartPreviousClose: ant, regularMarketTime: 1794884000 }, indicators: { quote: [{ close: serie }] } }] } }));
  try {
    globalThis.fetch = (async (u: string) => u.includes('BTC-USD') ? chart(64000, 65000, [64500, 64000]) : u.includes('BRL%3DX') ? chart(5.8, 5.75, [5.8]) : new Response('', { status: 404 })) as any;
    const q = await fetchQuote('BTCBRL');
    assert.equal(q!.preco, 371200);
    assert.equal(q!.fechamento_ant, 373750);
    assert.deepEqual(q!.serie, [374100, 371200]);
    globalThis.fetch = (async (u: string) => u.includes('coingecko') ? new Response(JSON.stringify({ bitcoin: { brl: 373036, brl_24h_change: 1.32, last_updated_at: 1794884071 } })) : new Response('', { status: 404 })) as any;
    const c = await fetchQuote('BTCBRL');
    assert.equal(c!.preco, 373036);
    assert.match(c!.fonte, /CoinGecko/);
  } finally { globalThis.fetch = orig; }
});

// ───── Matriz 5x20 e as 6 regras ─────
import { ordemAporte, retratoMatriz, radarEscala, MATRIZ_PADRAO as MZ } from '../src/matriz.ts';
const P = (ticker: string, qtd: number, preco: number, pm: number, var_dia: number | null = 0) => ({ ticker, qtd, preco, preco_medio: pm, valor: qtd * preco, var_dia });
// carteira real de 19/11 (aprox.): energia e FIIs acima do teto, caixa quase zero
const REAL = [P('CMIG4', 79, 10.86, 11.08, -0.64), P('BTLG11', 8, 95.39, 98.41, -1.07), P('MXRF11', 88, 8.54, 8.75), P('ITUB4', 15, 39.95, 39.06, -0.6),
  P('TAEE11', 11, 40.31, 39.2), P('NDIV11', 3, 112.45, 115.64, -0.93), P('WEGE3', 5, 51.1, 50.26), P('BITC11', 2, 59.81, 66.91),
  P('EQTL3', 3, 33.31, 37.03), P('BBAS3', 7, 14.11, 20.95), P('RADL3', 7, 13.67, 20.31, -2.57)];

// matriz de referência com todos os blocos em 20/25, para testar o mecanismo independente da alocação vigente
const MZ20 = { ...MZ, blocos: MZ.blocos.map(b => b.id === 'caixa' ? b : { ...b, alvo: 20, teto: 25 }) };
test('matriz: blocos, caixa vermelho e blocos acima do teto congelados', () => {
  const r = retratoMatriz(REAL, 10.1, 0, MZ20);
  const b = Object.fromEntries(r.blocos.map(x => [x.id, x]));
  assert.equal(r.caixa_ok, false);
  assert.equal(b.energia.status, 'congelado'); assert.equal(b.fiis.status, 'congelado');
  assert.equal(b.bancos.status, 'abaixo'); assert.ok(Math.abs(r.blocos.reduce((s, x) => s + x.peso, 0) - 100) < 0.05);
});

test('trava de caixa: 50% do aporte em RF, o caixa existente não compra RV, só 1 ativo', () => {
  const o = ordemAporte(REAL, 10.1, 0, 500, MZ);
  assert.equal(o.trava_caixa, true);
  assert.ok(o.renda_fixa >= 250);
  assert.ok(o.compra && o.compra.valor <= 250 + 1e-9);   // RV só com a outra metade
  assert.ok(o.destinos <= 2);
  assert.ok(!['energia', 'fiis'].includes(o.compra!.bloco));   // blocos congelados fora
  assert.equal(Math.round((o.renda_fixa + o.compra!.valor + (o.capital_risco?.valor ?? 0)) * 100), 50000);   // troco vai para RF: nada se perde
});

test('anti-FOMO: alta >2% no dia sai da frente; abaixo do PM vai antes', () => {
  const pos = [P('ITUB4', 10, 40, 38, 2.5), P('BBAS3', 1, 14, 20), P('WEGE3', 1, 50, 50), P('CMIG4', 1, 10, 10), P('BTLG11', 1, 95, 95)];
  const m = { ...MZ, congelados: [] };
  const o = ordemAporte(pos, 2000, 0, 300, m);
  const bancos = o.fila.find(f => f.bloco === 'bancos')!;
  assert.deepEqual(bancos.candidatos.map(c => c.ticker), ['BBAS3', 'ITUB4']);
});

test('anti-pulverização: abaixo de R$ 25 mil, nenhum ticker novo entra na fila', () => {
  const o = ordemAporte([P('ITUB4', 1, 40, 40)], 0, 1000, 500, MZ);
  const todos = o.fila.flatMap(f => f.candidatos.map(c => c.ticker));
  assert.deepEqual(todos, ['ITUB4']);
});

test('radar: marcos 100 → 500 → 1.000 → 5.000 → 20.000', () => {
  const r = radarEscala(150, MZ, 500, 9);
  assert.deepEqual(r.map(x => x.marco), [100, 500, 1000, 5000, 20000]);
  assert.equal(r[0].atingido, true); assert.equal(r[1].falta, 350);
});

test('razão: aplicação e resgate de renda fixa movem o caixa', () => {
  const { caixa, rf } = replay([
    { data: '2026-01-01', tipo: 'aporte', valor: 1000 },
    { data: '2026-01-02', tipo: 'aplicacao_rf', valor: 600 },
    { data: '2026-01-03', tipo: 'resgate_rf', valor: 100 },
    { data: '2026-01-04', tipo: 'rendimento_rf', valor: 5 },
  ] as any);
  assert.equal(caixa, 500); assert.equal(rf, 505);
});

test('fila completa: próxima compra primeiro, congelados por último, todos os ativos presentes', async () => {
  const { filaCompleta } = await import('../src/matriz.ts');
  const m = { ...MZ20, congelados: [] };
  const o = ordemAporte(REAL, 10.1, 387.91, 500, m);
  const f = filaCompleta(REAL, 10.1, 387.91, m, o);
  assert.equal(f.length, REAL.length);
  assert.equal(f[0].ticker, o.compra!.ticker); assert.equal(f[0].grupo, 'proxima');
  const ult = f.findIndex(x => x.grupo === 'bloco_congelado');
  assert.ok(ult > 0 && f.slice(ult).every(x => x.grupo.endsWith('congelado')));
  assert.deepEqual(f.map(x => x.posicao), REAL.map((_, i) => i + 1));
});

test('renda fixa rende líquido de IR; caixa parado rende zero; total entra no marco', async () => {
  const { rendaMensalRF } = await import('../src/matriz.ts');
  const r = rendaMensalRF(1000, MZ);   // 13,75% × 0,85 = 11,6875% a.a. → 0,9254% a.m.
  assert.ok(Math.abs(r - 9.25) < 0.01, String(r));
  assert.equal(rendaMensalRF(0, MZ), 0);
  const st = buildState({ movements: [
      { data: '2026-01-01', tipo: 'aporte', valor: 2000 },
      { data: '2026-01-02', tipo: 'aplicacao_rf', valor: 1000 },
    ] as any, assets: [], quotes: [], fases: [], aporte_mensal: 0,
    missao: { meta_mensal: 20000, dy_missao: 10, marcos: [100], teto_concentracao: 25 } });
  assert.equal(st.totais.renda_mes_rf, 9.25);
  assert.equal(st.totais.renda_passiva_total, 9.25);   // os 1.000 no caixa não rendem
  assert.equal(st.missao.falta_marco, 90.75);
});

test('alvos individuais (matriz de 21/12): MXRF11 e BTLG11 com 15% cada; demais blocos divididos entre os ativos', async () => {
  const { alvosIndividuais } = await import('../src/matriz.ts');
  const a = alvosIndividuais(REAL, MZ);
  assert.equal(a.MXRF11.alvo, 15); assert.equal(a.BTLG11.alvo, 15);     // FIIs 30% = 15% tijolo + 15% papel
  assert.equal(a.ITUB4.alvo, 10); assert.equal(a.BBAS3.alvo, 10);       // bancos: 20% ÷ 2
  assert.equal(a.CMIG4.alvo, 6.67);                                     // energia: 20% ÷ 3
  assert.equal(a.WEGE3.alvo, 3.33);                                     // crescimento: 10% ÷ 3 (BITC11 é capital de risco, fora do alvo da Base)
  assert.equal(a.BITC11, undefined);
  assert.equal(a.GGRC11, undefined);                                    // lista de espera não tem alvo enquanto não está na carteira
});

test('lista de espera de FIIs só entra acima de R$ 25 mil (regra de não pulverizar)', () => {
  const peq = [P('MXRF11', 50, 9, 9), P('BTLG11', 3, 95, 95), P('ITUB4', 30, 40, 40), P('CMIG4', 60, 11, 11), P('WEGE3', 2, 50, 50)];
  const o = ordemAporte(peq, 0, 1200, 500, MZ, { GGRC11: 8.5 });
  assert.ok(!o.fila.flatMap(f => f.candidatos.map(c => c.ticker)).includes('GGRC11'));
  assert.equal(o.compra?.bloco, 'fiis');                                 // FIIs abaixo de 30%: são os primeiros da fila
  const grande = peq.map(p => ({ ...p, qtd: p.qtd * 20, valor: p.valor * 20 }));
  const o2 = ordemAporte(grande, 0, 24000, 500, MZ, { GGRC11: 8.5 });
  assert.ok(o2.fila.flatMap(f => f.candidatos.map(c => c.ticker)).includes('GGRC11'));
});

test('Zurique: BITC11 é Capital de Risco, fica fora da fila da Base e tem gatilho de corte', async () => {
  const { baldes, filaCompleta } = await import('../src/matriz.ts');
  const b = baldes(REAL, 10.1, 387.91, MZ);
  assert.deepEqual(b.risco.tickers, ['BITC11']);
  assert.equal(b.gatilhos[0].gatilho, null);                  // 59,81 vs 66,91 = −10,6%: ainda acima do corte de −20%
  const caiu = REAL.map(p => p.ticker === 'BITC11' ? { ...p, preco: 30, valor: 60 } : p);   // −55%: corte obrigatório
  const MZR = { ...MZ, risco_aporte_pct: 5, risco_stop_duro: -50, risco_revisado_em: '2026-12-03' };   // regra original do balde
  assert.equal(baldes(caiu, 10.1, 387.91, MZR).gatilhos[0].gatilho, 'corte');
  assert.equal(baldes(caiu, 10.1, 387.91, MZ).gatilhos[0].gatilho, null);     // decisão de 21/12: corte só em −80%
  const o = ordemAporte(REAL, 10.1, 387.91, 5000, { ...MZ, congelados: [] });
  assert.ok(!o.fila.flatMap(f => f.candidatos.map(c => c.ticker)).includes('BITC11'));
  assert.equal(filaCompleta(REAL, 10.1, 387.91, MZ, o).find(x => x.ticker === 'BITC11')?.grupo, 'capital_risco');
});

test('Capital de Risco: orçamento fixo do aporte, fora da trava e limitado ao teto; tese revista suspende o gatilho', async () => {
  const { avaliarRisco } = await import('../src/matriz.ts');
  assert.equal(ordemAporte(REAL, 10.1, 387.91, 500, MZ).capital_risco, null);   // decisão de 21/12: sem aporte novo no BITC11
  const MZR = { ...MZ, risco_aporte_pct: 5, risco_stop_duro: -50, risco_revisado_em: '2026-12-03' };   // mecanismo com a regra original
  const o = ordemAporte(REAL, 10.1, 387.91, 500, MZR);
  assert.equal(o.capital_risco?.valor, 25);              // 5% de 500
  assert.ok(o.renda_fixa >= 250);                         // a trava de caixa continua inteira
  const p = { ticker: 'BITC11', qtd: 2, preco: 52.8, preco_medio: 66.91, valor: 105.6, var_dia: 0 };
  assert.equal(avaliarRisco(p, MZR, {}, '2026-12-10').gatilho, null);          // −21%, tese revista há 7 dias
  assert.equal(avaliarRisco(p, MZR, {}, '2027-04-01').gatilho, 'corte');       // revisão vencida
  assert.equal(avaliarRisco({ ...p, preco: 30 }, MZR, {}, '2026-12-10').gatilho, 'corte');   // −55%: corte obrigatório
  const cheio = REAL.map(x => x.ticker === 'BITC11' ? { ...x, qtd: 10, valor: 600 } : x);
  assert.equal(ordemAporte(cheio, 10.1, 387.91, 500, MZR).capital_risco, null);  // acima do teto de 5%: nada
});

test('precisão dos totais: patrimônio, custo × mercado, resultado do dia e pesos fecham', () => {
  const agora = Date.now();
  const q = (ticker: string, preco: number, fechamento_ant: number) => ({ ticker, preco, fechamento_ant, fonte: 't', cotado_em: agora, buscado_em: agora });
  const st = buildState({ movements: [
      { data: '2026-01-01', tipo: 'aporte', valor: 3000 },
      { data: '2026-01-02', tipo: 'compra', ticker: 'ITUB4', qtd: 10, preco: 40 },
      { data: '2026-01-02', tipo: 'compra', ticker: 'CMIG4', qtd: 50, preco: 10 },
      { data: '2026-01-03', tipo: 'aplicacao_rf', valor: 1000 },
    ] as any, assets: [], fases: [], aporte_mensal: 0,
    quotes: [q('ITUB4', 44, 40), q('CMIG4', 9.3, 10)] as any,
    missao: { meta_mensal: 20000, dy_missao: 10, marcos: [100], teto_concentracao: 25 } });
  const t = st.totais;
  assert.equal(t.investido, 10 * 44 + 50 * 9.3);                      // 905 a mercado
  assert.equal(t.resultado, Math.round((905 - 900) * 100) / 100);      // custo 900 → mercado 905
  assert.equal(t.caixa, 3000 - 900 - 1000);
  assert.equal(t.patrimonio, t.investido + t.caixa + t.renda_fixa);
  assert.equal(t.resultado_dia, Math.round((10 * 4 + 50 * -0.7) * 100) / 100);
  const pesoRV = st.posicoes.reduce((s: number, p: any) => s + p.peso, 0);
  assert.ok(Math.abs(pesoRV - 100) < 0.05, String(pesoRV));
  const itub = st.posicoes.find((p: any) => p.ticker === 'ITUB4');
  assert.equal(itub.resultado_pct, 10);
  assert.equal(itub.peso_patrimonio, Math.round(440 / t.patrimonio * 10000) / 100);
  // alerta de variação: 10% no dia é crítico; −7% também; abaixo de 3% não alerta
  const alerta = (tk: string) => st.alertas.find((a: any) => a.texto.startsWith(tk));
  assert.equal(alerta('ITUB4')?.nivel, 'critico');
  assert.equal(alerta('CMIG4')?.nivel, 'critico');
});

test('alerta de variação do dia: 3% a 6% é atenção, não crítico', () => {
  const agora = Date.now();
  const st = buildState({ movements: [
      { data: '2026-01-01', tipo: 'aporte', valor: 1000 },
      { data: '2026-01-02', tipo: 'compra', ticker: 'RADL3', qtd: 10, preco: 20 },
    ] as any, assets: [], fases: [], aporte_mensal: 0,
    quotes: [{ ticker: 'RADL3', preco: 19.3, fechamento_ant: 20, fonte: 't', cotado_em: agora, buscado_em: agora }] as any,
    missao: { meta_mensal: 20000, dy_missao: 10, marcos: [100], teto_concentracao: 25 } });
  assert.equal(st.alertas.find((a: any) => a.texto.startsWith('RADL3'))?.nivel, 'atencao');
});

test('núcleo por bloco: até R$ 25 mil só os 2 de maior renda do bloco recebem aporte; os outros ficam sem venda', async () => {
  const { foraDoNucleo, filaCompleta, alvosIndividuais } = await import('../src/matriz.ts');
  const R = (t: string, qtd: number, preco: number, renda: number) => ({ ...P(t, qtd, preco, preco), renda_mes: renda });
  const pos = [R('CMIG4', 80, 11, 7.5), R('TAEE11', 11, 39, 2.76), R('EQTL3', 3, 35, 0.4), R('ITUB4', 25, 41, 7), R('MXRF11', 90, 8.6, 9), R('BTLG11', 8, 96, 6.4)];
  const fora = foraDoNucleo(pos, MZ, 6600);
  assert.deepEqual([...fora], ['EQTL3']);                       // energia: CMIG4 (10,2%) e TAEE11 (7,7%) ficam; EQTL3 (4,6%) sai
  assert.equal(foraDoNucleo(pos, MZ, 30000).size, 0);           // acima de R$ 25 mil a regra desliga
  const o = ordemAporte(pos, 0, 1500, 500, MZ);
  assert.ok(!o.fila.flatMap(f => f.candidatos.map(c => c.ticker)).includes('EQTL3'));
  const f = filaCompleta(pos, 0, 1500, MZ, o);
  assert.ok(f.find(x => x.ticker === 'EQTL3')?.grupo.endsWith('congelado'));   // nunca na fila de compra
  assert.equal(alvosIndividuais(pos, MZ, 6600).EQTL3, undefined);
  assert.equal(alvosIndividuais(pos, MZ, 6600).CMIG4.alvo, 10);   // energia 20% ÷ 2 do núcleo
});

test('roteiro dinâmico: cada mês soma aporte + proventos ao patrimônio, sem dinheiro do nada', async () => {
  const { roteiroDinamico } = await import('../src/engine.ts');
  const { MATRIZ_PADRAO } = await import('../src/matriz.ts');
  const pos = [
    { ticker: 'BTLG11', qtd: 20, preco: 96.6, preco_medio: 98, valor: 1932, var_dia: 0, renda_mes: 15.8 },
    { ticker: 'MXRF11', qtd: 60, preco: 8.59, preco_medio: 9.4, valor: 515.4, var_dia: 0, renda_mes: 6 },
    { ticker: 'ITUB4', qtd: 10, preco: 40, preco_medio: 35, valor: 400, var_dia: 0, renda_mes: 3 },
  ];
  const r = roteiroDinamico(pos as any, 30, 200, 1500, MATRIZ_PADRAO, { BTLG11: 96.6, MXRF11: 8.59, ITUB4: 40 }, new Date(2026, 11, 22));
  assert.equal(r.meses.length, 12);
  assert.equal(r.meses[0].rotulo, 'dez/26');
  let antes = 1932 + 515.4 + 400 + 30 + 200, rendaAntes = 24.8;
  for (const m of r.meses) {
    assert.ok(Math.abs(m.meta_patrimonio - (antes + 1500 + rendaAntes)) < 0.05, `${m.rotulo}: ${m.meta_patrimonio} vs ${antes + 1500 + rendaAntes}`);
    assert.ok(m.meta_renda >= rendaAntes - 1e-9);
    antes = m.meta_patrimonio; rendaAntes = m.meta_renda;
  }
  assert.ok(!r.meses.some(m => /WEGE3|NDIV11|RADL3|BITC11/.test(m.compras)));
});

test('bola de neve: virada, gerado passa o aportado e aceleração até a meta', () => {
  const B = bolaDeNeve(10000, 2000, 9, 20000, [100, 500, 1000, 5000, 20000]);
  assert.ok(B.virada_meses! > 6 * 12 && B.virada_meses! < 9 * 12, `virada ${B.virada_meses}`);
  assert.ok(B.gerado_supera_aportado_ano! >= 10 && B.gerado_supera_aportado_ano! <= 13);
  assert.ok(B.meses_meta! > 22 * 12 && B.meses_meta! < 25 * 12);
  const fim = B.anos[B.anos.length - 1];
  assert.equal(fim.ano, Math.ceil(B.meses_meta! / 12));
  assert.ok(B.ultimos5!.cresce > B.ultimos5!.aportado_total, 'os 5 anos finais crescem mais que tudo o que foi aportado');
  // aporte fixo, gerado crescente ano a ano
  for (let i = 1; i < B.anos.length; i++) assert.ok(B.anos[i].gerado_ano > B.anos[i - 1].gerado_ano);
  // aporte em dobro adianta a meta, mas não pela metade do tempo
  const D = bolaDeNeve(10000, 4000, 9, 20000, [20000]);
  assert.ok(D.meses_meta! < B.meses_meta! && D.meses_meta! > B.meses_meta! / 2);
});

test('aporte crescente: alvo sobe por (1 + real) × (1 + IPCA) e adianta a meta', () => {
  const m = matrizDe({ crescimento_aporte_real: 10, ipca_12m: 4 });
  const p = planoAporte({ ano_base: 2026, base: 1000 }, 900, m, new Date(Date.UTC(2026, 11, 22)));
  assert.equal(p.crescimento_nominal, 14.4);
  assert.equal(p.alvo_ano.valor, 1000); assert.equal(p.alvo_proximo.valor, 1144);
  const sem = planoAporte(null, 900, matrizDe({ crescimento_aporte_real: 10 }), new Date(Date.UTC(2026, 5, 1)));
  assert.equal(sem.ipca_estimado, true); assert.equal(sem.base, 900); assert.equal(sem.alvo_ano.valor, 900);
  const fixo = bolaDeNeve(10000, 1000, 9, 20000, [20000]);
  const cresce = bolaDeNeve(10000, 1000, 9, 20000, [20000], 2, 0.144);
  assert.ok(cresce.meses_meta! < fixo.meses_meta! - 5 * 12, `${cresce.meses_meta} vs ${fixo.meses_meta}`);
});
