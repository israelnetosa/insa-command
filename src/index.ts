import { assinaturaLote, automaticosVivos, type Lanc } from './automatico.ts';
import { lerMovimentos, memoriaInicial, registrar, type Memoria, type MovAtivo } from './extrato.ts';
import { MESTRES } from './mestres.ts';
// INSA Command · Worker principal
// Regra de ouro: toda rota /api, exceto login, exige sessão do dono. Nada é público.

import { lerBanco, lerExtrato, conferir, configurado as bancoConfigurado, credenciais, tokenConnect, itemExiste } from './banco';
import { handleAuth, currentSession, isConfigured, json, type Env } from './auth';
import { buildState, replay, LedgerError, type Movement } from './engine';
import { ordemAporte, matrizDe, MATRIZ_LIMPA, UNIVERSO_INSA, blocoDe, fasesDaMatriz, type BlocoId } from './matriz.ts';
import { codigoConvite, slugValido, urlCliente } from './convite.ts';
import { buscarJuros, jurosVelho, cdiDe, type Juros } from './juros.ts';
import { conversar, voz, transcrever, explicarErro, CONFIG_PADRAO, type Toolkit, type IAConfig } from './manuel';
import { responderLocal, normalizar } from './local';
import { VOZES_MASCULINAS } from './fala.ts';
import { buscarNotas, blocoCerebro, anotarDiario, agoraLisboa, entradaConversa, entradaLancamento, notaValida, textoBusca, cofreLigado, lembrarNota, memoriaFixa, PASTA } from './cerebro.ts';
import { refreshQuotes, liveRefresh, emPregao, pregao, INDICES, fetchQuote, atualizarDadosMercado } from './market';
import { seedMovements, seedAssets, seedSettings, validarMigracao } from './seed';

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': [
    "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval' https://cdn.pluggy.ai https://accounts.google.com/gsi/client", "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style", "font-src 'self'",
    "img-src 'self' data: https://*.pluggy.ai https://*.googleusercontent.com", "connect-src 'self' https://*.pluggy.ai https://accounts.google.com/gsi/", "frame-src https://*.pluggy.ai https://accounts.google.com/gsi/", "media-src 'self' blob:", "worker-src 'self' blob:",
    "manifest-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'",
  ].join('; '),
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

function withHeaders(res: Response, extra: Record<string, string> = {}) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...SECURITY_HEADERS, ...extra })) r.headers.set(k, v);
  return r;
}

// saldo_inicial entra também por aqui para corrigir o preço médio de partida (anula-se o antigo e grava-se o novo)
const MOV_TIPOS = new Set(['saldo_inicial', 'compra', 'venda', 'provento', 'aporte', 'retirada', 'desdobramento', 'grupamento', 'taxa', 'ajuste_caixa', 'aplicacao_rf', 'resgate_rf', 'rendimento_rf']);

function normalizeMov(b: any): Movement {
  const tipo = String(b.tipo ?? '');
  if (!MOV_TIPOS.has(tipo)) throw new LedgerError('Tipo de lançamento inválido.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.data ?? ''))) throw new LedgerError('Data deve estar no formato AAAA-MM-DD.');
  const num = (x: any) => (x === '' || x == null ? null : Number(x));
  const t = b.ticker ? String(b.ticker).trim().toUpperCase() : null;
  if (t && !/^[A-Z0-9]{4,7}$/.test(t)) throw new LedgerError('Ticker inválido.');
  const m: Movement = {
    data: b.data, tipo: tipo as Movement['tipo'], ticker: t,
    qtd: num(b.qtd), preco: num(b.preco), valor: num(b.valor), custos: num(b.custos) ?? 0,
    subtipo: b.subtipo ? String(b.subtipo).slice(0, 20) : null,
    nota: b.nota ? String(b.nota).slice(0, 280) : null,
  };
  for (const k of ['qtd', 'preco', 'valor', 'custos'] as const) {
    const v = m[k];
    if (v != null && (!Number.isFinite(v) || Math.abs(v) > 1e9)) throw new LedgerError(`Campo ${k} inválido.`);
  }
  return m;
}

async function loadAll(env: Env) {
  const [movs, assets, quotes, settings] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM movements ORDER BY data, id'),
    env.DB.prepare('SELECT * FROM assets'),
    env.DB.prepare('SELECT * FROM quotes'),
    env.DB.prepare('SELECT chave, valor FROM settings'),
  ]);
  const s: Record<string, any> = {};
  for (const r of settings.results as any[]) s[r.chave] = JSON.parse(r.valor);
  return { movements: movs.results as any[], assets: assets.results as any[], quotes: quotes.results as any[], settings: s };
}

/** Selic e Focus do Banco Central, guardados em settings.juros (renova se tiver mais de 12 h ou se forçado). */
async function atualizarJuros(env: Env, forcar = false): Promise<Juros | null> {
  const r = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'juros'`).first<{ valor: string }>();
  const atual = r ? (JSON.parse(r.valor) as Juros) : null;
  if (!forcar && !jurosVelho(atual)) return atual;
  const lido = await buscarJuros(fetch, env.BRAPI_TOKEN);
  // a brapi traz só a Selic; se o Focus não veio, mantém o último Focus conhecido (registrado do boletim do BC)
  const semFocus = !lido.focus || Object.keys(lido.focus).length === 0;
  let novo: Juros = semFocus && atual?.focus && Object.keys(atual.focus).length ? { ...lido, focus: atual.focus, data_focus: atual.data_focus } : lido;
  // idem para o IPCA: sem leitura nova, mantém o último conhecido
  if (novo.ipca_12m == null && atual?.ipca_12m != null) novo = { ...novo, ipca_12m: atual.ipca_12m, data_ipca: atual.data_ipca };
  await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('juros', ?)`).bind(JSON.stringify(novo)).run();
  return novo;
}

async function state(env: Env) {
  const d = await loadAll(env);
  const cliente = env.EDICAO === 'cliente';
  // nuvem de cliente: sem matriz salva, começa pelo Método INSA limpo (nunca pelos ativos e teses do dono)
  const matrizSalva = d.settings.matriz ?? (cliente ? MATRIZ_LIMPA : undefined);
  const st = buildState({
    movements: d.movements, assets: d.assets, quotes: d.quotes,
    fases: fasesDaMatriz(matrizDe(matrizSalva)), missao: d.settings.missao ?? (cliente ? { meta_mensal: 5000, dy_missao: 8, marcos: [100, 500, 1000, 5000], teto_concentracao: 25 } : { meta_mensal: 20000, dy_missao: 7, marcos: [25, 100], teto_concentracao: 25 }),
    aporte_mensal: d.settings.aporte_mensal ?? 0, calendario_estimado: d.settings.calendario_estimado,
    aporte_plano: d.settings.estrategia?.aporte_plano ?? null,
    // a renda fixa rende pelo CDI real (Selic do Banco Central), não por um número fixo no código
    matriz: d.settings.juros?.selic ? { ...(matrizSalva ?? {}), taxa_rf_anual: cdiDe(d.settings.juros.selic), ...(d.settings.juros.ipca_12m != null ? { ipca_12m: d.settings.juros.ipca_12m } : {}) } : matrizSalva,
  });
  const aud: any = d.settings.auditoria;
  return { ...st, edicao: cliente ? 'cliente' : 'dono', perfil: d.settings.perfil ?? null, auditoria: aud ? { ...aud, automaticos: automaticosVivos(aud.automaticos ?? [], d.movements) } : null, juros: (d.settings.juros as Juros | undefined) ?? null, mestres: MESTRES, regras: d.settings.regras ?? [], lentes: d.settings.lentes ?? [], fases: fasesDaMatriz(matrizDe(matrizSalva)), aporte_mensal: d.settings.aporte_mensal ?? 0, estrategia: d.settings.estrategia ?? null, vazio: d.movements.length === 0, em_pregao: emPregao() };
}

async function audit(env: Env, acao: string, dados?: unknown) {
  await env.DB.prepare('INSERT INTO audit (acao, dados) VALUES (?, ?)').bind(acao, dados ? JSON.stringify(dados) : null).run();
}


// ───────── M.A.N.U.E.L. ─────────
async function lerConfigIA(env: Env) {
  const r = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'ia_config'`).first<{ valor: string }>();
  const c = r ? JSON.parse(r.valor) : {};
  // 1.9: a voz passa a ser a natural masculina do Gemini (estilo J.A.R.V.I.S.); uma vez só, depois vale a escolha do dono
  if (!c.voz_v2) {
    c.voz_v2 = true;
    if (env.GEMINI_API_KEY && c.voz_motor !== 'desligada') c.voz_motor = 'gemini';
    if (!VOZES_MASCULINAS.some(([v]) => v === c.voz_nome)) c.voz_nome = 'Charon';
    if (r) await env.DB.prepare(`UPDATE settings SET valor = ? WHERE chave = 'ia_config'`).bind(JSON.stringify(c)).run();
  }
  return { ...CONFIG_PADRAO, limite_diario: 60, limite_tokens: 150000, voz_motor: env.GEMINI_API_KEY ? 'gemini' : 'windows', voz_nome: 'Charon', fala_auto: false, ...c } as IAConfig & { limite_diario: number; limite_tokens: number; voz_motor: string; voz_nome: string; fala_auto: boolean };
}
const hojeISO = () => new Date().toISOString().slice(0, 10);

/** Prévia do efeito de um lançamento no razão atual (não grava). */
async function previa(env: Env, m: Movement) {
  const d = await loadAll(env);
  const antes = replay(d.movements);
  const depois = replay([...d.movements, m]);
  const t = m.ticker ?? '';
  const lotA = antes.lots.get(t), lotD = depois.lots.get(t);
  const efeito = {
    caixa: { antes: antes.caixa, depois: depois.caixa },
    renda_fixa: { antes: antes.rf, depois: depois.rf },
    posicao: t ? {
      ticker: t,
      qtd: { antes: lotA?.qtd ?? 0, depois: lotD?.qtd ?? 0 },
      preco_medio: { antes: +(lotA?.pm ?? 0).toFixed(2), depois: +(lotD?.pm ?? 0).toFixed(2) },
      realizado: +((lotD?.realizado ?? 0) - (lotA?.realizado ?? 0)).toFixed(2),
    } : null,
    avisos: [] as string[],
  };
  if (depois.caixa < 0) efeito.avisos.push('O caixa ficará negativo. Falta registrar um aporte?');
  if (t && !d.assets.some((a: any) => a.ticker === t)) efeito.avisos.push(`${t} é um ativo novo: será cadastrado e cotado automaticamente.`);
  return efeito;
}

/** Grava um lançamento validado no razão. */
/** Dados de mercado (proventos 12m, datas-com, 52 semanas): uma vez por dia, depois do pregão (ou se nunca rodou). */
async function mercadoDiario(env: Env, forcar = false) {
  const ult = await env.DB.prepare('SELECT MAX(dados_em) AS em FROM assets WHERE ativo = 1').first<{ em: number | null }>().catch(() => null);
  const idade = Date.now() - (ult?.em ?? 0);
  const h = new Date().getUTCHours();
  if (!forcar && idade < 20 * 3600_000) return null;
  if (!forcar && ult?.em && !(h >= 21 || h < 11)) return null;   // depois do fechamento da B3 (17h de Brasília)
  const t = await env.DB.prepare(`SELECT ticker FROM assets WHERE ativo = 1`).all<{ ticker: string }>();
  const r = await atualizarDadosMercado(env.DB, t.results.map(x => x.ticker), env.BRAPI_TOKEN);
  await audit(env, 'dados_mercado_atualizados', { ok: r.atualizados.length, sem_provento: r.sem_provento, falharam: r.falharam });
  return r;
}

/** Auditoria do Escrivão: razão × Nubank (o banco prevalece). Guarda o resultado para o QG, o cockpit e o Manuel. */
async function auditoriaBanco(env: Env, forcar = false) {
  const item = (await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'pluggy_item'`).first<{ valor: string }>().catch(() => null))?.valor;
  const eb = item ? { ...env, PLUGGY_ITEM_ID: JSON.parse(item) } : env;
  if (!bancoConfigurado(eb)) return null;
  const atual = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'auditoria'`).first<{ valor: string }>().catch(() => null);
  const ant = atual ? JSON.parse(atual.valor) : null;
  // duas leituras por dia (o banco leva 1–2 dias para refletir uma operação)
  if (!forcar && ant?.em && Date.now() - ant.em < 10 * 3600_000) return ant;
  const banco = await lerBanco(eb);
  const hoje = agoraLisboa().dia;
  const movs = await lerExtrato(eb, banco.contas, new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10));
  const ativos: MovAtivo[] = banco.investimentos.flatMap(i => i.ticker ? i.movimentos.map((m: any) => ({ ...m, ticker: i.ticker! })) : []);
  const st: any = await state(env);
  const conf = conferir(st.posicoes, banco, st.totais.renda_fixa ?? 0);
  const cc = banco.contas.filter((c: any) => c.subtipo === 'CHECKING_ACCOUNT');
  const caixaBanco = cc.length ? cc.reduce((s0: number, c: any) => s0 + (c.saldo ?? 0), 0) : null;
  const lerAjuste = async (chave: string) => { const r = await env.DB.prepare('SELECT valor FROM settings WHERE chave = ?').bind(chave).first<{ valor: string }>().catch(() => null); return r ? JSON.parse(r.valor) : null; };
  const gravarAjuste = (chave: string, valor: unknown) => env.DB.prepare('INSERT OR REPLACE INTO settings (chave, valor) VALUES (?, ?)').bind(chave, JSON.stringify(valor)).run();
  const razao = (await loadAll(env)).movements;
  // primeira leitura do extrato: o razão já foi conferido pelo saldo até a última auditoria; dali em diante, movimento a movimento
  const memoria: Memoria = await lerAjuste('extrato') ?? memoriaInicial(movs, ativos, razao, ant?.em ? new Date(ant.em).toISOString().slice(0, 10) : hoje);
  const eventos = await lerAjuste('eventos_corporativos');
  const desfeitos: string[] = ant?.desfeitos ?? [];
  const jaHoje = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM movements WHERE origem = 'automatico' AND anulado = 0 AND substr(criado_em, 1, 10) = ?`).bind(hoje).first<{ n: number }>().catch(() => null))?.n ?? 0;
  const MZ = matrizDe(st.matriz?.regras);
  const dec = lerMovimentos({ hoje, movs, ativos, razao, memoria, linhas: conf.linhas, precos: Object.fromEntries(st.posicoes.map((p: any) => [p.ticker, p.preco])),
    conhecidos: [...new Set([...st.posicoes.map((p: any) => p.ticker), ...MZ.blocos.flatMap(b => b.tickers)])],
    fiis: st.posicoes.filter((p: any) => p.tipo === 'FII').map((p: any) => p.ticker), eventos: eventos?.eventos ?? {},
    caixa_app: st.totais.caixa, caixa_banco: caixaBanco, rf: conf.renda_fixa ? { app: conf.renda_fixa.app, banco: conf.renda_fixa.banco } : null, ja_hoje: jaHoje,
    possiveis: [...(st.proventos_possiveis ?? []), ...(st.proventos_pendentes ?? []).map((p: any) => ({ ticker: p.ticker, data_com: p.pagamento, valor: p.valor_estimado, fii: false }))] });
  const log: any[] = await lerAjuste('auto_log') ?? [];
  const pendencias: any[] = [];
  const assinatura = (l: { lancamentos: Lanc[]; movs: string[] }) => (l.movs.length ? `extrato:${l.movs.join(',')}` : assinaturaLote(l));
  for (const lote of dec.lotes) {
    const recusado = lote.auto && desfeitos.includes(assinatura(lote));
    const pendente = { tipo: 'extrato', texto: lote.texto, motivo: lote.motivo, lancamentos: lote.lancamentos, opcoes: lote.opcoes };
    if (!lote.auto || recusado) { pendencias.push(recusado ? { ...pendente, motivo: 'você desfez este lançamento: confirme se quiser lançar assim, ou registre o certo no Livro-razão' } : pendente); continue; }
    // o razão inteiro é revalidado antes de gravar: um lote que quebraria a conta não entra
    const novos = lote.lancamentos.map(x => normalizeMov(x));
    try { replay([...(await loadAll(env)).movements, ...novos]); } catch (e: any) { pendencias.push({ ...pendente, motivo: `não fecha no razão: ${e.message}` }); continue; }
    // o lote entra inteiro ou não entra
    const gravados = await env.DB.batch<{ id: number }>(novos.map((m, k) => env.DB.prepare(`INSERT INTO movements (data, tipo, ticker, qtd, preco, valor, custos, subtipo, estimado, nota, origem) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'automatico') RETURNING id`)
      .bind(m.data, m.tipo, m.ticker ?? null, m.qtd ?? null, m.preco ?? null, m.valor ?? null, m.custos ?? 0, m.subtipo ?? null, lote.lancamentos[k].estimado ? 1 : 0, m.nota ?? null)));
    const ids = gravados.flatMap(g => g.results.map(r => r.id));
    registrar(dec.memoria, lote, ids, movs);
    await gravarAjuste('extrato', dec.memoria);
    for (const m of novos) {
      if (m.ticker) await env.DB.prepare('INSERT OR IGNORE INTO assets (ticker, nome) VALUES (?, ?)').bind(m.ticker, m.ticker).run();
      await anotarDiario(env.DB, entradaLancamento(agoraLisboa().hora, m, 'automatico')).catch(() => null);
    }
    log.unshift({ em: Date.now() + log.length, dia: hoje, texto: lote.texto, ids, movs: lote.movs, inv: lote.inv, assinatura: assinatura(lote), estimado: lote.lancamentos.some(x => x.estimado) });
    await audit(env, 'lancamento_automatico', { ids, texto: lote.texto });
  }
  await gravarAjuste('extrato', dec.memoria);
  const recentes = log.filter(x => Date.now() - x.em <= 30 * 864e5).slice(0, 60);
  await gravarAjuste('auto_log', recentes);
  const res = { em: Date.now(), em_dia: pendencias.length === 0, pendencias, aguardando: dec.aguardando, automaticos: automaticosVivos(recentes, (await loadAll(env)).movements), conexao: banco.conexao,
    desfeitos, sobra: dec.sobra, movimentos_do_banco: movs.length };
  await gravarAjuste('auditoria', res);
  await audit(env, 'auditoria_banco', { em_dia: res.em_dia, pendencias: pendencias.length, automaticos_hoje: recentes.filter(x => x.dia === hoje).length });
  return res;
}

/** Desfaz um lote automático (anula os lançamentos, do último para o primeiro) e lembra para não lançar de novo sozinho. */
async function desfazerAuto(env: Env, em: number) {
  const log: any[] = JSON.parse((await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'auto_log'`).first<{ valor: string }>())?.valor ?? '[]');
  const lote = log.find(x => x.em === em && !x.desfeito);
  if (!lote) throw new LedgerError('Lançamento automático não encontrado.');
  if (Date.now() - lote.em > 30 * 864e5) throw new LedgerError('Passaram mais de 30 dias: anule pelo Livro-razão.');
  const d = await loadAll(env);
  if (!automaticosVivos([lote], d.movements).length) throw new LedgerError('Este lançamento já foi anulado ou corrigido no Livro-razão.');
  replay(d.movements.map((x: any) => (lote.ids.includes(x.id) ? { ...x, anulado: 1 } : x)));
  for (const id of [...lote.ids].reverse()) await env.DB.prepare('UPDATE movements SET anulado = 1 WHERE id = ?').bind(id).run();
  lote.desfeito = Date.now();
  // o movimento do banco volta a ficar por explicar: aparece no Cockpit à espera do Comandante
  const ext = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'extrato'`).first<{ valor: string }>();
  if (ext && (lote.movs?.length || lote.inv?.length)) {
    const mem: Memoria = JSON.parse(ext.valor);
    mem.vistos = mem.vistos.filter(v => !lote.movs.includes(v.id)); mem.inv = mem.inv.filter(k => !lote.inv.includes(k));
    await env.DB.prepare(`UPDATE settings SET valor = ? WHERE chave = 'extrato'`).bind(JSON.stringify(mem)).run();
  }
  await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('auto_log', ?)`).bind(JSON.stringify(log)).run();
  const a = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'auditoria'`).first<{ valor: string }>();
  const aud = a ? JSON.parse(a.valor) : {};
  aud.desfeitos = [...new Set([...(aud.desfeitos ?? []), lote.assinatura])].slice(-50);
  aud.automaticos = (aud.automaticos ?? []).filter((x: any) => x.em !== em);
  await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('auditoria', ?)`).bind(JSON.stringify(aud)).run();
  await audit(env, 'automatico_desfeito', { ids: lote.ids, texto: lote.texto });
  return { ok: true, anulados: lote.ids.length };
}


async function gravar(env: Env, m: Movement, origem: 'manual' | 'ia_confirmada') {
  const ins = await env.DB.prepare(
    `INSERT INTO movements (data, tipo, ticker, qtd, preco, valor, custos, subtipo, nota, origem)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(m.data, m.tipo, m.ticker ?? null, m.qtd ?? null, m.preco ?? null, m.valor ?? null, m.custos ?? 0, m.subtipo ?? null, m.nota ?? null, origem).first<{ id: number }>();
  if (m.ticker) {
    await env.DB.prepare('INSERT OR IGNORE INTO assets (ticker, nome) VALUES (?, ?)').bind(m.ticker, m.ticker).run();
    await refreshQuotes(env.DB, [m.ticker], env.BRAPI_TOKEN).catch(() => null);
  }
  await audit(env, origem === 'manual' ? 'lancamento_gravado' : 'lancamento_ia_confirmado', { id: ins?.id, ...m });
  await anotarDiario(env.DB, entradaLancamento(agoraLisboa().hora, m, origem)).catch(() => null);
  return ins?.id;
}

function toolkit(env: Env): Toolkit {
  let cache: any = null;
  return {
    state: async () => (cache ??= await state(env)),
    ultimos: async (n) => (await env.DB.prepare('SELECT data, tipo, ticker, qtd, preco, valor, anulado FROM movements ORDER BY data DESC, id DESC LIMIT ?').bind(n).all()).results as any[],
    cotacao: async (t) => {
      let q: any = await env.DB.prepare('SELECT ticker, preco, fechamento_ant, fonte, cotado_em FROM quotes WHERE ticker = ?').bind(t).first();
      if (!q || Date.now() - q.cotado_em > 30 * 60_000) { const f = await fetchQuote(t, env.BRAPI_TOKEN).catch(() => null); if (f) q = f; }
      if (!q) return null;
      return { preco: q.preco, fechamento_anterior: q.fechamento_ant, variacao: q.fechamento_ant ? +((q.preco / q.fechamento_ant - 1) * 100).toFixed(2) : null, fonte: q.fonte, cotado_em: new Date(q.cotado_em).toISOString(), aviso: 'B3 gratuita: até ~15 min de atraso' };
    },
    simular: async (v) => {
      const st = cache ??= await state(env);
      const assets = (await env.DB.prepare('SELECT ticker, div_mes_cota FROM assets').all<any>()).results;
      const dmc = new Map(assets.map((a: any) => [a.ticker, a.div_mes_cota ?? 0]));
      const precos: Record<string, number> = {};
      for (const p of st.posicoes) precos[p.ticker] = p.preco;
      const MZ = matrizDe(st.matriz?.regras);
      const posM = st.posicoes.map((p: any) => ({ ticker: p.ticker, valor: p.valor, preco: p.preco, preco_medio: p.preco_medio, var_dia: p.var_dia, tipo: p.tipo, setor: p.setor, qtd: p.qtd }));
      const o = ordemAporte(posM, st.totais.caixa, st.totais.renda_fixa ?? 0, v, MZ, precos);
      const rendaExtra = o.compra ? o.compra.qtd * (Number(dmc.get(o.compra.ticker)) || 0) : 0;
      return { caixa_atual: st.totais.caixa, renda_fixa_atual: st.totais.renda_fixa ?? 0, aporte: v, ordem: o,
        renda_mensal_adicional_estimada: +rendaExtra.toFixed(2),
        regra: 'Matriz 5x20: trava de caixa (<15% → 50% do aporte em RF, sem usar o caixa), blocos acima de 25% congelados, anti-FOMO (abaixo do PM/correção primeiro, evita >+2% no dia), sem ticker novo abaixo de R$ 25 mil, no máximo Caixa + 1 ativo, nunca vende' };
    },
    propor: async (args, pedido) => {
      const m = normalizeMov(args);
      const efeito = await previa(env, m);
      const r = await env.DB.prepare('INSERT INTO propostas (lancamento, efeito, pedido) VALUES (?, ?, ?) RETURNING id')
        .bind(JSON.stringify(m), JSON.stringify(efeito), pedido).first<{ id: number }>();
      return { id: r!.id, lancamento: m, efeito };
    },
    lembrar: (fato: string) => lembrarNota(env.DB, fato),
    memo: {
      get: async (k) => (await env.DB.prepare('SELECT valor FROM ia_cache WHERE chave = ? AND expira > ?').bind(k, Date.now()).first<{ valor: string }>())?.valor ?? null,
      set: async (k, v, min) => {
        await env.DB.batch([
          env.DB.prepare('INSERT OR REPLACE INTO ia_cache (chave, valor, expira) VALUES (?, ?, ?)').bind(k, v, Date.now() + min * 60_000),
          env.DB.prepare('DELETE FROM ia_cache WHERE expira < ?').bind(Date.now()),
        ]);
      },
    },
  };
}

async function propostasPorIds(env: Env, ids: number[]) {
  if (!ids.length) return [];
  const r = await env.DB.prepare(`SELECT * FROM propostas WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<any>();
  return r.results.map((p: any) => ({ ...p, lancamento: JSON.parse(p.lancamento), efeito: p.efeito ? JSON.parse(p.efeito) : null }));
}

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname;

  const desk = env.DESKTOP;

  // CSRF: mutações só da própria origem (no desktop, só o próprio app alcança o protocolo interno)
  if (!desk && req.method !== 'GET' && req.method !== 'HEAD') {
    const o = req.headers.get('Origin');
    if (o && o !== url.origin) return json({ erro: 'Origem não permitida.' }, 403);
  }

  if (path === '/api/session') {
    if (desk) return json(await desk.session());
    return json({ autenticado: !!(await currentSession(req, env)), configurado: await isConfigured(env), nuvem: true, edicao: env.EDICAO === 'cliente' ? 'cliente' : 'dono' });
  }
  const auth = desk ? await desk.handle(req, path) : await handleAuth(req, env, path);
  if (auth) return auth;

  // ───────── daqui para baixo, só o dono ─────────
  if (desk ? !desk.isUnlocked() : !(await currentSession(req, env))) return json({ erro: 'Sessão do dono necessária.' }, 401);

  if (path === '/api/juros' && (req.method === 'GET' || req.method === 'POST')) {
    // POST com { selic, focus, data_selic, data_focus }: registro manual a partir de fonte oficial (quando o BCB recusa o servidor)
    const corpo: any = req.method === 'POST' ? await req.json().catch(() => null) : null;
    if (corpo?.selic > 0 && corpo.selic < 50) {
      const ant = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'juros'`).first<{ valor: string }>().then(r => r ? JSON.parse(r.valor) as Juros : null);
      const manual: Juros = { selic: Number(corpo.selic), data_selic: String(corpo.data_selic ?? ''), focus: corpo.focus ?? {}, data_focus: corpo.data_focus ?? null,
        ipca_12m: corpo.ipca_12m != null ? Number(corpo.ipca_12m) : ant?.ipca_12m ?? null, data_ipca: corpo.data_ipca ?? ant?.data_ipca ?? null, atualizado_em: Date.now() };
      await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('juros', ?)`).bind(JSON.stringify(manual)).run();
      await audit(env, 'juros_manual', manual);
      return json(manual);
    }
    try { return json(await atualizarJuros(env, req.method === 'POST')); }
    catch (e: any) { return json({ erro: String(e?.message ?? e) }, 502); }
  }

  if (path === '/api/state' && req.method === 'GET') {
    try { return json(await state(env)); }
    catch (e) { return json({ erro: e instanceof LedgerError ? e.message : 'Erro ao montar o estado.' }, 500); }
  }

  if (path === '/api/movements' && req.method === 'GET') {
    const lim = Math.min(Number(url.searchParams.get('limit') ?? 200), 1000);
    const r = await env.DB.prepare('SELECT * FROM movements ORDER BY data DESC, id DESC LIMIT ?').bind(lim).all();
    return json(r.results);
  }

  // Prévia: aplica o lançamento num razão simulado e mostra o efeito ANTES de gravar
  if ((path === '/api/movements/preview' || path === '/api/movements') && req.method === 'POST') {
    let m: Movement;
    const body: any = await req.json().catch(() => ({}));
    try { m = normalizeMov(body); } catch (e) { return json({ erro: (e as Error).message }, 400); }
    const d = await loadAll(env);
    let antes, depois;
    try {
      antes = replay(d.movements);
      depois = replay([...d.movements, m]);
    } catch (e) { return json({ erro: (e as Error).message }, 400); }
    const t = m.ticker ?? '';
    const lotA = antes.lots.get(t), lotD = depois.lots.get(t);
    const efeito = {
      caixa: { antes: antes.caixa, depois: depois.caixa },
      posicao: t ? {
        ticker: t,
        qtd: { antes: lotA?.qtd ?? 0, depois: lotD?.qtd ?? 0 },
        preco_medio: { antes: +(lotA?.pm ?? 0).toFixed(2), depois: +(lotD?.pm ?? 0).toFixed(2) },
        realizado: +((lotD?.realizado ?? 0) - (lotA?.realizado ?? 0)).toFixed(2),
      } : null,
      avisos: [] as string[],
    };
    if (depois.caixa < 0) efeito.avisos.push('O caixa ficará negativo. Falta registrar um aporte?');
    if (t && !d.assets.some((a: any) => a.ticker === t)) efeito.avisos.push(`${t} é um ativo novo: será cadastrado e cotado automaticamente.`);

    if (path === '/api/movements/preview') return json({ lancamento: m, efeito });

    if (body.confirmado !== true) return json({ erro: 'Confirmação explícita necessária.' }, 400);
    const ins = await env.DB.prepare(
      `INSERT INTO movements (data, tipo, ticker, qtd, preco, valor, custos, subtipo, nota, origem)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual') RETURNING id`,
    ).bind(m.data, m.tipo, m.ticker, m.qtd, m.preco, m.valor, m.custos, m.subtipo, m.nota).first<{ id: number }>();
    if (t) {
      await env.DB.prepare('INSERT OR IGNORE INTO assets (ticker, nome) VALUES (?, ?)').bind(t, t).run();
      await refreshQuotes(env.DB, [t], env.BRAPI_TOKEN).catch(() => null);
    }
    await audit(env, 'lancamento_gravado', { id: ins?.id, ...m });
    await anotarDiario(env.DB, entradaLancamento(agoraLisboa().hora, m, 'manual')).catch(() => null);
    return json({ ok: true, id: ins?.id, efeito });
  }

  const anular = path.match(/^\/api\/movements\/(\d+)\/anular$/);
  if (anular && req.method === 'POST') {
    const id = Number(anular[1]);
    const d = await loadAll(env);
    try { replay(d.movements.map((x: any) => (x.id === id ? { ...x, anulado: 1 } : x))); }
    catch (e) { return json({ erro: 'Anular quebraria o razão: ' + (e as Error).message }, 400); }
    await env.DB.prepare('UPDATE movements SET anulado = 1 WHERE id = ?').bind(id).run();
    await audit(env, 'lancamento_anulado', { id });
    return json({ ok: true });
  }

  // Radar ao vivo: atualiza o que estiver velho (60 s no pregão; 10 min fora) e devolve preço, variação e mini-gráfico
  if (path === '/api/market/live' && req.method === 'GET') {
    const assets = await env.DB.prepare('SELECT ticker, nome FROM assets WHERE ativo = 1').all<{ ticker: string; nome: string }>();
    const indices = Object.keys(INDICES);
    const aberto = emPregao();
    const forcar = url.searchParams.get('forcar') === '1';
    await liveRefresh(env.DB, [...assets.results.map(a => a.ticker), ...indices], forcar ? 15_000 : aberto ? 60_000 : 10 * 60_000, env.BRAPI_TOKEN).catch(() => null);
    const st = await state(env);
    const q = await env.DB.prepare('SELECT ticker, preco, fechamento_ant, fonte, cotado_em, buscado_em, serie FROM quotes').all<any>();
    const Q = new Map(q.results.map((r: any) => [r.ticker, r]));
    const agora = Date.now();
    const linha = (t: string, nome: string) => {
      const r: any = Q.get(t);
      if (!r) return { ticker: t, nome, preco: null };
      return {
        ticker: t, nome, preco: r.preco, fechamento_ant: r.fechamento_ant,
        var: r.fechamento_ant ? Math.round((r.preco / r.fechamento_ant - 1) * 10000) / 100 : null,
        atraso_s: Math.max(0, Math.round((agora - r.cotado_em) / 1000)), consultado_ha_s: Math.round((agora - r.buscado_em) / 1000),
        fonte: r.fonte, serie: r.serie ? JSON.parse(r.serie) : null,
      };
    };
    return json({
      agora, pregao: pregao(), em_pregao: aberto,
      indices: indices.map(t => ({ ...linha(t, INDICES[t].nome), moeda: INDICES[t].moeda ?? 'BRL' })),
      ativos: st.posicoes.map(p => ({ ...linha(p.ticker, p.nome), qtd: p.qtd, valor: p.valor, peso: p.peso, zona: p.zona, var_dia_valor: p.var_dia_valor })),
      totais: { patrimonio: st.totais.patrimonio, investido: st.totais.investido, resultado_dia: st.totais.resultado_dia,
        resultado_dia_pct: st.totais.investido ? Math.round(st.totais.resultado_dia / (st.totais.investido - st.totais.resultado_dia) * 10000) / 100 : 0 },
      aviso: 'Dados gratuitos: ações e FIIs da B3 com até ~15 min de atraso; dólar e bitcoin quase em tempo real. Não é preço de execução.',
    });
  }

  // ───────── M.A.N.U.E.L. ─────────
  if (path === '/api/manuel/conversa' && req.method === 'GET') {
    const msgs = (await env.DB.prepare('SELECT * FROM (SELECT * FROM conversa ORDER BY id DESC LIMIT 80) ORDER BY id').all<any>()).results
      .map((m: any) => ({ ...m, meta: m.meta ? JSON.parse(m.meta) : null }));
    const ids = msgs.flatMap((m: any) => m.meta?.propostas ?? []);
    const cfg = await lerConfigIA(env);
    const uso = await env.DB.prepare('SELECT * FROM ia_uso WHERE dia = ?').bind(hojeISO()).first<any>();
    return json({ mensagens: msgs, propostas: await propostasPorIds(env, ids), config: cfg,
      chaves: { claude: !!env.ANTHROPIC_API_KEY, gemini: !!env.GEMINI_API_KEY }, uso: uso ?? { dia: hojeISO(), chamadas: 0, entrada: 0, saida: 0, locais: 0 } });
  }

  if (path === '/api/manuel/mensagem' && req.method === 'POST') {
    const body: any = await req.json().catch(() => ({}));
    const texto = String(body.texto ?? '').trim().slice(0, 4000);
    if (!texto) return json({ erro: 'Mensagem vazia.' }, 400);
    const cfg = await lerConfigIA(env);
    const tk = toolkit(env);
    const economico = cfg.economico !== false;
    let notasUsadas: { titulo: string; caminho: string }[] = [];
    const registrar = async (r: { texto: string; provedor: string; modelo: string; ferramentas: any[]; propostas: number[]; fontes: any[]; uso: { entrada: number; saida: number } }, extra: { local?: boolean; cache?: boolean } = {}) => {
      const meta = { provedor: r.provedor, modelo: r.modelo, ferramentas: r.ferramentas, propostas: r.propostas, fontes: r.fontes, uso: r.uso, ...(notasUsadas.length ? { notas: notasUsadas } : {}), ...extra };
      if (r.texto) await anotarDiario(env.DB, entradaConversa(agoraLisboa().hora, texto, r.texto)).catch(() => null);
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO conversa (papel, texto) VALUES ('usuario', ?)`).bind(texto),
        env.DB.prepare(`INSERT INTO conversa (papel, texto, meta) VALUES ('manuel', ?, ?)`).bind(r.texto || '(sem texto)', JSON.stringify(meta)),
        extra.local || extra.cache
          ? env.DB.prepare(`INSERT INTO ia_uso (dia, locais) VALUES (?, 1) ON CONFLICT(dia) DO UPDATE SET locais = locais + 1`).bind(hojeISO())
          : env.DB.prepare(`INSERT INTO ia_uso (dia, chamadas, entrada, saida) VALUES (?, 1, ?, ?)
        ON CONFLICT(dia) DO UPDATE SET chamadas = chamadas + 1, entrada = entrada + excluded.entrada, saida = saida + excluded.saida`).bind(hojeISO(), r.uso.entrada, r.uso.saida),
      ]);
      return json({ texto: r.texto, meta, propostas: await propostasPorIds(env, r.propostas) });
    };

    // 1. Motor local: só o que é dado puro e determinístico (leitura, zona, magic number, marcos, renda,
    // um ativo, lançamentos claros). Qualquer coisa que peça interpretação, sugestão, humor ou cenário
    // (ex.: "o que acha?", "e agora?", perguntas vagas ou de bate-papo) devolve null e cai para a IA —
    // sem precisar do prefixo "ia:". É isso que faz o M.A.N.U.E.L. responder como um agente, não um robô de leitura.
    const local = await responderLocal(texto, tk, new Date(), false).catch(() => null);
    if (local) return registrar(local, { local: true });
    // 2. Mesma pergunta com a mesma carteira na última hora: reaproveita a resposta
    const st = await tk.state();
    const digital = (st.posicoes || []).map((p: any) => `${p.ticker}:${p.qtd}`).join(',') + '|' + st.totais.caixa + '|' + hojeISO();
    const chave = 'resp:' + normalizar(texto.replace(/^ia:\s*/i, '')) + '#' + digital;
    if (economico) {
      const salvo = await tk.memo!.get(chave).catch(() => null);
      if (salvo) return registrar({ ...JSON.parse(salvo), propostas: [], uso: { entrada: 0, saida: 0 } }, { cache: true });
    }
    // 3. IA, dentro dos limites do dia
    const uso = await env.DB.prepare('SELECT chamadas, entrada, saida FROM ia_uso WHERE dia = ?').bind(hojeISO()).first<{ chamadas: number; entrada: number; saida: number }>();
    if ((uso?.chamadas ?? 0) >= cfg.limite_diario) return json({ erro: `Limite diário de ${cfg.limite_diario} consultas à IA atingido. As respostas locais continuam funcionando. Ajuste em Ajustes → Inteligência.` }, 429);
    if ((uso?.entrada ?? 0) + (uso?.saida ?? 0) >= cfg.limite_tokens) return json({ erro: `Teto diário de ${(cfg.limite_tokens / 1000).toFixed(0)}k tokens atingido. As respostas locais continuam funcionando. Ajuste em Ajustes → Inteligência.` }, 429);
    const hist = (await env.DB.prepare('SELECT papel, texto FROM (SELECT * FROM conversa ORDER BY id DESC LIMIT 12) ORDER BY id').all<any>()).results;
    let r;
    try {
      // o cérebro: as notas do Obsidian que tocam na pergunta (teses, estudos, decisões e o diário recente)
      const trechos = await buscarNotas(env.DB, texto + ' ' + hist.slice(-2).map((h: any) => h.papel === 'usuario' ? h.texto : '').join(' ')).catch(() => []);
      notasUsadas = trechos.map(t => ({ titulo: t.titulo, caminho: t.caminho }));
      r = await conversar({ texto: texto.replace(/^ia:\s*/i, ''), historico: hist, tk, cfg, chaves: { anthropic: env.ANTHROPIC_API_KEY, gemini: env.GEMINI_API_KEY },
        estrategia: st.estrategia, regras: st.regras, lentes: st.lentes, cerebro: (await memoriaFixa(env.DB)) + blocoCerebro(trechos.filter(t => !t.caminho.endsWith('Memória do Comandante.md'))),
        cliente: env.EDICAO === 'cliente' ? { nome: (st as any).perfil?.nome ?? null, matriz: (st as any).matriz?.regras ?? MATRIZ_LIMPA } : undefined });
    } catch (e) { return json({ erro: (e as Error).message }, 502); }
    if (economico && !r.propostas.length && r.texto)
      await tk.memo!.set(chave, JSON.stringify({ texto: r.texto, provedor: r.provedor, modelo: r.modelo, ferramentas: r.ferramentas, fontes: r.fontes }), 60).catch(() => null);
    return registrar(r);
  }

  // ───────── dados de mercado sob demanda (o cron faz uma vez por dia) ─────────
  if (path === '/api/auditoria' && req.method === 'POST') {
    try { return json(await auditoriaBanco(env, true) ?? { erro: 'Open Finance não configurado.' }); }
    catch (e: any) { return json({ erro: String(e?.message ?? e) }, 502); }
  }
  if (path === '/api/auto/desfazer' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    try { return json(await desfazerAuto(env, Number(b.em))); } catch (e: any) { return json({ erro: String(e?.message ?? e) }, 400); }
  }
  if (path === '/api/mercado/atualizar' && req.method === 'POST') {
    return json(await mercadoDiario(env, true));
  }

  // ───────── plano escrito (estratégia e regras): atualização pelo dono, com auditoria ─────────
  if (path === '/api/estrategia' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    const ops: D1PreparedStatement[] = [];
    if (b.estrategia && typeof b.estrategia === 'object') {
      const atual = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'estrategia'`).first<{ valor: string }>();
      const novo = { ...(atual ? JSON.parse(atual.valor) : {}), ...b.estrategia, atualizado_em: new Date().toISOString().slice(0, 10) };
      for (const k of (Array.isArray(b.remover) ? b.remover : [])) delete novo[String(k)];
      ops.push(env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('estrategia', ?)`).bind(JSON.stringify(novo)));
    }
    if (Array.isArray(b.regras)) ops.push(env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('regras', ?)`).bind(JSON.stringify(b.regras.map((x: any) => String(x).slice(0, 400)).slice(0, 30))));
    if (Array.isArray(b.lentes)) ops.push(env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('lentes', ?)`).bind(JSON.stringify(b.lentes.slice(0, 10))));
    if (!ops.length) return json({ erro: 'Nada para atualizar.' }, 400);
    await env.DB.batch(ops);
    await audit(env, 'plano_escrito_atualizado', { campos: [b.estrategia ? 'estrategia' : '', b.regras ? 'regras' : '', b.lentes ? 'lentes' : ''].filter(Boolean), remover: b.remover ?? [] });
    return json({ ok: true });
  }

  // ───────── perfil e onboarding (primeiro acesso, conduzido pelo Manuel) ─────────
  if (path === '/api/perfil' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    const atual = (await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'perfil'`).first<{ valor: string }>()) ;
    const p = { ...(atual ? JSON.parse(atual.valor) : {}) };
    if (typeof b.nome === 'string' && b.nome.trim()) p.nome = b.nome.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (b.termos === true) p.termos_em = new Date().toISOString();
    if (b.etapa != null) p.etapa = Math.max(0, Math.min(20, Number(b.etapa) || 0));
    await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('perfil', ?)`).bind(JSON.stringify(p)).run();
    return json(p);
  }
  // Começo do zero: o Manuel e o QG montam o núcleo inicial a partir do Universo INSA, pelos dados do dia,
  // e mostram a primeira ordem de aporte. Nada é gravado aqui: o Comandante confirma no fim do onboarding.
  if (path === '/api/onboarding/sugestao' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    const aporte = Math.max(0, Math.min(1e6, Number(b.aporte) || 0)), caixa = Math.max(0, Math.min(1e9, Number(b.caixa) || 0));
    const universo = Object.values(UNIVERSO_INSA).flat();
    await env.DB.batch(universo.map(t => env.DB.prepare('INSERT OR IGNORE INTO assets (ticker, nome) VALUES (?, ?)').bind(t, t)));
    await Promise.all([refreshQuotes(env.DB, universo, env.BRAPI_TOKEN).catch(() => null), atualizarDadosMercado(env.DB, universo, env.BRAPI_TOKEN).catch(() => null)]);
    const rows = (await env.DB.prepare(`SELECT a.ticker, a.div_12m, a.pagamentos_12m, a.meses_pagos, q.preco FROM assets a LEFT JOIN quotes q ON q.ticker = a.ticker WHERE a.ticker IN (${universo.map(() => '?').join(',')})`).bind(...universo).all<any>()).results;
    const R = new Map(rows.map((r: any) => [r.ticker, r]));
    const porBloco = aporte >= 1500 ? 2 : 1;   // pouco dinheiro: um por bloco (migalhas não compõem)
    const blocos = (Object.entries(UNIVERSO_INSA) as [string, string[]][]).map(([id, tks]) => {
      const av = tks.map((t, ordem) => {
        const r: any = R.get(t) ?? {}, preco = Number(r.preco) || 0, div = Number(r.div_12m) || 0;
        const dy = preco ? div / preco * 100 : 0, teto = div / 0.06, mensal = (Number(r.pagamentos_12m) || 0) >= 11;
        const ataque = preco > 0 && preco <= teto;
        // renda + margem de segurança (Bazin) + regularidade; a ordem do universo desempata
        const nota = id === 'crescimento' ? 10 - ordem : dy * (ataque ? 1.25 : 0.8) + (mensal ? 1.5 : 0) - ordem * 0.05;
        const motivo = id === 'crescimento' ? `crescimento com dividendos${dy ? `, DY ${dy.toFixed(1).replace('.', ',')}%` : ''}`
          : `DY ${dy.toFixed(1).replace('.', ',')}% em 12 meses${mensal ? ', paga todo mês' : ''}${preco && teto ? `, ${ataque ? 'abaixo' : 'acima'} do preço-teto (R$ ${teto.toFixed(2).replace('.', ',')})` : ''}`;
        return { ticker: t, preco: Math.round(preco * 100) / 100, dy: Math.round(dy * 10) / 10, mensal, ataque, nota, motivo };
      }).filter(x => x.preco > 0).sort((a, z) => z.nota - a.nota);
      return { id, escolhidos: av.slice(0, porBloco), reservas: av.slice(porBloco) };
    });
    const MZ = { ...MATRIZ_LIMPA, blocos: MATRIZ_LIMPA.blocos.map(bl => ({ ...bl, tickers: blocos.find(x => x.id === bl.id)?.escolhidos.map(e => e.ticker) ?? [] })) };
    const precos = Object.fromEntries(rows.filter((r: any) => r.preco).map((r: any) => [r.ticker, Number(r.preco)]));
    const ordem = aporte > 0 ? ordemAporte([], caixa, 0, aporte, MZ, precos) : null;
    return json({ por_bloco: porBloco, blocos, ordem });
  }

  if (path === '/api/onboarding' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    const perfilRow = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'perfil'`).first<{ valor: string }>();
    const perfil = perfilRow ? JSON.parse(perfilRow.valor) : {};
    if (!perfil.termos_em) return json({ erro: 'Aceite os termos de uso antes de concluir.' }, 400);
    const d = await loadAll(env);
    const aporte = Math.max(0, Math.min(1e7, Number(b.aporte_minimo) || 0));
    const meta = Math.max(100, Math.min(1e7, Number(b.meta_mensal) || 5000));
    const caixa = Math.max(0, Math.min(1e9, Number(b.caixa) || 0));
    const hoje = new Date().toISOString().slice(0, 10);
    const posicoes = (Array.isArray(b.posicoes) ? b.posicoes : []).slice(0, 60).map((x: any) => ({
      ticker: String(x.ticker ?? '').trim().toUpperCase(), qtd: Number(x.qtd), pm: Number(x.pm), bloco: String(x.bloco ?? ''),
    })).filter((x: any) => /^[A-Z0-9]{4,7}$/.test(x.ticker) && x.qtd > 0 && x.pm >= 0);
    // a carteira só entra numa nuvem vazia (evita duplicar ao repetir o onboarding)
    const movs: Movement[] = d.movements.length ? [] : [
      ...posicoes.map((x: any) => normalizeMov({ data: hoje, tipo: 'saldo_inicial', ticker: x.ticker, qtd: x.qtd, preco: x.pm, nota: 'Carteira inicial (primeiro acesso)' })),
      ...(caixa > 0 ? [normalizeMov({ data: hoje, tipo: 'aporte', valor: caixa, nota: 'Caixa inicial (primeiro acesso)' })] : []),
    ];
    try { replay([...d.movements, ...movs]); } catch (e) { return json({ erro: (e as Error).message }, 400); }
    // matriz do cliente: Método INSA limpo + os ativos dele, cada um no bloco escolhido (ou deduzido)
    const base = d.settings.matriz ?? MATRIZ_LIMPA;
    const ids = new Set(base.blocos.map((x: any) => x.id));
    const blocos = base.blocos.map((bl: any) => ({ ...bl, tickers: [...bl.tickers] }));
    for (const x of posicoes) {
      const id = (ids.has(x.bloco) && x.bloco !== 'caixa' ? x.bloco : blocoDe(x.ticker, { ...MATRIZ_LIMPA, blocos }, {})) as BlocoId;
      const bl = blocos.find((y: any) => y.id === id); if (bl && !bl.tickers.includes(x.ticker)) bl.tickers.push(x.ticker);
    }
    // começo do zero: o núcleo que o Comandante aceitou entra na matriz, na ordem escolhida
    const escolhidos: string[] = [];
    for (const [id, tks] of Object.entries(b.escolhidos && typeof b.escolhidos === 'object' ? b.escolhidos : {})) {
      const bl = blocos.find((y: any) => y.id === id); if (!bl || id === 'caixa' || !Array.isArray(tks)) continue;
      for (const t of (tks as any[]).map(x => String(x).toUpperCase()).filter(x => /^[A-Z0-9]{4,7}$/.test(x)).slice(0, 5)) if (!bl.tickers.includes(t)) { bl.tickers.push(t); escolhidos.push(t); }
    }
    const fiis = blocos.find((y: any) => y.id === 'fiis')?.tickers ?? [];
    const marcos = [100, 500, 1000, 5000, 20000].filter(v => v < meta).concat(meta);
    const matriz = { ...base, blocos, meta_mensal: meta, marcos, fii_tijolo: base.fii_tijolo?.length ? base.fii_tijolo : fiis, fii_papel: base.fii_papel ?? [] };
    const ops = [
      ...movs.map(m => env.DB.prepare(`INSERT INTO movements (data, tipo, ticker, qtd, preco, valor, custos, subtipo, nota, origem) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'onboarding')`)
        .bind(m.data, m.tipo, m.ticker ?? null, m.qtd ?? null, m.preco ?? null, m.valor ?? null, m.custos ?? 0, m.subtipo ?? null, m.nota ?? null)),
      ...[...posicoes.map((x: any) => x.ticker), ...escolhidos].map((t: string) => env.DB.prepare('INSERT OR IGNORE INTO assets (ticker, nome) VALUES (?, ?)').bind(t, t)),
      // estratégia de aporte crescente: parte do aporte mínimo informado, +10% acima da inflação todo janeiro
      env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('estrategia', ?)`).bind(JSON.stringify({ ...(d.settings.estrategia ?? {}),
        aporte_plano: { ano_base: new Date().getUTCFullYear(), base: aporte, crescimento_real: 10, desde: hoje } })),
      env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('matriz', ?)`).bind(JSON.stringify(matriz)),
      env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('missao', ?)`).bind(JSON.stringify({ meta_mensal: meta, dy_missao: 8, marcos, teto_concentracao: 25 })),
      env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('aporte_mensal', ?)`).bind(JSON.stringify(aporte)),
      env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('perfil', ?)`).bind(JSON.stringify({ ...perfil, onboarding_em: new Date().toISOString(), etapa: 99 })),
    ];
    await env.DB.batch(ops);
    // o universo consultado no começo do zero não polui o Radar: fica só o que entrou na carteira ou na matriz
    { const fica = new Set([...posicoes.map((x: any) => x.ticker), ...blocos.flatMap((y: any) => y.tickers)]);
      const sai = Object.values(UNIVERSO_INSA).flat().filter(t => !fica.has(t));
      if (fica.size) await env.DB.prepare(`UPDATE assets SET ativo = 1 WHERE ticker IN (${[...fica].map(() => '?').join(',')})`).bind(...fica).run();
      if (sai.length) await env.DB.prepare(`UPDATE assets SET ativo = 0 WHERE ticker IN (${sai.map(() => '?').join(',')})`).bind(...sai).run(); }
    if (posicoes.length || escolhidos.length) await refreshQuotes(env.DB, [...posicoes.map((x: any) => x.ticker), ...escolhidos], env.BRAPI_TOKEN).catch(() => null);
    await audit(env, 'onboarding_concluido', { ativos: posicoes.length, caixa, aporte, meta });
    return json({ ok: true, lancamentos: movs.length, ativos: posicoes.length });
  }

  // ───────── clientes (só na nuvem do dono): convite de uma nuvem de cliente ─────────
  if (path === '/api/admin/convite' && req.method === 'POST') {
    if (env.EDICAO === 'cliente' || !env.SETUP_TOKEN) return json({ erro: 'Disponível só na nuvem do dono.' }, 403);
    const b: any = await req.json().catch(() => ({}));
    const slug = String(b.slug ?? '').trim().toLowerCase();
    if (!slugValido(slug)) return json({ erro: 'Identificador inválido: use letras minúsculas, números e hífen (ex.: cliente-01).' }, 400);
    const sub = new URL(req.url).hostname.match(/^[^.]+\.([^.]+)\.workers\.dev$/)?.[1] ?? 'insa-army';
    const url = urlCliente(slug, sub);
    const vivo = await fetch(url + '/api/session').then(r => r.ok ? r.json() as Promise<any> : null).catch(() => null);
    await audit(env, 'convite_cliente_consultado', { slug });
    return json({ slug, url, codigo: await codigoConvite(env.SETUP_TOKEN, slug), no_ar: !!vivo?.nuvem, ja_ativado: !!vivo?.configurado });
  }

  // ───────── cérebro (Obsidian): o app do PC envia as notas e grava o diário ─────────
  if (path === '/api/cerebro/status' && req.method === 'GET') {
    const n = await env.DB.prepare(`SELECT COUNT(*) AS n, MAX(recebido_em) AS ultima FROM cerebro_notas`).first<{ n: number; ultima: number | null }>();
    const p = await env.DB.prepare(`SELECT COUNT(*) AS n FROM cerebro_saida WHERE entregue_em IS NULL`).first<{ n: number }>();
    const m = await env.DB.prepare(`SELECT COUNT(*) AS n FROM cerebro_notas WHERE caminho LIKE ?`).bind(`${PASTA}/%`).first<{ n: number }>();
    return json({ notas: n?.n ?? 0, memoria: m?.n ?? 0, cofre: (n?.n ?? 0) - (m?.n ?? 0), cofre_ligado: await cofreLigado(env.DB), ultima_sync: n?.ultima ?? null, pendentes: p?.n ?? 0, pasta: PASTA });
  }
  if (path === '/api/cerebro/notas' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    const notas = (Array.isArray(b.notas) ? b.notas : []).slice(0, 200).map(notaValida).filter(Boolean) as ReturnType<typeof notaValida>[];
    const agora = Date.now();
    // primeira sincronização do cofre: a memória que o Manuel já escreveu na nuvem vai inteira para o Obsidian
    if (!(await cofreLigado(env.DB))) {
      await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('cofre_ligado', ?)`).bind(JSON.stringify(agora)).run();
      const proprias = (await env.DB.prepare(`SELECT caminho, conteudo FROM cerebro_notas WHERE caminho LIKE ?`).bind(`${PASTA}/%`).all<any>()).results;
      for (const n of proprias) await env.DB.prepare(`INSERT INTO cerebro_saida (caminho, conteudo, modo, criado_em) VALUES (?, ?, 'criar', ?)`).bind(n.caminho, n.conteudo, agora).run();
    }
    const ops = notas.map(n => env.DB.prepare(`INSERT OR REPLACE INTO cerebro_notas (caminho, titulo, conteudo, busca, tags, mtime, recebido_em) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(n!.caminho, n!.titulo, n!.conteudo, textoBusca(n!), n!.tags ?? null, n!.mtime ?? null, agora));
    for (let i = 0; i < ops.length; i += 50) await env.DB.batch(ops.slice(i, i + 50));
    let removidas = 0;
    if (Array.isArray(b.todos)) {   // lista completa do cofre: o que sumiu de lá sai do índice
      const vivos = new Set(b.todos.map((c: any) => String(c).replace(/\\/g, '/')));
      const tem = (await env.DB.prepare(`SELECT caminho FROM cerebro_notas`).all<{ caminho: string }>()).results;
      // a memória do próprio Manuel (pasta INSA Command) nunca sai por não estar no cofre: pode ainda não ter sido entregue
      const mortos = tem.filter(x => !vivos.has(x.caminho) && !x.caminho.startsWith(`${PASTA}/`)).map(x => x.caminho);
      for (let i = 0; i < mortos.length; i += 50) await env.DB.batch(mortos.slice(i, i + 50).map(c => env.DB.prepare(`DELETE FROM cerebro_notas WHERE caminho = ?`).bind(c)));
      removidas = mortos.length;
    }
    if (notas.length || removidas) await audit(env, 'cerebro_sincronizado', { notas: notas.length, removidas });
    return json({ ok: true, recebidas: notas.length, removidas });
  }
  if (path === '/api/cerebro/saida' && req.method === 'GET') {
    const r = await env.DB.prepare(`SELECT id, caminho, conteudo, modo FROM cerebro_saida WHERE entregue_em IS NULL ORDER BY id LIMIT 100`).all();
    return json(r.results);
  }
  if (path === '/api/cerebro/saida/ok' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter((x: number) => Number.isInteger(x)).slice(0, 200);
    if (ids.length) await env.DB.batch(ids.map((id: number) => env.DB.prepare(`UPDATE cerebro_saida SET entregue_em = ? WHERE id = ?`).bind(Date.now(), id)));
    await env.DB.prepare(`DELETE FROM cerebro_saida WHERE entregue_em < ?`).bind(Date.now() - 30 * 864e5).run();
    return json({ ok: true, entregues: ids.length });
  }

  if (path === '/api/manuel/limpar' && req.method === 'POST') {
    await env.DB.prepare('DELETE FROM conversa').run();
    await audit(env, 'conversa_limpa');
    return json({ ok: true });
  }

  const prop = path.match(/^\/api\/manuel\/propostas\/(\d+)\/(confirmar|recusar)$/);
  if (prop && req.method === 'POST') {
    const id = Number(prop[1]);
    const p = (await propostasPorIds(env, [id]))[0];
    if (!p) return json({ erro: 'Proposta não encontrada.' }, 404);
    if (p.status !== 'pendente') return json({ erro: `Proposta já ${p.status}.` }, 409);
    if (prop[2] === 'recusar') {
      await env.DB.prepare(`UPDATE propostas SET status = 'recusada', resolvida_em = datetime('now') WHERE id = ?`).bind(id).run();
      await audit(env, 'proposta_recusada', { id });
      return json({ ok: true, status: 'recusada' });
    }
    let m: Movement;
    try { m = normalizeMov(p.lancamento); await previa(env, m); }   // revalida contra o razão de agora
    catch (e) { return json({ erro: 'A proposta não é mais válida: ' + (e as Error).message }, 400); }
    const movId = await gravar(env, m, 'ia_confirmada');
    await env.DB.prepare(`UPDATE propostas SET status = 'confirmada', resolvida_em = datetime('now'), movimento_id = ? WHERE id = ?`).bind(movId, id).run();
    return json({ ok: true, status: 'confirmada', movimento_id: movId });
  }

  // Ouvir: transcreve um áudio curto (Windows e reserva do Android). Conta no uso de IA do dia.
  if (path === '/api/manuel/ouvir' && req.method === 'POST') {
    if (!env.GEMINI_API_KEY) return json({ erro: 'Ouvir pelo PC requer a chave do Gemini.' }, 400);
    const body: any = await req.json().catch(() => ({}));
    const audio = String(body.audio ?? ''), mime = String(body.mime ?? '');
    if (!audio || audio.length > 2_800_000 || !/^audio\/[a-z0-9.+-]+(;\s*codecs=[a-z0-9.,"]+)?$/i.test(mime)) return json({ erro: 'Áudio inválido ou longo demais (máx. ~60 s).' }, 400);
    try {
      const r = await transcrever(audio, mime.split(';')[0], env.GEMINI_API_KEY, fetch);
      await env.DB.prepare(`INSERT INTO ia_uso (dia, chamadas, entrada, saida) VALUES (?, 1, ?, ?)
        ON CONFLICT(dia) DO UPDATE SET chamadas = chamadas + 1, entrada = entrada + excluded.entrada, saida = saida + excluded.saida`).bind(hojeISO(), r.uso.entrada, r.uso.saida).run();
      return json({ texto: r.texto });
    } catch (e) { return json({ erro: (e as Error).message }, 502); }
  }

  // Saudação diária: leitura do dia pelo motor local (0 tokens), sem entrar no histórico da conversa
  if (path === '/api/manuel/saudacao' && req.method === 'GET') {
    const tk = toolkit(env);
    const r = await responderLocal('leitura do dia', tk, new Date(), true).catch(() => null);
    const st = await tk.state();
    return json({ texto: r?.texto ?? '', resultado_dia: st.totais.resultado_dia ?? 0, patrimonio: st.totais.patrimonio,
      variacao_pct: st.totais.patrimonio ? (st.totais.resultado_dia ?? 0) / (st.totais.patrimonio - (st.totais.resultado_dia ?? 0)) * 100 : 0,
      alertas: (st.alertas || []).length, em_ataque: st.missao?.em_ataque ?? 0 });
  }

  if (path === '/api/manuel/voz' && req.method === 'POST') {
    if (!env.GEMINI_API_KEY) return json({ erro: 'Voz natural requer a chave do Gemini.' }, 400);
    const body: any = await req.json().catch(() => ({}));
    const cfg = await lerConfigIA(env);
    try {
      const audio = await voz(String(body.texto ?? '').slice(0, 1500), env.GEMINI_API_KEY, String(body.voz || cfg.voz_nome), fetch,
        ['alerta', 'conquista', 'ensino', 'padrao'].includes(body.tom) ? body.tom : undefined);
      return new Response(audio, { headers: { 'Content-Type': 'audio/wav' } });
    } catch (e) { return json({ erro: (e as Error).message }, 502); }
  }

  if (path === '/api/manuel/config' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    const atual = await lerConfigIA(env);
    const novo = {
      provedor: b.provedor === 'gemini' ? 'gemini' : b.provedor === 'claude' ? 'claude' : atual.provedor,
      modeloClaude: /^claude-[a-z0-9.-]{3,60}$/.test(b.modeloClaude ?? '') ? b.modeloClaude : atual.modeloClaude,
      modeloGemini: b.modeloGemini === 'auto' || /^gemini-[a-z0-9.-]{3,60}$/.test(b.modeloGemini ?? '') ? b.modeloGemini : atual.modeloGemini,
      limite_diario: Number.isInteger(b.limite_diario) && b.limite_diario >= 1 && b.limite_diario <= 1000 ? b.limite_diario : atual.limite_diario,
      limite_tokens: Number.isInteger(b.limite_tokens) && b.limite_tokens >= 5000 && b.limite_tokens <= 5_000_000 ? b.limite_tokens : atual.limite_tokens,
      economico: typeof b.economico === 'boolean' ? b.economico : atual.economico !== false,
      voz_motor: ['windows', 'gemini', 'desligada'].includes(b.voz_motor) ? b.voz_motor : atual.voz_motor,
      voz_nome: /^[A-Za-z]{2,20}$/.test(b.voz_nome ?? '') ? b.voz_nome : atual.voz_nome,
      fala_auto: typeof b.fala_auto === 'boolean' ? b.fala_auto : atual.fala_auto,
      voz_v2: true,
    };
    await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('ia_config', ?)`).bind(JSON.stringify(novo)).run();
    return json(novo);
  }

  if (path === '/api/historico-legado' && req.method === 'GET') {
    const r = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'historico_legado'`).first<{ valor: string }>();
    return json(r ? JSON.parse(r.valor) : null);
  }

  if (path === '/api/market/refresh' && req.method === 'POST') {
    const t = await env.DB.prepare('SELECT ticker FROM assets WHERE ativo = 1').all<{ ticker: string }>();
    return json(await refreshQuotes(env.DB, t.results.map(r => r.ticker), env.BRAPI_TOKEN));
  }

  // Importação de migração (arquivo .json do INSA Wallet). Nada vem embutido no app.
  // Com o razão vazio, importa direto. Com lançamentos, só com "substituir": anula tudo (sem apagar) e faz backup antes.
  if (path === '/api/admin/import-migration' && req.method === 'POST') {
    const body: any = await req.json().catch(() => ({}));
    let mig;
    try { mig = validarMigracao(body.migracao, body.posicoes, body.caixa, body.data_base); }
    catch (e) { return json({ erro: (e as Error).message }, 400); }
    if (body.confirmado !== true) return json({ erro: 'Confirmação explícita necessária.' }, 400);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM movements WHERE anulado = 0').first<{ n: number }>();
    const existentes = n?.n ?? 0;
    if (existentes > 0 && body.substituir !== true) return json({ erro: 'O razão já tem lançamentos. Marque "substituir" para anular o razão atual e importar.', existentes }, 409);
    let backup: string | null = null;
    if (existentes > 0 && env.DESKTOP?.backup) backup = await env.DESKTOP.backup('antes-da-migracao');
    const movs = seedMovements(mig);
    try { replay(movs as Movement[]); } catch (e) { return json({ erro: 'Migração inválida: ' + (e as Error).message }, 400); }
    const assets = seedAssets(mig);
    const settings = seedSettings(mig);
    await env.DB.batch([
      env.DB.prepare(`UPDATE movements SET anulado = 1, nota = COALESCE(nota || ' · ', '') || 'anulado pela migração de ' || ? WHERE anulado = 0`).bind(mig.data_base),
      ...assets.map((a: any) => env.DB.prepare(
        `INSERT OR REPLACE INTO assets (ticker, nome, tipo, setor, camada, dy_ref, div_mes_cota, mensal, teto_bazin, hi52, lo52, ativo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      ).bind(a.ticker, a.nome, a.tipo, a.setor, a.camada, a.dy_ref, a.div_mes_cota, a.mensal, a.teto_bazin, a.hi52, a.lo52)),
      ...movs.map((m: any) => env.DB.prepare(
        `INSERT INTO movements (data, tipo, ticker, qtd, preco, valor, estimado, nota, origem) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(m.data, m.tipo, m.ticker ?? null, m.qtd ?? null, m.preco ?? null, m.valor ?? null, m.estimado ?? 0, m.nota, m.origem)),
      ...Object.entries(settings).map(([k, v]) => env.DB.prepare('INSERT OR REPLACE INTO settings (chave, valor) VALUES (?, ?)').bind(k, JSON.stringify(v))),
    ]);
    await audit(env, 'migracao_importada', { data_base: mig.data_base, posicoes: mig.posicoes.length, caixa: mig.caixa, anulados: existentes, backup });
    await refreshQuotes(env.DB, assets.map((a: any) => a.ticker), env.BRAPI_TOKEN).catch(() => null);
    return json({ ok: true, lancamentos: movs.length, ativos: assets.length, anulados: existentes, backup });
  }

  // Recebe o razão completo de outro aparelho (ex.: o PC indo para a nuvem). Só com o razão daqui vazio.
  if (path === '/api/admin/import-completo' && req.method === 'POST') {
    const b: any = await req.json().catch(() => null);
    if (!b || !Array.isArray(b.movements) || !Array.isArray(b.assets) || typeof b.settings !== 'object') return json({ erro: 'Formato inválido.' }, 400);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM movements WHERE anulado = 0').first<{ n: number }>();
    if ((n?.n ?? 0) > 0) return json({ erro: 'A nuvem já tem lançamentos. Nada foi importado.', existentes: n?.n }, 409);
    const TIPOS = new Set(['saldo_inicial', 'compra', 'venda', 'provento', 'aporte', 'retirada', 'desdobramento', 'grupamento', 'taxa', 'ajuste_caixa']);
    const movs = b.movements.filter((m: any) => TIPOS.has(m.tipo) && /^\d{4}-\d{2}-\d{2}$/.test(m.data)).slice(0, 20000);
    try { replay(movs); } catch (e) { return json({ erro: 'Razão recebido é inválido: ' + (e as Error).message }, 400); }
    const s = (v: unknown, max = 280) => (v == null ? null : String(v).slice(0, max));
    const num = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
    const BLOQUEADAS = new Set(['pin', 'update_feed', 'dono_configurado']);
    await env.DB.batch([
      ...b.assets.filter((a: any) => /^[A-Z0-9]{4,7}$/.test(a.ticker)).map((a: any) => env.DB.prepare(
        `INSERT OR REPLACE INTO assets (ticker, nome, tipo, setor, camada, dy_ref, div_mes_cota, mensal, teto_bazin, hi52, lo52, ativo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(a.ticker, s(a.nome, 80), s(a.tipo, 40), s(a.setor, 60), s(a.camada, 60), num(a.dy_ref), num(a.div_mes_cota), a.mensal ? 1 : 0, num(a.teto_bazin), num(a.hi52), num(a.lo52), a.ativo === 0 ? 0 : 1)),
      ...movs.map((m: any) => env.DB.prepare(
        `INSERT INTO movements (data, tipo, ticker, qtd, preco, valor, custos, subtipo, estimado, nota, origem, criado_em, anulado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), ?)`,
      ).bind(m.data, m.tipo, s(m.ticker, 7), num(m.qtd), num(m.preco), num(m.valor), num(m.custos) ?? 0, s(m.subtipo, 20), m.estimado ? 1 : 0, s(m.nota), s(m.origem, 40) ?? 'importacao', s(m.criado_em, 30), m.anulado ? 1 : 0)),
      ...Object.entries(b.settings).filter(([k]) => !BLOQUEADAS.has(k) && /^[a-z_]{2,40}$/.test(k))
        .map(([k, v]) => env.DB.prepare('INSERT OR REPLACE INTO settings (chave, valor) VALUES (?, ?)').bind(k, JSON.stringify(v))),
    ]);
    await audit(env, 'importacao_completa', { lancamentos: movs.length, ativos: b.assets.length });
    await refreshQuotes(env.DB, b.assets.map((a: any) => a.ticker), env.BRAPI_TOKEN).catch(() => null);
    return json({ ok: true, lancamentos: movs.length, ativos: b.assets.length });
  }

  // ───────── Banco (Open Finance via Pluggy): só leitura ─────────
  // conexão do banco feita dentro do app (widget Pluggy Connect); o itemId fica no D1 e vale mais que o segredo
  const itemSalvo = async () => (await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'pluggy_item'`).first<{ valor: string }>())?.valor;
  const envBanco = async () => { const v = await itemSalvo(); return v ? { ...env, PLUGGY_ITEM_ID: JSON.parse(v) } : env; };
  if (path === '/api/banco/connect-token' && req.method === 'POST') {
    try { return json({ token: await tokenConnect(env) }); } catch (e: any) { return json({ erro: String(e?.message ?? e) }, 502); }
  }
  if (path === '/api/banco/item' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    const id = String(b?.itemId ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ erro: 'ID de conexão inválido.' }, 400);
    const ok = await itemExiste(env, fetch, id);
    if (!ok.ok) return json({ erro: ok.erro }, 400);
    await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('pluggy_item', ?)`).bind(JSON.stringify(id)).run();
    await audit(env, 'banco_conectado', { banco: ok.banco });
    return json({ ok: true, banco: ok.banco, status: ok.status });
  }
  if (path === '/api/banco/status' && req.method === 'GET') {
    // diagnóstico sem expor as chaves: só formato e tamanho (a Pluggy usa UUIDs de 36 caracteres)
    const fmt = (v?: string) => ({ tamanho: (v ?? '').length, uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v ?? ''), aspas_ou_espaco: /["'\s]/.test(v ?? '') });
    const eb = await envBanco();
    const it = eb.PLUGGY_ITEM_ID && credenciais(env) ? await itemExiste(env, fetch, eb.PLUGGY_ITEM_ID) : null;
    return json({ configurado: bancoConfigurado(eb), credenciais: credenciais(env), conexao: it, conectado_no_app: !!(await itemSalvo()), client_id: fmt(env.PLUGGY_CLIENT_ID), client_secret: fmt(env.PLUGGY_CLIENT_SECRET), item_id: fmt(env.PLUGGY_ITEM_ID) });
  }
  // Extrato movimento a movimento (só leitura, só para o dono): é dele que saem os lançamentos
  if (path === '/api/banco/extrato' && req.method === 'GET') {
    try {
      const eb = await envBanco();
      const q = url.searchParams.get('desde') ?? '';
      const desde = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
      const banco = await lerBanco(eb);
      const conta = await lerExtrato(eb, banco.contas, desde);
      await audit(env, 'banco_extrato', { movimentos: conta.length });
      return json({ conexao: banco.conexao, conta, investimentos: banco.investimentos.map(i => ({ ticker: i.ticker, nome: i.nome, tipo: i.tipo, saldo: i.saldo, movimentos: i.movimentos })) });
    } catch (e: any) { return json({ erro: String(e?.message ?? e) }, 502); }
  }
  if (path === '/api/banco/conferencia' && req.method === 'GET') {
    try {
      const banco = await lerBanco(await envBanco());
      await audit(env, 'banco_leitura', { investimentos: banco.investimentos.length });
      const st = await state(env);
      return json({ conexao: banco.conexao, ...conferir(st.posicoes, banco, st.totais.renda_fixa ?? 0), caixa_app: st.totais.caixa,
        contas: banco.contas.map((c: any) => ({ tipo: c.tipo, subtipo: c.subtipo, nome: c.nome, saldo: c.saldo })) });
    } catch (e: any) { return json({ erro: String(e?.message ?? e) }, 502); }
  }

  if (path === '/api/export' && req.method === 'GET') {
    const d = await loadAll(env);
    await audit(env, 'exportacao');
    return json({ exportado_em: new Date().toISOString(), ...d }, 200, {
      'Content-Disposition': `attachment; filename="insa-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    });
  }

  // Diagnóstico das chaves de IA: testa sem nunca devolver a chave
  if (path === '/api/ia/status' && req.method === 'GET') {
    const probe = async (url: string, headers: Record<string, string>) => {
      const t0 = Date.now();
      try {
        const r = await fetch(url, { headers });
        return r.ok ? { ok: true, ms: Date.now() - t0 } : { ok: false, erro: `HTTP ${r.status}` };
      } catch (e) { return { ok: false, erro: 'sem conexão' }; }
    };
    const out: Record<string, unknown> = {};
    out.gemini = env.GEMINI_API_KEY
      ? await probe('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { 'x-goog-api-key': env.GEMINI_API_KEY })
      : { ok: false, erro: 'GEMINI_API_KEY não configurada' };
    // Claude: uma mensagem mínima (1 token) — só ela revela falta de crédito; listar modelos passa mesmo sem saldo
    if (env.ANTHROPIC_API_KEY) {
      const t0 = Date.now(); const cfg = await lerConfigIA(env);
      try {
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
          headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({ model: cfg.modeloClaude, max_tokens: 1, messages: [{ role: 'user', content: 'ok' }] }) });
        out.claude = r.ok ? { ok: true, ms: Date.now() - t0 } : { ok: false, erro: explicarErro('Claude', r.status, await r.text().catch(() => '')).message };
      } catch { out.claude = { ok: false, erro: 'sem conexão' }; }
    } else out.claude = { ok: false, erro: 'ANTHROPIC_API_KEY não configurada' };
    out.brapi = env.BRAPI_TOKEN ? { ok: true } : { ok: false, erro: 'BRAPI_TOKEN não configurado (usando só Yahoo)' };
    return json(out);
  }

  if (path === '/api/audit' && req.method === 'GET') {
    const r = await env.DB.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 100').all();
    return json(r.results);
  }

  return json({ erro: 'Rota não encontrada.' }, 404);
}

async function modeloVoz(env: Env, url: URL, soCabecalho = false): Promise<Response> {
  const man = await env.ASSETS.fetch(new Request(new URL('/vosk/pt/manifesto.json', url)));
  if (!man.ok) return new Response('Modelo de voz não publicado.', { status: 404 });
  const m: { partes: string[]; tamanho: number; versao: string } = await man.json();
  const cab = { 'Content-Type': 'application/gzip', 'Content-Length': String(m.tamanho), 'Cache-Control': 'public, max-age=2592000, immutable', ETag: '"' + m.versao + '"' };
  if (soCabecalho) return new Response(null, { headers: cab });
  const { readable, writable } = new FixedLengthStream(m.tamanho);
  (async () => {
    try {
      for (const p of m.partes) {
        const r = await env.ASSETS.fetch(new Request(new URL('/vosk/pt/' + p, url)));
        if (!r.ok || !r.body) throw new Error('parte ' + p);
        await r.body.pipeTo(writable, { preventClose: true });
      }
      await writable.close();
    } catch (e) { await writable.abort(e).catch(() => {}); }
  })();
  return new Response(readable, { headers: cab });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return withHeaders(await api(req, env, url), { 'Cache-Control': 'no-store' }); }
      catch (e) { console.error(e); return withHeaders(json({ erro: 'Erro interno.' }, 500), { 'Cache-Control': 'no-store' }); }
    }
    // Modelo de voz da escuta "Hey Manuel": guardado em partes (limite de 25 MB por arquivo) e servido inteiro
    if (url.pathname === '/vosk/pt.tar.gz' && (req.method === 'GET' || req.method === 'HEAD')) return withHeaders(await modeloVoz(env, url, req.method === 'HEAD'), {});
    const res = await env.ASSETS.fetch(req);
    const extra: Record<string, string> = {};
    // Fontes e ícones podem ficar em cache; HTML, JS e CSS sempre revalidam (atualizações chegam na hora)
    extra['Cache-Control'] = /\/(fonts|icons)\//.test(url.pathname) ? 'public, max-age=604800' : 'no-cache';
    return withHeaders(res, extra);
  },

  // Cron: cotações a cada 5 min no pregão; fora dele, uma consulta por hora basta
  async scheduled(event: ScheduledController, env: Env) {
    const agora = new Date(event.scheduledTime);
    try { await atualizarJuros(env); } catch { /* BCB fora do ar: fica o último cenário guardado */ }
    try { await mercadoDiario(env); } catch { /* fonte fora do ar: ficam os dados de ontem */ }
    try { await auditoriaBanco(env); } catch { /* banco fora do ar: fica a última auditoria */ }
    if (!emPregao(agora) && agora.getUTCMinutes() >= 5) return;
    const t = await env.DB.prepare('SELECT ticker FROM assets WHERE ativo = 1').all<{ ticker: string }>();
    await refreshQuotes(env.DB, [...t.results.map(r => r.ticker), ...Object.keys(INDICES)], env.BRAPI_TOKEN);
  },
} satisfies ExportedHandler<Env>;
