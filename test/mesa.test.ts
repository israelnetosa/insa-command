import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumirHistorico } from '../src/market.ts';
import { mesaDeOportunidades, proximaDataCom } from '../src/oportunidades.ts';

const agora = Date.UTC(2026, 11, 22);
const dia = (m: number, d: number, a = 2026) => Date.UTC(a, m - 1, d);

test('histórico: soma 12 meses, regularidade, meses pagos, range de 52 semanas', () => {
  const ev = Array.from({ length: 12 }, (_, i) => ({ t: dia(i + 1, 10), valor: 0.1 })).concat([{ t: dia(11, 10, 2025), valor: 9 }]);   // mensal: só 12 meses
  const r = resumirHistorico('MXRF11', 8.59, [9.5, 8.2, 9.1, null as any], ev, 'teste', agora);
  assert.equal(r.div_12m, 1.2); assert.equal(r.pagamentos_12m, 12); assert.equal(r.mensal, true);
  assert.deepEqual([r.hi52, r.lo52], [9.5, 8.2]);
  assert.equal(r.ultima_data_com, '2026-12-10');
});

test('data-com estimada: mensal repete o dia; trimestral vai ao próximo mês do ano anterior', () => {
  assert.equal(proximaDataCom('2026-12-10', [], true, new Date(agora)), '2027-01-10');
  assert.equal(proximaDataCom('2026-11-28', [3, 6, 9, 12], false, new Date(agora)), '2027-03');
});

test('mesa: elegíveis primeiro; congelado, fora do núcleo e risco ficam de fora com o motivo', () => {
  const base = { preco_medio: 10, teto_bazin: 20, hi52: 12, lo52: 8, dy_ref: 12, meses_pagos: [1,2,3,4,5,6,7,8,9,10,11,12], pagamentos_12m: 12, mensal: true, ultima_data_com: '2026-12-10' };
  const m = mesaDeOportunidades([
    { ...base, ticker: 'BARATO11', preco: 8.5, bloco: 'fiis' },
    { ...base, ticker: 'CARO11', preco: 11.9, bloco: 'fiis', preco_medio: 9 },
    { ...base, ticker: 'WEGE3', preco: 47, bloco: 'crescimento' },
    { ...base, ticker: 'EQTL3', preco: 35, bloco: 'energia' },
    { ...base, ticker: 'BITC11', preco: 40, bloco: 'crescimento', teto_bazin: null },
  ], { distancia_bloco: { fiis: 6.6, energia: -1.6, crescimento: -8.8 }, bloco_congelado: new Set(['crescimento']), fora_nucleo: new Set(['EQTL3']),
    capital_risco: ['BITC11'], anti_fomo_var: 2, ticker_da_ordem: 'BARATO11', hoje: new Date(agora) });
  assert.deepEqual(m.filter(o => o.elegivel).map(o => o.ticker), ['BARATO11', 'CARO11']);
  assert.ok(m[0].nota > m[1].nota);
  assert.ok(m[0].na_ordem);
  assert.match(m.find(o => o.ticker === 'WEGE3')!.fora_motivo!, /congelado/);
  assert.match(m.find(o => o.ticker === 'EQTL3')!.fora_motivo!, /núcleo/);
  assert.match(m.find(o => o.ticker === 'BITC11')!.fora_motivo!, /Risco/);
});

test('guarda: queda brusca vinda do Yahoo não substitui o dado anterior; brapi substitui', async () => {
  const { provavelIncompleto } = await import('../src/market.ts');
  assert.equal(provavelIncompleto(0.93, 0.258, 'Yahoo Finance (12 meses)'), true);     // ITUB4: Yahoo sem JCP
  assert.equal(provavelIncompleto(0.93, 0.258, 'brapi.dev (B3, 12 meses) + Yahoo (52 semanas)'), false);
  assert.equal(provavelIncompleto(1.2, 0.1, 'Yahoo Finance (12 meses)'), false);
});

test('pagador anual: dividendo que caiu fora da janela de 12 meses entra pela média de 24 meses (Bazin)', () => {
  // ITUB4 real: grande dividendo em 09/12/2025, 13 dias antes da janela; JCPs trimestrais no resto
  const ev = [{ t: dia(12, 9, 2025), valor: 1.81 }, { t: dia(12, 9, 2025), valor: 0.36 }, { t: dia(2, 17, 2025), valor: 1.4 }, { t: dia(6, 9, 2025), valor: 0.32 }, { t: dia(8, 18, 2025), valor: 0.35 },
    { t: dia(3, 19), valor: 0.35 }, { t: dia(6, 18), valor: 0.36 }, { t: dia(1, 1, 2025), valor: 0.02 }, { t: dia(3, 1, 2027), valor: 5 }];   // o de 2027 é anúncio futuro: fora
  const r = resumirHistorico('ITUB4', 39.17, [40], ev, 'brapi', agora);
  assert.equal(r.mensal, false);
  assert.ok(Math.abs(r.div_12m - (1.81 + 0.36 + 1.4 + 0.32 + 0.35 + 0.35 + 0.36 + 0.02) / 2) < 1e-3, String(r.div_12m));
  assert.match(r.fonte, /24 meses/);
});

test('JCP mensal pequeno + dividendo anual grande (ITUB4): usa a média de 24 meses mesmo pagando todo mês', () => {
  const ev = [] as { t: number; valor: number }[];
  for (let i = 0; i < 24; i++) ev.push({ t: Date.UTC(2025, i, 28), valor: 0.018 });
  ev.push({ t: dia(12, 9, 2025), valor: 1.81 });
  const r = resumirHistorico('ITUB4', 39, [40], ev, 'brapi', agora);
  assert.equal(r.mensal, true);
  assert.match(r.fonte, /24 meses/);
  assert.ok(r.div_12m > 1, String(r.div_12m));
});

test('provento pago e não registrado vira aviso; registrado não', async () => {
  const { buildState } = await import('../src/engine.ts');
  const prov = JSON.stringify([{ data: '2026-11-28', valor: 0.8, pagamento: '2026-12-12' }]);
  const base = (movs: any[]) => buildState({ movements: [{ data: '2026-11-01', tipo: 'saldo_inicial', ticker: 'BTLG11', qtd: 8, preco: 98 }, ...movs] as any,
    assets: [{ ticker: 'BTLG11', proventos_json: prov } as any], quotes: [], fases: [], aporte_mensal: 0, agora: new Date('2026-12-22T12:00:00Z'),
    missao: { meta_mensal: 1000, dy_missao: 8, marcos: [100], teto_concentracao: 25 } } as any);
  const aviso = (st: any) => st.alertas.find((a: any) => /BTLG11 pago em 12\/12/.test(a.texto));
  assert.ok(aviso(base([])), 'deveria avisar');
  assert.match(aviso(base([])).texto, /R\$\s?6,40/);
  assert.equal(aviso(base([{ data: '2026-12-12', tipo: 'provento', ticker: 'BTLG11', valor: 6.4 }])), undefined);
});
