// Escrivão automático: o banco é a única fonte que o dono alimenta. Este módulo decide, a partir da
// conferência com o Nubank (Open Finance, só leitura), o que pode entrar no razão SOZINHO e o que espera um toque.
// Regra do dono (22/12/2026): o inequívoco entra sozinho, fica no resumo do dia e pode ser desfeito por 30 dias;
// o ambíguo vira pendência com a correção pronta. Nunca envia ordens; só registra o que o banco já mostra.
//
// Inequívoco = o caixa fecha com o banco (tolerância de R$ 1) depois de explicar tudo, o ativo já é conhecido
// (carteira ou matriz), não há desdobramento/bonificação recente, e o lote passa no freio (≤ R$ 5 mil por
// lançamento e ≤ 5 lançamentos por dia).

export interface Lanc { tipo: string; data: string; ticker?: string | null; qtd?: number | null; preco?: number | null; valor?: number | null; custos?: number | null; subtipo?: string | null; estimado?: boolean; nota: string }
export interface Lote { id: string; texto: string; lancamentos: Lanc[]; auto: boolean; motivo?: string }

export const FREIO = { valor_max: 5000, por_dia: 5, tolerancia: 1 };

const r2 = (x: number) => Math.round(x * 100) / 100;
const brl = (x: number) => x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const br = (d: string) => d.split('-').reverse().join('/');

interface MovBanco { tipo: string | null; sentido: string | null; data: string | null; quantidade: number | null; preco: number | null; valor: number | null; taxas?: any }

export interface Possivel { ticker: string; data_com: string; valor: number; fii: boolean }

// JCP chega com IR retido (17,5% desde 2026; 15% nos declarados antes): ações podem cair pelo bruto ou pelo líquido
const LIQUIDO = [1, 0.825, 0.85];
const CENTAVO = 0.0101;

/** O valor que entrou é provento de algum ativo? Bate (± 1 centavo) com um provento, ou com dois FIIs pagos no mesmo dia.
 *  Mais de uma explicação possível = ambíguo: quem decide é o Comandante. */
export function reconhecerProvento(valor: number, possiveis: Possivel[]): { ticker: string; valor: number; fii: boolean }[][] {
  const bate = (x: number) => Math.abs(x - valor) <= CENTAVO;
  const um = possiveis.filter(p => (p.fii ? [1] : LIQUIDO).some(k => bate(r2(p.valor * k)))).map(p => [{ ticker: p.ticker, valor, fii: p.fii }])
    .filter((a, i, l) => l.findIndex(b => b[0].ticker === a[0].ticker) === i);   // dois meses iguais do mesmo ativo não são dúvida
  if (um.length) return um;
  const fiis = possiveis.filter(p => p.fii);
  return fiis.flatMap((a, i) => fiis.slice(i + 1).filter(b => b.ticker !== a.ticker && bate(r2(a.valor + b.valor)))
    .map(b => [{ ticker: a.ticker, valor: a.valor, fii: true }, { ticker: b.ticker, valor: r2(valor - a.valor), fii: true }]));
}

export function decidir(e: {
  hoje: string;
  linhas: { ticker: string; status: string; app: { qtd: number } | null; banco: { qtd: number; cotacao?: number | null } | null }[];
  precos: Record<string, number>;                          // fechamento/cotação do app, por ticker
  movimentos_banco: Record<string, MovBanco[]>;            // negociações que o banco informa, por ticker
  ultima_data_app: Record<string, string>;                 // última data de lançamento do ticker no razão
  conhecidos: string[];                                    // tickers da carteira ou da matriz
  eventos: Record<string, string[]>;                       // desdobramentos/bonificações recentes (datas), por ticker
  caixa_app: number; caixa_banco: number | null;
  rf: { app: number; banco: number } | null;
  proventos: { ticker: string; pagamento: string; valor_estimado: number }[];
  proventos_possiveis?: Possivel[];                        // sem data de pagamento na fonte: reconhecidos pelo valor
  sobra_anterior?: number;                                 // centavos de diferença no caixa que já existiam na última conferência
  ja_hoje?: number;                                        // lançamentos automáticos já feitos hoje
}): { lotes: Lote[]; em_dia: boolean; sobra?: number } {
  const tol = FREIO.tolerancia;
  const lanc: Lanc[] = [];
  const bloqueios: string[] = [];
  const textos: string[] = [];
  let custoCompras = 0, receitaVendas = 0, estimadas: Lanc[] = [];

  // 1) negociações: quantidade diferente do banco
  for (const l of e.linhas) {
    if (!['quantidade', 'so_no_banco', 'so_no_app'].includes(l.status)) continue;
    const qa = l.app?.qtd ?? 0, qb = l.banco?.qtd ?? 0, dq = r2(qb - qa);
    if (Math.abs(dq) < 1e-6) continue;
    const t = l.ticker;
    if (!e.conhecidos.includes(t)) bloqueios.push(`${t} não está na carteira nem na matriz`);
    if ((e.eventos[t] ?? []).length) bloqueios.push(`${t} teve desdobramento ou bonificação em ${br(e.eventos[t][0])}: mais cotas não quer dizer compra`);
    // o banco às vezes informa a negociação (data, quantidade e preço reais): usa quando fecha com a diferença
    const desde = e.ultima_data_app[t] ?? '0000-00-00';
    const movs = (e.movimentos_banco[t] ?? []).filter(m => m.data && m.data > desde && (m.quantidade ?? 0) > 0 && /BUY|SELL|COMPRA|VENDA/i.test(`${m.tipo} ${m.sentido}`));
    const somaMov = r2(movs.reduce((s, m) => s + (/SELL|VENDA/i.test(`${m.tipo}`) ? -1 : 1) * (m.quantidade ?? 0), 0));
    if (movs.length && Math.abs(somaMov - dq) < 1e-6) {
      for (const m of movs) {
        const venda = /SELL|VENDA/i.test(`${m.tipo}`);
        const preco = r2(m.preco ?? ((m.valor ?? 0) / (m.quantidade || 1)));
        const custos = r2(Number(Array.isArray(m.taxas) ? m.taxas.reduce((s: number, x: any) => s + (Number(x?.value ?? x) || 0), 0) : m.taxas) || 0);
        const L: Lanc = { tipo: venda ? 'venda' : 'compra', data: m.data!, ticker: t, qtd: m.quantidade!, preco, custos, nota: `Automático: negociação informada pelo Nubank em ${br(m.data!)}` };
        lanc.push(L);
        if (venda) receitaVendas += m.quantidade! * preco - custos; else custoCompras += m.quantidade! * preco + custos;
      }
      textos.push(`${t}: ${dq > 0 ? 'compra' : 'venda'} de ${Math.abs(dq)} (dados do banco)`);
      continue;
    }
    if (dq < 0) bloqueios.push(`${t}: venda de ${Math.abs(dq)} sem a negociação informada pelo banco (venda é decisão, confirme)`);
    const preco = r2(l.banco?.cotacao || e.precos[t] || 0);
    if (!(preco > 0)) { bloqueios.push(`${t}: sem preço para registrar`); continue; }
    const L: Lanc = { tipo: dq > 0 ? 'compra' : 'venda', data: e.hoje, ticker: t, qtd: Math.abs(dq), preco, custos: 0, estimado: true,
      nota: `Automático: ${dq > 0 ? 'compra' : 'venda'} vista no Nubank; preço estimado pela cotação do dia` };
    lanc.push(L); estimadas.push(L);
    if (dq > 0) custoCompras += dq * preco; else receitaVendas += -dq * preco;
    textos.push(`${t}: ${dq > 0 ? 'compra' : 'venda'} de ${Math.abs(dq)} a ≈ ${brl(preco)}`);
  }

  // 2) proventos pagos pela empresa (B3) na posição da data-com
  let somaProv = 0;
  for (const p of e.proventos) {
    const v = r2(p.valor_estimado); if (!(v > 0)) continue;
    lanc.push({ tipo: 'provento', data: p.pagamento, ticker: p.ticker, valor: v, estimado: true, nota: 'Automático: provento pago pela empresa (B3), valor bruto pela posição na data-com' });
    somaProv += v; textos.push(`${p.ticker}: provento de ${brl(v)}`);
  }

  // 3) renda fixa: o saldo do banco prevalece; rendimento normal entra direto, movimento grande é aplicação/resgate
  let loteRF: Lote | null = null;
  let fluxoRF = 0;   // efeito no caixa: aplicação tira (−), resgate põe (+)
  if (e.rf && Math.abs(e.rf.banco - e.rf.app) > tol) {
    const d = r2(e.rf.banco - e.rf.app);
    const rendimentoNormal = Math.abs(d) <= Math.max(5, e.rf.app * 0.03);
    // rendimento não mexe no caixa: vai num lote próprio, que entra sozinho mesmo se o resto esperar o Comandante
    if (rendimentoNormal) loteRF = { id: `${e.hoje}:rf${d}`, texto: `renda fixa ${d > 0 ? '+' : ''}${brl(d)} de rendimento`, auto: true,
      lancamentos: [{ tipo: 'rendimento_rf', data: e.hoje, valor: d, nota: `Automático: renda fixa igualada ao Nubank (${brl(e.rf.banco)})` }] };
    else if (d > 0) { lanc.push({ tipo: 'aplicacao_rf', data: e.hoje, valor: d, nota: 'Automático: aplicação em renda fixa vista no Nubank' }); fluxoRF = -d; textos.push(`aplicação de ${brl(d)} em renda fixa`); }
    else { lanc.push({ tipo: 'resgate_rf', data: e.hoje, valor: -d, nota: 'Automático: resgate de renda fixa visto no Nubank' }); fluxoRF = -d; textos.push(`resgate de ${brl(-d)} da renda fixa`); }
  }

  // 4) caixa: o que sobra depois de explicar tudo. Sobra positiva = provento reconhecido pelo valor ou depósito (aporte);
  //    negativa = saída sem explicação.
  let sobra = 0;
  if (e.caixa_banco != null) {
    let r = r2(e.caixa_banco - (e.caixa_app - custoCompras + receitaVendas + somaProv + fluxoRF));
    // diferença pequena com preço estimado: é o preço real da execução, absorvido nas compras (ou vendas)
    const giro = custoCompras + receitaVendas;
    if (estimadas.length && Math.abs(r) > 0.005 && Math.abs(r) <= Math.max(tol, giro * 0.015)) {
      const alvo = estimadas.filter(x => x.tipo === 'compra').length ? estimadas.filter(x => x.tipo === 'compra') : estimadas;
      const base = alvo.reduce((s, x) => s + x.qtd! * x.preco!, 0);
      for (const x of alvo) { const parte = x.qtd! * x.preco! / base * r; x.preco = r2((x.qtd! * x.preco! + (x.tipo === 'compra' ? -parte : parte)) / x.qtd!); }
      r = 0;
    }
    if (r > tol && e.proventos_possiveis?.length) {
      // centavos que já sobravam no caixa não fazem parte do crédito novo: tenta sem eles também
      const ant = e.sobra_anterior ?? 0;
      let achados = reconhecerProvento(r, e.proventos_possiveis), pago = r;
      if (!achados.length && ant) { pago = r2(r - ant); achados = reconhecerProvento(pago, e.proventos_possiveis); }
      if (achados.length) {
        for (const p of achados[0]) {
          lanc.push({ tipo: 'provento', data: e.hoje, ticker: p.ticker, valor: p.valor, subtipo: p.fii ? 'rendimento' : null, nota: 'Automático: crédito visto no Nubank, igual ao provento pelas suas cotas na data-com' });
          textos.push(`${p.ticker}: provento de ${brl(p.valor)}`);
        }
        if (achados.length > 1) bloqueios.push(`${brl(pago)} pode ser provento de ${[...new Set(achados.map(a => a.map(p => p.ticker).join(' + ')))].join(' ou de ')}: confirme qual`);
        r = r2(r - pago);
      }
    }
    if (Math.abs(r) <= tol) sobra = r;
    if (r > tol) { lanc.unshift({ tipo: 'aporte', data: e.hoje, valor: r, nota: 'Automático: depósito visto no saldo do Nubank' }); textos.unshift(`aporte de ${brl(r)}`); }
    else if (r < -tol) {
      // dinheiro saiu da carteira (ex.: reserva usada para pagar o cartão): retirada é decisão do Comandante, nunca automática
      lanc.push({ tipo: 'retirada', data: e.hoje, valor: -r, nota: 'Saída da carteira vista no Nubank (confirmada pelo Comandante)' });
      textos.push(`retirada de ${brl(-r)}`);
      bloqueios.push(`saíram ${brl(-r)} da carteira${fluxoRF > 0 ? ' depois do resgate da renda fixa' : ''}: confirme se foi uso pessoal (ex.: pagar o cartão). Se foi taxa ou compra, lance no Livro-razão`);
    }
  }

  const extra = loteRF ? [loteRF] : [];
  const resto = sobra ? { sobra } : {};
  if (!lanc.length) return bloqueios.length ? { lotes: [...extra, { id: `${e.hoje}:alerta`, texto: 'Divergência com o banco', lancamentos: [], auto: false, motivo: bloqueios.join('; ') }], em_dia: false, ...resto } : { lotes: extra, em_dia: !extra.length, ...resto };
  // freio: lançamento grande ou dia com muitos lançamentos sempre pede confirmação
  const grande = lanc.find(x => Math.abs((x.valor ?? 0) || (x.qtd ?? 0) * (x.preco ?? 0)) > FREIO.valor_max);
  if (grande) bloqueios.push(`há lançamento acima de ${brl(FREIO.valor_max)} (freio de segurança)`);
  if (lanc.length + (e.ja_hoje ?? 0) > FREIO.por_dia) bloqueios.push(`mais de ${FREIO.por_dia} lançamentos no dia (freio de segurança)`);
  const auto = bloqueios.length === 0;
  return {
    lotes: [...extra, { id: `${e.hoje}:${lanc.map(x => `${x.tipo}${x.ticker ?? ''}${x.qtd ?? x.valor}`).join('|')}`.slice(0, 180),
      texto: textos.join(' · '), lancamentos: lanc.map(x => ({ ...x, valor: x.valor != null ? r2(x.valor) : x.valor })), auto, motivo: auto ? undefined : bloqueios.join('; ') }],
    em_dia: false, ...resto,
  };
}

/** Identidade de um lote para não repetir o que foi desfeito. O valor entra na conta: desfazer um aporte ou provento bloqueia
 *  aquele valor, não todos os seguintes. O rendimento da renda fixa muda todo dia: bloqueia pelo tipo. */
export const assinaturaLote = (l: { lancamentos: Lanc[] }) =>
  l.lancamentos.map(x => `${x.tipo}${x.ticker ?? ''}${x.qtd ?? (x.tipo === 'rendimento_rf' ? '' : x.valor) ?? ''}`).join('|');

/** Lotes automáticos que ainda valem: sai o que foi desfeito e o que foi todo anulado ou reclassificado no Livro-razão. */
export function automaticosVivos<T extends { ids: number[]; desfeito?: number }>(lotes: T[], movs: { id?: number; anulado?: number | boolean | null }[]): T[] {
  const vivos = new Set(movs.filter(m => !m.anulado).map(m => m.id));
  return lotes.filter(l => !l.desfeito && l.ids.some(id => vivos.has(id)));
}
