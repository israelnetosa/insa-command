// Escrivão pelo extrato: cada movimento do banco é identificado e lançado como o que é.
// Regra do dono (26/12/2026): "a app tem que lançar tudo de acordo com os movimentos do banco". Nada é deduzido da
// diferença de saldo e nenhum dinheiro vira aporte por omissão: o que não é identificado espera o Comandante.
//
// Fontes (Open Finance, só leitura):
//   · extrato da conta: diz QUANTO e QUANDO o dinheiro entrou ou saiu (Pix, aplicação, resgate, ordem de compra, troco);
//   · movimentos de cada ativo: dizem DE QUEM é (rendimento do ativo X, compra de N cotas a tal preço).
// O lançamento nasce do extrato; o ativo vem da segunda fonte. O que ainda está incompleto no banco aguarda alguns dias.
import { reconhecerProvento, type Lanc, type Possivel } from './automatico.ts';

export interface Mov { id: string; data: string; valor: number; descricao: string; operacao: string | null; status?: string | null }
export interface MovAtivo { id?: string | null; ticker: string; tipo: string | null; data: string | null; quantidade: number | null; preco: number | null; valor: number | null }
export interface NoRazao { id: number; data: string; tipo: string; ticker?: string | null; qtd?: number | null; preco?: number | null; valor?: number | null; custos?: number | null; anulado?: number | boolean | null }
export interface Opcao { rotulo: string; lancamentos: Lanc[] }
export interface LoteExtrato { texto: string; lancamentos: Lanc[]; auto: boolean; motivo?: string; movs: string[]; inv: string[]; opcoes?: Opcao[] }
/** O que já foi tratado. Guarda também data e valor: se o banco trocar os identificadores, nada entra duas vezes. */
export interface Memoria { vistos: { id: string; data: string; valor: number; classe: Classe }[]; inv: string[]; ligados: number[]; espera: Record<string, string> }
export type Classe = 'deposito' | 'resgate' | 'aplicacao' | 'ordem' | 'troco' | 'credito_inv' | 'cartao' | 'saida' | 'taxa' | 'desconhecido';

export const LIMITES = { valor_max: 5000, por_dia: 20, tolerancia: 1, espera_dias: 4, centavos: 0.1 };

const r2 = (x: number) => Math.round(x * 100) / 100;
const brl = (x: number) => x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const br = (d: string) => d.split('-').reverse().join('/');
const dias = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 864e5;
const soma = <T>(l: T[], f: (x: T) => number) => r2(l.reduce((s, x) => s + f(x), 0));
const COMPRA = /BUY|COMPRA/i, VENDA = /SELL|VENDA/i, RENDA = /INTEREST|DIVIDEND|JCP|JUROS|RENDIMENTO|PROVENTO/i;

/** O que é este movimento, pela descrição e pelo tipo de operação que o banco informa. */
export function classificar(m: Pick<Mov, 'valor' | 'descricao' | 'operacao'>): Classe {
  const d = m.descricao.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (m.valor > 0) {
    if (/^(transferencia recebida|deposito recebido|pix recebido)/.test(d)) return 'deposito';
    if (/^resgate/.test(d)) return 'resgate';
    if (/^valor recebido de investimentos/.test(d) && m.operacao === 'OUTROS') return 'troco';
    if (/^(valor recebido|dinheiro resgatado) de .*investimentos/.test(d)) return 'credito_inv';
    if (/^valor adicionado na conta por cartao/.test(d)) return 'cartao';
    return 'desconhecido';
  }
  if (/^compra de (renda variavel|fii|acoes|etf|bdr)/.test(d)) return 'ordem';
  if (/^aplicacao/.test(d)) return 'aplicacao';
  if (/^(tarifa|taxa|iof|imposto)/.test(d)) return 'taxa';
  if (/^(transferencia enviada|pix enviado|pagamento|parcela|saque|compra no debito|boleto)/.test(d)) return 'saida';
  return 'desconhecido';
}

/** Efeito de um lançamento no caixa. */
export function efeito(l: Pick<Lanc, 'tipo' | 'qtd' | 'preco' | 'valor' | 'custos'>): number {
  const bruto = (l.qtd ?? 0) * (l.preco ?? 0), c = l.custos ?? 0, v = l.valor ?? 0;
  switch (l.tipo) {
    case 'compra': return r2(-bruto - c);
    case 'venda': return r2(bruto - c);
    case 'aporte': case 'provento': case 'resgate_rf': case 'ajuste_caixa': return r2(v);
    case 'retirada': case 'taxa': case 'aplicacao_rf': return r2(-v);
    default: return 0;
  }
}

export const chaveAtivo = (m: MovAtivo) => m.id ? String(m.id) : `${m.ticker}|${m.tipo}|${m.data}|${m.quantidade ?? ''}|${m.valor ?? ''}`;

/** Movimentos ainda não tratados: pelo identificador e, se ele mudou, pela contagem de iguais (mesma data e valor). */
export function novos(movs: Mov[], mem: Pick<Memoria, 'vistos'>): Mov[] {
  const ids = new Set(mem.vistos.map(v => v.id));
  const k = (x: { data: string; valor: number }) => `${x.data}|${x.valor.toFixed(2)}`;
  const conta = (l: { data: string; valor: number }[]) => l.reduce((a, x) => a.set(k(x), (a.get(k(x)) ?? 0) + 1), new Map<string, number>());
  const total = conta(movs), tratados = conta(mem.vistos), saiu = new Map<string, number>();
  return movs.filter(m => {
    if (ids.has(m.id) || m.status === 'PENDING') return false;
    const n = saiu.get(k(m)) ?? 0;
    if (n >= (total.get(k(m)) ?? 0) - (tratados.get(k(m)) ?? 0)) return false;
    saiu.set(k(m), n + 1);
    return true;
  });
}

/** Melhor combinação de até `max` itens; `nota` devolve null quando não serve e, quanto menor, melhor. */
function combinar<T>(itens: T[], max: number, nota: (l: T[]) => number | null): T[] | null {
  let melhor: T[] | null = null, n0 = Infinity;
  const anda = (i: number, l: T[]) => {
    if (l.length) { const n = nota(l); if (n != null && n < n0 - 1e-9) { n0 = n; melhor = l; } }
    if (l.length < max) for (let j = i; j < itens.length; j++) anda(j + 1, [...l, itens[j]]);
  };
  anda(0, []);
  return melhor;
}

const TIPOS_DA: Record<Classe, string[]> = {
  deposito: ['aporte'], resgate: ['resgate_rf'], aplicacao: ['aplicacao_rf'], ordem: ['compra'], troco: ['ajuste_caixa', 'venda'], credito_inv: ['provento', 'ajuste_caixa', 'venda'],
  cartao: ['aporte'], saida: ['retirada', 'taxa'], taxa: ['taxa', 'retirada'], desconhecido: [],
};

/** Lançamentos do razão que já registram este movimento (feitos à mão ou confirmados): de 1 a 3 do mesmo tipo que somem o valor. */
export function jaLancado(m: Mov, razao: NoRazao[]): NoRazao[] | null {
  const perto = razao.filter(x => Math.abs(dias(x.data, m.data)) <= 5 && efeito(x) * m.valor > 0);
  const doTipo = perto.filter(x => TIPOS_DA[classificar(m)].includes(x.tipo));
  const exato = (l: NoRazao[]) => { const d = Math.abs(soma(l, efeito) - m.valor); return d <= 0.011 && l.every(x => x.tipo === l[0].tipo) ? l.length + d : null; };
  return combinar(doTipo, 3, exato) ?? combinar(perto, 1, exato);
}

/** Primeira leitura: o razão já reflete o banco até `ate`. Marca o que passou e liga cada movimento ao seu lançamento. */
export function memoriaInicial(movs: Mov[], ativos: MovAtivo[], razao: NoRazao[], ate: string): Memoria {
  const livres = razao.filter(x => !x.anulado), ligados: number[] = [];
  const antigos = movs.filter(m => m.data <= ate && m.status !== 'PENDING');
  for (const m of antigos) for (const x of jaLancado(m, livres.filter(l => !ligados.includes(l.id))) ?? []) ligados.push(x.id);
  return { vistos: antigos.map(m => ({ id: m.id, data: m.data, valor: m.valor, classe: classificar(m) })), inv: ativos.filter(a => a.data && a.data <= ate).map(chaveAtivo), ligados, espera: {} };
}

export interface Entrada {
  hoje: string; movs: Mov[]; ativos: MovAtivo[]; razao: NoRazao[]; memoria: Memoria;
  linhas: { ticker: string; status: string; app: { qtd: number } | null; banco: { qtd: number | null; cotacao?: number | null } | null }[];
  precos: Record<string, number>; conhecidos: string[]; fiis: string[]; eventos: Record<string, string[]>;
  caixa_app: number; caixa_banco: number | null; rf: { app: number; banco: number } | null;
  possiveis: Possivel[]; ja_hoje?: number;
}

/** Identifica cada movimento novo do banco. Devolve o que lançar, o que espera o Comandante e o que o banco ainda não completou. */
export function lerMovimentos(e: Entrada): { lotes: LoteExtrato[]; aguardando: string[]; memoria: Memoria; sobra: number } {
  const T = LIMITES.tolerancia;
  const mem: Memoria = { vistos: [...e.memoria.vistos], inv: [...e.memoria.inv], ligados: [...e.memoria.ligados], espera: {} };
  const lotes: LoteExtrato[] = [], aguardando: string[] = [];
  let restam = novos(e.movs, mem);
  let emEspera = 0;                                                  // dinheiro de movimentos que o app ainda não lançou
  const cls = new Map(restam.map(m => [m.id, classificar(m)]));
  const de = (...c: Classe[]) => restam.filter(m => c.includes(cls.get(m.id)!));
  const tira = (l: Mov[]) => { restam = restam.filter(m => !l.includes(m)); };
  const visto = (l: Mov[]) => { mem.vistos.push(...l.map(m => ({ id: m.id, data: m.data, valor: m.valor, classe: cls.get(m.id)! }))); tira(l); };
  const razao = () => e.razao.filter(x => !x.anulado && !mem.ligados.includes(x.id));
  const lote = (l: Omit<LoteExtrato, 'auto' | 'inv'> & { inv?: string[] }) => { lotes.push({ inv: [], ...l, auto: !l.motivo }); };
  /** Há quantos dias isto está sem explicação (desde a primeira leitura em que apareceu). */
  const esperou = (chave: string) => { mem.espera[chave] = e.memoria.espera[chave] ?? e.hoje; return dias(mem.espera[chave], e.hoje) >= LIMITES.espera_dias; };
  const aguarda = (l: Mov[], texto: string) => { emEspera = r2(emEspera + soma(l, m => m.valor)); aguardando.push(texto); tira(l); };
  const tickers = [...new Set(e.linhas.filter(l => (l.app?.qtd ?? 0) > 0 || (l.banco?.qtd ?? 0) > 0).map(l => l.ticker))];
  const provento = (ticker: string, valor: number, data: string, nota: string): Lanc => ({ tipo: 'provento', data, ticker, valor, subtipo: e.fiis.includes(ticker) ? 'rendimento' : null, nota });
  const opcoes = (valor: number, data: string, nota: string): Opcao[] => {
    const um = (rotulo: string, l: Omit<Lanc, 'data' | 'nota'>): Opcao => ({ rotulo, lancamentos: [{ ...l, data, nota: `${nota} (confirmado pelo Comandante)` }] });
    const v = Math.abs(valor);
    return valor > 0 ? [...tickers.map(t => um(`Rendimento de ${t}`, { tipo: 'provento', ticker: t, valor: v })), um('Aporte (dinheiro meu)', { tipo: 'aporte', valor: v }),
        um('Resgate de renda fixa', { tipo: 'resgate_rf', valor: v }), um('Outro: só acertar o caixa', { tipo: 'ajuste_caixa', valor: v })]
      : [um('Retirada (uso pessoal)', { tipo: 'retirada', valor: v }), um('Taxa ou imposto', { tipo: 'taxa', valor: v }),
        um('Aplicação em renda fixa', { tipo: 'aplicacao_rf', valor: v }), um('Outro: só acertar o caixa', { tipo: 'ajuste_caixa', valor: -v })];
  };
  const duvida = (m: Mov, motivo: string) => {
    lote({ texto: `${m.valor > 0 ? 'Entraram' : 'Saíram'} ${brl(Math.abs(m.valor))} em ${br(m.data)}: “${m.descricao.split('|')[0].trim().slice(0, 60)}”`, lancamentos: [], movs: [m.id], motivo, opcoes: opcoes(m.valor, m.data, `Movimento do Nubank de ${br(m.data)}`) });
    emEspera = r2(emEspera + m.valor); tira([m]);
  };

  // 1) já está no razão (lançado à mão ou confirmado no Cockpit): só liga o movimento ao lançamento
  for (const m of [...restam]) {
    if (!restam.includes(m)) continue;
    if (cls.get(m.id) === 'ordem') {
      // a ordem reserva um valor maior e o banco devolve o troco: compara com o custo da compra registrada
      const c = razao().filter(x => x.tipo === 'compra' && Math.abs(dias(x.data, m.data)) <= 5)
        .map(x => ({ x, f: -m.valor / -efeito(x) })).filter(o => o.f >= 0.995 && o.f <= 1.06).sort((a, b) => a.f - b.f)[0];
      if (!c) continue;
      const falta = r2(-m.valor + efeito(c.x));
      const troco = de('troco').filter(t => dias(m.data, t.data) >= 0 && dias(m.data, t.data) <= 5 && Math.abs(falta - t.valor) < Math.abs(falta)).sort((a, b) => Math.abs(falta - a.valor) - Math.abs(falta - b.valor))[0];
      mem.ligados.push(c.x.id); visto(troco ? [m, troco] : [m]);
      continue;
    }
    const x = jaLancado(m, razao());
    if (x) { mem.ligados.push(...x.map(y => y.id)); visto([m]); }
  }

  // 2) ordem cancelada (o banco devolve tudo) e dinheiro do cartão que só passou pela conta: não mexem na carteira
  for (const [entra, sai] of [['troco', 'ordem'], ['cartao', 'saida']] as [Classe, Classe][])
    for (const s of de(sai)) {
      const v = de(entra).find(t => r2(t.valor + s.valor) === 0 && Math.abs(dias(s.data, t.data)) <= (entra === 'troco' ? 5 : 1));
      if (v) visto([s, v]);
    }

  // 3) compras e vendas: as cotas que mudaram no banco + a negociação do ativo + o dinheiro que saiu ou entrou na conta
  const usados = () => new Set([...mem.inv, ...lotes.flatMap(l => l.inv)]);
  const pernas = e.linhas.map(l => ({ l, dq: r2((l.banco?.qtd ?? 0) - (l.app?.qtd ?? 0)) }))
    .filter(p => ['quantidade', 'so_no_banco', 'so_no_app'].includes(p.l.status) && Math.abs(p.dq) >= 1e-6)
    .map(({ l, dq }) => {
      // da mais nova para a mais antiga, até somar exatamente as cotas que mudaram
      const livres = e.ativos.filter(a => a.ticker === l.ticker && a.data && (a.quantidade ?? 0) > 0 && (dq > 0 ? COMPRA : VENDA).test(a.tipo ?? '') && !usados().has(chaveAtivo(a)))
        .sort((a, b) => b.data!.localeCompare(a.data!));
      const negs: MovAtivo[] = []; let q = 0;
      for (const a of livres) { if (q >= Math.abs(dq) - 1e-6) break; negs.push(a); q = r2(q + a.quantidade!); }
      const real = Math.abs(q - Math.abs(dq)) < 1e-6;
      const preco = (a: MovAtivo) => r2(a.preco ?? (a.valor ?? 0) / a.quantidade!);
      const custo = real ? soma(negs, a => a.quantidade! * preco(a)) : r2(Math.abs(dq) * (l.banco?.cotacao || e.precos[l.ticker] || 0));
      return { t: l.ticker, dq, negs: real ? negs.reverse() : [], preco, custo };
    }).sort((a, b) => Number(b.negs.length > 0) - Number(a.negs.length > 0) || b.custo - a.custo);
  for (const p of pernas) {
    const motivos: string[] = [];
    if (!e.conhecidos.includes(p.t)) motivos.push(`${p.t} não está na carteira nem na matriz`);
    if ((e.eventos[p.t] ?? []).length) motivos.push(`${p.t} teve desdobramento ou bonificação em ${br(e.eventos[p.t][0])}: mais cotas não quer dizer compra`);
    const compra = p.dq > 0, real = p.negs.length > 0, n = Math.abs(p.dq);
    const [min, max] = compra ? (real ? [0.995, 1.06] : [0.9, 1.12]) : (real ? [0.97, 1.005] : [0.9, 1.1]);
    const perto = (m: Mov) => !real || Math.abs(dias(p.negs[0].data!, m.data)) <= 7;
    const din = p.custo > 0 ? combinar(de(...(compra ? ['ordem'] : ['troco', 'credito_inv', 'desconhecido']) as Classe[]).filter(perto).filter(m => compra || m.valor > 0), 3, l => {
      const f = Math.abs(soma(l, m => m.valor)) / p.custo;
      return f >= min && f <= max ? Math.abs(f - 1) + l.length * 0.001 : null;
    }) : null;
    const texto = `${p.t}: ${compra ? 'compra' : 'venda'} de ${n}`;
    if (!din) {
      if (!esperou(`cotas:${p.t}:${p.dq}`) && !motivos.length) { aguardando.push(`${texto}: o banco mostra as cotas, falta o movimento do dinheiro`); continue; }
      if (!(p.custo > 0)) { lote({ texto, lancamentos: [], movs: [], motivo: [...motivos, 'sem preço para registrar'].join('; ') }); continue; }
      const nota = `${compra ? 'Compra' : 'Venda'} vista nas cotas do Nubank, sem o movimento do dinheiro no extrato`;
      lote({ texto, movs: [], motivo: [...motivos, real ? 'o dinheiro não aparece no extrato' : 'o banco não informou o preço: valor estimado pela cotação'].join('; '), inv: p.negs.map(chaveAtivo),
        lancamentos: real ? p.negs.map(a => ({ tipo: compra ? 'compra' : 'venda', data: a.data!, ticker: p.t, qtd: a.quantidade!, preco: p.preco(a), custos: 0, nota }))
          : [{ tipo: compra ? 'compra' : 'venda', data: e.hoje, ticker: p.t, qtd: n, preco: r2(p.custo / n), custos: 0, estimado: true, nota }] });
      continue;
    }
    // troco: com preço real, o que deixa o total mais perto do custo; sem ele, o maior que ainda cabe na ordem
    const saiu = Math.abs(soma(din, m => m.valor)), ate = din.map(m => m.data).sort().at(-1)!;
    const trocos = compra ? de('troco').filter(t => dias(din[0].data, t.data) >= 0 && dias(ate, t.data) <= 5 && t.valor <= saiu * 0.1) : [];
    const sobra = r2(saiu - p.custo);
    const troco = real ? combinar(trocos, 2, l => { const d = Math.abs(sobra - soma(l, t => t.valor)); return d < Math.abs(sobra) ? d : null; })
      : trocos.sort((a, b) => b.valor - a.valor).slice(0, de('ordem').length > din.length ? din.length : 3);   // outra ordem em aberto: um troco para cada
    const movs = [...din, ...(troco ?? [])], total = Math.abs(soma(movs, m => m.valor));
    const nota = `Automático: ${compra ? 'compra' : 'venda'} do extrato do Nubank de ${br(din[0].data)}`;
    const lanc: Lanc[] = [];
    if (real) {
      const dif = r2(compra ? total - p.custo : p.custo - total);       // taxas de bolsa e liquidação
      for (const [i, a] of p.negs.entries()) lanc.push({ tipo: compra ? 'compra' : 'venda', data: a.data!, ticker: p.t, qtd: a.quantidade!, preco: p.preco(a), custos: i === p.negs.length - 1 && dif > 0 ? dif : 0, nota });
      if (dif < 0) lanc.push({ tipo: 'ajuste_caixa', data: ate, valor: -dif, nota: `Automático: centavos da ${compra ? 'compra' : 'venda'} de ${p.t}` });
      if (Math.abs(dif) > Math.max(T, p.custo * 0.015)) motivos.push(`o dinheiro (${brl(total)}) e a negociação (${brl(p.custo)}) não fecham`);
    } else {
      const preco = compra ? Math.floor(total / n * 100 + 1e-6) / 100 : Math.ceil(total / n * 100 - 1e-6) / 100;
      lanc.push({ tipo: compra ? 'compra' : 'venda', data: din[0].data, ticker: p.t, qtd: n, preco, custos: Math.abs(r2(total - n * preco)), nota: `${nota}; preço pelo valor movimentado na conta` });
      if (!compra) motivos.push('o banco ainda não informou a negociação: confirme a venda');
    }
    lote({ texto: `${texto} por ${brl(total)}`, lancamentos: lanc, movs: movs.map(m => m.id), inv: p.negs.map(chaveAtivo), motivo: motivos.join('; ') || undefined });
    tira(movs);
  }
  // ordem sem cotas novas: o banco leva 1 ou 2 dias para mostrar a posição
  const ordens = de('ordem'), abertas = ordens.filter(m => dias(m.data, e.hoje) <= LIMITES.espera_dias);
  for (const m of ordens) if (abertas.includes(m)) aguarda([m], `ordem de compra de ${brl(-m.valor)} em ${br(m.data)}: aguardando as cotas aparecerem no banco`);
    else duvida(m, 'ordem de compra sem cotas novas no banco');
  const recente = (m: Mov) => [...mem.vistos.filter(v => v.classe === 'ordem'), ...e.movs.filter(x => lotes.some(l => l.movs.includes(x.id)) && classificar(x) === 'ordem')]
    .some(o => dias(o.data, m.data) >= 0 && dias(o.data, m.data) <= 7 && m.valor <= Math.max(LIMITES.centavos, -o.valor * 0.1));
  const ajuste = (m: Mov, valor: number): Lanc => ({ tipo: 'ajuste_caixa', data: m.data, valor, nota: 'Automático: troco de ordem de compra devolvido pelo Nubank' });
  for (const m of de('troco')) {
    if (abertas.length) aguarda([m], `troco de ordem de ${brl(m.valor)} em ${br(m.data)}`);
    else if (recente(m)) { lote({ texto: `troco de ordem de compra: ${brl(m.valor)}`, lancamentos: [ajuste(m, m.valor)], movs: [m.id] }); tira([m]); }
    else duvida(m, 'devolução dos investimentos sem uma ordem correspondente');
  }

  // 4) dinheiro que veio dos investimentos: é rendimento, e o banco diz de qual ativo
  for (const m of de('credito_inv')) {
    const livres = e.ativos.filter(a => a.data && (a.valor ?? 0) > 0 && RENDA.test(a.tipo ?? '') && !usados().has(chaveAtivo(a)) && dias(a.data, m.data) >= -3 && dias(a.data, m.data) <= 10);
    const pagos = combinar(livres, 4, l => { const d = r2(m.valor - soma(l, a => a.valor!)); return d >= -0.011 && d <= LIMITES.centavos + 0.001 ? Math.abs(d) + l.length * 0.0001 : null; });
    if (pagos) {
      const lanc: Lanc[] = [];
      for (const a of pagos) {
        const feito = razao().find(x => x.tipo === 'provento' && x.ticker === a.ticker && Math.abs((x.valor ?? 0) - a.valor!) <= 0.02 && Math.abs(dias(x.data, m.data)) <= 10);
        if (feito) mem.ligados.push(feito.id); else lanc.push(provento(a.ticker, r2(a.valor!), m.data, `Automático: rendimento de ${a.ticker} informado pelo Nubank`));
      }
      const resto = r2(m.valor - soma(pagos, a => a.valor!));
      if (resto > 0) lanc.push(ajuste(m, resto));
      const inv = pagos.map(chaveAtivo);
      if (lanc.length) { lote({ texto: pagos.map(a => `${a.ticker}: rendimento de ${brl(a.valor!)}`).join(' · '), lancamentos: lanc, movs: [m.id], inv }); tira([m]); }
      else { mem.inv.push(...inv); visto([m]); }
      continue;
    }
    if (m.valor <= LIMITES.centavos + 0.001 && recente(m)) { lote({ texto: `troco de ordem de compra: ${brl(m.valor)}`, lancamentos: [ajuste(m, m.valor)], movs: [m.id] }); tira([m]); continue; }
    // o banco nem sempre lista o rendimento no ativo: espera uns dias e depois compara com cotas × provento anunciado
    if (dias(m.data, e.hoje) < LIMITES.espera_dias) { aguarda([m], `rendimento de ${brl(m.valor)} em ${br(m.data)}: aguardando o banco dizer de qual ativo`); continue; }
    const achados = m.valor > LIMITES.centavos ? reconhecerProvento(m.valor, e.possiveis) : [];
    if (achados.length === 1) {
      lote({ texto: achados[0].map(p => `${p.ticker}: rendimento de ${brl(p.valor)}`).join(' · '), movs: [m.id],
        lancamentos: achados[0].map(p => provento(p.ticker, p.valor, m.data, 'Automático: crédito dos investimentos, igual ao provento pelas suas cotas na data-com')) });
      tira([m]);
    } else duvida(m, achados.length ? `pode ser rendimento de ${achados.map(a => a.map(p => p.ticker).join(' + ')).join(' ou de ')}: escolha qual` : 'veio dos investimentos, mas o banco não disse de qual ativo');
  }

  // 5) renda fixa, depósitos, saídas e taxas: a descrição do banco já diz o que é
  let rfApp = e.rf?.app ?? 0;
  for (const m of de('aplicacao', 'resgate', 'deposito', 'taxa', 'saida')) {
    const c = cls.get(m.id)!, v = Math.abs(m.valor), quando = br(m.data);
    if (c === 'saida') {
      lote({ texto: `Saíram ${brl(v)} em ${quando}: “${m.descricao.split('|')[0].trim().slice(0, 60)}”`, movs: [m.id], motivo: 'retirada nunca entra sozinha: confirme que saiu da carteira',
        lancamentos: [{ tipo: 'retirada', data: m.data, valor: v, nota: `Saída do extrato do Nubank de ${quando} (confirmada pelo Comandante)` }] });
    } else if (c === 'resgate') {
      const falta = r2(v - rfApp);                                    // resgate total traz junto o rendimento que faltava registrar
      const antes: Lanc[] = falta > 0 ? [{ tipo: 'rendimento_rf', data: m.data, valor: falta, nota: 'Automático: rendimento recebido no resgate' }] : [];
      rfApp = r2(rfApp + Math.max(0, falta) - v);
      lote({ texto: `resgate de ${brl(v)} da renda fixa`, movs: [m.id], lancamentos: [...antes, { tipo: 'resgate_rf', data: m.data, valor: v, nota: `Automático: resgate do extrato do Nubank de ${quando}` }],
        motivo: falta > Math.max(5, v * 0.15) ? 'o resgate é maior que a renda fixa registrada' : undefined });
    } else if (c === 'aplicacao') {
      rfApp = r2(rfApp + v);
      lote({ texto: `aplicação de ${brl(v)} em renda fixa`, movs: [m.id], lancamentos: [{ tipo: 'aplicacao_rf', data: m.data, valor: v, nota: `Automático: aplicação do extrato do Nubank de ${quando}` }] });
    } else if (c === 'taxa') lote({ texto: `taxa de ${brl(v)}`, movs: [m.id], lancamentos: [{ tipo: 'taxa', data: m.data, valor: v, nota: `Automático: taxa do extrato do Nubank de ${quando}` }] });
    else lote({ texto: `aporte de ${brl(v)}`, movs: [m.id], lancamentos: [{ tipo: 'aporte', data: m.data, valor: v, nota: `Automático: transferência recebida no Nubank em ${quando}` }] });
    tira([m]);
  }
  for (const m of [...restam]) duvida(m, 'movimento não identificado: diga o que foi');

  // 6) prova dos nove: renda fixa e caixa têm de fechar com o banco. O que não fecha é avisado, nunca deduzido
  let fora = 0;
  if (e.rf) {
    const d = r2(e.rf.banco - rfApp);
    if (Math.abs(d) > T && Math.abs(d) <= Math.max(5, rfApp * 0.03))
      lote({ texto: `renda fixa ${d > 0 ? '+' : ''}${brl(d)} de rendimento`, movs: [], lancamentos: [{ tipo: 'rendimento_rf', data: e.hoje, valor: d, nota: `Automático: renda fixa igualada ao Nubank (${brl(e.rf.banco)})` }] });
    else if (Math.abs(d) > T) fora = d;
  }
  let sobra = 0;
  const dif = e.caixa_banco == null ? 0 : r2(e.caixa_banco - e.caixa_app - soma(lotes.flatMap(l => l.lancamentos), efeito) - emEspera);
  const caixa = r2(dif + fora);                                       // resgate não listado põe dinheiro no caixa; aplicação tira
  if (!fora && Math.abs(dif) <= T) sobra = dif;
  else {
    const oque = [fora ? `a renda fixa ${fora > 0 ? 'subiu' : 'caiu'} ${brl(Math.abs(fora))}` : '', Math.abs(caixa) > T ? `${caixa > 0 ? 'entraram' : 'saíram'} ${brl(Math.abs(caixa))}${fora ? '' : ' na conta'}` : ''].filter(Boolean).join(' e ');
    if (!esperou(`saldo:${Math.round(fora)}:${Math.round(caixa)}`)) aguardando.push(`${oque}: o saldo mudou, o extrato ainda não mostra o movimento`);
    else {
      const nota = 'Diferença de saldo no Nubank sem movimento no extrato (confirmada pelo Comandante)';
      const rf: Lanc[] = fora ? [{ tipo: fora > 0 ? 'aplicacao_rf' : 'resgate_rf', data: e.hoje, valor: Math.abs(fora), nota }] : [];
      const resto = Math.abs(caixa) > T ? opcoes(caixa, e.hoje, 'Diferença de saldo no Nubank sem movimento no extrato').map(o => ({ ...o, lancamentos: [...rf, ...o.lancamentos] })) : undefined;
      lote({ texto: `${oque[0].toUpperCase()}${oque.slice(1)}`, movs: [], lancamentos: resto ? [] : rf, opcoes: resto, motivo: 'o saldo mudou e o extrato do banco não mostra o movimento' });
    }
  }

  // freio de segurança
  let n = e.ja_hoje ?? 0;
  for (const l of lotes) {
    if (!l.auto) continue;
    n += l.lancamentos.length;
    if (l.lancamentos.some(x => Math.abs(x.valor ?? (x.qtd ?? 0) * (x.preco ?? 0)) > LIMITES.valor_max)) l.motivo = `lançamento acima de ${brl(LIMITES.valor_max)} (freio de segurança)`;
    else if (n > LIMITES.por_dia) l.motivo = `mais de ${LIMITES.por_dia} lançamentos no dia (freio de segurança)`;
    l.auto = !l.motivo;
  }
  const corte = new Date(Date.parse(e.hoje) - 90 * 864e5).toISOString().slice(0, 10);
  mem.vistos = mem.vistos.filter(v => v.data >= corte);
  return { lotes, aguardando, memoria: mem, sobra };
}

/** Um lote entrou no razão: marca os seus movimentos como tratados. */
export function registrar(mem: Memoria, l: LoteExtrato, ids: number[], movs: Mov[]) {
  mem.vistos.push(...movs.filter(m => l.movs.includes(m.id)).map(m => ({ id: m.id, data: m.data, valor: m.valor, classe: classificar(m) })));
  mem.inv.push(...l.inv); mem.ligados.push(...ids);
}
