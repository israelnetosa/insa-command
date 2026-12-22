// Mesa de Oportunidades: o QG cruza as 5 lentes do conselho com a matriz, todo dia, para cada ativo.
// Não decide o aporte (quem decide é o motor de ordem); mostra, entre os ativos que PODEM receber, quem está mais
// atrativo e por quê, e explica por que os outros estão de fora.

export interface LenteNota { buffett: number; salomao: number; dalio: number; morgan: number; simons: number }
export interface Oportunidade {
  ticker: string; bloco: string | null; elegivel: boolean; fora_motivo: string | null;
  nota: number; lentes: LenteNota; motivos: string[];
  preco: number; teto_bazin: number | null; margem_bazin_pct: number | null; desconto_pm_pct: number;
  pos_52s_pct: number | null; dy_pct: number | null; pagamentos_12m: number | null; mensal: boolean;
  ultima_data_com: string | null; proxima_data_com: string | null; na_ordem: boolean;
}

const PESOS = { buffett: 30, salomao: 20, dalio: 20, morgan: 20, simons: 10 };
const MESES_FRACOS = [1, 7, 10];
const clamp = (x: number) => Math.max(0, Math.min(100, x));
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Próxima data-com estimada: pagadores mensais repetem o dia; os demais, o mesmo mês do ano anterior. */
export function proximaDataCom(ultima: string | null, meses: number[], mensal: boolean, hoje = new Date()): string | null {
  if (!ultima) return null;
  const [a, m, d] = ultima.split('-').map(Number);
  const hojeStr = hoje.toISOString().slice(0, 10);
  if (mensal) {
    for (let k = 1; k <= 3; k++) {
      const dt = new Date(Date.UTC(a, m - 1 + k, Math.min(d, 28)));
      const s = dt.toISOString().slice(0, 10);
      if (s >= hojeStr) return s;
    }
    return null;
  }
  const mesHoje = hoje.getUTCMonth() + 1;
  const prox = [...meses].sort((x, y) => x - y).find(x => x > mesHoje) ?? meses[0];
  if (!prox) return null;
  const ano = prox > mesHoje ? hoje.getUTCFullYear() : hoje.getUTCFullYear() + 1;
  return `${ano}-${String(prox).padStart(2, '0')}`;   // só o mês: o dia varia
}

export interface EntradaMesa {
  ticker: string; preco: number; preco_medio: number; bloco: string | null;
  teto_bazin: number | null; hi52?: number | null; lo52?: number | null; dy_ref?: number | null;
  meses_pagos?: number[] | null; pagamentos_12m?: number | null; mensal?: boolean; ultima_data_com?: string | null;
  var_dia?: number | null;
}

export function mesaDeOportunidades(itens: EntradaMesa[], ctx: {
  distancia_bloco: Record<string, number>; bloco_congelado: Set<string>; fora_nucleo: Set<string>; capital_risco: string[];
  anti_fomo_var: number; ticker_da_ordem: string | null; hoje?: Date;
}): Oportunidade[] {
  const out = itens.map(p => {
    const motivos: string[] = [];
    const teto = p.teto_bazin && p.teto_bazin > 0 ? p.teto_bazin : null;
    const margem = teto ? r1((teto - p.preco) / teto * 100) : null;
    const desc = p.preco_medio ? r1((p.preco / p.preco_medio - 1) * 100) : 0;
    // Buffett / Barsi: margem de segurança pelo teto Bazin e preço abaixo do PM
    const buffett = teto ? clamp(50 + (margem ?? 0) * 1.5 + (desc < 0 ? Math.min(20, -desc * 2) : -Math.min(20, desc))) : 0;
    if (teto) motivos.push(margem! >= 0 ? `${margem}% abaixo do teto Bazin` : `${-margem!}% acima do teto Bazin`);
    if (desc < 0) motivos.push(`${-desc}% abaixo do seu PM`);
    // Salomão: o bloco mais distante do alvo é a frente de batalha
    const dist = p.bloco ? (ctx.distancia_bloco[p.bloco] ?? 0) : 0;
    const salomao = clamp(50 + dist * 8);
    if (dist > 0.5) motivos.push(`bloco ${dist.toLocaleString('pt-BR')} pp abaixo do alvo`);
    // Dalio: fluxo em todos os meses (mensais e quem paga nos meses fracos valem mais)
    const meses = p.meses_pagos ?? [];
    const fracos = meses.filter(x => MESES_FRACOS.includes(x)).length;
    const dalio = meses.length ? clamp(meses.length / 12 * 70 + fracos * 10) : 0;
    if (p.mensal) motivos.push('paga todo mês'); else if (fracos) motivos.push(`paga em mês fraco (${fracos})`);
    // J.P. Morgan: constância (pagamentos nos últimos 12 meses)
    const n = p.pagamentos_12m ?? 0;
    const morgan = clamp(n >= 12 ? 100 : n >= 4 ? 55 + n * 3 : n * 12);
    // Jim Simons: queda exagerada dentro do range de 52 semanas
    const pos = p.hi52 && p.lo52 && p.hi52 > p.lo52 ? r1((p.preco - p.lo52) / (p.hi52 - p.lo52) * 100) : null;
    const simons = pos == null ? 0 : clamp(100 - pos);
    if (pos != null && pos <= 25) motivos.push(`no quarto inferior do range de 52 semanas (${pos}%)`);
    const lentes = { buffett: Math.round(buffett), salomao: Math.round(salomao), dalio: Math.round(dalio), morgan: Math.round(morgan), simons: Math.round(simons) };
    let nota = Math.round((Object.keys(PESOS) as (keyof LenteNota)[]).reduce((s, k) => s + lentes[k] * PESOS[k], 0) / 100);
    if ((p.var_dia ?? 0) > ctx.anti_fomo_var) { nota = Math.max(0, nota - 15); motivos.push(`subiu ${p.var_dia}% hoje (anti-FOMO)`); }
    let fora: string | null = null;
    if (ctx.capital_risco.includes(p.ticker)) fora = 'Capital de Risco: sem aportes novos';
    else if (p.bloco && ctx.bloco_congelado.has(p.bloco)) fora = 'bloco acima do teto (congelado para aportes)';
    else if (ctx.fora_nucleo.has(p.ticker)) fora = 'fora do núcleo do bloco até R$ 25 mil';
    else if (teto == null && p.bloco !== 'crescimento') fora = 'sem histórico de proventos';
    return {
      ticker: p.ticker, bloco: p.bloco, elegivel: !fora, fora_motivo: fora, nota, lentes, motivos,
      preco: p.preco, teto_bazin: teto, margem_bazin_pct: margem, desconto_pm_pct: desc, pos_52s_pct: pos,
      dy_pct: p.dy_ref ?? null, pagamentos_12m: p.pagamentos_12m ?? null, mensal: !!p.mensal,
      ultima_data_com: p.ultima_data_com ?? null, proxima_data_com: proximaDataCom(p.ultima_data_com ?? null, meses, !!p.mensal, ctx.hoje),
      na_ordem: p.ticker === ctx.ticker_da_ordem,
    };
  });
  return out.sort((a, b) => Number(b.elegivel) - Number(a.elegivel) || b.nota - a.nota);
}
