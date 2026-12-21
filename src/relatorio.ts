// Relatório obrigatório do M.A.N.U.E.L. (diário ou de aporte):
// 1 STATUS DO NÚCLEO · 2 ALERTAS DE RISCO · 3 ORDEM DE EXECUÇÃO · 4 RADAR DE ESCALA

const brl = (n: number) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
const num = (n: number, d = 2) => (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
const sinal = (n: number) => (n > 0 ? '+' : '') + brl(n);

/** s = estado (/api/state); ordem = ordemAporte(...) do aporte em análise; aporte = R$ do aporte (0 = só o caixa). */
export function relatorioNucleo(s: any, ordem: any, aporte: number, opts: { rendaExtra?: number } = {}): string {
  const tot = s.totais ?? {}, mz = s.matriz ?? {}, blocos: any[] = mz.blocos ?? [], pos: any[] = s.posicoes ?? [];
  const caixaPct = Number(tot.caixa_rf_pct ?? mz.caixa_pct ?? 0);
  const verde = caixaPct >= 15;

  const status = [
    `- Patrimônio total: ${brl(tot.patrimonio)} (ativos ${brl(tot.investido)} · caixa ${brl(tot.caixa)} · renda fixa ${brl(tot.renda_fixa ?? 0)}).`,
    `- Caixa/RF: ${num(caixaPct)}% — ${verde ? 'VERDE (≥ 15%)' : 'VERMELHO (< 15%)'}.`,
    `- Resultado do dia: ${sinal(tot.resultado_dia)}.`,
    `- Renda passiva: ${brl(tot.renda_passiva_total ?? tot.renda_mes_estimada)}/mês (RV ${brl(tot.renda_mes_estimada)} · RF ${brl(tot.renda_mes_rf ?? 0)}) · DY ${num(tot.dy_consolidado ?? tot.dy_carteira)}%.`,
    s.baldes ? `- Baldes: Base Patrimonial ${num(s.baldes.base.peso, 1)}% · Capital de Risco ${num(s.baldes.risco.peso, 1)}% (teto ${s.baldes.risco.teto}%).` : '',
    `- Matriz: ${blocos.map(b => `${b.nome.split(' ')[0]} ${num(b.peso, 1)}%`).join(' · ')}.`,
  ].filter(Boolean);

  const alertas: string[] = [];
  for (const b of blocos) if (b.status === 'congelado') alertas.push(`- ${b.nome} em ${num(b.peso, 1)}% (teto ${b.teto}%): CONGELADO PARA APORTES. Proventos dele vão para blocos abaixo do alvo.`);
  if (!verde) alertas.push(`- Liquidez: Caixa/RF em ${num(caixaPct)}%, abaixo do mínimo de 15%. Trava de caixa ativa: 50% de todo aporte em RF de liquidez diária.`);
  const quedas = pos.filter(p => p.var_dia != null && p.var_dia <= -2).sort((a, b) => a.var_dia - b.var_dia);
  for (const p of quedas) {
    const b = blocos.find(x => (x.tickers ?? []).includes(p.ticker));
    const congel = (mz.regras?.congelados ?? []).includes(p.ticker);
    alertas.push(`- ${p.ticker} ${num(p.var_dia)}% no dia${b?.status === 'congelado' ? ' — bloco congelado, sem compra' : congel ? ' — ativo congelado, sem compra' : ' — oportunidade se o bloco estiver na fila'}.`);
  }
  const altas = pos.filter(p => p.var_dia != null && p.var_dia > 2);
  if (altas.length) alertas.push(`- Anti-FOMO: ${altas.map(p => `${p.ticker} +${num(p.var_dia)}%`).join(', ')} — fora da frente da fila hoje.`);
  for (const g of (s.baldes?.gatilhos ?? [])) if (g.gatilho) alertas.push(`- Capital de Risco · ${g.ticker}: ${g.texto}.`);
  if (s.baldes?.risco?.acima_do_teto) alertas.push(`- Capital de Risco em ${num(s.baldes.risco.peso, 1)}% (teto ${s.baldes.risco.teto}%): nenhum aporte novo nele.`);
  if (!alertas.length) alertas.push('- Nenhum bloco acima do teto, liquidez dentro do mínimo e nenhuma queda acima de 2%.');

  const o = ordem ?? {};
  const exec: string[] = [];
  const nDest = (o.destinos || 0) + (o.capital_risco?.valor > 0 ? 1 : 0);
  if (aporte > 0) exec.push(`Aporte de ${brl(aporte)}${nDest ? ` em ${nDest} destino${nDest > 1 ? 's' : ''}` : ''}:`);
  if (o.renda_fixa > 0) exec.push(`1. ${brl(o.renda_fixa)} → Renda Fixa liquidez diária${o.trava_caixa ? ' (trava de caixa)' : o.sobra_para_rf >= o.renda_fixa ? ' (troco)' : ''}.`);
  if (o.compra) exec.push(`${o.renda_fixa > 0 ? '2' : '1'}. ${brl(o.compra.valor)} → ${o.compra.qtd} × ${o.compra.ticker} a ${brl(o.compra.preco)}, ordem limitada. ${o.compra.motivo}.${opts.rendaExtra ? ` Renda +${brl(opts.rendaExtra)}/mês.` : ''}`);
  if (o.capital_risco?.valor > 0) { const pr = pos.find(p => p.ticker === o.capital_risco.tickers[0])?.preco; exec.push(`${(o.renda_fixa > 0 ? 1 : 0) + (o.compra ? 1 : 0) + 1}. ${brl(o.capital_risco.valor)} → Capital de Risco (${o.capital_risco.tickers.join(', ')}): caixinha separada${pr ? ` até 1 cota (~${brl(pr)})` : ''}, orçamento próprio.`); }
  if (!aporte && !o.compra && !(o.renda_fixa > 0)) exec.push(`Sem aporte informado. Caixa atual de ${brl(tot.caixa)} ${verde ? 'pode ir para o 1º da fila quando completar uma cota' : 'fica parado: com a trava de caixa ele não compra renda variável'}.`);
  const fila: any[] = o.fila ?? [];
  if (fila.length) exec.push(`- Fila:  ${fila.map((f: any) => `${(blocos.find(b => b.id === f.bloco)?.nome ?? f.bloco).split(' ')[0]} ${num(f.distancia_pp, 1)} pp abaixo (${(f.candidatos ?? []).slice(0, 2).map((c: any) => c.ticker).join(', ') || 'sem ativo elegível'})`).join(' · ')}.`);
  for (const b of (o.bloqueios ?? []).filter((x: string) => !/^Trava de caixa|CONGELADO|congelado para aportes/.test(x))) exec.push(`- ${b}`);


  const radar: any[] = s.radar ?? [];
  const prazo = (m: number) => m < 24 ? `${m} meses` : `${num(m / 12, 1)} anos`;
  const prox = radar.find(r => !r.atingido);
  // radar enxuto: os dois próximos marcos e o patrimônio alvo
  const futuros = radar.filter(r => !r.atingido).slice(0, 2);
  const escala = [
    ...futuros.map(r => `- ${brl(r.marco)}/mês: ${num(r.progresso, 1)}% · faltam ${brl(r.falta)}/mês${r.capital_extra ? ` (~${brl(r.capital_extra)} de patrimônio)` : ''}${r.meses ? ` · ~${prazo(r.meses)} no ritmo atual${r.meses_aporte_dobrado ? ` (com o aporte em dobro: ~${prazo(r.meses_aporte_dobrado)})` : ''}` : ''}.`),
    tot.aporte_medio ? `- Aporte real: média de ${brl(tot.aporte_medio)}/mês (mínimo ${brl(tot.aporte_minimo)}); os prazos acima usam o ritmo real.` : '',
    s.missao?.patrimonio_alvo ? `- Meta R$ 20 mil/mês (patrimônio ${brl(s.missao.patrimonio_alvo)}): ${num(tot.patrimonio / s.missao.patrimonio_alvo * 100, 2)}% percorrido.` : '',
    prox && opts.rendaExtra ? `- Este aporte encurta o próximo marco em ${brl(opts.rendaExtra)}/mês.` : '',
  ].filter(Boolean);

  return ['## 1. Status do Núcleo', ...status, '## 2. Alertas de Risco', ...alertas, '## 3. Ordem de Execução', ...exec, '## 4. Radar de Escala', ...escala].join('\n');
}
