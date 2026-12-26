// QG do Exército: cada função do app é um agente com posto, luz de status e raciocínio.
// Tudo calculado no aparelho a partir do estado (S) — sem IA, sem servidor novo.
// Os agentes só analisam e propõem: nenhum envia ordem à corretora.

const R = (v, d = 2) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const P = (v, d = 1) => `${(Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })}%`;

const curto = (n) => n.split(' ').filter(w => !/^(Filho|Jr\.?|Junior|Neto)$/i.test(w)).slice(-1)[0] || n;

const COR = { batedor: '#48e5ff', intendente: '#ffb347', inspetor: '#c792ff', sentinela: '#ff6b6b', escrivao: '#7ee787', correspondente: '#5b9dff', conselho: '#f2d16b', manuel: '#e6f1ff' };

export function telaoQG(S) {
  const o = S.ordem_mensal;
  const prox = !o ? 'defina o aporte mensal em Ajustes'
    : [o.renda_fixa > 0 ? `${R(o.renda_fixa)} RF` : '', o.compra ? `${o.compra.qtd} ${o.compra.ticker}` : ''].filter(Boolean).join(' + ') || 'aguardar';
  return `${S.em_pregao ? 'PREGÃO ABERTO' : 'PREGÃO FECHADO'} · ${S.totais.n_ativos} ATIVOS · PRÓXIMO APORTE: ${prox.toUpperCase()}`;
}

export function agentesQG(S, extra = {}) {
  const t = S.totais, o = S.ordem_mensal, pos = S.posicoes || [], mz = S.matriz || {}, bal = S.baldes || {};
  const ag = [];

  // ── Batedor (Radar): onde está o preço bom
  const ataque = pos.filter(p => p.zona === 'ataque');
  const comVar = pos.filter(p => p.var_dia != null);
  const queda = [...comVar].sort((a, b) => a.var_dia - b.var_dia)[0];
  const alta = [...comVar].sort((a, b) => b.var_dia - a.var_dia)[0];
  ag.push({ id: 'batedor', nome: 'Batedor', posto: 'SCAN', papel: 'Radar de preços e zona de ataque',
    status: ataque.length ? 'ok' : 'atencao',
    linha: `${ataque.length} de ${pos.length} na zona de ataque${queda && queda.var_dia < 0 ? ` · maior queda ${queda.ticker} ${P(queda.var_dia, 2)}` : ''}`,
    detalhes: [
      ataque.length ? `Zona de ataque (preço ≤ teto Bazin e perto do PM): ${ataque.map(p => p.ticker).join(', ')}.` : 'Nenhum ativo na zona de ataque agora: paciência é posição.',
      queda ? `Maior queda do dia: ${queda.ticker} ${P(queda.var_dia, 2)}.` : 'Sem cotações do dia ainda.',
      alta && alta.var_dia > 0 ? `Maior alta: ${alta.ticker} +${P(alta.var_dia, 2)}.` : '',
    ], perguntar: 'Zona de ataque', tela: 'radar' });

  // ── Intendente (Matriz 5x20): quanto e onde
  const blocos = (mz.blocos || []).filter(b => b.id !== 'caixa');
  const abaixo = [...blocos].filter(b => b.status !== 'congelado').sort((a, b) => (a.peso - a.alvo) - (b.peso - b.alvo))[0];
  ag.push({ id: 'intendente', nome: 'Intendente', posto: 'SIZE', papel: 'Matriz 5x20 e tamanho do aporte',
    status: o ? 'ok' : 'off',
    linha: !o ? 'sem aporte mensal definido' : o.compra ? `${R(o.renda_fixa)} RF + ${o.compra.qtd} ${o.compra.ticker} (${R(o.compra.valor)})` : `${R(o.renda_fixa)} para RF`,
    detalhes: [
      o ? `Aporte do mês: ${R(o.aporte)}.` : 'Cadastre o aporte mensal em Ajustes para o Intendente montar a ordem.',
      abaixo ? `Bloco mais abaixo do alvo: ${abaixo.nome} em ${P(abaixo.peso)} (alvo ${abaixo.alvo}%).` : '',
      o?.compra ? `Compra: ${o.compra.qtd} × ${o.compra.ticker} a ${R(o.compra.preco)} · ${o.compra.motivo}.` : '',
      o?.sobra_para_rf ? `Troco para RF: ${R(o.sobra_para_rf)}.` : '',
    ], perguntar: 'Onde aplico R$ 500?', tela: 'estrategia' });

  // ── Inspetor (filtro de viés): confere duas vezes antes
  const cands = (o?.fila || []).flatMap(f => f.candidatos);
  const fomo = cands.filter(c => c.fomo), semMargem = cands.filter(c => c.sem_margem);
  const alvo = o?.compra ? pos.find(p => p.ticker === o.compra.ticker) : null;
  const desc = alvo?.preco_medio ? (alvo.preco / alvo.preco_medio - 1) * 100 : null;
  ag.push({ id: 'inspetor', nome: 'Inspetor', posto: 'VET', papel: 'Anti-FOMO e margem de segurança',
    status: !o ? 'off' : fomo.length || semMargem.length ? 'atencao' : 'ok',
    linha: !o?.compra ? 'nenhuma compra para conferir' : `${o.compra.ticker} ${desc == null ? '' : `${desc <= 0 ? '' : '+'}${P(desc)} vs PM`}${alvo?.teto_bazin ? ` · teto Bazin ${R(alvo.teto_bazin)}` : ''}`,
    detalhes: [
      alvo ? `${alvo.ticker}: preço ${R(alvo.preco)}, PM ${R(alvo.preco_medio)}${alvo.teto_bazin ? `, teto Bazin ${R(alvo.teto_bazin)} (${alvo.preco <= alvo.teto_bazin ? 'com margem' : 'sem margem'})` : ''}.` : '',
      fomo.length ? `Anti-FOMO: ${fomo.map(c => `${c.ticker} +${P(c.var_dia, 2)}`).join(', ')} foram para trás na fila.` : 'Nenhum candidato subiu mais de 2% hoje.',
      semMargem.length ? `Sem margem de segurança (acima do teto Bazin): ${semMargem.map(c => c.ticker).join(', ')}.` : '',
    ], perguntar: o?.compra ? `ia: vale comprar ${o.compra.ticker} agora? Faça a dupla checagem de viés e margem.` : 'Zona de ataque' });

  // ── Sentinela (risco): pode dizer não
  const vetos = [];
  if (mz.caixa_ok === false) vetos.push(`Trava de caixa: Caixa/RF em ${P(mz.caixa_pct)} (mínimo 15%). Metade do aporte vai para RF.`);
  for (const b of blocos) if (b.status === 'congelado') vetos.push(`${b.nome} em ${P(b.peso)} acima do teto ${b.teto}%: congelado.`);
  for (const g of bal.gatilhos || []) if (g.gatilho) vetos.push(`Capital de risco ${g.ticker}: ${g.texto}.`);
  if (bal.risco?.acima_do_teto) vetos.push(`Capital de risco em ${P(bal.risco.peso)} (teto ${bal.risco.teto}%): sem aporte novo.`);
  const corte = (bal.gatilhos || []).some(g => g.gatilho === 'corte');
  ag.push({ id: 'sentinela', nome: 'Sentinela', posto: 'RISK', papel: 'Travas, tetos e capital de risco · tem poder de veto',
    status: corte ? 'alerta' : vetos.length ? 'atencao' : 'ok',
    linha: vetos.length ? `${vetos.length} trava${vetos.length > 1 ? 's' : ''} ativa${vetos.length > 1 ? 's' : ''} · caixa/RF ${P(mz.caixa_pct)}` : `sem vetos · caixa/RF ${P(mz.caixa_pct)}`,
    detalhes: vetos.length ? vetos : ['Nenhuma trava disparada. Caixa acima do mínimo, blocos dentro do teto, capital de risco sob controle.'],
    perguntar: 'ia: quais riscos da carteira hoje? Seja a Sentinela: o que você vetaria?' });

  // ── Escrivão (razão + banco)
  const movs = extra.movs, banco = extra.banco;
  const ult = movs?.find(m => !m.anulado);
  const dias = ult ? Math.floor((Date.now() - new Date(ult.data + 'T12:00:00Z')) / 864e5) : null;
  const aud = S.auditoria;
  ag.push({ id: 'escrivao', nome: 'Escrivão', posto: 'FILLS', papel: 'Lê o extrato do Nubank duas vezes por dia, identifica cada movimento e lança como o que é; o que não identifica espera você',
    status: aud ? (aud.em_dia ? 'ok' : 'atencao') : movs == null ? 'off' : banco?.conexao?.ok === false ? 'atencao' : dias != null && dias > 35 ? 'atencao' : 'ok',
    linha: aud ? (aud.em_dia ? `carteira em dia com o Nubank${(aud.automaticos || []).length ? ` · ${(aud.automaticos || []).length} lançado${(aud.automaticos || []).length > 1 ? 's' : ''} sozinho` : ''}` : `${aud.pendencias.length} esperando o Comandante`) : movs == null ? 'lendo o razão…' : ult ? `último lançamento há ${dias} dia${dias === 1 ? '' : 's'} (${ult.tipo.replace('_', ' ')}${ult.ticker ? ' ' + ult.ticker : ''})` : 'razão vazio',
    detalhes: [
      aud ? `Conferência de ${new Date(aud.em).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })}: ${aud.em_dia ? 'posições, renda fixa, caixa e proventos batem.' : aud.pendencias.map(p => p.texto).join(' ')}` : '',
      aud && !aud.em_dia ? `No Cockpit, com a correção pronta: ${aud.pendencias.map(p => p.motivo).filter(Boolean).join('; ')}.` : '',
      (aud?.automaticos || []).length ? `Lançado sozinho (30 dias): ${(aud.automaticos || []).map(x => x.texto).join(' · ')}. Cada lote pode ser desfeito no Cockpit.` : '',
      ult ? `Último: ${ult.data.split('-').reverse().join('/')} · ${ult.tipo.replace('_', ' ')}${ult.ticker ? ' ' + ult.ticker : ''}.` : '',
      banco ? (banco.conexao?.ok ? `Open Finance: ${banco.conexao.banco || 'banco'} conectado (só leitura). Confira em Ajustes → Conferir agora.` : 'Open Finance sem conexão ativa: reconecte o Nubank em Ajustes.') : '',
      dias != null && dias > 35 ? 'Mais de um mês sem lançamento: proventos ou aportes podem estar faltando.' : '',
    ], tela: 'razao' });

  // ── Correspondente (proventos e notícias)
  const m0 = new Date().getMonth(), cal = S.calendario || [];
  const prox = cal.slice(m0).find(c => c.estimado > 0 && c.recebido < c.estimado);
  const choques = pos.filter(p => p.var_dia != null && Math.abs(p.var_dia) >= 3);
  ag.push({ id: 'correspondente', nome: 'Correspondente', posto: 'CRAWLER', papel: 'Proventos a receber e fatos do dia',
    status: choques.length ? 'atencao' : 'ok',
    linha: prox ? `${prox.mes}: ~${R(prox.estimado)} em proventos${choques.length ? ` · ${choques.length} choque${choques.length > 1 ? 's' : ''} de preço` : ''}` : `recebido em 12 meses ${R(t.renda_12m_recebida)}`,
    detalhes: [
      prox ? `Próximo mês com provento estimado: ${prox.mes}, ~${R(prox.estimado)} (recebido até agora ${R(prox.recebido)}).` : '',
      `Recebido nos últimos 12 meses: ${R(t.renda_12m_recebida)}.`,
      choques.length ? `Variação de 3% ou mais hoje: ${choques.map(p => `${p.ticker} ${P(p.var_dia, 2)}`).join(', ')}. Vale checar fato relevante.` : 'Nenhum choque de preço hoje.',
    ], perguntar: choques.length ? `ia: pesquise notícias e fatos relevantes de hoje sobre ${choques.map(p => p.ticker).join(', ')}.` : 'Renda do mês' });

  // ── Conselho de Mestres: quem fala mais alto na situação de hoje
  const M = (k) => (S.mestres || []).find(m => m.nome.includes(k));
  const blocoCompra = o?.compra?.bloco;
  const mestre = mz.caixa_ok === false ? M('Housel') : ['bancos', 'energia'].includes(blocoCompra) ? M('Barsi') : blocoCompra === 'fiis' ? M('Bazin') : blocoCompra ? M('Graham') : M('Bogle');
  ag.push({ id: 'conselho', nome: 'Conselho', posto: 'MESTRES', papel: 'Barsi, Buffett, Graham, Bazin, Housel e outros',
    status: mestre ? 'ok' : 'off',
    linha: mestre ? `${curto(mestre.nome)} preside hoje: ${mestre.escola}` : 'conselho indisponível',
    detalhes: mestre ? [`${mestre.nome} (${mestre.escola}): ${mestre.ensina}`, `No app: ${mestre.no_app}`] : [],
    perguntar: mestre ? `ia: o que ${mestre.nome} diria sobre o próximo aporte?` : '', tela: 'estrategia' });

  // ── M.A.N.U.E.L. (CHIEF): assina o veredito
  const semCot = (S.alertas || []).some(a => /sem cotação|cotaç/i.test(a.texto) && a.nivel !== 'info');
  const veto = ag.find(a => a.id === 'sentinela').status === 'alerta';
  const veredito = !o ? 'Necessita de Dados Operacionais' : semCot ? 'Necessita de Dados Operacionais' : veto ? 'Aprovado com ressalva da Sentinela' : 'Aprovado';
  ag.push({ id: 'manuel', nome: 'M.A.N.U.E.L.', posto: 'CHIEF', papel: 'Oficial-chefe · assina o Veredito do Board',
    status: veredito === 'Aprovado' ? 'ok' : 'atencao',
    linha: `Veredito: ${veredito}`,
    detalhes: [
      ...ag.map(a => `${a.nome}: ${a.linha}.`),
      'Nenhum agente envia ordem: a execução é sempre sua, na corretora.',
    ], perguntar: 'Leitura do dia' });

  for (const a of ag) { a.cor = COR[a.id]; a.detalhes = a.detalhes.filter(Boolean); }
  return ag;
}

// Personagem original do INSA: robô-soldado com capacete, visor e insígnia do posto.
const INSIGNIA = {
  batedor: '<circle cx="32" cy="47" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M32 41v-2M32 55v-2M26 47h-2M40 47h-2" stroke="currentColor" stroke-width="1.6"/>',
  intendente: '<path d="M26 51v-5M30 51v-8M34 51v-6M38 51v-10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  inspetor: '<path d="M26 47l4 4 8-8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  sentinela: '<path d="M32 40l7 3v4c0 4-3 7-7 8-4-1-7-4-7-8v-4z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  escrivao: '<path d="M26 42h12M26 46h12M26 50h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  correspondente: '<path d="M26 50a8 8 0 0 1 12-7M28 52a5 5 0 0 1 7-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="27" cy="52" r="1.6" fill="currentColor"/>',
  conselho: '<path d="M25 51h14M27 51v-7M32 51v-7M37 51v-7M25 44l7-4 7 4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  manuel: '<path d="M32 40l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="currentColor"/>',
};
export function avatarQG(a) {
  return `<svg class="qg-bot" viewBox="0 0 64 64" style="color:${a.cor}" aria-hidden="true">
    <ellipse cx="32" cy="61" rx="17" ry="2.5" fill="rgba(0,0,0,.45)"/>
    <path d="M14 59c0-10 8-18 18-18s18 8 18 18z" fill="#0b1a2b" stroke="currentColor" stroke-width="1.4"/>
    <g>${INSIGNIA[a.id] || ''}</g>
    <g class="qg-cabeca">
      <path d="M32 4v5" stroke="currentColor" stroke-width="1.6"/><circle class="qg-antena" cx="32" cy="4" r="2.2" fill="currentColor"/>
      <path d="M14 26c0-10 8-17 18-17s18 7 18 17v6c0 3-2 5-5 5H19c-3 0-5-2-5-5z" fill="#0f2236" stroke="currentColor" stroke-width="1.6"/>
      <path d="M12 23h40" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
      <rect x="18" y="25" width="28" height="9" rx="4.5" fill="#02070c"/>
      <g class="qg-olhos"><rect x="23" y="27.5" width="5" height="4" rx="1.6" fill="currentColor"/><rect x="36" y="27.5" width="5" height="4" rx="1.6" fill="currentColor"/></g>
    </g></svg>`;
}

// Monitor da mesa: mini-gráfico com a cor do agente (decorativo, determinístico por agente)
export function monitorQG(a, i) {
  let y = 14, pts = [];
  for (let x = 0; x <= 60; x += 4) { y += Math.sin(x * 0.4 + i * 1.7) * 3 + Math.cos(x * 0.13 + i) * 1.5; y = Math.max(3, Math.min(19, y)); pts.push(`${x + 2},${y.toFixed(1)}`); }
  return `<svg class="qg-monitor" viewBox="0 0 64 22" aria-hidden="true"><rect x=".5" y=".5" width="63" height="21" rx="2" fill="#03080f" stroke="${a.cor}" stroke-opacity=".5"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="${a.cor}" stroke-width="1.3"/></svg>`;
}
