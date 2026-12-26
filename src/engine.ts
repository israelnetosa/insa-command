import { mesaDeOportunidades } from './oportunidades.ts';
import { foraDoNucleo, matrizDe, blocoDe, retratoMatriz, ordemAporte, radarEscala, filaCompleta, rendaMensalRF, alvosIndividuais, baldes, BLOCOS_DIVIDENDO, type Matriz, type PosicaoM } from './matriz.ts';
// INSA Command · motor da carteira
// Funções puras: recebem o livro-razão e devolvem o estado derivado.
// Nada aqui faz I/O, por isso é testável e roda igual no servidor e nos testes.

export type Tipo =
  | 'saldo_inicial' | 'compra' | 'venda' | 'provento' | 'aporte' | 'retirada'
  | 'desdobramento' | 'grupamento' | 'taxa' | 'ajuste_caixa' | 'aplicacao_rf' | 'resgate_rf' | 'rendimento_rf';

export interface Movement {
  id?: number;
  data: string;            // AAAA-MM-DD
  tipo: Tipo;
  ticker?: string | null;
  qtd?: number | null;
  preco?: number | null;
  valor?: number | null;
  custos?: number | null;
  subtipo?: string | null;
  estimado?: number | boolean | null;
  nota?: string | null;
  anulado?: number | boolean | null;
}

export interface Asset {
  ticker: string; nome?: string; tipo?: string; setor?: string; camada?: string;
  dy_ref?: number; div_mes_cota?: number; mensal?: number | boolean;
  teto_bazin?: number; hi52?: number; lo52?: number;
  div_12m?: number | null; pagamentos_12m?: number | null; meses_pagos?: string | number[] | null;
  ultima_data_com?: string | null; ultimo_provento?: number | null; dados_fonte?: string | null; dados_em?: number | null;
}

export interface Quote {
  ticker: string; preco: number; fechamento_ant?: number | null;
  fonte: string; cotado_em: number; buscado_em: number; status?: string;
}

export interface Fase { id: string; nome: string; ate: number | null; dy: number; pesos: Record<string, number>; }
export interface Missao { meta_mensal: number; dy_missao: number; marcos: number[]; teto_concentracao: number; }

export class LedgerError extends Error {}

const r2 = (n: number) => Math.round(n * 100) / 100;
const MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];

interface Lot { qtd: number; pm: number; pmEstimado: boolean; realizado: number; proventos: number; }

/** Aplica o livro-razão e devolve lotes por ativo, caixa e proventos. Lança LedgerError se o razão for inválido. */
export function replay(movs: Movement[]) {
  const ordem = movs
    .filter(m => !m.anulado)
    .slice()
    .sort((a, b) => a.data.localeCompare(b.data) || (a.id ?? 0) - (b.id ?? 0));

  const lots = new Map<string, Lot>();
  let caixa = 0;
  let rf = 0;          // renda fixa de liquidez diária (Tesouro Selic / CDB) — bloco Caixa da matriz
  let aportes = 0;
  const proventos: { data: string; ticker: string; valor: number; subtipo?: string | null }[] = [];
  const lot = (t: string) => {
    let l = lots.get(t);
    if (!l) { l = { qtd: 0, pm: 0, pmEstimado: false, realizado: 0, proventos: 0 }; lots.set(t, l); }
    return l;
  };

  for (const m of ordem) {
    const t = m.ticker?.toUpperCase();
    const q = Number(m.qtd ?? 0);
    const p = Number(m.preco ?? 0);
    const v = Number(m.valor ?? 0);
    const c = Number(m.custos ?? 0);
    const need = (cond: boolean, msg: string) => { if (!cond) throw new LedgerError(`${m.data} ${m.tipo} ${t ?? ''}: ${msg}`); };

    switch (m.tipo) {
      case 'saldo_inicial': {
        need(!!t && q > 0 && p >= 0, 'saldo inicial exige ticker, qtd > 0 e preço');
        const l = lot(t!);
        const custo = l.qtd * l.pm + q * p;
        l.qtd += q; l.pm = custo / l.qtd; l.pmEstimado = l.pmEstimado || !!m.estimado;
        break;
      }
      case 'compra': {
        need(!!t && q > 0 && p > 0, 'compra exige ticker, qtd > 0 e preço > 0');
        const l = lot(t!);
        const custo = l.qtd * l.pm + q * p + c;     // custos entram no preço médio (regra da Receita)
        l.qtd += q; l.pm = custo / l.qtd;
        caixa -= q * p + c;
        break;
      }
      case 'venda': {
        need(!!t && q > 0 && p > 0, 'venda exige ticker, qtd > 0 e preço > 0');
        const l = lot(t!);
        need(l.qtd + 1e-9 >= q, `venda de ${q} acima da posição (${l.qtd})`);
        l.realizado += q * p - c - q * l.pm;        // preço médio não muda na venda
        l.qtd -= q; if (l.qtd < 1e-9) { l.qtd = 0; }
        caixa += q * p - c;
        break;
      }
      case 'provento': {
        need(!!t && v > 0, 'provento exige ticker e valor > 0');
        lot(t!).proventos += v;
        caixa += v;
        proventos.push({ data: m.data, ticker: t!, valor: v, subtipo: m.subtipo });
        break;
      }
      case 'desdobramento': case 'grupamento': {
        need(!!t && q > 0, 'evento exige ticker e fator > 0');
        const l = lot(t!);
        const f = m.tipo === 'desdobramento' ? q : 1 / q;
        l.qtd *= f; l.pm /= f;
        break;
      }
      case 'aporte': need(v > 0, 'aporte exige valor > 0'); caixa += v; aportes += v; break;
      case 'retirada': need(v > 0, 'retirada exige valor > 0'); caixa -= v; aportes -= v; break;
      case 'taxa': need(v > 0, 'taxa exige valor > 0'); caixa -= v; break;
      case 'ajuste_caixa': caixa += v; break;
      case 'aplicacao_rf': need(v > 0, 'aplicação em renda fixa exige valor > 0'); caixa -= v; rf += v; break;
      case 'resgate_rf': need(v > 0 && rf + 1e-9 >= v, `resgate acima do saldo em renda fixa (${r2(rf)})`); rf -= v; caixa += v; break;
      case 'rendimento_rf': rf += v; break;
      default: throw new LedgerError(`tipo desconhecido: ${(m as Movement).tipo}`);
    }
  }
  return { lots, caixa: r2(caixa), rf: r2(rf), aportes: r2(aportes), proventos };
}

/**
 * Magic Number: cotas necessárias para que o provento médio de UM mês compre UMA cota nova.
 * magic = ⌈preço ÷ provento mensal por cota⌉. A partir daí o pelotão se reproduz sozinho.
 * Não pagadores (provento 0) não têm Magic Number.
 */
export function magicNumber(preco: number, divMesCota: number | null | undefined, qtd: number) {
  const d = Number(divMesCota ?? 0);
  if (!(preco > 0) || !(d > 0)) return null;
  const magic = Math.ceil(preco / d - 1e-9);
  const faltam = Math.max(0, Math.ceil(magic - qtd - 1e-9));
  return {
    magic,
    faltam,
    progresso: r2(Math.min(100, qtd / magic * 100)),
    custo_faltante: r2(faltam * preco),
    ativo: qtd >= magic,
    cotas_por_mes: r2(qtd * d / preco),      // fração de cota que os proventos compram por mês
  };
}

export type Zona = 'ataque' | 'neutra' | 'espera' | 'sem_dados';

/**
 * Zona de ataque, regra transparente (lente Buffett/Barsi + Simons):
 *  ataque  → preço ≤ teto Bazin E (preço ≤ preço médio +2% OU na metade inferior do range de 52 semanas)
 *  espera  → preço acima do teto Bazin, ou ativo sem teto (não pagador)
 *  neutra  → o resto
 */
export function zona(preco: number, pm: number, a?: Asset): Zona {
  if (!preco || !a) return 'sem_dados';
  const teto = a.teto_bazin ?? 0;
  if (teto <= 0 || preco > teto) return 'espera';
  const pos52 = a.hi52 && a.lo52 && a.hi52 > a.lo52 ? (preco - a.lo52) / (a.hi52 - a.lo52) : 1;
  if (preco <= pm * 1.02 || pos52 <= 0.5) return 'ataque';
  return 'neutra';
}

export function faseAtual(patrimonio: number, fases: Fase[]): Fase | undefined {
  return fases.find(f => f.ate == null || patrimonio <= f.ate) ?? fases[fases.length - 1];
}

/** Meses até cada marco de renda mensal, com reinvestimento total. */
/** Proventos sem data de pagamento (fonte Yahoo) que ainda não estão no razão: valor bruto = cotas antes da data ex × R$ por cota.
 *  Registrado = há provento do ativo entre esta data ex e a seguinte. Vale por 45 dias em FII e 180 em ação (que pode pagar meses depois). */
export function semDataDePagamento(ticker: string, fii: boolean, eventos: { data: string; valor: number; pagamento?: string }[], movs: Movement[], agoraMs: number) {
  const evs = eventos.filter(e => !e.pagamento).sort((a, b) => a.data.localeCompare(b.data));
  const meus = movs.filter(m => m.ticker === ticker && !m.anulado);
  return evs.flatMap((ev, i) => {
    const t = Date.parse(ev.data);
    if (!(t <= agoraMs && t >= agoraMs - (fii ? 45 : 180) * 864e5)) return [];
    const proxima = evs[i + 1]?.data ?? '9999-12-31';
    if (meus.some(m => m.tipo === 'provento' && m.data >= ev.data && m.data < proxima)) return [];
    // quem compra na data ex já não recebe; o saldo inicial é a carteira que já existia antes do razão
    const qtd = meus.filter(m => m.data < ev.data || m.tipo === 'saldo_inicial').reduce((q, m) =>
      m.tipo === 'saldo_inicial' || m.tipo === 'compra' ? q + (m.qtd ?? 0) : m.tipo === 'venda' ? q - (m.qtd ?? 0)
        : m.tipo === 'desdobramento' ? q * (m.qtd ?? 1) : m.tipo === 'grupamento' ? q / (m.qtd ?? 1) : q, 0);
    const valor = r2(ev.valor * qtd);
    return valor >= 0.05 ? [{ ticker, data_com: ev.data, valor, fii }] : [];
  });
}

/** Aporte médio real: soma dos aportes (menos retiradas) por mês, do primeiro mês com aporte até o mês atual.
 *  O aporte mensal das configurações é o MÍNIMO; a projeção usa o que de fato entra, se for maior. */
export function aporteMedio(movs: { data: string; tipo: string; valor?: number | null; anulado?: number | boolean | null }[], agora = new Date()) {
  const porMes = new Map<string, number>();
  for (const m of movs) {
    if (m.anulado || (m.tipo !== 'aporte' && m.tipo !== 'retirada')) continue;
    const k = m.data.slice(0, 7); const v = Number(m.valor) || 0;
    porMes.set(k, (porMes.get(k) ?? 0) + (m.tipo === 'aporte' ? v : -v));
  }
  const meses = [...porMes.keys()].sort();
  if (!meses.length) return { media: 0, meses: 0, por_mes: {} as Record<string, number> };
  const [a0, m0] = meses[0].split('-').map(Number);
  const n = Math.max(1, (agora.getUTCFullYear() - a0) * 12 + (agora.getUTCMonth() + 1 - m0) + 1);
  const total = [...porMes.values()].reduce((s0, v) => s0 + v, 0);
  return { media: Math.round(total / n * 100) / 100, meses: n, por_mes: Object.fromEntries([...porMes].map(([k, v]) => [k, Math.round(v * 100) / 100])) };
}

/** Projeção até cada marco de renda: reinvestindo tudo, com o DY real da carteira (não um número fixo).
 *  Inclui o cenário "aporte dobrado" para mostrar o efeito da principal alavanca: quanto entra por mês. */
export function projecao(patrimonio: number, aporte: number, marcos: number[], dyAtual = 7.1, aporteMinimo = 0, estrategia?: { aporte: number; crescimento: number }) {
  const dy = Math.max(4, Math.min(16, dyAtual || 7.1));
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const cenarios: Record<string, { dy: number; valorizacao: number; aporte: number; crescimento?: number }> = {
    conservador:     { dy: r1(dy - 1.5), valorizacao: 0, aporte },
    base:            { dy: r1(dy), valorizacao: 2, aporte },
    otimista:        { dy: r1(dy + 1), valorizacao: 4, aporte },
    aporte_dobrado:  { dy: r1(dy), valorizacao: 2, aporte: aporte * 2 },
    ...(estrategia && estrategia.crescimento > 0 ? {
      estrategia: { dy: r1(dy), valorizacao: 2, aporte: estrategia.aporte, crescimento: r1(estrategia.crescimento * 100) },
      estrategia_conservador: { dy: r1(dy - 1.5), valorizacao: 0, aporte: estrategia.aporte, crescimento: r1(estrategia.crescimento * 100) },
      estrategia_otimista: { dy: r1(dy + 1), valorizacao: 4, aporte: estrategia.aporte, crescimento: r1(estrategia.crescimento * 100) },
    } : {}),
    ...(aporteMinimo > 0 && aporteMinimo < aporte ? { aporte_minimo: { dy: r1(dy), valorizacao: 2, aporte: aporteMinimo } } : {}),
  };
  const out: Record<string, { renda: number; meses: number | null }[]> = {};
  for (const [nome, c] of Object.entries(cenarios)) {
    const yMes = c.dy / 100 / 12;
    const gMes = Math.pow(1 + c.valorizacao / 100, 1 / 12) - 1;
    let pat = patrimonio;
    const res: { renda: number; meses: number | null }[] = marcos.map(m => ({ renda: m, meses: null }));
    let ap = c.aporte;
    for (let mes = 1; mes <= 12 * 60; mes++) {
      if (c.crescimento && mes > 1 && (mes - 1) % 12 === 0) ap *= 1 + c.crescimento / 100;
      pat = pat * (1 + gMes) + pat * yMes + ap;
      const renda = pat * yMes;
      for (const r of res) if (r.meses == null && renda >= r.renda) r.meses = mes;
      if (res.every(r => r.meses != null)) break;
    }
    out[nome] = res;
  }
  return { cenarios, marcos: out };
}

/** Aporte crescente: o aporte-alvo sobe todo janeiro por (1 + crescimento real) × (1 + IPCA 12m).
 *  Âncora = o plano gravado na estratégia (ano e valor de partida); sem plano, o ritmo real de hoje no ano corrente. */
export const IPCA_RESERVA = 4.5;   // só se o Banco Central nunca respondeu (teto da meta de inflação)
export function planoAporte(plano: { ano_base: number; base: number; crescimento_real?: number; desde?: string } | null | undefined, ritmo: number, m: Matriz, agora: Date) {
  const ano = agora.getUTCFullYear();
  const real = plano?.crescimento_real ?? m.crescimento_aporte_real ?? 0;
  const ipca = m.ipca_12m ?? IPCA_RESERVA, ipcaEstimado = m.ipca_12m == null;
  const g = (1 + real / 100) * (1 + ipca / 100) - 1;
  const anoBase = plano?.ano_base ?? ano, base = plano?.base ?? ritmo;
  const alvo = (y: number) => r2(base * Math.pow(1 + g, Math.max(0, y - anoBase)));
  return { ativo: real > 0, crescimento_real: real, ipca, ipca_estimado: ipcaEstimado, crescimento_nominal: r2(g * 100),
    ano_base: anoBase, base: r2(base), desde: plano?.desde ?? null, alvo_ano: { ano, valor: alvo(ano) }, alvo_proximo: { ano: ano + 1, valor: alvo(ano + 1) }, alvoDe: alvo };
}

/** Bola de neve: o mesmo cenário base da projeção (DY real, +2% a.a., ritmo real, tudo reinvestido),
 *  ano a ano, separando o que VOCÊ aporta do que a carteira GERA sozinha. Mostra a virada
 *  (o ano em que a carteira gera mais que o seu aporte) e a aceleração até a meta. Valores nominais. */
export function bolaDeNeve(patrimonio: number, aporte: number, dyAtual: number, meta: number, marcos: number[], valorizacao = 2, crescimento = 0) {
  const dy = Math.max(4, Math.min(16, dyAtual || 7.1));
  const yMes = dy / 100 / 12, gMes = Math.pow(1 + valorizacao / 100, 1 / 12) - 1;
  let pat = patrimonio, aportado = patrimonio, mesMeta: number | null = null, viradaMes: number | null = null;
  const anos: { ano: number; aporte_ano: number; gerado_ano: number; patrimonio: number; aportado: number; gerado: number; renda_mes: number }[] = [];
  const mk = marcos.map(m => ({ renda: m, meses: null as number | null }));
  let apAno = 0, gerAno = 0, ap = aporte;
  for (let mes = 1; mes <= 12 * 40; mes++) {
    if (mes > 1 && (mes - 1) % 12 === 0) ap *= 1 + crescimento;   // reajuste anual do aporte (estratégia)
    const ganho = pat * gMes + pat * yMes;
    pat += ganho + ap; aportado += ap; apAno += ap; gerAno += ganho;
    const renda = pat * yMes;
    if (viradaMes == null && ganho >= ap) viradaMes = mes;
    for (const m of mk) if (m.meses == null && renda >= m.renda) m.meses = mes;
    if (mesMeta == null && renda >= meta) mesMeta = mes;
    if (mes % 12 === 0) {
      anos.push({ ano: mes / 12, aporte_ano: r2(apAno), gerado_ano: r2(gerAno), patrimonio: r2(pat), aportado: r2(aportado), gerado: r2(pat - aportado), renda_mes: r2(renda) });
      apAno = 0; gerAno = 0;
      if (mesMeta != null && mes / 12 >= Math.ceil(mesMeta / 12)) break;
    }
  }
  const passa = anos.find(a => a.gerado >= a.aportado);
  const nMeta = mesMeta != null ? Math.ceil(mesMeta / 12) : anos.length;
  const ini5 = anos[nMeta - 6], fim = anos[nMeta - 1];
  return {
    premissas: { dy: Math.round(dy * 10) / 10, valorizacao, aporte: r2(aporte), crescimento: r2(crescimento * 100) },
    anos, marcos: mk, meta, meses_meta: mesMeta,
    virada_meses: viradaMes,                       // a carteira passa a gerar por mês mais que o seu aporte
    gerado_supera_aportado_ano: passa?.ano ?? null, // o acumulado gerado passa o acumulado aportado
    ultimos5: ini5 && fim ? { cresce: r2(fim.patrimonio - ini5.patrimonio), aportado_total: fim.aportado, pct_gerado: r2(fim.gerado / fim.patrimonio * 100) } : null,
  };
}

/** Estado completo do cockpit. */
export function buildState(input: {
  movements: Movement[]; assets: Asset[]; quotes: Quote[];
  fases: Fase[]; missao: Missao; aporte_mensal: number; matriz?: Partial<Matriz> | null;
  aporte_plano?: { ano_base: number; base: number; crescimento_real?: number; desde?: string } | null;
  calendario_estimado?: Record<string, number[]>; agora?: Date;
}) {
  const agora = input.agora ?? new Date();
  const { lots, caixa, rf, aportes, proventos } = replay(input.movements);
  const A = new Map(input.assets.map(a => [a.ticker, a]));
  const Q = new Map(input.quotes.map(q => [q.ticker, q]));

  const linhas = [...lots.entries()].filter(([, l]) => l.qtd > 0).map(([t, l]) => {
    const a = A.get(t); const q = Q.get(t);
    const preco = q?.preco ?? l.pm;
    const valor = l.qtd * preco;
    const custo = l.qtd * l.pm;
    const rendaEst = l.qtd * (a?.div_mes_cota ?? 0);
    return {
      ticker: t, nome: a?.nome ?? t, tipo: a?.tipo, setor: a?.setor ?? 'Outros', camada: a?.camada,
      qtd: r2(l.qtd), preco_medio: r2(l.pm), pm_estimado: l.pmEstimado,
      preco: r2(preco), cotacao_ok: !!q,
      var_dia: q?.fechamento_ant ? r2((q.preco / q.fechamento_ant - 1) * 100) : null,
      var_dia_valor: q?.fechamento_ant ? r2(l.qtd * (q.preco - q.fechamento_ant)) : 0,
      atraso_s: q ? Math.max(0, Math.round((agora.getTime() - q.cotado_em) / 1000)) : null,
      fonte: q?.fonte ?? 'sem cotação · usando preço médio',
      valor: r2(valor), custo: r2(custo),
      resultado: r2(valor - custo), resultado_pct: custo ? r2((valor / custo - 1) * 100) : 0,
      realizado: r2(l.realizado), proventos_total: r2(l.proventos),
      renda_mes_estimada: r2(rendaEst), yoc: custo ? r2(rendaEst * 12 / custo * 100) : 0,
      teto_bazin: a?.teto_bazin ?? null, mensal: !!a?.mensal,
      zona: zona(preco, l.pm, a), peso: 0,
      magic: magicNumber(preco, a?.div_mes_cota, l.qtd),
    };
  });

  const investido = linhas.reduce((s, l) => s + l.valor, 0);
  const patrimonio = investido + caixa + rf;
  for (const l of linhas) l.peso = investido ? r2(l.valor / investido * 100) : 0;
  linhas.sort((a, b) => b.valor - a.valor);

  // Renda: recebida (razão) vs estimada (referência)
  const ha12 = new Date(agora); ha12.setUTCMonth(ha12.getUTCMonth() - 12);
  const corte = ha12.toISOString().slice(0, 10);
  const recebida12 = proventos.filter(p => p.data > corte).reduce((s, p) => s + p.valor, 0);
  const rendaEstMes = linhas.reduce((s, l) => s + l.renda_mes_estimada, 0);

  const porMes = MESES.map((mes, i) => {
    const ano = agora.getUTCFullYear();
    const recebido = proventos
      .filter(p => { const d = new Date(p.data + 'T12:00:00Z'); return d.getUTCFullYear() === ano && d.getUTCMonth() === i; })
      .reduce((s, p) => s + p.valor, 0);
    const estimado = Object.entries(input.calendario_estimado ?? {})
      .reduce((s, [t, arr]) => s + (lots.get(t)?.qtd ? (arr[i] ?? 0) : 0), 0);
    return { mes, recebido: r2(recebido), estimado: r2(estimado) };
  });

  // Marco: usamos a renda estimada até haver 12 meses de recebimentos reais
  const rendaRefRV = recebida12 > 0 && proventos.some(p => p.data <= corte) ? recebida12 / 12 : rendaEstMes;
  // renda passiva total = RV + rendimento líquido da renda fixa (caixa parado rende zero)
  const rendaRF = rendaMensalRF(rf, matrizDe(input.matriz));
  const rendaRef = rendaRefRV + rendaRF;
  const rendaTotal = rendaEstMes + rendaRF;
  const MZ = matrizDe(input.matriz);
  const proxMarco = MZ.marcos.find(m => m > rendaRef) ?? MZ.meta_mensal;
  const maior = linhas[0];
  const fase = faseAtual(patrimonio, input.fases);
  const precos: Record<string, number> = {};
  for (const [t, q] of Q) precos[t] = q.preco;
  for (const l of linhas) precos[l.ticker] ??= l.preco;

  const alertas: { nivel: 'critico' | 'atencao' | 'info'; texto: string }[] = [];
  for (const l of linhas) {
    if (l.var_dia != null && Math.abs(l.var_dia) >= 3) alertas.push({ nivel: Math.abs(l.var_dia) >= 6 ? 'critico' : 'atencao', texto: `${l.ticker} variou ${l.var_dia.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% contra o fechamento anterior.` });
  }
  const semCot = linhas.filter(l => !l.cotacao_ok).map(l => l.ticker);
  if (semCot.length) alertas.push({ nivel: 'atencao', texto: semCot.length === linhas.length
    ? 'Nenhuma cotação disponível ainda: valores calculados pelo preço médio.'
    : `Sem cotação para ${semCot.join(', ')}: valor pelo preço médio.` });
  const posM = linhas.map(l => ({ ticker: l.ticker, valor: l.valor, preco: l.preco, preco_medio: l.preco_medio, var_dia: l.var_dia, tipo: l.tipo, setor: l.setor, qtd: l.qtd, zona: l.zona, renda_mes: l.renda_mes_estimada }));
  const matriz = retratoMatriz(posM, caixa, rf, MZ);
  const alvosInd = alvosIndividuais(posM, MZ, matriz.patrimonio);
  for (const l of linhas as any[]) {
    const ai = alvosInd[l.ticker]; const b = matriz.blocos.find(x => x.id === ai?.bloco);
    l.alvo_individual = ai?.alvo ?? 0; l.bloco = ai?.bloco ?? null; l.bloco_status = b?.status ?? null;
    l.peso_patrimonio = patrimonio ? r2(l.valor / patrimonio * 100) : 0;
  }
  // a ordem do mês usa o aporte-alvo da estratégia (aporte crescente); o aporte mínimo dos Ajustes é o piso
  const planoOrdem = planoAporte(input.aporte_plano, Math.max(input.aporte_mensal || 0, aporteMedio(input.movements, input.agora).media), MZ, input.agora ?? new Date());
  const aporteDoMes = planoOrdem.ativo ? Math.max(input.aporte_mensal || 0, planoOrdem.alvo_ano.valor) : (input.aporte_mensal || 0);
  const ordemMensal = ordemAporte(posM, caixa, rf, aporteDoMes, MZ, precos);
  const bal = baldes(posM, caixa, rf, MZ, precos);
  for (const g of bal.gatilhos) if (g.gatilho) alertas.push({ nivel: g.gatilho === 'corte' ? 'critico' : 'atencao', texto: `Capital de Risco · ${g.ticker} ${g.texto}.` });
  if (bal.risco.acima_do_teto) alertas.push({ nivel: 'atencao', texto: `Capital de Risco em ${bal.risco.peso.toLocaleString('pt-BR')}% do patrimônio (teto ${bal.risco.teto}%): nenhum aporte novo nele.` });
  if (!matriz.caixa_ok) alertas.push({ nivel: 'critico', texto: `Caixa/RF em ${matriz.caixa_pct.toLocaleString('pt-BR')}% do patrimônio (mínimo 15%): trava de caixa ativa — 50% de todo aporte vai para renda fixa.` });
  for (const b of matriz.blocos) if (b.status === 'congelado') alertas.push({ nivel: 'atencao', texto: `${b.nome} em ${b.peso.toLocaleString('pt-BR')}% (teto ${b.teto}%): congelado para aportes; seus proventos vão para blocos abaixo do alvo.` });
  if (linhas.some(l => l.pm_estimado)) alertas.push({ nivel: 'info', texto: 'Há preços médios estimados (importação). Corrija com as notas de corretagem para precisão total.' });

  // Magic Number só para FIIs e pagadores maduros; crescimento nunca entra (regra 4)
  for (const l of linhas) if (!BLOCOS_DIVIDENDO.includes(blocoDe(l.ticker, MZ, l))) l.magic = null;
  const comMagic = linhas.filter(l => l.magic);
  const sensor = {
    ativos: comMagic.filter(l => l.magic!.ativo).map(l => l.ticker),
    proximo: [...comMagic].filter(l => !l.magic!.ativo).sort((a, b) => a.magic!.custo_faltante - b.magic!.custo_faltante)[0]?.ticker ?? null,
    custo_total: r2(comMagic.reduce((s, l) => s + l.magic!.custo_faltante, 0)),
    cotas_por_mes: r2(comMagic.reduce((s, l) => s + l.magic!.cotas_por_mes, 0)),
    sem_provento: linhas.filter(l => !l.magic).map(l => l.ticker),
    regra: 'só FIIs, bancos e energia (crescimento fora)',
  };

  // Provento já pago pela empresa (data de pagamento da B3) e ainda não registrado no razão: avisa para conferir o extrato
  const hojeMs = (input.agora ?? new Date()).getTime();
  const proventosPendentes: { ticker: string; pagamento: string; valor_estimado: number }[] = [];
  // Sem data de pagamento na fonte (Yahoo): não dá para saber quando cai, mas dá para reconhecer o crédito pelo valor
  const proventosPossiveis: { ticker: string; data_com: string; valor: number; fii: boolean }[] = [];
  for (const l of linhas) {
    const a: any = A.get(l.ticker); if (!a?.proventos_json) continue;
    let evs: { data: string; valor: number; pagamento?: string }[] = [];
    try { evs = JSON.parse(a.proventos_json); } catch { continue; }
    proventosPossiveis.push(...semDataDePagamento(l.ticker, l.tipo === 'FII', evs, input.movements, hojeMs));
    for (const ev of evs) {
      if (!ev.pagamento) continue;
      const pg = Date.parse(ev.pagamento);
      // pago até hoje (o crédito cai no dia do pagamento) e nos últimos 60 dias
      if (!(pg <= hojeMs && pg >= hojeMs - 60 * 864e5)) continue;
      const registrado = input.movements.some((m: any) => m.tipo === 'provento' && m.ticker === l.ticker && !m.anulado
        && Math.abs(Date.parse(m.data) - pg) <= 20 * 864e5);
      // cotas no fim do dia da data-com (quem comprou depois não recebe)
      // o saldo inicial é a carteira que já existia antes do razão: vale para qualquer data-com anterior
      const qtdNaData = input.movements.filter((m: any) => m.ticker === l.ticker && !m.anulado && (m.data <= ev.data || m.tipo === 'saldo_inicial')).reduce((q: number, m: any) =>
        m.tipo === 'saldo_inicial' || m.tipo === 'compra' ? q + (m.qtd ?? 0) : m.tipo === 'venda' ? q - (m.qtd ?? 0)
          : m.tipo === 'desdobramento' ? q * (m.qtd ?? 1) : m.tipo === 'grupamento' ? q / (m.qtd ?? 1) : q, 0);
      const estimado = r2(ev.valor * qtdNaData);
      if (!registrado && estimado >= 0.05) proventosPendentes.push({ ticker: l.ticker, pagamento: ev.pagamento, valor_estimado: estimado });
      if (!registrado && estimado >= 0.05) alertas.push({ nivel: 'info', texto: `Provento de ${l.ticker} pago em ${ev.pagamento.split('-').reverse().join('/')} (≈ ${estimado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}) ainda não está no razão: confira o extrato e lance em Registrar.` });
    }
  }
  // Mesa de Oportunidades: as 5 lentes sobre cada ativo, com os dados de mercado reais
  const mesas = (x: any) => { try { return Array.isArray(x) ? x : x ? JSON.parse(x) : []; } catch { return []; } };
  const mesa = mesaDeOportunidades(linhas.map((l: any) => { const a: any = A.get(l.ticker) ?? {}; return {
    ticker: l.ticker, preco: l.preco, preco_medio: l.preco_medio, bloco: l.bloco ?? blocoDe(l.ticker, MZ, l), teto_bazin: l.teto_bazin, var_dia: l.var_dia,
    hi52: a.hi52 ?? null, lo52: a.lo52 ?? null, dy_ref: a.dy_ref ?? null, meses_pagos: mesas(a.meses_pagos), pagamentos_12m: a.pagamentos_12m ?? null,
    mensal: !!a.mensal, ultima_data_com: a.ultima_data_com ?? null }; }), {
    distancia_bloco: Object.fromEntries(matriz.blocos.map(b => [b.id, b.distancia_pp])),
    bloco_congelado: new Set(matriz.blocos.filter(b => b.status === 'congelado').map(b => b.id)),
    fora_nucleo: foraDoNucleo(posM, MZ, matriz.patrimonio), capital_risco: MZ.capital_risco, anti_fomo_var: MZ.anti_fomo_var,
    ticker_da_ordem: ordemMensal.compra?.ticker ?? null, hoje: input.agora,
  });
  const dadosMercado = { atualizado_em: Math.max(0, ...input.assets.map((a: any) => a.dados_em ?? 0)) || null,
    sem_dados: linhas.filter((l: any) => !(A.get(l.ticker) as any)?.dados_em).map((l: any) => l.ticker) };
  // roteiro dos próximos 12 meses: o próprio motor de ordem aplicado mês a mês (ver roteiroDinamico)
  const ritmoR = aporteMedio(input.movements, input.agora);
  const hojeE = input.agora ?? new Date();
  const plano = planoAporte(input.aporte_plano, Math.max(input.aporte_mensal || 0, ritmoR.media), MZ, hojeE);
  // o roteiro segue o aporte-alvo do ano do próximo mês (em dezembro, o de janeiro)
  const proxMes = new Date(Date.UTC(hojeE.getUTCFullYear(), hojeE.getUTCMonth() + 1, 1));
  const aporteRot = plano.ativo ? Math.max(input.aporte_mensal || 0, plano.alvoDe(proxMes.getUTCFullYear())) : Math.max(input.aporte_mensal || 0, ritmoR.media);
  const roteiro = roteiroDinamico(posM, caixa, rf, aporteRot, MZ, precos, hojeE);
  const dyProj = investido + rf ? rendaTotal * 12 / (investido + rf) * 100 : 0;
  const ritmo = aporteMedio(input.movements, input.agora);
  // projeção pelo que de fato entra por mês; o aporte configurado é o piso
  const aporteProj = Math.max(input.aporte_mensal || 0, ritmo.media);
  const gAp = plano.ativo ? plano.crescimento_nominal / 100 : 0;
  const apEstr = plano.ativo ? plano.alvoDe(proxMes.getUTCFullYear()) : aporteProj;
  const proj = projecao(patrimonio, aporteProj, MZ.marcos, dyProj, input.aporte_mensal || 0, plano.ativo ? { aporte: apEstr, crescimento: gAp } : undefined);
  const bola = bolaDeNeve(patrimonio, apEstr, dyProj, MZ.meta_mensal, MZ.marcos, 2, gAp);
  const semCrescer = plano.ativo ? bolaDeNeve(patrimonio, aporteProj, dyProj, MZ.meta_mensal, [], 2, 0) : null;
  const bolaFinal = { ...bola, sem_crescer_meses_meta: semCrescer?.meses_meta ?? null };
  // disciplina: do dia 25 em diante, aporte do mês abaixo do alvo do ano vira atenção
  const chaveMes = hojeE.toISOString().slice(0, 7), apMes = ritmo.por_mes[chaveMes] ?? 0;
  if (plano.ativo && hojeE.getUTCDate() >= 25 && apMes < plano.alvo_ano.valor - 1)
    alertas.push({ nivel: 'atencao', texto: `Aporte de ${chaveMes.split('-').reverse().join('/')} em ${apMes.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}, abaixo do alvo de ${plano.alvo_ano.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}/mês da estratégia (+${plano.crescimento_real}% acima da inflação ao ano).` });
  return {
    gerado_em: agora.toISOString(),
    magic: sensor,
    totais: {
      patrimonio: r2(patrimonio), investido: r2(investido), caixa, renda_fixa: rf, caixa_rf_pct: matriz.caixa_pct,
      aportes_liquidos: aportes, aporte_medio: ritmo.media, aporte_minimo: input.aporte_mensal || 0, aporte_projecao: r2(aporteProj), aporte_por_mes: ritmo.por_mes,
      resultado: r2(linhas.reduce((s, l) => s + l.resultado, 0)),
      realizado: r2(linhas.reduce((s, l) => s + l.realizado, 0)),
      resultado_dia: r2(linhas.reduce((s, l) => s + l.var_dia_valor, 0)),
      n_ativos: linhas.length,
      renda_mes_estimada: r2(rendaEstMes),
      renda_mes_rf: rendaRF, renda_passiva_total: r2(rendaTotal),
      taxa_rf_liquida: r2(matrizDe(input.matriz).taxa_rf_anual * (1 - matrizDe(input.matriz).ir_rf / 100)),
      renda_12m_recebida: r2(recebida12),
      renda_referencia: r2(rendaRef),
      dy_carteira: investido ? r2(rendaEstMes * 12 / investido * 100) : 0,
      dy_consolidado: investido + rf ? r2(rendaTotal * 12 / (investido + rf) * 100) : 0,
    },
    missao: {
      meta_mensal: MZ.meta_mensal, patrimonio_alvo: r2(MZ.meta_mensal * 12 / (MZ.dy_alvo / 100)), dy_alvo: MZ.dy_alvo,
      progresso_meta: r2(rendaRef / MZ.meta_mensal * 100),
      proximo_marco: proxMarco,
      progresso_marco: r2(rendaRef / proxMarco * 100),
      falta_marco: r2(proxMarco - rendaRef),
      maior_posicao: maior ? { ticker: maior.ticker, peso: maior.peso, teto: input.missao.teto_concentracao } : null,
      em_ataque: linhas.filter(l => l.zona === 'ataque').length,
      fase: fase ? { id: fase.id, nome: fase.nome } : null,
    },
    posicoes: linhas,
    calendario: porMes,
    matriz: { ...matriz, regras: MZ },
    plano: ordemAporte(posM, caixa, rf, 0, MZ, precos),
    roteiro, oportunidades: mesa, dados_mercado: dadosMercado, proventos_pendentes: proventosPendentes, proventos_possiveis: proventosPossiveis,
    ordem_mensal: ordemMensal,
    baldes: bal,
    fila_compra: filaCompleta(posM, caixa, rf, MZ, ordemMensal, precos),
    radar: radarEscala(rendaRef, MZ, input.aporte_mensal, investido ? rendaEstMes * 12 / investido * 100 : 0)
      .map((r, i) => ({ ...r, meses: proj.marcos.base[i]?.meses ?? null, meses_aporte_dobrado: proj.marcos.aporte_dobrado[i]?.meses ?? null, meses_estrategia: proj.marcos.estrategia?.[i]?.meses ?? null })),
    projecao: proj, bola_de_neve: bolaFinal,
    aporte_plano: { ...plano, alvoDe: undefined },
    alertas,
  };
}

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * Roteiro dos próximos meses calculado, não escrito à mão: a cada mês entra o aporte (ritmo real), o motor de ordem
 * decide a compra com a matriz atual e os preços de hoje, a sobra vai para RF, e os proventos do mês são reinvestidos.
 * Não projeta valorização nem queda: é o caminho "a preços de hoje", refeito a cada abertura do app.
 */
export function roteiroDinamico(pos0: PosicaoM[], caixa0: number, rf0: number, aporte: number, m: Matriz, precos: Record<string, number>, agora: Date, meses = 12) {
  const pos = pos0.map(p => ({ ...p }));
  const rendaCota: Record<string, number> = {};
  for (const p of pos0) rendaCota[p.ticker] = p.qtd > 0 ? (p.renda_mes ?? 0) / p.qtd : 0;
  let caixa = caixa0, rf = rf0;
  const linhas: { mes: number; rotulo: string; compras: string; meta_patrimonio: number; meta_renda: number; renda_fixa: number }[] = [];
  for (let i = 1; i <= meses; i++) {
    const renda = pos.reduce((s0, p) => s0 + p.qtd * (rendaCota[p.ticker] ?? 0), 0);
    const entra = aporte + renda;                          // proventos do mês reinvestidos junto com o aporte
    const o = ordemAporte(pos, caixa, rf, entra, m, precos);
    let gasto = 0; const partes: string[] = [];
    if (o.compra) {
      let p = pos.find(x => x.ticker === o.compra!.ticker);
      if (!p) { p = { ticker: o.compra.ticker, valor: 0, preco: o.compra.preco, preco_medio: o.compra.preco, var_dia: 0, qtd: 0, renda_mes: 0 }; pos.push(p); }
      p.preco_medio = (p.preco_medio * p.qtd + o.compra.valor) / (p.qtd + o.compra.qtd);
      p.qtd += o.compra.qtd; p.valor = r2(p.qtd * p.preco); p.var_dia = 0;
      gasto = o.compra.valor; partes.push(`${o.compra.qtd} × ${o.compra.ticker}`);
    }
    const paraRf = r2(o.renda_fixa);   // já inclui o troco (sobra_para_rf)
    const usado = r2(gasto + paraRf);
    caixa = r2(Math.max(0, caixa + entra - usado));      // o que não foi usado fica no caixa da corretora
    rf = r2(rf + paraRf);
    if (paraRf >= 1) partes.push(`RF ${paraRf.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`);
    const d = new Date(agora.getFullYear(), agora.getMonth() + i - 1, 1);
    const pat = pos.reduce((s0, p) => s0 + p.valor, 0) + caixa + rf;
    linhas.push({ mes: i, rotulo: `${MESES_CURTOS[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`, compras: partes.join(' + ') || 'tudo em caixa', meta_patrimonio: r2(pat),
      meta_renda: r2(pos.reduce((s0, p) => s0 + p.qtd * (rendaCota[p.ticker] ?? 0), 0)), renda_fixa: r2(rf) });
  }
  return { aporte_mensal: r2(aporte), meses: linhas };
}
