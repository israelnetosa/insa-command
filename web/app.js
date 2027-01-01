// INSA Command · interface (PWA). Sem frameworks, sem rastreadores.
import { ophanim, ligarOphanim } from './ophanim.js';
import { paraFala, tomDaFala, VOZES_MASCULINAS } from '../src/fala.ts';
import { ouvir, podeOuvir, interpretar, lerProposta, garantirMicrofone, abrirAjustesApp, masterizar, vozGuardada, guardarVoz } from './voz.js';
import { boasVindas } from './onboarding.js';
import { metodos, temPasskey, criarPasskey, entrarPasskey, botaoGoogle } from './acesso.js';
import { sincronizarCerebro, escolherCofre, iniciarCerebro, temCofreNoAparelho } from './cerebro.js';
import { abrirRosto, rostoAberto } from './rosto.js';
import { ligarEscuta } from './escuta.js';
import { agentesQG, avatarQG } from './qg.js';
import { montarEscritorio } from './escritorio.js';

const $app = document.getElementById('app');
const CACHE_KEY = 'insa_state_v1';
let S = null;              // estado atual vindo do servidor
let offline = false;
let SAUDOU = false;          // cumprimento diário: tentado uma vez por abertura
const DESK = window.insaDesktop || null;   // presente só no app de Windows em modo local
const SHELL = window.insaShell || null;    // presente no app de Windows em modo nuvem (só atualizações)
let UPD = null;                            // último estado de atualização

// ───────── utilidades ─────────
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (n, d = 2) => (n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const nf = (n, d = 2) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (n, d = 1) => `${nf(n, d)}%`;
const sign = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const cacheGet = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; } };
const cacheSet = (v) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(v)); } catch {} };
const pref = (k, padrao = true) => { try { const v = localStorage.getItem('insa.pref.' + k); return v == null ? padrao : v === '1'; } catch { return padrao; } };
const setPref = (k, v) => { try { localStorage.setItem('insa.pref.' + k, v ? '1' : '0'); } catch {} };
const cacheClear = () => { try { localStorage.removeItem(CACHE_KEY); } catch {} };

async function api(path, opts = {}) {
  const r = await fetch(path, {
    credentials: 'same-origin', ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith('/api/auth')) { cacheClear(); route('gate'); throw new Error('Sessão expirada.'); }
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}

function toast(msg, ms = 3200) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}

const EMBLEM = `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="eg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#48e5ff"/><stop offset="1" stop-color="#ffb347"/></linearGradient></defs>
<path d="M32 3 57 17v30L32 61 7 47V17z" fill="#0e1e27" stroke="url(#eg)" stroke-width="2.5"/>
<path d="M16 33c5-8 11-12 16-12s11 4 16 12c-5 8-11 12-16 12s-11-4-16-12z" fill="none" stroke="#48e5ff" stroke-width="2"/>
<circle cx="32" cy="33" r="6" fill="#ffb347"/><circle cx="32" cy="33" r="2.4" fill="#071016"/></svg>`;

// ───────── portão (login / configuração) ─────────
// Android/Chrome: guarda o convite de instalação do navegador para oferecer "Instalar app" no momento certo
let PEDIDO_INSTALAR = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); PEDIDO_INSTALAR = e; window.INSA_PODE_INSTALAR = true; document.querySelectorAll('.instalar-android').forEach(b => b.hidden = false); });
const ehAndroid = () => /android/i.test(navigator.userAgent);
const appInstalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function bannerAndroid() {
  if (!ehAndroid() || appInstalado()) return '';
  return `<div class="instala-and"><b>Instale o app no Android</b><span class="faint">Ícone próprio, tela cheia e o Manuel sempre à mão.</span>
    <button type="button" class="btn ghost instalar-android" ${PEDIDO_INSTALAR ? '' : 'hidden'}>Instalar app</button>
    <span class="faint">No Chrome: menu <b>⋮</b> → <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).</span></div>`;
}
document.addEventListener('click', async (e) => {
  if (!e.target.closest?.('.instalar-android') || !PEDIDO_INSTALAR) return;
  PEDIDO_INSTALAR.prompt(); const r = await PEDIDO_INSTALAR.userChoice.catch(() => null); PEDIDO_INSTALAR = null;
  window.INSA_PODE_INSTALAR = false;
  if (r?.outcome === 'accepted') document.querySelectorAll('.instala-and, .instalar-android').forEach(x => x.remove());
});

async function gate() {
  let sess;
  try { sess = await api('/api/session'); } catch { sess = { autenticado: false, configurado: true }; }
  if (sess.autenticado) return route(location.hash.slice(2) || 'cockpit');
  if (sess.desktop) return pinGate(sess);
  const novo = !sess.configurado, cliente = sess.edicao === 'cliente';
  const rotuloPadrao = /android/i.test(navigator.userAgent) ? 'Celular Android' : /windows/i.test(navigator.userAgent) ? 'PC Windows' : /iphone/i.test(navigator.userAgent) ? 'iPhone' : /ipad/i.test(navigator.userAgent) ? 'iPad' : 'Aparelho';
  // iPhone no Safari: o app instalado na tela de início guarda a sessão à parte; instalar antes de entrar evita entrar duas vezes
  const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let pularInstalacao = false; try { pularInstalacao = sessionStorage.getItem('insa.pular.instalar') === '1'; } catch {}
  if (ehIOS && !standalone && !pularInstalacao) {
    $app.innerHTML = `<div class="gate"><div class="card"><div class="mira">${EMBLEM.replace('<svg', '<svg class="emb"')}</div>
      <div class="eyebrow" style="justify-content:center">INSA / Centro de comando</div>
      <h1 style="margin-bottom:6px">Instale no seu iPhone</h1>
      <p class="muted">O INSA Command funciona como um app: tela cheia, ícone próprio e o Manuel sempre à mão.</p>
      <ol class="ob-lista" style="text-align:left"><li>Toque em <b>Compartilhar</b> (o quadrado com a seta, na barra do Safari).</li><li>Escolha <b>Adicionar à Tela de Início</b> e confirme.</li><li>Abra pelo ícone <b>INSA</b> e digite o seu código lá.</li></ol>
      <div class="actions" style="justify-content:center"><button class="linkbtn" id="pular">Continuar no Safari mesmo assim</button></div></div></div>`;
    document.getElementById('pular').onclick = () => { try { sessionStorage.setItem('insa.pular.instalar', '1'); } catch {} gate(); };
    return;
  }
  const met = novo ? null : await metodos().catch(() => null);
  const comGoogle = !!(met?.google_client_id && met?.google), comPasskey = !!(met?.passkeys && temPasskey());
  const atalhos = comGoogle || comPasskey;
  $app.innerHTML = `<div class="gate"><div class="card"><div class="mira">${EMBLEM.replace('<svg', '<svg class="emb"')}</div>
    <div class="eyebrow" style="justify-content:center">INSA / Centro de comando</div>
    <h1 style="margin-bottom:6px">${novo ? (cliente ? 'Bem-vindo ao comando' : 'Primeira conexão') : atalhos ? 'Entrar' : 'Conectar este aparelho'}</h1>
    ${bannerAndroid()}
    ${atalhos ? `<div class="entrar-com">${comGoogle ? '<div id="g-google" class="g-google"></div>' : ''}${comPasskey ? '<button type="button" class="btn" id="g-pk" style="width:100%;max-width:320px">Entrar com Face ID / digital</button>' : ''}</div>
      <div class="ou"><span>ou com um código de 8 dígitos</span></div>` : ''}
    <p class="muted">${novo ? (cliente ? 'Digite o código de convite que você recebeu. Este aparelho passa a ser o do Comandante desta nuvem.' : 'Digite o código de configuração da sua nuvem (o INSA_SETUP_TOKEN que você criou no GitHub).') : 'Num aparelho já conectado, abra Ajustes → Aparelhos → Gerar código, e digite os 8 dígitos aqui.'}</p>
    <form id="parf">
      ${novo && cliente ? '<label>Código de convite<input name="cod" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" required></label><label style="margin-top:10px">Como o Manuel deve chamá-lo?<input name="nome" autocomplete="given-name" maxlength="40" placeholder="Seu nome" required></label>'
        : novo ? '<label>Código de configuração<input name="cod" type="password" autocomplete="off" required></label>'
        : '<label>Código de pareamento<input name="cod" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{8,10}" maxlength="10" required placeholder="00000000"></label>'}
      ${cliente && novo ? `<input type="hidden" name="rotulo" value="${esc(rotuloPadrao)}">` : `<label style="margin-top:10px">Nome deste aparelho<input name="rotulo" value="${esc(rotuloPadrao)}" maxlength="60"></label>`}
      <div class="actions"><button class="btn" style="width:100%">${novo ? (cliente ? 'Entrar' : 'Configurar e entrar') : 'Conectar'}</button></div></form>
    <p class="faint" id="msg" role="alert" style="margin-top:14px"></p></div></div>`;
  const f = document.getElementById('parf'); if (!atalhos) f.cod.focus();
  const entrou = async () => { S = null; await boot(); route(location.hash.slice(2) || 'cockpit'); };
  document.getElementById('g-pk')?.addEventListener('click', async (e) => {
    const msg = document.getElementById('msg'); msg.textContent = ''; e.target.disabled = true;
    try { await entrarPasskey(); await entrou(); } catch (err) { msg.textContent = err.message; e.target.disabled = false; }
  });
  const falhou = (err) => { document.getElementById('msg').textContent = err.message; };
  if (comGoogle) botaoGoogle(document.getElementById('g-google'), met.google_client_id, { aoConcluir: entrou, aoFalhar: falhou })
    .catch(err => { document.getElementById('g-google').remove(); document.getElementById('msg').textContent = err.message; });
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = f.querySelector('button'); const msg = document.getElementById('msg'); msg.textContent = ''; b.disabled = true;
    try {
      await api(novo ? '/api/auth/dispositivo/configurar' : '/api/auth/dispositivo/parear', { method: 'POST', body: novo ? { setupToken: f.cod.value, rotulo: f.rotulo.value, nome: f.nome?.value } : { codigo: f.cod.value, rotulo: f.rotulo.value } });
      S = null; await boot(); route(cliente && novo ? 'boasvindas' : 'cockpit');
    } catch (err) { msg.textContent = err.message; f.cod.value = ''; f.cod.focus(); b.disabled = false; }
  };
}

// PC de cliente: entra direto na nuvem dele (convite no 1º aparelho, código de 8 dígitos nos seguintes)
function conviteDesktop() {
  $app.innerHTML = `<div class="gate"><div class="card"><div class="mira">${EMBLEM.replace('<svg', '<svg class="emb"')}</div>
    <div class="eyebrow" style="justify-content:center">INSA / Centro de comando</div>
    <h1 style="margin-bottom:6px">Conectar à sua nuvem</h1>
    <p class="muted">Use o endereço e o código que você recebeu. Se outro aparelho seu já está conectado, gere lá um código de 8 dígitos (Ajustes → Aparelhos).</p>
    <form id="cvf"><label>Endereço<input name="url" type="url" placeholder="https://insa-….workers.dev" required></label>
      <label style="margin-top:10px">Código de convite ou de 8 dígitos<input name="cod" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>
      <label style="margin-top:10px">Como o Manuel deve chamá-lo? (só no primeiro aparelho)<input name="nome" maxlength="40" autocomplete="given-name"></label>
      <div class="actions"><button class="btn" style="width:100%">Conectar</button></div></form>
    <div class="actions" style="justify-content:center"><button type="button" class="linkbtn" id="voltar">Voltar</button></div>
    <p class="faint" id="msg" role="alert" style="margin-top:14px"></p></div></div>`;
  document.getElementById('voltar').onclick = () => gate();
  const f = document.getElementById('cvf'); f.url.focus();
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = f.querySelector('button'); const msg = document.getElementById('msg'); msg.textContent = ''; b.disabled = true; b.textContent = 'Conectando…';
    try { const r = await window.insaDesktop.conectarNuvem(f.url.value, f.cod.value, f.nome.value); msg.textContent = r?.mensagem || 'Conectado. Abrindo…'; }
    catch (err) { msg.textContent = String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); b.disabled = false; b.textContent = 'Conectar'; }
  };
}

// Portão do app de Windows: PIN local
function pinGate(sess) {
  const novo = !sess.configurado;
  $app.innerHTML = `<div class="gate"><div class="card"><div class="mira">${EMBLEM.replace('<svg', '<svg class="emb"')}</div>
    <div class="eyebrow" style="justify-content:center;--sem-linha:1">INSA / Centro de comando</div>
    <h1 style="margin-bottom:6px">${novo ? 'Bem-vindo.' : 'Identifique-se.'}</h1>
    <p class="muted">${novo ? 'Crie um PIN de 6 a 12 dígitos. Ele protege o app neste computador e não pode ser recuperado.' : 'Digite o seu PIN.'}</p>
    <form id="pinf"><label>PIN<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6,12}" minlength="6" maxlength="12" autocomplete="off" required autofocus></label>
      ${novo ? '<label style="margin-top:10px">Repita o PIN<input name="pin2" type="password" inputmode="numeric" minlength="6" maxlength="12" autocomplete="off" required></label>' : ''}
      <div class="actions"><button class="btn" style="width:100%">${novo ? 'Criar PIN e entrar' : 'Desbloquear'}</button></div></form>
    ${novo ? '<div class="actions" style="justify-content:center"><button type="button" class="btn ghost" id="convite" style="width:100%">Tenho um convite / Conectar à minha nuvem</button></div>' : ''}
    <p class="faint" id="msg" role="alert" style="margin-top:14px"></p></div></div>`;
  document.getElementById('convite')?.addEventListener('click', () => conviteDesktop());
  const f = document.getElementById('pinf'); f.pin.focus();
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = f.querySelector('button'); const msg = document.getElementById('msg'); msg.textContent = '';
    if (novo && f.pin.value !== f.pin2.value) { msg.textContent = 'Os PINs não coincidem.'; return; }
    b.disabled = true;
    try { await api(novo ? '/api/auth/pin/setup' : '/api/auth/pin/unlock', { method: 'POST', body: { pin: f.pin.value } }); S = null; await boot(); route('cockpit'); }
    catch (err) { msg.textContent = err.message; f.pin.value = ''; f.pin.focus(); b.disabled = false; }
  };
}

// Sequência de inicialização: o único momento orquestrado do app (some com "reduzir movimento")
async function boot() {
  const carga = load().catch(() => {});
  carga.then(() => { if (S) iniciarCerebro(); });   // app do PC: mantém o cofre Obsidian e o índice em dia
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { await carga; return; }
  const el = document.createElement('div'); el.className = 'boot'; el.innerHTML = '<pre aria-live="polite"></pre>'; document.body.appendChild(el);
  const pre = el.firstChild, linhas = ['Identidade do dono confirmada', 'Livro-razão carregado e conferido', 'Canal de mercado B3 conectado', 'M.A.N.U.E.L. em prontidão'];
  pre.textContent = '> INSA COMMAND · inicializando sistemas\n';
  for (const l of linhas) { await new Promise(r => setTimeout(r, 260)); pre.insertAdjacentHTML('beforeend', `> ${esc(l)} … <span class="ok">OK</span>\n`); }
  await carga; await new Promise(r => setTimeout(r, 280));
  el.classList.add('sai'); setTimeout(() => el.remove(), 500);
}

function updBanner() {
  if (!UPD || UPD.estado !== 'pronta' || !(DESK || SHELL)) return '';
  return `<div class="banner" style="display:flex;gap:12px;align-items:center;justify-content:space-between;color:var(--cyan);border-color:var(--line2);background:var(--panel)">
    <span>Nova versão ${esc(UPD.versao)} pronta para instalar.</span><button class="btn" id="updnow" style="min-height:34px;padding:4px 14px">Reiniciar e atualizar</button></div>`;
}

// ───────── moldura ─────────
const PRINCIPAIS = ['cockpit', 'qg', 'posicoes', 'radar'];
// com o banco conectado (Escrivão automático) "Registrar" sai do menu; sem banco, é o caminho do dia a dia
const NAV_BASE = [
  ['cockpit', 'Cockpit', '◎'], ['qg', 'QG', '⬢'], ['posicoes', 'Pelotões', '▤'], ['radar', 'Radar', '◉'], ['registrar', 'Registrar', '＋'],
  ['estrategia', 'Estratégia', '◆'], ['plano', 'Fases e regras', '◇'], ['razao', 'Livro-razão', '≣'], ['ajustes', 'Ajustes', '⚙'],
];
const navAtual = () => NAV_BASE.filter(([id]) => id !== 'registrar' || !S?.auditoria).map(([id, nome, ico], i) => [id, String(i + 1).padStart(2, '0'), nome, ico]);
function frame(view, inner) {
  const feed = feedStatus();
  $app.innerHTML = `
  <div class="hudtop" id="hudtop"><header class="top"><a class="brand" href="#/cockpit" aria-label="INSA Command, início">${EMBLEM}<span><b>INSA</b><small>Command</small></span></a>
    <span class="sys"><i class="dot on"></i>Sistemas online</span>
    <span class="feed" id="pgst" title="${esc(feed.title)}"><i class="dot ${feed.cls}"></i><span>${esc(feed.label)}</span></span>
    <button type="button" class="escuta-ind" id="escuta-ind" ${ESCUTA ? '' : 'hidden'} data-estado="${ESCUTA?.estado || 'pausada'}"><i></i><span>escuta</span></button>
    <div class="clock"><b id="clk">--:--:--</b><small id="clkd"></small></div></header>${fita()}</div>
  <div class="shell">
    <nav class="side" aria-label="Seções">${navAtual().map(([id, n, t, i]) => `<a href="#/${id}" class="${view === id ? 'on' : ''}" ${view === id ? 'aria-current="page"' : ''}><span>${n}</span><i aria-hidden="true">${i}</i><b>${t}</b></a>`).join('')}</nav>
    <main id="conteudo">${updBanner()}${offline ? `<div class="banner">Sem conexão. Mostrando os dados de ${esc(new Date(S?.gerado_em).toLocaleString('pt-BR'))}.</div>` : ''}${inner}
      <p class="footer">Conteúdo informativo, não é recomendação de investimento. Confirme preços e datas-com antes de enviar ordens. Nenhuma ordem é enviada à corretora por este app.</p></main>
  </div>
  <nav class="tabs" aria-label="Seções">${navAtual().filter(n => PRINCIPAIS.includes(n[0])).map(([id, , t, i]) => `<a href="#/${id}" class="${view === id ? 'on' : ''}" ${view === id ? 'aria-current="page"' : ''}><i aria-hidden="true">${i}</i>${id === 'qg' ? 'QG' : t}</a>`).join('')}
    <button type="button" class="${PRINCIPAIS.includes(view) ? '' : 'on'}" id="mais" aria-haspopup="dialog" aria-expanded="false"><i aria-hidden="true">☰</i>Mais</button></nav>
  <div class="folha" id="folha" hidden><div class="folha-fundo" data-fecha></div><div class="folha-painel" role="dialog" aria-label="Mais seções">
    <div class="folha-alca" aria-hidden="true"></div>
    ${navAtual().filter(n => !PRINCIPAIS.includes(n[0])).map(([id, , t, i]) => `<a href="#/${id}" class="${view === id ? 'on' : ''}"><i aria-hidden="true">${i}</i>${t}</a>`).join('')}
  </div></div>`;
  const folha = document.getElementById('folha'), mais = document.getElementById('mais');
  const abreFolha = (abrir) => { folha.hidden = !abrir; mais.setAttribute('aria-expanded', String(abrir)); };
  if (ESCUTA) indicadorEscuta(ESCUTA.estado);
  document.getElementById('escuta-ind')?.addEventListener('click', () => { setPref('escuta', false); desligarEscuta(); toast('Escuta "Hey Manuel" desligada. Religue em Ajustes → M.A.N.U.E.L.'); });
  mais.onclick = () => abreFolha(folha.hidden);
  folha.addEventListener('click', (e) => { if (e.target.closest('[data-fecha], a')) abreFolha(false); });
  tick();
  const ht = document.getElementById('hudtop'); if (ht) document.documentElement.style.setProperty('--topo', ht.offsetHeight + 'px');
  document.getElementById('updnow')?.addEventListener('click', () => (DESK || SHELL).installUpdate());
}
// Faixa de cotações: posições + referências do radar (quando já carregadas). Lista duplicada para o laço contínuo.
function fita() {
  const itens = [...(LIVE?.indices || []).filter(r => r.preco != null).map(r => ({ t: r.nome, v: fmtIdx(r), d: r.var })),
    ...(S?.posicoes || []).map(p => ({ t: p.ticker, v: brl(p.preco), d: p.var_dia }))];
  if (!itens.length) return '';
  const html = itens.map(i => `<span><b>${esc(i.t)}</b>${esc(i.v)} <em class="${sign(i.d)}" style="font-style:normal">${i.d == null ? '' : (i.d > 0 ? '▲ +' : i.d < 0 ? '▼ ' : '') + pct(i.d, 2)}</em></span>`).join('');
  return `<div class="tape" aria-label="Cotações"><div class="tape-trilho">${html}${html.replace(/<span>/g, '<span aria-hidden="true">')}</div></div>`;
}
// Pregão da B3 (10h–17h de Brasília, dias úteis; feriados não considerados): estado e próximo evento
function pregaoAgora(d = new Date()) {
  const brt = new Date(d.getTime() - 3 * 3600_000), dia = brt.getUTCDay(), min = brt.getUTCHours() * 60 + brt.getUTCMinutes();
  const util = dia >= 1 && dia <= 5, aberto = util && min >= 600 && min < 1020;
  const alvo = new Date(brt);
  if (aberto) alvo.setUTCHours(17, 0, 0, 0);
  else if (util && min < 600) alvo.setUTCHours(10, 0, 0, 0);
  else { do { alvo.setUTCDate(alvo.getUTCDate() + 1); } while ([0, 6].includes(alvo.getUTCDay())); alvo.setUTCHours(10, 0, 0, 0); }
  return { aberto, evento: aberto ? 'fechamento' : 'abertura', falta: alvo.getTime() + 3 * 3600_000 - d.getTime() };
}
function feedStatus() {
  const pg = pregaoAgora();
  const ps = S?.posicoes || [], comCot = ps.filter(p => p.cotacao_ok);
  const atraso = comCot.length ? Math.min(...comCot.map(p => p.atraso_s ?? 1e9)) : null;
  const title = atraso == null ? 'Nenhuma cotação ainda' : `Cotação mais recente há ${Math.round(atraso / 60)} min (B3 gratuita: até ~15 min de atraso)`;
  if (!pg.aberto) return { cls: 'late', label: 'pregão fechado', title };
  return { cls: atraso != null && atraso < 25 * 60 ? 'on' : 'late', label: 'pregão aberto', title: (atraso != null && atraso >= 25 * 60 ? 'Cotações atrasadas. ' : '') + title };
}
const relogio = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60].map(n => String(n).padStart(2, '0')).join(':'); };
function tick() {
  const el = document.getElementById('clk'); if (!el) return;
  const d = new Date(), pg = pregaoAgora(d);
  el.textContent = relogio(pg.falta);
  el.title = `Tempo até a ${pg.evento} do pregão`;
  document.getElementById('clkd').textContent = `até a ${pg.evento} · B3 ${d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })} · Lisboa ${d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`;
  const st = document.getElementById('pgst');
  if (st && st.dataset.aberto !== String(pg.aberto)) { const f = feedStatus(); st.dataset.aberto = String(pg.aberto); st.lastElementChild.textContent = f.label; st.firstElementChild.className = 'dot ' + f.cls; }
}
setInterval(tick, 1000);

// ───────── cockpit ─────────
/* Matriz: peso de cada bloco contra o alvo e o teto do próprio bloco */
function cardMatriz(s) {
  const mz = s.matriz; if (!mz) return '';
  const rot = { congelado: 'CONGELADO', abaixo: 'abaixo do alvo', no_alvo: 'até o teto', verde: 'VERDE', vermelho: 'VERMELHO' };
  const escala = 40;   // a barra vai de 0 a 40%
  return `<section><h2>Matriz 5x20</h2><div class="card matriz">
    ${mz.blocos.map(b => `<div class="mz-linha mz-${b.status}">
      <div class="mz-nome">${esc(b.nome)}<small>${esc((b.tickers || []).join(' · ') || (b.id === 'caixa' ? `caixa ${brl(s.totais.caixa)} · RF ${brl(s.totais.renda_fixa || 0)}` : '—'))}</small></div>
      <div class="mz-barra" role="img" aria-label="${esc(b.nome)}: ${nf(b.peso)}% (alvo ${b.alvo}%, teto ${b.teto}%)">
        <span class="mz-fill" style="width:${Math.min(100, b.peso / escala * 100)}%"></span>
        ${b.minimo ? `<i class="mz-min" style="left:${b.minimo / escala * 100}%"></i>` : ''}
        <i class="mz-alvo" style="left:${b.alvo / escala * 100}%"></i><i class="mz-teto" style="left:${b.teto / escala * 100}%"></i></div>
      <div class="mz-num"><b>${nf(b.peso)}%</b><small>${rot[b.status] || ''}</small></div></div>`).join('')}
    ${s.baldes ? `<p class="mz-baldes"><b>Base Patrimonial</b> ${nf(s.baldes.base.peso)}% · <b>Capital de Risco</b> ${nf(s.baldes.risco.peso)}% <span class="faint">(teto ${s.baldes.risco.teto}% · ${esc(s.baldes.risco.tickers.join(', ') || '—')} · corte −20% / realização +50%)</span></p>` : ''}
    <p class="faint">Linha clara = alvo do bloco · linha vermelha = teto${s.matriz.caixa_ok ? '' : ' · tracejada = mínimo de caixa 15%'}.${mz.fii_sub ? (() => { const a = mz.blocos.find(b => b.id === 'fiis')?.alvo || 20; return ` FIIs: tijolo ${nf(mz.fii_sub.tijolo)}% / papel ${nf(mz.fii_sub.papel)}% (alvo ${nf(a / 2, 0)}% + ${nf(a / 2, 0)}%).`; })() : ''}${(() => { const esp = (mz.regras?.blocos?.find(b => b.id === 'fiis')?.tickers || []).filter(t => !(s.posicoes || []).some(p => p.ticker === t && p.qtd > 0)); return esp.length ? ` Na espera (entram acima de ${brl(mz.regras.pulverizacao_ate, 0)} de patrimônio): ${esc(esp.join(' · '))}.` : ''; })()}</p>
  </div></section>`;
}
function cardOrdem(s) {
  const o = s.ordem_mensal || s.plano || {};
  const ap = Number(s.aporte_mensal) || 0;
  // valor à direita nunca encolhe nem quebra; o subtítulo desce para a linha de baixo
  const linha = (rotulo, sub, valor) => `<div class="ord-linha"><div class="ord-txt">${rotulo}${sub ? `<small>${sub}</small>` : ''}</div><b class="ord-val">${brl(valor)}</b></div>`;
  const linhas = [
    o.renda_fixa > 0 ? linha('Renda fixa', `liquidez diária · Selic/CDI${o.trava_caixa ? ' · trava de caixa' : ''}`, o.renda_fixa) : '',
    o.compra ? linha(`<span class="tk">${esc(o.compra.ticker)}</span>`, `${o.compra.qtd} × ${brl(o.compra.preco)}`, o.compra.valor) : '',
  ].join('');
  // justificativa: o motivo do ativo escolhido + quem do mesmo bloco ficou de fora pelo anti-FOMO
  const fora = o.compra ? ((o.fila || []).find(f => f.bloco === o.compra.bloco)?.candidatos || []).filter(c => c.fomo && c.ticker !== o.compra.ticker).map(c => c.ticker) : [];
  const just = o.compra ? `${o.compra.motivo}${fora.length ? ` · ${fora.join(', ')} fora por anti-FOMO` : ''}` : '';
  // com o Nubank conectado, o Escrivão registra sozinho o que for executado: nada para digitar
  const botoes = s.auditoria ? `<p class="faint" style="margin:6px 0 0">Executou na corretora? O Escrivão registra sozinho na próxima leitura do Nubank.</p>` : [
    o.compra ? `<a class="btn ghost" href="#/registrar?tipo=compra&ticker=${encodeURIComponent(o.compra.ticker)}&qtd=${o.compra.qtd}&preco=${o.compra.preco}">Registrar compra executada</a>` : '',
    o.renda_fixa > 0 ? `<a class="btn ghost" href="#/registrar?tipo=aplicacao_rf&valor=${o.renda_fixa}">Registrar aplicação RF</a>` : '',
  ].join('');
  const P = s.aporte_plano;
  return `<div class="card"><div class="eyebrow">Ordem de execução · ${P?.ativo ? `aporte-alvo de ${P.alvo_ano.ano}: ${brl(o.aporte ?? P.alvo_ano.valor, 0)}` : `aporte mínimo de ${brl(ap)}`}${!P?.ativo && s.totais?.aporte_medio > ap ? ` · seu ritmo real é ${brl(s.totais.aporte_medio, 0)}/mês` : ''}</div>
    ${linhas ? `<div class="ord-lista">${linhas}</div>` : `<p class="muted">Sem destino: defina o aporte mensal nos Ajustes.</p>`}
    ${just ? `<p class="faint ord-just">${esc(just)}.</p>` : ''}
    ${(() => { const extra = Math.round(((o.renda_fixa || 0) + (o.compra?.valor || 0) - ap) * 100) / 100; return extra > 0.004 ? `<p class="faint ord-just">Inclui ${brl(extra)} que já estavam no caixa da conta.</p>` : ''; })()}
    ${botoes ? `<div class="actions">${botoes}</div>` : ''}
  </div>`;
}
function leituraPonte(s) {
  const ps = s.posicoes;
  const ataque = ps.filter(p => p.zona === 'ataque').length;
  const quedas = ps.filter(p => p.var_dia != null).sort((a, b) => a.var_dia - b.var_dia);
  const q = quedas[0];
  const partes = [`${ataque} de ${ps.length} ativos estão na zona de ataque.`];
  if (q && q.var_dia < 0) partes.push(`A maior queda medida é ${q.ticker}, em ${nf(q.var_dia)}% contra o fechamento anterior.`);
  const om = s.ordem_mensal;
  if (!s.matriz?.caixa_ok) partes.push(`Caixa/RF em ${nf(s.totais.caixa_rf_pct)}%: trava de caixa ativa.`);
  if (om?.compra || om?.renda_fixa) partes.push(`Próximo aporte: ${[om.renda_fixa ? `${brl(om.renda_fixa)} em renda fixa` : '', om.compra ? `${om.compra.qtd} ${om.compra.ticker}` : ''].filter(Boolean).join(' + ')}.`);
  else if (s.totais.caixa > 0) partes.push(`Caixa de ${brl(s.totais.caixa)} aguardando o próximo aporte.`);
  return partes.join(' ');
}

function calendarChart(cal) {
  const max = Math.max(1, ...cal.map(m => Math.max(m.estimado, m.recebido)));
  const W = 720, H = 180, pad = 24, bw = (W - pad * 2) / 12;
  const mesAtual = new Date().getMonth();
  const bars = cal.map((m, i) => {
    const x = pad + i * bw, he = (m.estimado / max) * (H - 50), hr = (m.recebido / max) * (H - 50);
    return `<g><title>${m.mes}: estimado ${brl(m.estimado)} · recebido ${brl(m.recebido)}</title>
      <rect x="${x + 6}" y="${H - 28 - he}" width="${bw - 12}" height="${he}" rx="4" fill="none" stroke="rgba(72,229,255,.35)" stroke-dasharray="3 3"/>
      <rect x="${x + 10}" y="${H - 28 - hr}" width="${bw - 20}" height="${hr}" rx="3" fill="#5cffb0"/>
      <text x="${x + bw / 2}" y="${H - 10}" text-anchor="middle" font-size="11" fill="${i === mesAtual ? '#48e5ff' : '#5a8494'}">${m.mes}</text></g>`;
  }).join('');
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Proventos por mês: estimado e recebido">${bars}</svg></div>
    <div class="legend"><span><i style="border:1px dashed rgba(72,229,255,.35)"></i>estimado</span><span><i style="background:#5cffb0"></i>recebido (razão)</span></div>`;
}

// Painel-herói do cockpit: o número que importa grande, o resto em volta (padrão de app bancário premium)
function heroCockpit(s) {
  const t = s.totais, m = s.missao;
  const base = (t.investido || 0) - (t.resultado_dia || 0);
  const diaPct = base > 0 ? t.resultado_dia / base * 100 : 0;
  const [inteiro, cent] = brl(t.patrimonio).split(',');
  const renda = t.renda_passiva_total ?? t.renda_mes_estimada;
  const custo = (t.investido || 0) - (t.resultado || 0);            // o que foi pago (preço médio × cotas)
  const resPct = custo > 0 ? t.resultado / custo * 100 : 0;          // valor a mercado contra o custo
  return `<section class="hero" aria-label="Resumo do patrimônio">
    <div class="hero-topo"><span class="hero-lbl">Patrimônio total</span>
      <span class="pill ${sign(t.resultado_dia)}">${t.resultado_dia > 0 ? '▲ +' : t.resultado_dia < 0 ? '▼ ' : ''}${brl(t.resultado_dia)} · ${diaPct > 0 ? '+' : ''}${nf(diaPct, 2)}% hoje</span></div>
    <div class="hero-val num">${inteiro}<span>,${cent || '00'}</span></div>
    <div class="hero-sub">${brl(t.investido)} em ${t.n_ativos} ativos · ${brl((t.caixa || 0) + (t.renda_fixa || 0))} em caixa e renda fixa</div>
    <div class="hero-grade">
      <div><span>Renda passiva</span><b class="num pos">${brl(renda)}<small>/mês</small></b><em>RV ${brl(t.renda_mes_estimada)} · RF ${brl(t.renda_mes_rf || 0)}</em></div>
      <div class="hero-nr"><span>Não realizado</span><b class="num ${sign(t.resultado)}">${t.resultado > 0 ? '+' : ''}${brl(t.resultado)} <small class="${sign(t.resultado)}">${resPct > 0 ? '+' : ''}${nf(resPct, 2)}%</small></b>
        <em>custo ${brl(custo)} → mercado ${brl(t.investido)}</em></div>
      <div><span>DY consolidado</span><b class="num">${nf(t.dy_consolidado ?? t.dy_carteira, 2)}%</b><em>ao ano, RV + RF</em></div>
    </div>
    <div class="hero-marco"><div class="hero-marco-topo"><span>Rumo a ${brl(m.proximo_marco, 0)}/mês</span><b class="num">${nf(m.progresso_marco, 1)}%</b></div>
      <div class="hero-barra"><i style="width:${Math.min(100, m.progresso_marco)}%"></i></div>
      <div class="hero-marco-pe">faltam ${brl(m.falta_marco)}/mês${(() => { const r = (s.radar || []).find(x => !x.atingido); const p = (n) => n < 24 ? `${n} meses` : `${nf(n / 12, 1)} anos`; const n = r?.meses_estrategia ?? r?.meses; return n ? ` · ~${p(n)} ${r.meses_estrategia ? `com a estratégia de aporte crescente (${brl(s.aporte_plano?.alvo_ano?.valor || 0, 0)}/mês, +${nf(s.aporte_plano?.crescimento_nominal || 0, 1)}% ao ano)` : `no seu ritmo real (${brl(s.totais.aporte_projecao || 0, 0)}/mês)`}` : ''; })()} · missão ${brl(m.meta_mensal, 0)}/mês</div></div>
  </section>`;
}

function cockpit() {
  const s = S;
  if (s.vazio) {
    frame('cockpit', `<div class="eyebrow">INSA / Centro de comando</div><h1>Posições ainda não registradas.</h1>
      <div class="card empty" id="vazio"><p>Procurando o arquivo de migração do INSA Wallet na pasta Downloads…</p></div>`);
    (DESK?.procurarMigracao?.() ?? Promise.resolve(null)).then(r => {
      const el = document.getElementById('vazio'); if (!el) return;
      if (r?.conteudo?.posicoes?.length && !sessionStorageGet('mig_ignorada')) { MIG = r.conteudo; MIG._arquivo = r.nome; route('migracao'); return; }
      el.innerHTML = `<p>Nenhum lançamento ainda. Importe o arquivo <b>insa-migracao-….json</b> com as suas cotas, ou registre o primeiro aporte.</p>
        <div class="actions" style="justify-content:center"><label class="btn" style="cursor:pointer">Escolher arquivo<input type="file" id="migfile0" accept=".json,application/json" class="sr"></label><a class="btn ghost" href="#/registrar">Registrar</a></div>`;
      document.getElementById('migfile0').addEventListener('change', async (e) => {
        const f = e.target.files?.[0]; if (!f) return;
        try { const j = JSON.parse(await f.text()); if (!Array.isArray(j.posicoes)) throw new Error('arquivo sem posições'); MIG = j; route('migracao'); }
        catch (err) { toast('Arquivo inválido: ' + err.message); }
      });
    });
    return;
  }
  const leitura = matchMedia('(max-width: 820px)').matches;   // celular: painel-herói no topo, o resto recolhido
  const completo = (() => { try { return localStorage.getItem('insa.cockpit.completo') === '1'; } catch { return false; } })();
  const reator = `<div class="card reator"><h2>Anéis do núcleo</h2>${ophanim(s)}</div>`;
  const ponte = `<div class="card ponte"><div class="eyebrow">M.A.N.U.E.L. · leitura da ponte</div><p>${esc(leituraPonte(s))}</p>
    <div class="ponte-acoes"><a class="btn ghost sm" href="#/qg">Abrir o QG</a><a class="btn ghost sm" href="#/manuel">Falar com o Manuel</a></div></div>`;
  const alertas = s.alertas.length ? `<section class="card condicoes"><h2>Condições</h2><ul>${s.alertas.map(a => `<li class="cond ${a.nivel}"><i aria-hidden="true"></i><span>${esc(a.texto)}</span></li>`).join('')}</ul></section>` : '';
  const temProv = (s.calendario || []).some(c => c.recebido || c.estimado);
  const proventos = `<section class="card"><h2>Fluxo de proventos · ${new Date().getFullYear()}</h2>${temProv ? calendarChart(s.calendario) : '<p class="vazio-suave">Nenhum provento recebido ou estimado neste ano ainda. Eles aparecem aqui assim que forem lançados.</p>'}</section>`;
  frame('cockpit', `
    <div class="eyebrow">INSA · Centro de comando</div>
    <h1>A missão em perspectiva.</h1>
    ${heroCockpit(s)}
    ${cardAuditoria(s)}
    ${leitura ? `${ponte}
    <details class="painel-completo" id="painel-completo"${completo ? ' open' : ''}><summary>Painel completo <span class="faint">anéis · ordem do mês · matriz · condições · proventos</span></summary>${reator}
      ${cardOrdem(s)}${cardMatriz(s)}${alertas}${proventos}</details>`
    : `<div class="nucleo">${reator}<div class="coluna">${ponte}${cardOrdem(s)}</div></div>
    ${cardMatriz(s)}${alertas}${proventos}`}`);
  document.getElementById('painel-completo')?.addEventListener('toggle', (e) => { try { localStorage.setItem('insa.cockpit.completo', e.target.open ? '1' : '0'); } catch {} });
  ligarAuditoria();
  ligarOphanim(s);
}

// ───────── Escrivão: conferência diária com o Nubank (o banco prevalece) ─────────
function cardAuditoria(s) {
  const a = s.auditoria; if (!a) return '';
  const quando = new Date(a.em).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' });
  const pend = a.pendencias || [];
  const autos = (a.automaticos || []).filter(x => Date.now() - x.em <= 7 * 864e5);
  const dia = (d) => d.split('-').reverse().slice(0, 2).join('/');
  const listaAuto = autos.length ? `<div class="aud-bloco auto"><div class="aud-tit">Lançado sozinho <span class="faint">· pode desfazer por 30 dias</span></div><ul class="aud-lista">${autos.map(x => `<li><span><b class="aud-dia">${esc(dia(x.dia))}</b>${esc(x.texto)}${x.estimado ? ' <span class="tag">estimado</span>' : ''}</span><button class="btn ghost sm" data-desfazer="${x.em}">Desfazer</button></li>`).join('')}</ul></div>` : '';
  const listaPend = pend.length ? `<div class="aud-bloco"><div class="aud-tit">Espera você</div><ul class="aud-lista">${pend.map((p, i) => {
    const ls = p.lancamentos?.length ? p.lancamentos : p.proposta ? [p.proposta] : [];
    return `<li><span>${esc(p.texto)}${p.motivo ? `<span class="aud-motivo">${esc(p.motivo)}</span>` : ''}</span>${p.opcoes?.length ? `<span class="aud-escolha"><select data-aud-op="${i}" aria-label="O que foi este movimento"><option value="">O que foi?</option>${p.opcoes.map((o, k) => `<option value="${k}">${esc(o.rotulo)}</option>`).join('')}</select><button class="btn sm" data-aud="${i}">Confirmar</button></span>` : ls.length ? `<button class="btn sm" data-aud="${i}">Confirmar</button>` : '<a class="btn ghost sm" href="#/registrar">Registrar</a>'}</li>`;
  }).join('')}</ul></div>` : '';
  const listaEspera = a.aguardando?.length ? `<div class="aud-bloco"><div class="aud-tit">Aguardando o banco completar</div><ul class="aud-lista">${a.aguardando.map(t => `<li><span>${esc(t)}</span></li>`).join('')}</ul></div>` : '';
  const topo = pend.length
    ? `<span class="pill ambar">${pend.length} para você confirmar</span>`
    : `<span class="pill pos">Carteira em dia</span>`;
  return `<section class="card auditoria${pend.length ? '' : ' ok'}"><div class="aud-topo">${topo}<span class="faint">Escrivão leu o Nubank em ${esc(quando)}${pend.length || a.aguardando?.length ? '' : ': tudo bate'}.</span><button class="linkbtn" id="aud-agora">conferir agora</button></div>
    ${listaPend}${listaEspera}${listaAuto}</section>`;
}
function ligarAuditoria() {
  document.getElementById('aud-agora')?.addEventListener('click', async (e) => {
    e.target.disabled = true; e.target.textContent = 'conferindo…';
    try { const r = await api('/api/auditoria', { method: 'POST' }); if (r?.erro) toast(r.erro); S = null; await load(); route('cockpit'); }
    catch (err) { toast(err.message); e.target.disabled = false; e.target.textContent = 'conferir agora'; }
  });
  document.querySelectorAll('[data-aud]').forEach(b => b.addEventListener('click', async () => {
    const pend = S.auditoria?.pendencias?.[Number(b.dataset.aud)]; if (!pend) return;
    const op = document.querySelector(`[data-aud-op="${b.dataset.aud}"]`);
    if (op && !op.value) { toast('Escolha o que foi este movimento.'); op.focus(); return; }
    const ls = op ? pend.opcoes[Number(op.value)].lancamentos : pend.lancamentos?.length ? pend.lancamentos : pend.proposta ? [pend.proposta] : [];
    b.disabled = true;
    try {
      for (const l of ls) await api('/api/movements', { method: 'POST', body: { ...l, confirmado: true } });
      toast('Lançado. Reconferindo com o banco…');
      await api('/api/auditoria', { method: 'POST' }).catch(() => null);
      S = null; await load(); route('cockpit');
    } catch (err) { toast(err.message); b.disabled = false; }
  }));
  document.querySelectorAll('[data-desfazer]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      const r = await api('/api/auto/desfazer', { method: 'POST', body: { em: Number(b.dataset.desfazer) } });
      if (r?.erro) throw new Error(r.erro);
      toast('Desfeito. Não volto a lançar isso sozinho.');
      S = null; await load(); route('cockpit');
    } catch (err) { toast(err.message); b.disabled = false; }
  }));
}

// ───────── QG do Exército: escritório vivo, agentes trabalhando em turnos ─────────
let QG_EXTRA = {}, QG_ESC = null;
// Mesa de Oportunidades: o QG cruza as 5 lentes com a matriz e os dados de mercado reais
function mesaQG() {
  const M = S?.oportunidades || []; if (!M.length) return '';
  const quando = S.dados_mercado?.atualizado_em ? new Date(S.dados_mercado.atualizado_em).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : null;
  const L = [['buffett', 'Buffett/Barsi'], ['salomao', 'Salomão'], ['dalio', 'Dalio'], ['morgan', 'J.P. Morgan'], ['simons', 'Simons']];
  const barra = (v) => `<i class="mesa-b"><i style="width:${v}%"></i></i>`;
  const linha = (o) => `<tr class="${o.na_ordem ? 'atual' : ''}${o.elegivel ? '' : ' fora'}"><td><span class="tk">${esc(o.ticker)}</span>${o.na_ordem ? ' <span class="tag">ordem do mês</span>' : ''}<br><span class="faint">${esc(o.elegivel ? o.motivos.slice(0, 3).join(' · ') || '—' : o.fora_motivo)}</span></td>
    <td class="num"><b>${o.nota}</b></td>${L.map(([k]) => `<td title="${k}">${barra(o.lentes[k])}</td>`).join('')}
    <td class="num">${o.dy_pct != null ? pct(o.dy_pct, 1) : '—'}</td><td>${o.proxima_data_com ? esc(o.proxima_data_com.split('-').reverse().join('/')) : '—'}</td></tr>`;
  const eleg = M.filter(o => o.elegivel), fora = M.filter(o => !o.elegivel);
  return `<section class="card mesa"><h2>Mesa de Oportunidades</h2>
    <p class="faint" style="margin-top:-4px">As 5 lentes do conselho sobre cada ativo, com proventos reais de 12 meses, range de 52 semanas e datas-com${quando ? ` (dados de ${esc(quando)})` : ' (coletando os dados de mercado…)'}. A Mesa mostra quem está mais atrativo entre os que podem receber aporte; quem decide a compra é o motor da matriz.</p>
    <div class="table-wrap"><table><thead><tr><th>Ativo</th><th>Nota</th>${L.map(([, n]) => `<th>${n}</th>`).join('')}<th>DY 12m</th><th>Próx. data-com</th></tr></thead>
      <tbody>${eleg.map(linha).join('')}${fora.length ? `<tr><td colspan="9" class="faint" style="text-align:left">Fora dos aportes agora</td></tr>${fora.map(linha).join('')}` : ''}</tbody></table></div></section>`;
}

const ETAPAS_QG = [['correspondente', 'Leitura do mercado'], ['batedor', 'Radar de preços'], ['intendente', 'Tamanho do aporte'], ['inspetor', 'Conferência'],
  ['sentinela', 'Travas de risco'], ['escrivao', 'Banco e razão'], ['conselho', 'Conselho'], ['manuel', 'Veredito']];
async function qg() {
  QG_ESC?.parar(); QG_ESC = null;
  const lamp = { ok: 'verde', atencao: 'ambar', alerta: 'vermelho', off: 'apagado' };
  let ag = agentesQG(S, QG_EXTRA);
  const vered = () => (ag.find(a => a.id === 'manuel')?.linha || '').replace(/^Veredito:\s*/, '');
  frame('qg', `<div class="eyebrow">${S?.edicao === 'cliente' ? 'INSA Command' : 'INSA Dividend Army'} · Quartel-general</div>
    <h1>O QG em operação.</h1>
    <div class="qg-barra"><span class="qg-turno" id="qg-turno">Preparando o turno…</span><button class="btn ghost sm" id="qg-novo">Novo turno agora</button></div>
    <ol class="q3-esteira" id="qg-esteira" aria-label="Esteira do turno">${ETAPAS_QG.map(([id, t]) => `<li data-et="${id}" class="et-pendente" style="--cor:${(ag.find(a => a.id === id) || {}).cor || '#48e5ff'}"><i></i><span><b>${t}</b><small>aguardando</small></span></li>`).join('')}</ol>
    <div class="qg-esc" id="qg-esc"></div>
    <form class="q3-comando" id="qg-cmd"><span class="q3-cmd-tit"><i></i>M.A.N.U.E.L., às suas ordens</span>
      <div class="q3-cmd-linha"><input name="t" autocomplete="off" placeholder="Diga ou escreva o que você quer hoje. Ex.: o que compro este mês?"><button class="btn" aria-label="Enviar ao Manuel">➜</button></div></form>
    <div class="qg-elenco" id="qg-elenco"></div>
    <section class="card qg-painel" id="qg-painel" hidden></section>
    ${mesaQG()}
    <details class="card qg-relatorios" id="qg-rel"><summary><span>Relatórios do turno</span><span class="faint" id="qg-rel-n"></span></summary>
      <ol class="qg-feed" id="qg-feed"><li class="faint qg-vazio">Os agentes entregam aqui o que analisaram, na ordem da esteira.</li></ol></details>
    <p class="faint" style="margin-top:12px">Os agentes trabalham com os dados reais do cockpit e do mercado (cotações B3 com até ~15 min de atraso). Analisam e conferem; a Sentinela pode vetar. Nenhum envia ordem: a execução é sua.</p>`);
  const pintarVeredito = () => { const v = vered(), el = document.getElementById('qg-veredito'); if (!el) return; el.textContent = v; el.className = 'pill ' + (/^Aprovado$/.test(v) ? 'pos' : /Reprovado/.test(v) ? 'neg' : 'ambar'); };
  pintarVeredito();
  const elenco = document.getElementById('qg-elenco'), painel = document.getElementById('qg-painel'), feed = document.getElementById('qg-feed');
  const desenharElenco = () => { elenco.innerHTML = ag.map(a => `<button type="button" class="qg-chip st-${a.status}" data-ag="${a.id}" style="--cor:${a.cor}"><i class="qg-lampada ${lamp[a.status]}"></i><b>${esc(a.nome)}</b><span>${esc(a.posto)}</span></button>`).join(''); };
  const abrir = (id) => {
    const a = ag.find(x => x.id === id); if (!a) return;
    painel.style.setProperty('--cor', a.cor);
    painel.innerHTML = `<div class="qg-painel-topo">${avatarQG(a)}<div><div class="eyebrow">${esc(a.posto)} · ${esc(a.papel)}</div><h2>${esc(a.nome)}</h2></div><button class="linkbtn qg-fechar" aria-label="Fechar">✕</button></div>
      <ul>${a.detalhes.map(d => `<li>${esc(d)}</li>`).join('')}</ul>
      <div class="actions">${a.perguntar ? `<button class="btn sm" id="qg-perg">Perguntar ao Manuel</button>` : ''}${a.tela ? `<a class="btn ghost sm" href="#/${a.tela}">Abrir ${esc({ radar: 'Radar', estrategia: 'Estratégia', razao: 'Livro-razão', manuel: 'console' }[a.tela] || a.tela)}</a>` : ''}</div>`;
    painel.hidden = false;
    painel.querySelector('.qg-fechar').onclick = () => { painel.hidden = true; };
    document.getElementById('qg-perg')?.addEventListener('click', () => perguntarAoManuel(a.perguntar));
    painel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  elenco.addEventListener('click', (e) => { const b = e.target.closest('[data-ag]'); if (b) abrir(b.dataset.ag); });
  feed.addEventListener('click', (e) => { const b = e.target.closest('[data-ag]'); if (b) abrir(b.dataset.ag); });
  desenharElenco();
  let nRel = 0;
  const live = await api('/api/market/live').catch(() => null);
  if (curView() !== 'qg') return;
  const etapa = (id, estado) => {
    const li = document.querySelector(`#qg-esteira [data-et="${id}"]`); if (!li) return;
    li.className = `et-${estado}`; li.querySelector('small').textContent = estado === 'trabalhando' ? 'trabalhando…' : estado === 'feito' ? (id === 'manuel' ? vered() : 'entregue') : 'aguardando';
  };
  document.getElementById('qg-cmd').onsubmit = (e) => { e.preventDefault(); const t = e.target.t.value.trim(); if (!t) return; e.target.t.value = ''; perguntarAoManuel(t); };
  const opcoesQG = {
    S, live, agentes: ag,
    onAgente: abrir,
    onEtapa: etapa,
    onTurno: (n) => { document.getElementById('qg-turno').textContent = `Turno ${n} · ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · agentes trabalhando`;
      ETAPAS_QG.forEach(([id]) => etapa(id, 'pendente'));
      feed.innerHTML = ''; nRel = 0; document.getElementById('qg-rel-n').textContent = ''; },
    onColeta: async () => {   // o Correspondente busca dados frescos: estado + mercado + razão + banco
      try {
        const [l, movs, banco] = await Promise.all([api('/api/market/live').catch(() => null), api('/api/movements?limit=20').catch(() => null), api('/api/banco/status').catch(() => null), load().catch(() => {})]);
        QG_EXTRA = { movs, banco }; ag = agentesQG(S, QG_EXTRA); QG_ESC?.atualizar(S, l, ag); desenharElenco();
      } catch {}
    },
    onRelatorio: (a) => {
      const atual = ag.find(x => x.id === a.id) || a;
      feed.querySelector('.qg-vazio')?.remove(); nRel++;
      feed.insertAdjacentHTML('beforeend', `<li class="qg-rel" style="--cor:${atual.cor}"><button type="button" data-ag="${atual.id}">
        <span class="qg-rel-hora">${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
        <i class="qg-lampada ${lamp[atual.status]}"></i><b>${esc(atual.nome)}</b> <span class="faint">${esc(atual.posto)}</span>
        <span class="qg-rel-txt">${esc(atual.linha)}</span></button></li>`);
      document.getElementById('qg-rel-n').textContent = `${nRel} de 8 entregues`;
      if (atual.id === 'manuel') { pintarVeredito(); const ml = document.querySelector('.mesa-leitura'); if (ml) ml.textContent = leituraPonte(S); }
      if (atual.id === 'manuel') document.getElementById('qg-turno').textContent = document.getElementById('qg-turno').textContent.replace('agentes trabalhando', 'veredito assinado');
    },
  };
  // QG 3D (isométrico) quando o aparelho tem WebGL; senão, o escritório em pixel art
  const hostEsc = document.getElementById('qg-esc');
  let q3 = null;
  try { if (localStorage.getItem('insa.pref.qg3d') !== '0') q3 = await import('/qg3d.js'); } catch { q3 = null; }
  if (curView() !== 'qg') return;
  if (q3?.suporta3D?.()) { try { QG_ESC = q3.montarQG3D(hostEsc, opcoesQG); hostEsc.classList.add('q3'); } catch { QG_ESC = null; } }
  if (!QG_ESC) { hostEsc.classList.remove('q3'); QG_ESC = montarEscritorio(hostEsc, { ...opcoesQG, onEtapa: undefined }); }
  document.getElementById('qg-novo').onclick = () => { if (QG_ESC?.emTurno()) return toast('O turno atual ainda está em andamento.'); QG_ESC?.turno(); };
}

// ───────── posições ─────────
// Sensor Magic Number: 20 segmentos acendem conforme as cotas se aproximam do Magic Number
function sensorMagic(m, compacto) {
  if (!m) return `<span class="faint">sem provento</span>`;
  const acesos = Math.round(m.progresso / 5);
  const segs = Array.from({ length: 20 }, (_, i) => `<i class="${i < acesos ? (m.ativo ? 'on ok' : 'on') : ''}"></i>`).join('');
  return `<div class="magic ${m.ativo ? 'ativo' : ''}" title="Magic Number ${m.magic}: com ${m.magic} cotas o provento de um mês compra 1 cota nova">
    <div class="magic-segs" role="img" aria-label="${pct(m.progresso, 0)} do Magic Number">${segs}</div>
    <div class="magic-txt">${m.ativo ? '<b class="pos">Auto-reprodução ativa</b>' : `<b>${pct(m.progresso, 0)}</b> de ${nf(m.magic, 0)}`}${compacto ? '' : m.ativo ? '' : ` · faltam ${nf(m.faltam, 0)} (${brl(m.custo_faltante, 0)})`}</div></div>`;
}

const MATIZ = { bancos: 38, Bancos: 38, energia: 52, 'Energia': 52, 'Energia Elétrica': 52, fiis: 275, FIIs: 275, crescimento: 190, Crescimento: 190, Cripto: 20, cripto: 20 };
const matizBloco = (b) => MATIZ[b] ?? (String(b || '').split('').reduce((h, c) => h + c.charCodeAt(0), 0) % 360);
function posicoes() {
  // ordem de compra teórica: a mesma fila da matriz 5x20 (próxima compra → fila → no alvo → congelados)
  const lugar = new Map((S.fila_compra || []).map(f => [f.ticker, f]));
  const ps = [...S.posicoes].sort((a, b) => (lugar.get(a.ticker)?.posicao ?? 99) - (lugar.get(b.ticker)?.posicao ?? 99) || b.valor - a.valor);
  const ROT = { proxima: 'PRÓXIMA COMPRA', fila: 'NA FILA', no_alvo: 'AGUARDA', bloco_congelado: 'BLOCO CONGELADO', ativo_congelado: 'CONGELADO', capital_risco: 'CAPITAL DE RISCO' };
  const selo = (p) => { const f = lugar.get(p.ticker); return f ? `<span class="fila-selo fs-${f.grupo}"><b>${f.posicao}º</b> ${ROT[f.grupo]}</span>` : ''; };
  const porque = (p) => { const f = lugar.get(p.ticker); return f ? `<div class="fila-motivo fs-${f.grupo}">${esc(f.motivo)}</div>` : ''; };
  const row = (p) => `<tr>
    <td>${selo(p)}<span class="tk">${esc(p.ticker)}</span><span class="nm">${esc(p.nome)}</span></td>
    <td class="num">${nf(p.qtd, 0)}</td>
    <td class="num">${brl(p.preco_medio)} ${p.pm_estimado ? '<span class="tag est" title="Preço médio estimado na importação">est.</span>' : ''}</td>
    <td class="num">${brl(p.preco)}<span class="nm">${p.atraso_s != null ? Math.round(p.atraso_s / 60) + ' min · ' : ''}${esc(p.fonte)}</span></td>
    <td class="num ${sign(p.var_dia)}">${p.var_dia == null ? '—' : pct(p.var_dia, 2)}</td>
    <td class="num">${brl(p.valor)}</td><td class="num">${pct(p.peso)}</td>
    <td class="num ${sign(p.resultado)}">${brl(p.resultado)}<span class="nm">${pct(p.resultado_pct)}</span></td>
    <td class="num">${brl(p.renda_mes_estimada)}<span class="nm">YoC ${pct(p.yoc, 2)}</span></td>
    <td>${sensorMagic(p.magic)}</td>
    <td class="num">${p.teto_bazin ? brl(p.teto_bazin) : '—'}</td>
    <td><span class="tag ${p.zona}">${p.zona.replace('_', ' ')}</span></td></tr>`;
  const card = (p) => `<article class="pc pc-${lugar.get(p.ticker)?.grupo || ''}">
    <div class="pc-ico" style="--h:${matizBloco(p.bloco || p.setor)}" aria-hidden="true">${esc(p.ticker.replace(/\d+$/, '').slice(0, 4))}</div>
    <div class="pc-id"><b>${esc(p.ticker)}</b><span>${esc(p.nome)}</span></div>
    <div class="pc-val"><b class="num">${brl(p.valor)}</b>${p.var_dia == null ? '' : `<span class="pill sm ${sign(p.var_dia)}">${p.var_dia > 0 ? '+' : ''}${nf(p.var_dia, 2)}%</span>`}</div>
    <div class="pc-sub"><span>${nf(p.qtd, 0)} cotas · ${brl(p.renda_mes_estimada)}/mês</span><span class="pc-preco" title="preço médio → preço de mercado">PM ${brl(p.preco_medio)}${p.pm_estimado ? '*' : ''} <i>→</i> <b class="${sign(p.preco - p.preco_medio)}">${brl(p.preco)}</b></span></div>
    <div class="pc-res num ${sign(p.resultado)}">${p.resultado > 0 ? '+' : ''}${brl(p.resultado)}<small>${p.resultado_pct > 0 ? '+' : ''}${nf(p.resultado_pct, 1)}%</small></div>
    <div class="pc-selos">${selo(p)}<span class="tag ${p.zona}">${p.zona.replace('_', ' ')}</span><span class="pc-peso" title="peso no patrimônio total (renda variável + caixa + renda fixa)">${pct(p.peso_patrimonio ?? p.peso)} do patrimônio</span></div>
    ${p.magic ? `<div class="pc-magic">${sensorMagic(p.magic, true)}</div>` : ''}
    ${porque(p)}</article>`;
  if (!ps.length) return frame('posicoes', `<div class="eyebrow">Batalhões</div><h1>Pelotões em campo</h1>
    <div class="card empty"><p>Nenhuma posição registrada ainda. Importe a migração do INSA Wallet para trazer as suas cotas.</p>
    <div class="actions" style="justify-content:center"><a class="btn" href="#/cockpit">Importar posições</a></div></div>`);
  const bats = Object.values(ps.reduce((acc, p) => { const k = p.setor || 'Outros'; (acc[k] ??= { nome: k, itens: [] }).itens.push(p); return acc; }, {}))
    .map(b => ({ ...b, valor: b.itens.reduce((s, p) => s + p.valor, 0), peso: b.itens.reduce((s, p) => s + p.peso, 0), renda: b.itens.reduce((s, p) => s + p.renda_mes_estimada, 0), resultado: b.itens.reduce((s, p) => s + p.resultado, 0) }))
    .sort((a, b) => b.valor - a.valor);
  frame('posicoes', `<div class="eyebrow">Batalhões</div><h1>Pelotões em campo</h1>
    <p class="muted" style="margin-top:-8px">${bats.length} batalhões · ${ps.length} pelotões · ${nf(ps.reduce((s, p) => s + p.qtd, 0), 0)} cotas · ${brl(S.totais.investido)} em ativos</p>
    <div class="batalhoes">${bats.map(b => `<div class="card batalhao">
      <div class="bat-topo"><h2>${esc(b.nome)}</h2><b class="num">${pct(b.peso)}</b></div>
      <div class="bar"><i style="width:${Math.min(100, b.peso * 2.5)}%"></i></div>
      <div class="bat-num"><span>${brl(b.valor)}</span><span class="pos">${brl(b.renda)}/mês</span><span class="${sign(b.resultado)}">${b.resultado > 0 ? '+' : ''}${brl(b.resultado)}</span></div>
      <div class="bat-itens">${b.itens.map(p => `<span class="tag ${p.zona}" title="${esc(p.nome)}">${esc(p.ticker)} · ${nf(p.qtd, 0)}</span>`).join('')}</div>
    </div>`).join('')}</div>
    ${(() => { const mg = S.magic; if (!mg) return '';
      const ord = ps.filter(p => p.magic).sort((a, b) => b.magic.progresso - a.magic.progresso);
      const prox = ps.find(p => p.ticker === mg.proximo);
      return `<section class="card sensor"><div class="sensor-topo"><h2>Sensor Magic Number</h2>
        <span class="faint">Cotas para o provento de um mês comprar uma cota nova do mesmo ativo</span></div>
        <div class="sensor-kpis">
          <div><span class="faint">Em auto-reprodução</span><b class="${mg.ativos.length ? 'pos' : ''}">${mg.ativos.length} de ${ord.length}</b><span class="faint">${mg.ativos.length ? esc(mg.ativos.join(', ')) : 'nenhum pelotão ainda'}</span></div>
          <div><span class="faint">Mais perto de se reproduzir</span><b>${prox ? esc(prox.ticker) : '—'}</b><span class="faint">${prox ? `faltam ${nf(prox.magic.faltam, 0)} cotas · ${brl(prox.magic.custo_faltante)}` : ''}</span></div>
          <div><span class="faint">Cotas geradas por mês pelos proventos</span><b>${nf(mg.cotas_por_mes, 2)}</b><span class="faint">somando todos os pelotões</span></div>
          <div><span class="faint">Para todos atingirem</span><b>${brl(mg.custo_total, 0)}</b><span class="faint">${mg.sem_provento.length ? 'sem provento: ' + esc(mg.sem_provento.join(', ')) : 'a preços de hoje'}</span></div>
        </div>
        <div class="sensor-lista">${ord.map(p => `<div class="sensor-linha"><span class="tk">${esc(p.ticker)}</span>${sensorMagic(p.magic)}</div>`).join('')}</div>
      </section>`; })()}
    <section><h2>Todos os pelotões · ordem de compra</h2>
    <p class="faint" style="margin-top:-6px">Na ordem em que receberiam dinheiro pela matriz 5x20: próxima compra, fila (bloco mais abaixo do alvo; dentro dele, abaixo do PM e sem alta &gt;2% no dia), no alvo e congelados. Recalculada a cada cotação.</p>
    <div class="table-wrap pos-table"><table><thead><tr><th>Ativo</th><th>Cotas</th><th>Preço médio</th><th>Cotação</th><th>Dia</th><th>Valor</th><th>Peso</th><th>Resultado</th><th>Renda/mês</th><th style="text-align:left">Magic Number</th><th>Teto Bazin</th><th>Zona</th></tr></thead>
    <tbody>${ps.map(row).join('')}</tbody></table></div>
    <div class="poscards">${ps.map(card).join('')}</div></section>
    <p class="faint" style="margin-top:12px">Zona de ataque: preço ≤ teto Bazin (6%) e (preço ≤ preço médio + 2% ou metade inferior do range de 52 semanas). Espera: acima do teto ou não pagador.</p>`);
}

// ───────── registrar ─────────
const TIPOS = {
  compra: ['Compra', ['ticker', 'qtd', 'preco', 'custos']], venda: ['Venda', ['ticker', 'qtd', 'preco', 'custos']],
  provento: ['Provento', ['ticker', 'valor', 'subtipo']], aporte: ['Aporte', ['valor']], retirada: ['Retirada', ['valor']],
  taxa: ['Taxa', ['valor']], desdobramento: ['Desdobramento', ['ticker', 'qtd']], grupamento: ['Grupamento', ['ticker', 'qtd']],
  ajuste_caixa: ['Ajuste de caixa', ['valor']],
  aplicacao_rf: ['RF: aplicar', ['valor']], resgate_rf: ['RF: resgatar', ['valor']],
  rendimento_rf: ['RF: saldo/rendimento', ['valor']],
};
const CAMPOS = {
  ticker: (v) => `<label>Ativo<input name="ticker" required maxlength="7" value="${esc(v)}" autocapitalize="characters" list="tks" placeholder="ex.: BTLG11"></label>`,
  qtd: (v, tipo) => `<label>${tipo === 'desdobramento' || tipo === 'grupamento' ? 'Fator (ex.: 2 = 1→2)' : 'Cotas'}<input name="qtd" type="number" inputmode="decimal" step="any" min="0" required value="${esc(v)}"></label>`,
  preco: (v) => `<label>Preço unitário (R$)<input name="preco" type="number" inputmode="decimal" step="0.01" min="0" required value="${esc(v)}"></label>`,
  custos: (v) => `<label>Custos (corretagem + emolumentos)<input name="custos" type="number" inputmode="decimal" step="0.01" min="0" value="${esc(v || '')}"></label>`,
  valor: (v, tipo) => `<label>Valor (R$)${tipo === 'ajuste_caixa' ? ' · negativo para reduzir' : ''}<input name="valor" type="number" inputmode="decimal" step="0.01" required value="${esc(v)}"></label>`,
  subtipo: (v) => `<label>Tipo<select name="subtipo">${['rendimento', 'dividendo', 'jcp', 'outro'].map(o => `<option ${v === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`,
};
function registrar(params) {
  const tipo = TIPOS[params.get('tipo')] ? params.get('tipo') : 'compra';
  const [titulo, campos] = TIPOS[tipo];
  frame('registrar', `<div class="eyebrow">Registrar</div><h1>Novo lançamento</h1>
    <div class="seg" role="group" aria-label="Tipo de lançamento">${Object.entries(TIPOS).map(([k, [t]]) => `<button type="button" data-t="${k}" aria-pressed="${k === tipo}">${t}</button>`).join('')}</div>
    <form class="card" id="f"><div class="row">
      <label>Data<input name="data" type="date" required value="${esc(params.get('data') || hoje())}" max="${hoje()}"></label>
      ${campos.map(c => CAMPOS[c](params.get(c) ?? '', tipo)).join('')}</div>
      <label>Nota (opcional)<input name="nota" maxlength="280" placeholder="ex.: nota de corretagem nº…"></label>
      <datalist id="tks">${(S?.posicoes || []).map(p => `<option value="${esc(p.ticker)}">`).join('')}</datalist>
      <div class="actions"><button class="btn">Revisar efeito</button></div></form>
    <div id="prev"></div>`);
  document.querySelectorAll('.seg button').forEach(b => b.onclick = () => { location.hash = `#/registrar?tipo=${b.dataset.t}`; });
  const f = document.getElementById('f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(f)); body.tipo = tipo;
    const btn = f.querySelector('button'); btn.disabled = true;
    try {
      const p = await api('/api/movements/preview', { method: 'POST', body });
      const ef = p.efeito, po = ef.posicao;
      document.getElementById('prev').innerHTML = `<section class="card" style="border-color:var(--cyan)"><h2>Confira antes de gravar</h2>
        <p class="muted">${esc(titulo)} · ${esc(body.data)}${po ? ' · ' + esc(po.ticker) : ''}</p>
        <div class="diff"><b></b><b>antes</b><b>depois</b>
          <span>Caixa</span><span class="num">${brl(ef.caixa.antes)}</span><span class="num ${ef.caixa.depois < 0 ? 'neg' : ''}">${brl(ef.caixa.depois)}</span>
          ${ef.renda_fixa && (ef.renda_fixa.antes || ef.renda_fixa.depois) ? `<span>Renda fixa</span><span class="num">${brl(ef.renda_fixa.antes)}</span><span class="num">${brl(ef.renda_fixa.depois)}</span>` : ''}
          ${po ? `<span>Cotas</span><span class="num">${nf(po.qtd.antes, 2)}</span><span class="num">${nf(po.qtd.depois, 2)}</span>
          <span>Preço médio</span><span class="num">${brl(po.preco_medio.antes)}</span><span class="num">${brl(po.preco_medio.depois)}</span>` : ''}
          ${po?.realizado ? `<span>Realizado</span><span></span><span class="num ${sign(po.realizado)}">${brl(po.realizado)}</span>` : ''}
        </div>${ef.avisos.map(a => `<div class="alert atencao">${esc(a)}</div>`).join('')}
        ${tipo === 'ajuste_caixa' && Number(body.valor) > 20 ? `<div class="alert atencao">Entrada de ${brl(Number(body.valor))} como ajuste de caixa. Se foi dinheiro que você depositou, lance como <b>aporte</b>: ajuste não conta no seu ritmo real nem nas projeções.</div>` : ''}
        <div class="actions">${tipo === 'ajuste_caixa' && Number(body.valor) > 20 ? '<button class="btn" id="comoaporte">Foi um aporte: lançar como aporte</button><button class="btn ghost" id="ok">É acerto de caixa: gravar ajuste</button>' : '<button class="btn" id="ok">Confirmar e gravar</button>'}<button class="btn ghost" id="cancel">Corrigir</button></div></section>`;
      document.getElementById('comoaporte')?.addEventListener('click', async (ev) => {
        ev.target.disabled = true;
        try { await api('/api/movements', { method: 'POST', body: { ...body, tipo: 'aporte', confirmado: true } }); toast('Lançado como aporte.'); await load(); route('cockpit'); }
        catch (err) { toast(err.message); ev.target.disabled = false; }
      });
      document.getElementById('cancel').onclick = () => { document.getElementById('prev').innerHTML = ''; };
      document.getElementById('ok').onclick = async (ev) => {
        ev.target.disabled = true;
        try { await api('/api/movements', { method: 'POST', body: { ...body, confirmado: true } }); toast('Lançamento gravado no razão.'); await load(); route('cockpit'); }
        catch (err) { toast(err.message); ev.target.disabled = false; }
      };
    } catch (err) { toast(err.message); }
    btn.disabled = false;
  };
}

// ───────── razão ─────────
async function razao() {
  frame('razao', `<div class="eyebrow">Livro-razão</div><h1>Toda movimentação, auditável</h1><p class="faint" style="margin-top:-6px">${S?.auditoria ? 'O Escrivão lança sozinho o que o Nubank mostra. ' : ''}<a href="#/registrar">Lançar manualmente</a> só para o que o banco não vê.</p><div id="lst" class="muted">Carregando…</div>`);
  const movs = await api('/api/movements?limit=500');
  const desc = (m) => {
    if (m.tipo === 'compra' || m.tipo === 'venda' || m.tipo === 'saldo_inicial') return `${nf(m.qtd, 0)} × ${brl(m.preco)}${m.custos ? ` + ${brl(m.custos)}` : ''}`;
    if (m.tipo === 'desdobramento' || m.tipo === 'grupamento') return `fator ${nf(m.qtd, 0)}`;
    return brl(m.valor);
  };
  document.getElementById('lst').innerHTML = movs.length ? `<div class="table-wrap tabela-razao"><table><thead><tr><th>Data</th><th>Tipo</th><th>Ativo</th><th>Detalhe</th><th>Origem</th><th></th></tr></thead><tbody>
    ${movs.map(m => `<tr style="${m.anulado ? 'opacity:.45;text-decoration:line-through' : ''}"><td>${esc(m.data.split('-').reverse().join('/'))}</td><td>${esc(m.tipo.replace('_', ' '))}${m.subtipo ? ` · ${esc(m.subtipo)}` : ''}</td>
      <td>${esc(m.ticker || '—')}</td><td class="num">${desc(m)}${m.estimado ? ' <span class="tag est">est.</span>' : ''}${m.nota ? `<span class="nm" title="${esc(m.nota)}">${esc(m.nota.slice(0, 40))}</span>` : ''}</td>
      <td class="faint">${esc(({ manual: 'você', ia_confirmada: 'Manuel + você', automatico: 'Escrivão · Nubank', importacao: 'importação' })[m.origem] || m.origem || '')}</td><td>${m.anulado ? 'anulado' : `<button class="btn danger" style="min-height:32px;padding:4px 10px" data-anular="${m.id}">Anular</button>`}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="cartoes-razao">${(() => {
      const ICO = { compra: ['↓', 'pos'], venda: ['↑', 'neg'], saldo_inicial: ['◆', ''], provento: ['＄', 'pos'], aporte: ['＋', 'pos'], retirada: ['−', 'neg'], taxa: ['−', 'neg'],
        ajuste_caixa: ['≈', ''], desdobramento: ['÷', ''], grupamento: ['×', ''], aplicacao_rf: ['⇢', ''], resgate_rf: ['⇠', ''], rendimento_rf: ['％', 'pos'] };
      const NOME = { saldo_inicial: 'Saldo inicial', ajuste_caixa: 'Ajuste de caixa', aplicacao_rf: 'Aplicação RF', resgate_rf: 'Resgate RF', rendimento_rf: 'Rendimento RF' };
      const mesDe = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      let mesAtual = '';
      return movs.map(m => { const [ic, cor] = ICO[m.tipo] || ['•', ''];
        const cab = mesDe(m.data) !== mesAtual ? `<div class="rz-mes">${esc((mesAtual = mesDe(m.data)))}</div>` : '';
        return `${cab}<div class="rz ${m.anulado ? 'anulado' : ''}">
          <div class="rz-ico ${cor}" aria-hidden="true">${ic}</div>
          <div class="rz-txt"><b>${esc(NOME[m.tipo] || m.tipo.replace('_', ' ').replace(/^./, c => c.toUpperCase()))}${m.ticker ? ' · ' + esc(m.ticker) : ''}</b>
            <span>${esc(m.data.split('-').reverse().join('/'))} · ${esc(m.origem)}${m.nota ? ' · ' + esc(m.nota) : ''}</span></div>
          <div class="rz-val num">${desc(m)}${m.estimado ? ' <span class="tag est">est.</span>' : ''}
            ${m.anulado ? '<span class="rz-anulado">anulado</span>' : `<button class="linkbtn rz-anular" data-anular="${m.id}">anular</button>`}</div></div>`; }).join('');
    })()}</div><p class="faint" style="margin-top:10px">Nada é apagado: lançamentos errados são anulados e ficam na trilha.</p>` : '<div class="card empty">Sem lançamentos.</div>';
  document.querySelectorAll('[data-anular]').forEach(b => b.onclick = async () => {
    if (!confirm('Anular este lançamento? Posições e caixa serão recalculados.')) return;
    try { await api(`/api/movements/${b.dataset.anular}/anular`, { method: 'POST', body: {} }); toast('Lançamento anulado.'); await load(); razao(); }
    catch (e) { toast(e.message); }
  });
}

// ───────── plano ─────────
function plano() {
  const s = S, fase = s.fases.find(f => f.id === s.missao.fase?.id);
  const anos = (m) => (m == null ? '> 60 anos' : m < 24 ? `${m} meses` : `${nf(m / 12, 1)} anos`);
  const proj = s.projecao;
  const j = s.juros;
  const cardJuros = j ? `<section class="card juros"><h2>Cenário de juros · Banco Central</h2>
    <div class="juros-linha"><div><span>Selic hoje</span><b>${nf(j.selic, 2)}%</b><em>${esc(j.data_selic.split('-').reverse().join('/'))}</em></div>
      ${Object.entries(j.focus || {}).sort().slice(0, 4).map(([a, v]) => `<div><span>Fim de ${esc(a)}</span><b>${nf(v, 2)}%</b><em>Focus</em></div>`).join('')}</div>
    <p class="faint">A renda fixa do app rende pelo CDI real (≈ Selic − 0,10), com IR de 15%: ${nf(s.totais.taxa_rf_liquida, 2)}% líquido ao ano. Juros altos favorecem RF e FIIs de papel; juros em queda tendem a valorizar FIIs de tijolo e ações pagadoras. Focus de ${esc((j.data_focus || '').split('-').reverse().join('/'))}.</p></section>` : '';
  const blocosM = s.matriz?.blocos ?? [];
  const ST = { congelado: 'congelado (acima do teto)', abaixo: 'abaixo do alvo', no_alvo: 'no alvo', verde: 'acima do mínimo', vermelho: 'abaixo do mínimo' };
  frame('plano', `<div class="eyebrow">Plano</div><h1>${esc(fase?.nome ?? 'Plano')} · matriz alvo vs. campo</h1>
    ${fase?.descricao ? `<p class="muted">${esc(fase.descricao)}</p>` : ''}
    ${cardJuros}
    ${blocosM.length ? `<div class="table-wrap"><table><thead><tr><th>Bloco</th><th>Alvo</th><th>Teto</th><th>Atual</th><th>Situação</th><th style="width:34%">Distância</th></tr></thead><tbody>
      ${blocosM.map(b => `<tr><td>${esc(b.nome)}<br><span class="faint">${esc((b.tickers || []).join(' · '))}</span></td><td class="num">${b.alvo}%</td><td class="num">${b.teto}%</td><td class="num">${pct(b.peso)}</td><td>${esc(ST[b.status] || b.status)}</td>
        <td><div class="bar" style="margin:0"><i style="width:${Math.min(100, b.peso / b.alvo * 100)}%;background:${b.peso > b.teto ? 'var(--red)' : b.peso >= b.alvo ? 'var(--green)' : 'var(--amber)'}"></i></div></td></tr>`).join('')}
    </tbody></table></div>` : ''}
    <section class="grid g2">
      <div class="card"><h2>Regras de engajamento</h2><ol style="padding-left:18px;margin:0">${s.regras.map(r => `<li style="margin-bottom:8px">${esc(r)}</li>`).join('')}</ol></div>
      <div class="card"><h2>Conselho · 5 lentes</h2>${s.lentes.map(l => `<p style="margin:0 0 10px"><b>${esc(l.nome)}</b> <span class="tag">${l.peso}%</span><br><span class="faint">${esc(l.papel)} — ${esc(l.regra)}</span></p>`).join('')}</div>
    </section>
    ${(s.mestres || []).length ? `<section class="card"><h2>Conselho de Mestres</h2><p class="faint" style="margin-top:-4px">O que cada mestre ensina e onde isso já é regra no motor — para decidir pelos fundamentos, não pelo barulho do mercado.</p>
      <div class="grid g2 mestres">${s.mestres.map(m => `<div class="mestre"><b>${esc(m.nome)}</b> <span class="tag">${esc(m.escola)}</span><p>${esc(m.ensina)}</p><p class="faint">No app: ${esc(m.no_app)}</p></div>`).join('')}</div></section>` : ''}
    <section class="card"><h2>Conselho ampliado · 4 pilares</h2><p class="faint" style="margin-top:-4px">Somam-se às 5 lentes e às regras de engajamento: nada foi substituído. O Manuel cita a lente ou o pilar que sustenta cada decisão; em conflito, vale a regra que mais protege o capital.</p>
      <div class="grid g2">${PILARES.map(([n, o, r]) => `<p style="margin:0 0 10px"><b>${n}</b> <span class="tag">${o}</span><br><span class="faint">${r}</span></p>`).join('')}</div>
      <p class="faint">Baldes: <b>Base Patrimonial</b> (matriz 5x20, nunca vende no prejuízo) · <b>Capital de Risco</b> (${esc((s.baldes?.risco?.tickers || []).join(', ') || '—')}: tese escrita, ${s.matriz?.regras?.risco_aporte_pct ?? 0}% do aporte, teto 5%, revisão a −20%, corte a ${s.matriz?.regras?.risco_stop_duro ?? -80}%, realização de 1/3 a +50%).</p></section>
    <section class="card"><h2>Projeção dos marcos</h2>${(() => {
      const P = s.aporte_plano, est = !!(P?.ativo && proj.cenarios.estrategia);
      const cols = est ? [['estrategia', 'Com a estratégia'], ['estrategia_conservador', 'Conservador'], ['estrategia_otimista', 'Otimista'], ['base', 'Aporte parado']]
        : [['base', 'Base'], ['conservador', 'Conservador'], ['otimista', 'Otimista'], ['aporte_dobrado', 'Aporte em dobro']];
      const prem = (c) => `DY ${nf(c.dy, 1)}% · +${nf(c.valorizacao, 0)}% a.a.${c.crescimento ? ` · aporte +${nf(c.crescimento, 1)}%/ano` : ''}`;
      return `<p class="faint">${est ? `Com a estratégia: aporte de ${brl(P.alvo_proximo.valor, 0)}/mês em ${P.alvo_proximo.ano}, subindo ${nf(P.crescimento_real, 0)}% acima da inflação todo janeiro. Aporte parado: o ritmo de hoje (${brl(s.totais?.aporte_projecao ?? 0, 0)}/mês) para sempre.` : `Seu ritmo real de ${brl(s.totais?.aporte_projecao ?? 0, 0)}/mês.`} Proventos 100% reinvestidos, a partir do patrimônio atual.</p>
      <div class="table-wrap"><table class="proj"><thead><tr><th>Renda/mês</th>${cols.filter(([k]) => proj.cenarios[k]).map(([k, t]) => `<th>${t}<span class="nm">${prem(proj.cenarios[k])}</span></th>`).join('')}</tr></thead><tbody>
      ${proj.marcos.base.map((m, i) => `<tr><td>${brl(m.renda, 0)}</td>${cols.filter(([k]) => proj.cenarios[k]).map(([k], j) => `<td class="num">${j === 0 ? '<b>' : ''}${anos(proj.marcos[k][i]?.meses)}${j === 0 ? '</b>' : ''}</td>`).join('')}</tr>`).join('')}`;
    })()}</tbody></table></div></section>`);
}

// ───────── ajustes ─────────
/* Open Finance: conectar o Nubank dentro do app (widget Pluggy Connect) e conferir a base com o banco */
async function ligarBanco() {
  const st = document.getElementById('bancost'), out = document.getElementById('bancoout');
  if (!st) return;
  const atualizar = async () => {
    try {
      const b = await api('/api/banco/status');
      st.textContent = !b.credenciais ? 'Faltam as chaves da Pluggy no GitHub.'
        : b.conexao?.ok ? `Conectado: ${b.conexao.banco || 'banco'} (${b.conexao.status || 'ok'}).`
        : 'Sem conexão ativa. Toque em "Conectar Nubank".';
    } catch (e) { st.textContent = e.message; }
  };
  atualizar();
  document.getElementById('bancocon').onclick = async () => {
    try {
      out.textContent = 'Abrindo a conexão segura da Pluggy…';
      const { token } = await api('/api/banco/connect-token', { method: 'POST' });
      if (!window.PluggyConnect) await new Promise((ok, falha) => { const sc = document.createElement('script'); sc.src = 'https://cdn.pluggy.ai/pluggy-connect/v2.8.2/pluggy-connect.js'; sc.onload = ok; sc.onerror = () => falha(new Error('Não carregou o Pluggy Connect.')); document.head.appendChild(sc); });
      const pc = new window.PluggyConnect({
        connectToken: token, includeSandbox: false,
        onSuccess: async (d) => {
          try { const r = await api('/api/banco/item', { method: 'POST', body: { itemId: d?.item?.id } }); out.textContent = `Conectado: ${r.banco || 'banco'}. Toque em "Conferir agora".`; toast('Banco conectado.'); atualizar(); }
          catch (e) { out.textContent = 'Conectou, mas não salvou: ' + e.message; }
        },
        onError: (e) => { out.textContent = 'A conexão falhou: ' + (e?.message || 'erro na Pluggy'); },
      });
      pc.init();
      out.textContent = 'Escolha o Nubank (Open Finance) ou o Meu Pluggy e autorize. Só leitura.';
    } catch (e) { out.textContent = e.message; }
  };
  document.getElementById('bancoconf').onclick = async () => {
    out.textContent = 'Lendo o banco…';
    try {
      const c = await api('/api/banco/conferencia');
      const linhas = (c.linhas || []).filter(l => l.status !== 'ok');
      out.innerHTML = `<div>Conexão: ${esc(c.conexao?.banco || c.conexao?.status || '—')} · atualizado ${esc(c.conexao?.atualizado_em || '—')}</div>`
        + (linhas.length ? `<table style="margin-top:6px"><thead><tr><th>Ativo</th><th>App</th><th>Banco</th><th>Situação</th></tr></thead><tbody>${linhas.map(l => `<tr><td class="tk">${esc(l.ticker)}</td><td>${l.app ? `${nf(l.app.qtd)} · PM ${brl(l.app.pm)}` : '—'}</td><td>${l.banco ? `${nf(l.banco.qtd)} · PM ${l.banco.pm != null ? brl(l.banco.pm) : '—'}` : '—'}</td><td>${{ so_no_banco: 'só no banco', so_no_app: 'só no app', quantidade: 'quantidade', preco_medio: 'preço médio' }[l.status] || l.status}</td></tr>`).join('')}</tbody></table>`
          : '<div>Posições batem com o banco.</div>')
        + (c.renda_fixa ? `<div style="margin-top:6px">Renda fixa: app ${brl(c.renda_fixa.app)} · banco ${brl(c.renda_fixa.banco)} · ${c.renda_fixa.status === 'ok' ? 'confere' : `<b class="neg">diferença de ${brl(c.renda_fixa.diferenca)}</b> (o app mostra a renda fixa a custo; acima de R$ 1, confira os CDBs no extrato)`}</div>` : '')
        + `<details style="margin-top:6px"><summary>Dados brutos da conferência</summary><pre style="white-space:pre-wrap;font-size:11px">${esc(JSON.stringify(c, null, 1).slice(0, 6000))}</pre></details>`;
    } catch (e) { out.textContent = e.message; }
  };
}
const PILARES = [
  ['Morgan Housel', 'comportamento', 'Sobreviver antes de render o máximo; o tempo multiplica os juros compostos; margem de segurança em caixa antes de qualquer risco.'],
  ['John Bogle', 'custos e simplicidade', 'Taxas, spreads e impostos são inimigos; pouco giro; fundamentos acima do ruído da cotação.'],
  ['Fora da Curva', 'fundamentos e macro', 'Bom ativo comprado caro é mau investimento; contra a manada; juros, inflação e câmbio; fatos mudaram, tese revista.'],
  ['Axiomas de Zurique', 'risco assimétrico', 'Dois baldes que não se misturam; no Capital de Risco, cortar a perda pequena e realizar parte do lucro; futuro é probabilidade.'],
];
function ajustes() {
  frame('ajustes', `<div class="eyebrow">Ajustes</div><h1>Sala de máquinas</h1>
    <div class="grid g2">
      <div class="card"><h2>Migração do INSA Wallet</h2><p class="muted">Importe o arquivo <b>insa-migracao-….json</b>: cotas reais, preços médios, plano e estratégia. Você confere tudo antes de gravar.</p>
        <div class="actions"><label class="btn" style="cursor:pointer">Escolher arquivo<input type="file" id="migfile" accept=".json,application/json" class="sr"></label></div></div>
      <div class="card"><h2>Banco (Open Finance)</h2><p class="muted">Leitura do Nubank via Pluggy, só leitura: posições, preço médio, renda fixa e operações para conferir a base. Nada é gravado sem o seu Confirmar.</p>
        <p class="faint" id="bancost">Verificando…</p>
        <div class="actions"><button class="btn" id="bancocon">Conectar Nubank</button><button class="btn ghost" id="bancoconf">Conferir agora</button></div>
        <div id="bancoout" class="faint" style="margin-top:10px"></div></div>
      <div class="card"><h2>Cotações</h2><p class="muted">Atualização automática a cada 5 min no pregão (brapi.dev, reserva Yahoo).</p><div class="actions"><button class="btn ghost" id="cot">Atualizar agora</button></div></div>
      ${DESK ? `<div class="card"><h2>Atualizações</h2><p class="muted" id="ver">Versão …</p><p class="faint" id="updtx">${esc(UPD?.texto || '')}</p>
        <div class="actions"><button class="btn ghost" id="updchk">Verificar agora</button>${UPD?.estado === 'pronta' ? '<button class="btn" id="updins">Reiniciar e atualizar</button>' : ''}</div>
        <details style="margin-top:12px"><summary class="faint">Canal de atualização</summary>
          <form id="feedf" class="row" style="margin-top:10px"><label>Usuário GitHub<input name="owner" placeholder="ex.: israelneto"></label><label>Repositório<input name="repo" placeholder="ex.: insa-command"></label></form>
          <div class="actions"><button class="btn ghost" id="feedsave">Salvar canal</button></div></details></div>`
      : `<div class="card"><h2>Aparelhos</h2><p class="muted">Para conectar o celular ou outro PC, gere um código e digite-o no aparelho novo. Vale 10 minutos e uma única vez.</p>
          <div class="actions"><button class="btn" id="gerarcod">Gerar código</button></div><div id="codout" style="margin-top:10px"></div>
          <div id="aparelhos" class="faint" style="margin-top:12px">Carregando…</div>
          ${SHELL ? '<div class="actions"><button class="btn ghost" id="sairnuvem">Voltar este PC ao modo local</button></div>' : ''}</div>`}
      <div class="card"><h2>Inteligência</h2><p class="muted">${DESK ? 'Chaves guardadas cifradas pelo Windows, só neste computador. Deixe em branco para manter a atual.' : 'Verifica se as chaves do Claude e do Gemini estão configuradas e respondendo. As chaves nunca saem do servidor.'}</p>
        ${DESK ? `<form id="keysf"><label>Google AI (Gemini) <span class="faint" id="k_GEMINI_API_KEY"></span><input name="GEMINI_API_KEY" type="password" autocomplete="off" placeholder="cole a chave"></label>
          <label style="margin-top:8px">Anthropic (Claude) <span class="faint" id="k_ANTHROPIC_API_KEY"></span><input name="ANTHROPIC_API_KEY" type="password" autocomplete="off" placeholder="sk-ant-…"></label>
          <label style="margin-top:8px">brapi.dev (opcional) <span class="faint" id="k_BRAPI_TOKEN"></span><input name="BRAPI_TOKEN" type="password" autocomplete="off" placeholder="token gratuito"></label></form>
          <div class="actions"><button class="btn ghost" id="keysave">Salvar chaves</button><button class="btn ghost" id="ia">Diagnóstico de IA</button></div>`
          : '<div class="actions"><button class="btn ghost" id="ia">Diagnóstico de IA</button></div>'}
        <div id="iaout" class="faint" style="margin-top:8px"></div>
        <details style="margin-top:12px" id="iacfg"><summary class="faint">Configuração do M.A.N.U.E.L.</summary>
          <form id="cfgf" class="row" style="margin-top:10px">
            <label>Cérebro principal<select name="provedor"><option value="claude">Claude (reserva: Gemini)</option><option value="gemini">Gemini (reserva: Claude)</option></select></label>
            <label>Modelo Claude<input name="modeloClaude" placeholder="claude-haiku-5-5 (barato) ou claude-sonnet-5-5"></label>
            <label>Modelo Gemini<input name="modeloGemini" placeholder="auto"></label>
            <label>Consultas à IA por dia<input name="limite_diario" type="number" min="1" max="1000"></label>
            <label>Teto de tokens por dia<input name="limite_tokens" type="number" min="5000" max="5000000" step="5000"></label>
            <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="economico" style="width:auto;min-height:0"> Modo econômico (respostas locais, cache e modelos mais baratos)</label>
            <label>Voz<select name="voz_motor"><option value="gemini">Natural do Manuel, mentor (Gemini, recomendada)</option><option value="windows">Voz do aparelho (grátis, offline)</option><option value="desligada">Desligada</option></select></label>
            <label>Timbre (natural)<select name="voz_nome">${VOZES_MASCULINAS.map(([v, d]) => `<option value="${v}">${v} · ${d}</option>`).join('')}</select></label>
            <label>Voz do aparelho (só neste aparelho)<select id="vozap"><option value="">automática (masculina, se houver)</option></select></label>
            <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="fala_auto" style="width:auto;min-height:0"> Falar as respostas automaticamente</label>
          </form>
          <div class="kv" style="margin-top:10px"><b>Neste aparelho</b></div>
          <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="pf-rosto" style="width:auto;min-height:0" ${pref('rosto') ? 'checked' : ''}> Rosto do Manuel em tela cheia quando ele fala</label>
          <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="pf-saudacao" style="width:auto;min-height:0" ${pref('saudacao') ? 'checked' : ''}> Cumprimento com o relatório do dia (1 vez por dia, ao abrir)</label>
          <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="pf-escuta" style="width:auto;min-height:0" ${pref('escuta', false) ? 'checked' : ''}> Atender ao "Hey Manuel" com o app aberto (escuta no próprio aparelho; baixa ~31 MB na primeira vez)</label>
          <div class="actions"><button class="btn ghost" id="cfgsave">Salvar configuração</button><button class="btn ghost" id="voztest">Testar voz</button><button class="btn ghost" id="saudtest">Cumprimento agora</button></div></details></div>
      ${S?.edicao === 'cliente' ? `<div class="card"><h2>Primeiro acesso</h2><p class="muted">Reveja com o Manuel como o comando funciona e como instalar nos seus aparelhos. A carteira já gravada não é alterada.</p><div class="actions"><button class="btn ghost" id="rever-ob">Rever com o Manuel</button></div></div>`
        : DESK ? '' : `<div class="card" id="clientes-card"><h2>Clientes</h2><p class="muted">Cada cliente tem uma nuvem só dele (servidor e banco próprios). Digite o identificador da nuvem para ver o endereço, o código de convite e a mensagem pronta para enviar.</p>
        <form id="clif" class="inline"><label>Identificador<input name="slug" value="cliente-01" pattern="[a-z0-9-]{1,24}" maxlength="24" required></label><button class="btn ghost">Ver convite</button></form>
        <div id="cli-res"></div></div>`}
      ${DESK ? '' : `<div class="card" id="acesso-card"><h2>Formas de entrar</h2><p class="muted">Para entrar num aparelho novo sem pedir código: conta Google ou passkey (Face ID, digital, Windows Hello).</p>
        <p id="acesso-st" class="faint">Carregando…</p><div class="actions"><div id="acesso-google" class="g-google"></div><button class="btn ghost" id="acesso-pk" ${temPasskey() ? '' : 'disabled'}>Criar passkey neste aparelho</button></div></div>`}
      <div class="card" id="cerebro-card"><h2>Cérebro do Manuel</h2><p class="muted">A memória de longo prazo já funciona na nuvem: conversas, decisões e lançamentos viram o diário do dia, e o Manuel consulta esse diário para responder. <b>Obsidian é opcional:</b> no app do PC, escolha a pasta do seu cofre para o Manuel ler também as suas notas (teses, estudos) e receber o diário em <b>INSA Command/Diário</b>.</p>
        <p id="cerebro-st" class="faint">Carregando…</p>
        <div class="actions">${temCofreNoAparelho() ? '<button class="btn ghost" id="cerebro-pasta">Escolher pasta do cofre</button><button class="btn ghost" id="cerebro-sync">Sincronizar agora</button>' : ''}</div></div>
      <div class="card"><h2>Backup</h2><p class="muted">${DESK ? 'Seus dados ficam só neste computador. Faça cópias regulares.' : 'Exporta todo o razão, ativos e configuração em JSON.'}</p><div class="actions"><button class="btn ghost" id="exp">Exportar JSON</button>${DESK ? '<button class="btn ghost" id="dbbak">Copiar banco completo</button><button class="btn ghost" id="dbdir">Abrir pasta de dados</button>' : ''}</div></div>
      ${DESK ? `<div class="card"><h2>Nuvem e celular</h2><p class="muted">Envia a sua carteira para a sua nuvem (Cloudflare) e passa a usar os mesmos dados no PC e no celular. Os dados locais ficam guardados como cópia.</p>
          <form id="nuvemf"><label>Endereço da nuvem<input name="url" type="url" placeholder="https://insa-command.SEU-NOME.workers.dev" required></label>
            <label style="margin-top:8px">Código de configuração (1ª vez) ou código de pareamento<input name="cod" type="password" autocomplete="off" required></label></form>
          <div class="actions"><button class="btn" id="nuvemok">Conectar e enviar meus dados</button></div><div id="nuvemtx" class="faint" style="margin-top:8px"></div></div>` : ''}
      ${DESK ? `<div class="card"><h2>Segurança</h2><p class="muted">O app se bloqueia sozinho após 30 minutos sem uso.</p>
          <form id="pinch" class="row"><label>PIN atual<input name="atual" type="password" inputmode="numeric" maxlength="12"></label><label>Novo PIN<input name="novo" type="password" inputmode="numeric" maxlength="12"></label></form>
          <div class="actions"><button class="btn ghost" id="pinsave">Trocar PIN</button><button class="btn" id="out">Bloquear agora</button></div></div>`
      : `<div class="card"><h2>Sessão</h2><div class="actions"><button class="btn ghost" id="out">Sair</button><button class="btn danger" id="outall">Sair de todos os dispositivos</button></div></div>`}
    </div>
    <section class="card"><h2>Trilha de auditoria</h2><div id="aud" class="faint">Carregando…</div></section>`);
  const busy = (id, fn) => { const b = document.getElementById(id); if (!b) return; b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { toast(e.message); } b.disabled = false; }; };
  document.getElementById('migfile')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (!Array.isArray(j.posicoes)) throw new Error('Arquivo sem posições.'); MIG = j; route('migracao'); }
    catch (err) { toast('Arquivo inválido: ' + err.message); }
  });
  busy('cot', async () => { const r = await api('/api/market/refresh', { method: 'POST', body: {} }); toast(`${r.atualizadas} cotações atualizadas${r.falharam.length ? `, falharam: ${r.falharam.join(', ')}` : ''}.`); await load(); });
  const listarAparelhos = () => api('/api/auth/dispositivos').then(l => {
    const el = document.getElementById('aparelhos'); if (!el) return;
    el.innerHTML = l.map(a => `<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)">
      <span><b style="color:var(--tx)">${esc(a.rotulo || 'Aparelho')}</b>${a.atual ? ' <span class="tag ataque">este</span>' : ''}<br>último uso ${a.ultimo_uso ? new Date(a.ultimo_uso).toLocaleString('pt-BR') : '—'}</span>
      ${a.atual ? '' : `<button class="btn danger sm" data-rev="${esc(a.id)}">Desconectar</button>`}</div>`).join('') || 'Nenhum aparelho.';
    el.querySelectorAll('[data-rev]').forEach(b => b.onclick = async () => { if (!confirm('Desconectar este aparelho? Ele precisará de um novo código para voltar.')) return; await api(`/api/auth/dispositivos/${b.dataset.rev}/revogar`, { method: 'POST', body: {} }); listarAparelhos(); });
  }).catch(() => {});
  if (!DESK) listarAparelhos();
  busy('gerarcod', async () => {
    const r = await api('/api/auth/dispositivo/codigo', { method: 'POST', body: {} });
    const el = document.getElementById('codout');
    const fim = r.expira; const pinta = () => { const s = Math.max(0, Math.round((fim - Date.now()) / 1000));
      el.innerHTML = s ? `<div class="codigo-par">${esc(r.codigo.slice(0, 4))} ${esc(r.codigo.slice(4))}</div><div class="faint">expira em ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · use no aparelho novo, em "Conectar este aparelho"</div>` : '<span class="faint">Código expirado. Gere outro.</span>';
      if (s && document.body.contains(el)) setTimeout(pinta, 1000); };
    pinta();
  });
  busy('sairnuvem', async () => { if (confirm('Este PC volta a usar os dados locais (os da nuvem continuam lá). Continuar?')) await SHELL.sairDaNuvem(); });
  busy('ia', async () => {
    const r = await api('/api/ia/status');
    document.getElementById('iaout').innerHTML = Object.entries(r).map(([k, v]) => `${esc(k)}: <b class="${v.ok ? 'pos' : 'neg'}">${esc(v.ok ? 'ok' : v.erro)}</b>${v.ms ? ` · ${v.ms} ms` : ''}`).join('<br>');
  });
  busy('exp', async () => {
    const r = await fetch('/api/export', { credentials: 'same-origin' }); if (!r.ok) throw new Error('Falha no backup.');
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = `insa-backup-${hoje()}.json`; a.click();
  });
  busy('out', async () => { await api('/api/auth/logout', { method: 'POST', body: {} }); if (!DESK) cacheClear(); S = null; route('gate'); });
  busy('outall', async () => { if (!confirm('Encerrar todas as sessões?')) return; await api('/api/auth/logout-all', { method: 'POST', body: {} }); cacheClear(); S = null; route('gate'); });
  if (DESK) {
    DESK.info().then(i => { document.getElementById('ver').textContent = `Versão ${i.versao} · dados em ${i.dados}`; });
    DESK.getFeed().then(f => { const ff = document.getElementById('feedf'); if (f?.provider === 'github') { ff.owner.value = f.owner; ff.repo.value = f.repo; } }).catch(() => {});
    DESK.keysStatus().then(k => { for (const [n, ok] of Object.entries(k)) { const el = document.getElementById('k_' + n); if (el) el.textContent = ok ? '· configurada' : '· não configurada'; } }).catch(() => {});
    busy('updchk', async () => { const s = await DESK.checkUpdates(); document.getElementById('updtx').textContent = s?.texto || ''; });
    busy('updins', async () => { await DESK.installUpdate(); });
    busy('feedsave', async () => { const ff = document.getElementById('feedf'); const o = ff.owner.value.trim(), r = ff.repo.value.trim();
      await DESK.setFeed(o && r ? { provider: 'github', owner: o, repo: r } : null); toast(o && r ? 'Canal salvo. Verificando…' : 'Canal removido.'); if (o && r) { const s = await DESK.checkUpdates(); document.getElementById('updtx').textContent = s?.texto || ''; } });
    busy('keysave', async () => { const kf = document.getElementById('keysf'); let n = 0;
      for (const el of kf.querySelectorAll('input')) if (el.value.trim()) { await DESK.setKey(el.name, el.value.trim()); el.value = ''; n++; }
      toast(n ? `${n} chave(s) salva(s).` : 'Nada para salvar.'); ajustes(); });
    busy('nuvemok', async () => {
      const nf = document.getElementById('nuvemf'); if (!nf.reportValidity()) return;
      const tx = document.getElementById('nuvemtx'); tx.textContent = 'Conectando à nuvem…';
      try { const r = await DESK.conectarNuvem(nf.url.value.trim(), nf.cod.value.trim()); tx.textContent = r.mensagem; }
      catch (e) { tx.textContent = e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); }
    });
    busy('dbbak', async () => { if (await DESK.backup()) toast('Cópia do banco salva.'); });
    busy('dbdir', () => DESK.openData());
    busy('pinsave', async () => { const pf = document.getElementById('pinch'); await api('/api/auth/pin/change', { method: 'POST', body: { atual: pf.atual.value, novo: pf.novo.value } }); pf.reset(); toast('PIN alterado.'); });
  }
  api('/api/manuel/conversa').then(c => {
    const cf = document.getElementById('cfgf'); if (!cf) return;
    for (const [k, v] of Object.entries(c.config)) { const el = cf.elements[k]; if (!el) continue; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; }
  }).catch(() => {});
  busy('cfgsave', async () => {
    const cf = document.getElementById('cfgf');
    const body = { provedor: cf.provedor.value, modeloClaude: cf.modeloClaude.value.trim(), modeloGemini: cf.modeloGemini.value.trim() || 'auto',
      limite_diario: Number(cf.limite_diario.value), limite_tokens: Number(cf.limite_tokens.value), economico: cf.economico.checked, voz_motor: cf.voz_motor.value, voz_nome: cf.voz_nome.value, fala_auto: cf.fala_auto.checked };
    await api('/api/manuel/config', { method: 'POST', body }); toast('Configuração do M.A.N.U.E.L. salva.');
    if (CONV) CONV.config = { ...CONV.config, ...body };
  });
  ligarBanco();
  for (const k of ['rosto', 'saudacao']) document.getElementById('pf-' + k)?.addEventListener('change', (e) => { setPref(k, e.target.checked); toast('Preferência salva neste aparelho.'); });
  document.getElementById('pf-escuta')?.addEventListener('change', (e) => {
    setPref('escuta', e.target.checked);
    if (e.target.checked) { ligarEscutaSePreciso(); toast('Escuta ligada. Na primeira vez baixa a voz (~31 MB); depois fica no aparelho.', 6000); }
    else { desligarEscuta(); toast('Escuta desligada.'); }
  });
  document.getElementById('saudtest')?.addEventListener('click', () => saudacaoDiaria(true));
  // vozes instaladas no aparelho (pt-BR); a escolha fica guardada só neste aparelho
  const vozap = document.getElementById('vozap');
  const listarVozes = () => { if (!vozap || !('speechSynthesis' in window)) return;
    const vs = speechSynthesis.getVoices().filter(v => /^pt(-|_)BR/i.test(v.lang));
    let sel = ''; try { sel = localStorage.getItem('insa.voz.aparelho') || ''; } catch {}
    vozap.innerHTML = '<option value="">automática (masculina, se houver)</option>' + vs.map(v => `<option value="${esc(v.name)}" ${v.name === sel ? 'selected' : ''}>${esc(v.name)}</option>`).join(''); };
  listarVozes(); if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = listarVozes;
  vozap?.addEventListener('change', () => { try { localStorage.setItem('insa.voz.aparelho', vozap.value); } catch {} });
  document.getElementById('rever-ob')?.addEventListener('click', async () => { await api('/api/perfil', { method: 'POST', body: { etapa: 0 } }).catch(() => null); S.perfil = { ...(S.perfil || {}), etapa: 0 }; primeiroAcesso(); });
  document.getElementById('clif')?.addEventListener('submit', async (e) => {
    e.preventDefault(); const box = document.getElementById('cli-res'); box.innerHTML = '<p class="faint">Consultando…</p>';
    try {
      const r = await api('/api/admin/convite', { method: 'POST', body: { slug: e.target.slug.value.trim().toLowerCase() } });
      const msg = `Olá! O seu INSA Command está pronto. O Manuel, o seu mentor financeiro, vai guiar você no primeiro acesso (uns 7 minutos).\n\n`
        + `1) ABRA O APP\n`
        + `• iPhone: abra no Safari ${r.url}, toque em Compartilhar → Adicionar à Tela de Início e abra pelo ícone INSA.\n`
        + `• Android: abra no Chrome ${r.url}, menu ⋮ → Instalar app e abra pelo ícone INSA.\n`
        + `• PC com Windows: instale https://github.com/israelnetosa/insa-command/releases/latest e escolha "Tenho um convite".\n\n`
        + `2) ENTRE COM O CONVITE\nCódigo: ${r.codigo}\nEle vale uma vez só, no primeiro aparelho.\n\n`
        + `3) CRIE O SEU ACESSO\nUm toque com o Face ID ou a digital: fica guardado no seu iCloud ou na sua conta Google, sem senha.\n\n`
        + `4) MONTE A CARTEIRA COM O MANUEL\n• Já investe? Tenha à mão o app da corretora: para cada ativo, o código, a quantidade e o preço médio (ex.: ITUB4 · 100 · 31,50).\n`
        + `• Começando do zero? O Manuel e o QG montam o seu núcleo inicial e mostram o primeiro aporte, passo a passo.\n\n`
        + `Qualquer dúvida, é só perguntar ao Manuel dentro do app.`;
      box.innerHTML = `${r.no_ar ? `<p>${r.ja_ativado ? '<span class="tag">já ativada pelo cliente</span>' : '<span class="tag">no ar · aguardando o cliente</span>'}</p>` : ''}
        <p>Endereço: <code>${esc(r.url)}</code><br>Convite: <b class="ob-codigo">${esc(r.codigo)}</b></p>
        <textarea readonly rows="14" style="width:100%">${esc(msg)}</textarea><div class="actions"><button type="button" class="btn ghost" id="cli-copiar">Copiar mensagem</button></div>`;
      document.getElementById('cli-copiar').onclick = () => navigator.clipboard?.writeText(msg).then(() => toast('Mensagem copiada.'), () => toast('Selecione e copie o texto.'));
    } catch (err) { box.innerHTML = `<p class="faint">${esc(err.message)}</p>`; }
  });
  const acessoStatus = async () => {
    const el = document.getElementById('acesso-st'); if (!el) return;
    const m = await metodos().catch(() => null); if (!m) { el.textContent = 'Indisponível.'; return; }
    el.innerHTML = `${m.google_client_id ? `Google: ${m.google?.email ? `<b>${esc(m.google.email)}</b>` : 'não vinculado'} · ` : ''}Face ID / digital: <b>${m.passkeys}</b> aparelho(s)`;
    const g = document.getElementById('acesso-google');
    if (g && m.google_client_id && !g.childElementCount) botaoGoogle(g, m.google_client_id, { texto: m.google ? 'continue_with' : 'signup_with', trocar: true,
      aoConcluir: (r) => { toast(`Conta Google vinculada: ${r.email}`); acessoStatus(); }, aoFalhar: (e) => toast(e.message) }).catch(() => g.remove());
  };
  acessoStatus();
  document.getElementById('acesso-pk')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { await criarPasskey(); toast('Passkey criada neste aparelho.'); acessoStatus(); } catch (err) { toast(err.message); } finally { e.target.disabled = false; }
  });
  const cerebroStatus = async (extra = '') => {
    const el = document.getElementById('cerebro-st'); if (!el) return;
    try {
      const st = await api('/api/cerebro/status');
      const local = temCofreNoAparelho() ? await (window.insaShell?.cerebro ?? window.insaDesktop?.cerebro).status().catch(() => null) : null;
      const quando = st.ultima_sync ? new Date(st.ultima_sync).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
      const cofre = st.cofre_ligado
        ? `Obsidian ligado: ${st.cofre} nota${st.cofre === 1 ? '' : 's'} do cofre · última sincronização ${quando}${st.pendentes ? ` · ${st.pendentes} anotaç${st.pendentes === 1 ? 'ão' : 'ões'} esperando o PC` : ''}`
        : (temCofreNoAparelho() ? (local?.pasta ? `Cofre escolhido: <b>${esc(local.pasta)}</b>, sincronize para ligar.` : 'Obsidian não ligado (opcional): escolha a pasta do cofre abaixo.') : 'Obsidian não ligado (opcional): ligue pelo app do PC.');
      el.innerHTML = `Memória na nuvem: <b>${st.memoria}</b> dia${st.memoria === 1 ? '' : 's'} de diário<br>${cofre}${local?.pasta && !local.obsidian ? ' <span class="tag espera">sem pasta .obsidian: confira se é o cofre certo</span>' : ''}${extra ? '<br>' + extra : ''}`;
    } catch (e) { el.textContent = 'Cérebro indisponível: ' + e.message; }
  };
  cerebroStatus();
  document.getElementById('cerebro-pasta')?.addEventListener('click', async () => {
    const r = await escolherCofre().catch(e => (toast(e.message), null)); if (!r) return;
    await cerebroStatus('Sincronizando o cofre inteiro…');
    const s2 = await sincronizarCerebro({ completo: true }).catch(e => ({ erro: e.message }));
    cerebroStatus(s2?.erro ? 'Falhou: ' + esc(s2.erro) : `Pronto: ${s2.enviadas} notas enviadas${s2.limite ? ' (limite de 4.000 notas atingido)' : ''}.`);
  });
  document.getElementById('cerebro-sync')?.addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    const s2 = await sincronizarCerebro().catch(e => ({ erro: e.message }));
    ev.target.disabled = false;
    cerebroStatus(s2?.erro ? 'Falhou: ' + esc(s2.erro) : s2?.semCofre ? 'Escolha a pasta do cofre primeiro.' : `Pronto: ${s2.enviadas} notas atualizadas, ${s2.escritas} anotações gravadas no diário, ${s2.removidas} removidas.`);
  });
  document.getElementById('voztest')?.addEventListener('click', async () => {
    const cf = document.getElementById('cfgf');
    if (!CONV) { try { CONV = await api('/api/manuel/conversa'); } catch {} }
    if (CONV) CONV.config = { ...CONV.config, voz_motor: cf.voz_motor.value, voz_nome: cf.voz_nome.value };
    falar(`Patrimônio em ${brl(S?.totais?.patrimonio ?? 0)}, renda estimada de ${brl(S?.totais?.renda_mes_estimada ?? 0)}/mês. Lembre: disciplina vence pressa. Os dividendos seguem trabalhando, mesmo quando o Senhor dorme.`);
  });
  api('/api/audit').then(rows => { document.getElementById('aud').innerHTML = rows.slice(0, 30).map(r => `${esc(r.em)} · ${esc(r.acao)}`).join('<br>') || 'vazia'; }).catch(() => {});
}

// ───────── radar ao vivo ─────────
let LIVE = null, liveTimer = null, liveAuto = true;
const curView = () => (location.hash.slice(2) || 'cockpit').split('?')[0];
function spark(serie, ref, w = 120, h = 32) {
  if (!serie || serie.length < 2) return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"></svg>`;
  const vals = ref ? [...serie, ref] : serie;
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const pts = serie.map((v, i) => `${(i / (serie.length - 1) * w).toFixed(1)},${(h - 2 - (v - min) / span * (h - 4)).toFixed(1)}`).join(' ');
  const up = serie[serie.length - 1] >= (ref ?? serie[0]);
  const yRef = ref ? (h - 2 - (ref - min) / span * (h - 4)).toFixed(1) : null;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true">${yRef ? `<line x1="0" x2="${w}" y1="${yRef}" y2="${yRef}" stroke="rgba(72,229,255,.35)" stroke-dasharray="2 3"/>` : ''}
    <polyline points="${pts}" fill="none" stroke="${up ? '#5cffb0' : '#ff4d5e'}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}
function dur(ms) { const m = Math.max(0, Math.round(ms / 60000)); const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60; return d ? `${d}d ${h}h` : h ? `${h}h ${mi}min` : `${mi} min`; }
function atrasoTxt(r) {
  if (r.atraso_s == null) return 'sem dado';
  if (r.atraso_s < 90) return 'agora';
  if (r.atraso_s < 6 * 3600) return `${Math.round(r.atraso_s / 60)} min`;
  return 'último: ' + new Date(Date.now() - r.atraso_s * 1000).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
function fmtIdx(r) {
  if (r.preco == null) return '—';
  if (r.ticker === 'USDBRL') return 'R$ ' + nf(r.preco, 4);
  if (r.ticker === 'BTCBRL') return brl(r.preco, 0);
  if (r.ticker === 'SP500') return nf(r.preco, 2) + ' pts';
  return nf(r.preco, 0) + ' pts';
}
async function radar() {
  await load().catch(() => {});
  frame('radar', `<div class="eyebrow">Radar de mercado</div><h1>Mercado ao vivo</h1><div id="live" class="muted">Conectando ao mercado…</div>`);
  await liveTick(false);
  clearInterval(liveTimer);
  liveTimer = setInterval(() => {
    if (curView() !== 'radar') { clearInterval(liveTimer); return; }
    if (document.visibilityState === 'visible' && liveAuto && Date.now() - ULTIMA_INTERACAO > 8000 && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) liveTick(false);
  }, 30000);
}
async function liveTick(forcar) {
  const el = document.getElementById('live'); if (!el) return;
  const prev = new Map((LIVE?.ativos || []).concat(LIVE?.indices || []).map(r => [r.ticker, r.preco]));
  try { LIVE = await api('/api/market/live' + (forcar ? '?forcar=1' : '')); vigiar(LIVE); }
  catch (e) { el.innerHTML = `<div class="alert atencao">Mercado indisponível agora: ${esc(e.message)}</div>`; return; }
  const L = LIVE, t = L.totais, pg = L.pregao;
  const yAntes = scrollY, abertosR = [...el.querySelectorAll('details')].map(d => d.open);
  const flash = (r) => { const p = prev.get(r.ticker); return p == null || r.preco == null || p === r.preco ? '' : r.preco > p ? 'flash-up' : 'flash-down'; };
  el.innerHTML = `
    <div class="livebar">
      <span class="chip ${pg.aberto ? 'open' : ''}"><i class="dot ${pg.aberto ? 'on' : 'late'}"></i>${pg.aberto ? 'Pregão aberto' : 'Pregão fechado'}</span>
      <span class="faint">${pg.evento === 'fechamento' ? 'fecha' : 'abre'} em ${dur(pg.em - L.agora)} · ${new Date(pg.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit' })} (Brasília)</span>
      <span class="faint" style="margin-left:auto">atualizado ${new Date(L.agora).toLocaleTimeString('pt-BR')}</span>
      <label class="faint auto"><input type="checkbox" id="auto" ${liveAuto ? 'checked' : ''}> automático (30 s)</label>
      <button class="btn ghost sm" id="liveref">Atualizar</button>
    </div>
    <div class="grid g4" style="margin-top:12px">
      <div class="card kpi"><div class="label">Resultado do dia</div><div class="val num ${sign(t.resultado_dia)}">${t.resultado_dia > 0 ? '+' : ''}${brl(t.resultado_dia)}</div><div class="faint ${sign(t.resultado_dia)}">${t.resultado_dia_pct > 0 ? '+' : ''}${pct(t.resultado_dia_pct, 2)} contra o fechamento anterior</div></div>
      <div class="card kpi"><div class="label">Patrimônio a mercado</div><div class="val num">${brl(t.patrimonio)}</div><div class="faint">${brl(t.investido)} em ativos</div></div>
      <div class="card kpi"><div class="label">Em alta / em queda</div><div class="val num"><span class="pos">${L.ativos.filter(a => a.var > 0).length}</span> <small>/</small> <span class="neg">${L.ativos.filter(a => a.var < 0).length}</span></div><div class="faint">de ${L.ativos.length} pelotões</div></div>
      <div class="card kpi"><div class="label">Maior movimento</div>${(() => { const m = [...L.ativos].filter(a => a.var != null).sort((a, b) => Math.abs(b.var) - Math.abs(a.var))[0]; return m ? `<div class="val num ${sign(m.var)}">${esc(m.ticker)}</div><div class="faint ${sign(m.var)}">${m.var > 0 ? '+' : ''}${pct(m.var, 2)} · ${brl(m.var_dia_valor)}</div>` : '<div class="val">—</div>'; })()}</div>
    </div>
    <section><h2>Referências</h2><div class="idx">${L.indices.map(r => `<div class="card tight">
      <div class="label faint">${esc(r.nome)}</div>
      <div class="ival num ${flash(r)}">${fmtIdx(r)}</div>
      <div class="num ${sign(r.var)}">${r.var == null ? '—' : (r.var > 0 ? '+' : '') + pct(r.var, 2)}</div>
      ${spark(r.serie, r.fechamento_ant)}<div class="faint">${esc(atrasoTxt(r))}</div></div>`).join('')}</div></section>
    <section><h2>Pelotões</h2><div class="table-wrap tabela-radar"><table><thead><tr><th>Ativo</th><th>Preço</th><th>Dia</th><th>R$ no dia</th><th>Intradiário</th><th>Peso</th><th>Zona</th><th>Atraso</th></tr></thead><tbody>
      ${L.ativos.map(r => `<tr><td><span class="tk">${esc(r.ticker)}</span><span class="nm">${esc(r.nome)}</span></td>
        <td class="num ${flash(r)}">${r.preco == null ? '—' : brl(r.preco)}</td>
        <td class="num ${sign(r.var)}">${r.var == null ? '—' : (r.var > 0 ? '+' : '') + pct(r.var, 2)}</td>
        <td class="num ${sign(r.var_dia_valor)}">${r.var_dia_valor ? (r.var_dia_valor > 0 ? '+' : '') + brl(r.var_dia_valor) : '—'}</td>
        <td>${spark(r.serie, r.fechamento_ant, 110, 28)}</td><td class="num">${pct(r.peso)}</td>
        <td><span class="tag ${r.zona}">${esc(r.zona)}</span></td><td class="faint">${esc(atrasoTxt(r))}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="cartoes-radar">${L.ativos.map(r => `<div class="card tight cr">
      <div><span class="tk">${esc(r.ticker)}</span> <span class="tag ${r.zona}">${esc(r.zona)}</span><span class="nm faint">${esc(r.nome)}</span></div>
      <div class="r"><b class="num ${flash(r)}">${r.preco == null ? '—' : brl(r.preco)}</b><span class="num ${sign(r.var)}">${r.var == null ? '—' : (r.var > 0 ? '+' : '') + pct(r.var, 2)}</span></div>
      <div class="cr-spark">${spark(r.serie, r.fechamento_ant, 220, 30)}</div>
      <div class="r"><span class="num ${sign(r.var_dia_valor)}">${r.var_dia_valor ? (r.var_dia_valor > 0 ? '+' : '') + brl(r.var_dia_valor) : '—'}</span><span class="faint">${pct(r.peso)} · ${esc(atrasoTxt(r))}</span></div>
    </div>`).join('')}</div></section>
    <p class="faint">${esc(L.aviso)} Fontes: ${esc([...new Set(L.ativos.concat(L.indices).map(r => r.fonte).filter(Boolean))].join(', ') || '—')}. ${esc(pg.nota)}</p>`;
  { const ds = [...el.querySelectorAll('details')]; if (ds.length === abertosR.length) ds.forEach((d, k) => { d.open = abertosR[k]; }); scrollTo({ top: yAntes, behavior: 'instant' }); }
  document.getElementById('auto').onchange = (e) => { liveAuto = e.target.checked; };
  document.getElementById('liveref').onclick = (e) => { e.target.disabled = true; liveTick(true); };
}

// ───────── estratégia ─────────
async function estrategia() {
  const e = S.estrategia;
  if (!e && S.roteiro?.meses?.length) {   // sem plano importado (ex.: cliente): o roteiro calculado já é o plano
    const R = S.roteiro, fim = R.meses[R.meses.length - 1];
    return frame('estrategia', `<div class="eyebrow">Estratégia</div><h1>Plano de guerra</h1>
      <div class="card ponte"><div class="eyebrow">Objetivo</div><p>Chegar a ${brl(S.missao?.meta_mensal ?? 0)}/mês em proventos com o Método INSA.</p>
        <p class="faint">Patrimônio hoje ${brl(S.totais.patrimonio)} · renda ${brl(S.totais.renda_mes_estimada)}/mês. Com o aporte-alvo (${brl(R.aporte_mensal)}/mês), em 12 meses: ${brl(fim.meta_patrimonio)} e ${brl(fim.meta_renda)}/mês.</p></div>
      <section class="card"><h2>Roteiro dos 12 meses</h2><div class="table-wrap"><table><thead><tr><th>Mês</th><th>Compras sugeridas</th><th>Meta de patrimônio</th><th>Meta de renda</th></tr></thead><tbody>
        ${R.meses.map((r, i) => `<tr class="${i === 0 ? 'atual' : ''}"><td>${esc(r.rotulo)}${i === 0 ? ' ◀ próximo' : ''}</td><td>${esc(r.compras)}</td><td class="num">${brl(r.meta_patrimonio)}</td><td class="num">${brl(r.meta_renda)}</td></tr>`).join('')}</tbody></table></div>
        <p class="faint">Calculado pelo motor de ordem com a sua matriz, preços de hoje, o seu ritmo de aporte e proventos reinvestidos. Não projeta valorização nem queda.</p></section>`);
  }
  if (!e) return frame('estrategia', `<div class="eyebrow">Estratégia</div><h1>Plano de guerra</h1>
    <div class="card empty"><p>A estratégia completa chega com o arquivo de migração do INSA Wallet.</p><div class="actions" style="justify-content:center"><a class="btn" href="#/ajustes">Importar migração</a><a class="btn ghost" href="#/plano">Ver fases e regras</a></div></div>`);
  const t = S.totais;
  // roteiro calculado pelo motor a cada abertura: matriz atual, preços de hoje, ritmo real e proventos reinvestidos
  const R = S.roteiro || { meses: [], aporte_mensal: 0 };
  const rot = R.meses;
  const fim = rot[rot.length - 1];
  const posRot = fim ? `Com o aporte-alvo de ${brl(R.aporte_mensal)}/mês, em 12 meses: patrimônio ${brl(fim.meta_patrimonio)} e renda ${brl(fim.meta_renda)}/mês.` : '';
  const tbl = (cab, linhas) => `<div class="table-wrap"><table><thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.join('')}</tbody></table></div>`;
  frame('estrategia', `<div class="eyebrow">Estratégia</div><h1>Plano de guerra</h1>
    <div class="card ponte"><div class="eyebrow">Objetivo</div><p>${esc(e.objetivo)}</p>
      <p class="faint">Patrimônio hoje ${brl(t.patrimonio)} · renda ${brl(t.renda_mes_estimada)}/mês. ${esc(posRot)}</p></div>
    ${cardBolaDeNeve(S.bola_de_neve, S.aporte_plano)}
    <section class="grid g2">
      <div class="card"><h2>Decisões em vigor</h2>${(e.decisoes || []).map(d => `<p style="margin:0 0 10px"><span class="tag">${esc(d.data.split('-').reverse().join('/'))}</span> ${esc(d.texto)}</p>`).join('')}</div>
      <div class="card"><h2>Caixa de proventos</h2><ol style="padding-left:18px;margin:0">${(e.caixa_de_proventos || []).map(r => `<li style="margin-bottom:8px">${esc(r)}</li>`).join('')}</ol></div>
    </section>
    <section class="card"><h2>Roteiro dos 12 meses</h2>${tbl(['Mês', 'Compras sugeridas', 'Meta de patrimônio', 'Meta de renda'], rot.map((r, i) => `<tr class="${i === 0 ? 'atual' : ''}"><td>${esc(r.rotulo)}${i === 0 ? ' ◀ próximo' : ''}</td><td>${esc(r.compras)}</td><td class="num">${brl(r.meta_patrimonio)}</td><td class="num">${brl(r.meta_renda)}</td></tr>`))}
      <p class="faint">Calculado hoje pelo motor de ordem, mês a mês: aporte de ${brl(R.aporte_mensal)}/mês (o alvo da estratégia de aporte crescente), matriz atual com as travas, preços de hoje e proventos reinvestidos. Não projeta valorização nem queda; muda sozinho quando os preços, o caixa ou a matriz mudam. Cada aporte real segue o plano do cockpit.</p></section>
    <section class="grid g2">
      <div class="card"><h2>Calendário de proventos</h2><p class="muted">${esc(e.calendario?.leitura || '')}</p>
        ${tbl(['Ativo', 'Frequência', 'Meses'], (e.calendario?.pagadores || []).map(p => `<tr><td><span class="tk">${esc(p.ticker)}</span></td><td>${esc(p.frequencia)}</td><td style="white-space:normal;text-align:left">${esc(p.meses)}</td></tr>`))}
        <p class="faint">Meses fracos: ${esc((e.calendario?.meses_fracos || []).join(', '))}.</p></div>
      ${e.candidatos_fase2 ? `<div class="card"><h2>Candidatos em estudo</h2><p class="faint">Pesquisa de ${esc((e.candidatos_fase2?.dados_de || '').split('-').reverse().join('/'))}, só para estudo. Quem recebe aporte é a matriz (veja Plano e a fila do Cockpit).</p>
        ${tbl(['FII', 'Segmento', 'DY 12m'], (e.candidatos_fase2?.fii_tijolo_mensal || []).map(c => `<tr><td><span class="tk">${esc(c.ticker)}</span></td><td>${esc(c.segmento)}</td><td class="num">${pct(c.dy, 2)}</td></tr>`))}
        <p class="faint" style="margin-top:10px">Ações mensais: ${(e.candidatos_fase2?.acoes_mensais || []).map(a => `${esc(a.ticker)} (${pct(a.dy, 2)}, ${esc(a.nota)})`).join(' · ')}</p>
        <div class="alert atencao" style="margin-top:8px">${esc(e.candidatos_fase2?.aviso_papel || '')}</div></div>` : ''}
    </section>
    <section class="grid g2">
      <div class="card"><h2>Tributação (2026)</h2>${tbl(['Tipo', 'Regra'], (e.tributacao_2026 || []).map(r => `<tr><td>${esc(r.tipo)}</td><td style="white-space:normal;text-align:left">${esc(r.regra)}</td></tr>`))}</div>
      <div class="card"><h2>Riscos e proteções</h2>${tbl(['Risco', 'Como o plano se protege'], (e.riscos || []).map(r => `<tr><td>${esc(r.risco)}</td><td style="white-space:normal;text-align:left">${esc(r.protecao)}</td></tr>`))}</div>
    </section>
    <section class="grid g2">
      <div class="card"><h2>Metas de renda</h2><p class="faint" style="margin-top:-4px">${S.aporte_plano?.ativo ? `Com a estratégia: ${brl(S.aporte_plano.alvo_proximo.valor, 0)}/mês em ${S.aporte_plano.alvo_proximo.ano}, +${nf(S.aporte_plano.crescimento_nominal, 1)}% ao ano. Aporte parado: seu ritmo de hoje (${brl(t.aporte_projecao ?? 0)}/mês) para sempre.` : `Calculadas hoje no seu ritmo real (${brl(t.aporte_projecao ?? 0)}/mês)`}. Proventos reinvestidos.</p>
        ${(() => { const est = !!S.aporte_plano?.ativo; return tbl(['Renda/mês', 'Progresso', ...(est ? ['Com a estratégia'] : []), 'Aporte parado', 'Com o dobro'], (S.radar || []).map(m => { const f = (n) => n == null ? '—' : n < 24 ? `${n} meses` : `${nf(n / 12, 1)} anos`; return `<tr><td>${brl(m.marco, 0)}</td><td class="num">${m.atingido ? 'atingido' : pct(m.progresso)}</td>${est ? `<td><b>${m.atingido ? '—' : f(m.meses_estrategia)}</b></td>` : ''}<td class="faint">${m.atingido ? '—' : f(m.meses)}</td><td class="faint">${m.atingido ? '—' : f(m.meses_aporte_dobrado)}</td></tr>`; })); })()}
        ${tbl(['Cenário', 'Premissa', 'R$ 1.000/mês', `${brl(S.missao?.meta_mensal ?? 20000, 0)}/mês`], (S.projecao?.cenarios?.estrategia ? ['estrategia_conservador', 'estrategia', 'estrategia_otimista'] : ['conservador', 'base', 'otimista']).map(k => { const c = S.projecao?.cenarios?.[k], mk = S.projecao?.marcos?.[k] || []; const g = (r) => { const n = mk.find(x => x.renda === r)?.meses; return n == null ? '—' : n < 24 ? `${n} meses` : `${nf(n / 12, 1)} anos`; }; const nome = ({ estrategia: 'Base', estrategia_conservador: 'Conservador', estrategia_otimista: 'Otimista' })[k] || (k[0].toUpperCase() + k.slice(1)); return c ? `<tr><td>${esc(nome)}</td><td class="faint" style="white-space:normal;text-align:left">DY ${nf(c.dy, 1)}% + valorização ${nf(c.valorizacao, 0)}% a.a.${c.crescimento ? ` · aporte +${nf(c.crescimento, 1)}%/ano` : ''}</td><td>${g(1000)}</td><td>${g(S.missao?.meta_mensal ?? 20000)}</td></tr>` : ''; }))}</div>
      <div class="card"><h2>Indicadores do mês (10 min)</h2><ol style="padding-left:18px;margin:0">${(e.indicadores_mensais || []).map(r => `<li style="margin-bottom:8px">${esc(r)}</li>`).join('')}</ol>
        <p class="muted">${esc(e.checklist_anual || '')}</p></div>
    </section>
    <section class="card"><details id="leg"><summary><b>Histórico importado do INSA Wallet</b> <span class="faint">· arquivo de referência, fora do razão</span></summary><div id="legtx" class="faint" style="margin-top:10px">Carregando…</div></details></section>
    <p class="faint">Fontes: ${esc((e.fontes || []).join(' · '))}. Atualizado em ${esc((e.atualizado_em || '').split('-').reverse().join('/'))}.</p>`);
  document.getElementById('leg').addEventListener('toggle', async (ev) => {
    if (!ev.target.open || ev.target.dataset.ok) return; ev.target.dataset.ok = 1;
    const h = await api('/api/historico-legado').catch(() => null);
    const tx = h?.transacoes || [];
    document.getElementById('legtx').innerHTML = tx.length ? `<p>${esc(h.aportes?.nota || '')}</p>` + tbl(['Data', 'Tipo', 'Ativo', 'Qtd', 'Preço', 'Nota'], tx.map(x => `<tr><td>${esc((x.date || '').split('-').reverse().join('/'))}</td><td>${esc({ buy: 'compra', deposit: 'aporte', position_adjustment: 'ajuste' }[x.type] || x.type)}</td><td>${esc(x.ticker || '—')}</td><td class="num">${x.quantity ?? '—'}</td><td class="num">${x.price ? brl(x.price) : x.averagePrice ? 'PM ' + brl(x.averagePrice) : x.amount ? brl(x.amount) : '—'}</td><td style="white-space:normal;text-align:left;min-width:320px">${esc(x.note || '')}</td></tr>`)) : 'Sem histórico.';
  });
}

// ───────── migração (conferência antes de importar) ─────────
let MIG = null;
const sessionStorageGet = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const sessionStorageSet = (k, v) => { try { sessionStorage.setItem(k, v); } catch {} };
function migracao() {
  if (!MIG) return route('ajustes');
  const n = S && !S.vazio;
  frame('ajustes', `<div class="eyebrow">Ajustes / Migração</div><h1>Confira antes de importar</h1>
    <p class="muted">${MIG._arquivo ? `Arquivo encontrado nos Downloads: <b>${esc(MIG._arquivo)}</b>. ` : ''}${esc(MIG.fonte || '')}. Corrija o que não bater com o extrato da corretora. Quantidade 0 remove a posição.</p>
    <form id="mf">
      <div class="table-wrap"><table><thead><tr><th>Ativo</th><th>Cotas</th><th>Preço médio (R$)</th><th>Custo</th><th style="text-align:left">Conferir</th></tr></thead><tbody>
      ${MIG.posicoes.map((p, i) => `<tr class="${p.alerta ? 'atual' : ''}"><td><span class="tk">${esc(p.ticker)}</span><span class="nm">${esc(p.nome || '')}</span></td>
        <td><input name="q${i}" type="number" step="any" min="0" value="${p.qtd}" style="max-width:100px;min-height:36px"></td>
        <td><input name="pm${i}" type="number" step="0.01" min="0" value="${p.preco_medio}" style="max-width:120px;min-height:36px"></td>
        <td class="num" id="c${i}">${brl(p.qtd * p.preco_medio)}</td>
        <td style="white-space:normal;text-align:left;max-width:360px" class="${p.alerta ? 'warn' : 'faint'}">${esc(p.alerta || 'ok')}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="row" style="margin-top:14px">
        <label>Data-base<input name="data_base" type="date" value="${esc(MIG.data_base || hoje())}" required></label>
        <label>Caixa disponível na corretora (R$)<input name="caixa" type="number" step="0.01" min="0" placeholder="0,00" value="${MIG.caixa ?? ''}"></label>
      </div>
      <p class="faint">${esc(MIG.caixa_nota || '')}</p>
      ${n ? `<label class="alert atencao" style="display:flex;gap:10px;align-items:flex-start;color:var(--tx)"><input type="checkbox" name="subst" style="width:auto;min-height:0;margin-top:3px">
        <span>Substituir o razão atual. Os lançamentos existentes serão <b>anulados, não apagados</b>${DESK ? ', e uma cópia completa do banco é salva antes' : ''}.</span></label>` : ''}
      <p class="muted" id="mtot"></p>
      <div class="actions"><button class="btn">Importar posições</button><a class="btn ghost" href="#/ajustes" id="mcancel">Cancelar</a></div>
    </form>`);
  const f = document.getElementById('mf');
  const linhas = () => MIG.posicoes.map((p, i) => ({ ticker: p.ticker, qtd: Number(f['q' + i].value || 0), preco_medio: Number(f['pm' + i].value || 0) }));
  const tot = () => { const l = linhas(); l.forEach((p, i) => { document.getElementById('c' + i).textContent = brl(p.qtd * p.preco_medio); });
    document.getElementById('mtot').textContent = `${l.filter(p => p.qtd > 0).length} posições · custo total ${brl(l.reduce((s, p) => s + p.qtd * p.preco_medio, 0))}`; };
  f.addEventListener('input', tot); tot();
  document.getElementById('mcancel').onclick = () => { MIG = null; sessionStorageSet('mig_ignorada', '1'); };
  f.onsubmit = async (ev) => {
    ev.preventDefault(); const b = f.querySelector('button');
    if (n && !f.subst.checked) { toast('Marque "Substituir o razão atual" para continuar.'); return; }
    b.disabled = true;
    try {
      const r = await api('/api/admin/import-migration', { method: 'POST', body: { migracao: MIG, posicoes: linhas(), caixa: f.caixa.value || 0, data_base: f.data_base.value, substituir: !!f.subst?.checked, confirmado: true } });
      MIG = null; toast(`Migração concluída: ${r.ativos} ativos${r.anulados ? `, ${r.anulados} lançamentos antigos anulados` : ''}.${r.backup ? ' Backup salvo.' : ''}`, 6000);
      await load(); route('cockpit');
    } catch (e) { toast(e.message, 6000); b.disabled = false; }
  };
}

// ───────── M.A.N.U.E.L. · console ─────────
let CONV = null, AUDIO = null, FALA_GERACAO = 0;
function md(t) {
  const linhas = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').split('\n');
  let out = '', lista = false;
  for (const l of linhas) {
    const m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
    if (m) { if (!lista) { out += '<ul>'; lista = true; } out += `<li>${m[1]}</li>`; continue; }
    if (lista) { out += '</ul>'; lista = false; }
    const h = l.match(/^\s*#{1,4}\s+(.*)$/);
    if (h) { out += `<h4 class="md-h">${h[1]}</h4>`; continue; }
    out += l.trim() ? `<p>${l}</p>` : '';
  }
  return out + (lista ? '</ul>' : '');
}
function descLanc(l) {
  const tipos = { compra: 'Compra', venda: 'Venda', provento: 'Provento', aporte: 'Aporte', retirada: 'Retirada', taxa: 'Taxa', desdobramento: 'Desdobramento', grupamento: 'Grupamento', ajuste_caixa: 'Ajuste de caixa', aplicacao_rf: 'Aplicação RF', resgate_rf: 'Resgate RF', rendimento_rf: 'Saldo/rendimento RF' };
  const qtdp = l.qtd != null && l.preco != null ? `${nf(l.qtd, 0)} × ${brl(l.preco)}${l.custos ? ` + ${brl(l.custos)}` : ''}` : l.qtd != null ? `fator ${nf(l.qtd, 0)}` : brl(l.valor);
  return `${tipos[l.tipo] || l.tipo}${l.ticker ? ' · ' + esc(l.ticker) : ''} · ${qtdp} · ${esc(String(l.data).split('-').reverse().join('/'))}${l.subtipo ? ' · ' + esc(l.subtipo) : ''}`;
}
function cartaoProposta(p) {
  const ef = p.efeito || {}, po = ef.posicao;
  const st = { pendente: '<span class="tag espera">aguardando confirmação</span>', confirmada: '<span class="tag ataque">gravada no razão</span>', recusada: '<span class="tag">recusada</span>' }[p.status];
  return `<div class="proposta ${p.status}" data-prop="${p.id}">
    <div class="faint">Proposta de lançamento #${p.id} ${st}</div>
    <div><b>${descLanc(p.lancamento)}</b></div>
    ${p.status === 'pendente' ? `<div class="diff"><b></b><b>antes</b><b>depois</b>
      <span>Caixa</span><span class="num">${brl(ef.caixa?.antes)}</span><span class="num ${ef.caixa?.depois < 0 ? 'neg' : ''}">${brl(ef.caixa?.depois)}</span>
      ${ef.renda_fixa && (ef.renda_fixa.antes || ef.renda_fixa.depois) ? `<span>Renda fixa</span><span class="num">${brl(ef.renda_fixa.antes)}</span><span class="num">${brl(ef.renda_fixa.depois)}</span>` : ''}
      ${po ? `<span>Cotas</span><span class="num">${nf(po.qtd.antes, 2)}</span><span class="num">${nf(po.qtd.depois, 2)}</span>
      <span>Preço médio</span><span class="num">${brl(po.preco_medio.antes)}</span><span class="num">${brl(po.preco_medio.depois)}</span>` : ''}</div>
      ${(ef.avisos || []).map(a => `<div class="alert atencao">${esc(a)}</div>`).join('')}
      <div class="actions"><button class="btn sm" data-conf="${p.id}">Confirmar e gravar</button><button class="btn ghost sm" data-rec="${p.id}">Recusar</button></div>` : ''}
  </div>`;
}
// resposta longa: na tela vai o mesmo resumo que o Manuel fala; o texto completo fica recolhido
function corpoResposta(texto) {
  const t = String(texto || '');
  const longo = t.length > 650 || (t.match(/^##\s/gm) || []).length >= 2;
  if (!longo) return md(t);
  const resumo = paraOuvir(t).replace(/\s*O (detalhe completo|resto) está na conversa, em escrever\.?\s*$/, '').trim();
  if (!resumo || resumo.length > t.length * 0.8) return md(t);
  return `<div class="resumo-resposta">${md(resumo)}</div>
    <details class="detalhe-resposta"><summary>Ver detalhe completo</summary>${md(t)}</details>`;
}
const FALAS = new Map(); let FALA_SEQ = 0;   // texto original de cada mensagem para o botão "ouvir"
function bolha(m) {
  if (m.papel === 'usuario') return `<div class="msg eu"><div class="balao">${md(m.texto)}</div></div>`;
  const meta = m.meta || {};
  const props = (meta.propostas || []).map(id => (CONV?.propostas || []).find(p => p.id === id)).filter(Boolean);
  const n = meta.uso ? meta.uso.entrada + meta.uso.saida : null;
  const tok = meta.local ? '0 tokens' : meta.cache ? 'resposta reaproveitada · 0 tokens' : n == null ? '' : n < 1000 ? n + ' tokens' : (n / 1000).toFixed(1) + 'k tokens';
  return `<div class="msg ele"><div class="avatar" aria-hidden="true">${EMBLEM}</div><div class="balao">
    ${(meta.ferramentas || []).length ? `<div class="ferr">${meta.ferramentas.map(e => `<span class="tag ${e.ok ? '' : 'espera'}">${esc(e.ferramenta.replace(/_/g, ' '))}${e.resumo ? ' · ' + esc(e.resumo) : ''}</span>`).join('')}</div>` : ''}
    ${corpoResposta(m.texto)}
    ${props.map(cartaoProposta).join('')}
    ${(meta.notas || []).length ? `<div class="fontes"><span class="faint">Do cérebro:</span> ${meta.notas.map(n => `<span class="tag" title="${esc(n.caminho)}">[[${esc(n.titulo)}]]</span>`).join(' ')}</div>` : ''}
    ${(meta.fontes || []).length ? `<div class="fontes"><span class="faint">Fontes:</span> ${meta.fontes.map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.titulo)}</a>`).join(' · ')}</div>` : ''}
    <div class="rodape faint">${meta.local ? '<span class="tag ataque">motor local</span> ' : ''}${esc(meta.local ? '' : meta.provedor || '')}${meta.local ? '' : meta.modelo ? ' · ' + esc(meta.modelo) : ''}${tok ? ' · ' + tok : ''}
      <button class="linkbtn ouvir" data-falar="${(FALAS.set(++FALA_SEQ, m.texto), FALA_SEQ)}" title="Ouvir">🔊 ouvir</button></div>
  </div></div>`;
}
const AUDIO_CACHE = new Map();   // mesma fala tocada de novo não gasta outra chamada
// Cada chamada tem uma "geração"; se outra falar()/pararFala() acontecer antes do áudio
// carregar (ex.: o Senhor clicou "ouvir" de novo por estar demorando), a geração antiga
// é descartada ao chegar — nunca toca por cima da mais nova (evita a voz dobrada).
function falar(texto, botao, { tela = false } = {}) {
  pararFala();
  const minhaGeracao = FALA_GERACAO;
  marcarFalando(true);
  const cfg = CONV?.config || {};
  const ouvir = paraOuvir(texto);          // relatório de 4 seções → versão falada objetiva; o texto completo fica na tela
  const limpo = paraFala(ouvir);
  if (!limpo) return;
  VOZ.ultimaFala = String(ouvir);
  setTimeout(() => rostoAberto()?.dados?.(dadosDaFala(texto)), 0);
  const rosto = tela && pref('rosto') ? abrirRostoManuel() : rostoAberto();
  if (cfg.voz_motor === 'desligada') { rosto?.legenda(ouvir); marcarFalando(false); return; }
  if (botao) { botao.disabled = true; botao.dataset.rotuloOriginal ??= botao.textContent; botao.textContent = '⏳ carregando…'; }
  const restaurarBotao = () => { if (botao) { botao.disabled = false; botao.textContent = botao.dataset.rotuloOriginal; } };
  // fala longa: em partes de frases completas, tocadas em sequência (nenhum motor corta no meio)
  const partes = partesDeFala(ouvir).map(p => ({ legivel: p, limpo: paraFala(p) })).filter(p => p.limpo);
  const LEG = (p) => ({ legivel: p.legivel, mede: (c) => paraFala(c).length });
  if (cfg.voz_motor === 'gemini' && CONV?.chaves?.gemini) {
    const tom = tomDaFala(ouvir);   // uma emoção só para a fala inteira: todas as partes soam como a mesma pessoa
    const pedir = (p) => {
      const chave = 'v2|' + (cfg.voz_nome || '') + '|' + tom + '|' + p.limpo;
      const pronto = AUDIO_CACHE.get(chave) ?? vozGuardada(chave).then(g => g ?? fetch('/api/manuel/voz', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto: p.limpo, voz: cfg.voz_nome, tom }) })
        .then(r => r.ok ? r.blob() : r.json().then(j => Promise.reject(new Error(j.erro))))
        .then(b => { guardarVoz(chave, b); return b; }))
        .then(b => URL.createObjectURL(b));
      if (AUDIO_CACHE.size > 30) AUDIO_CACHE.delete(AUDIO_CACHE.keys().next().value);
      AUDIO_CACHE.set(chave, pronto); pronto.catch(() => AUDIO_CACHE.delete(chave));
      return pronto;
    };
    const tocar = (k) => {
      if (minhaGeracao !== FALA_GERACAO || k >= partes.length) { if (k >= partes.length) { rostoAberto()?.calar(); marcarFalando(false); } return; }
      const p = partes[k];
      if (k + 1 < partes.length) pedir(partes[k + 1]);   // já busca a próxima enquanto esta toca
      pedir(p).then(u => {
        restaurarBotao();
        if (minhaGeracao !== FALA_GERACAO) return;
        AUDIO = new Audio(u);
        masterizar(AUDIO);                 // cadeia de estúdio: corpo, presença e sala
        AUDIO.onended = () => tocar(k + 1);
        rostoAberto()?.falar(p.limpo, { audio: AUDIO, ...LEG(p) });
        const audio = AUDIO;
        return AUDIO.play().catch((e) => {   // som automático bloqueado: toca no primeiro toque
          const r = rostoAberto(); if (!r || e?.name !== 'NotAllowedError') throw e;
          r.calar(); r.aguardarToque(() => { r.falar(p.limpo, { audio, ...LEG(p) }); audio.play().catch(() => {}); });
        });
      }).catch(e => {
        restaurarBotao();
        if (minhaGeracao !== FALA_GERACAO) return;
        toast('Voz natural indisponível agora (' + e.message + '). Usando a voz do aparelho.');
        const resto = partes.slice(k);
        falarPartesAparelho(resto, minhaGeracao);
      });
    };
    tocar(0);
    return;
  }
  restaurarBotao();
  falarPartesAparelho(partes, minhaGeracao);
}
/** Divide o texto legível em partes de frases completas (≤ ~450 caracteres), sem cortar números nem parênteses. */
function partesDeFala(t) {
  const linhas = String(t || '').replace(/\*\*/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  const pedacos = [];
  for (const l of linhas) for (let f of l.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú0-9"(+-])/)) {
    while (f.length > 450) { const k = f.lastIndexOf(' ', 450); pedacos.push(f.slice(0, k > 0 ? k : 450)); f = f.slice(k > 0 ? k + 1 : 450); }
    if (f) pedacos.push(f);
  }
  // a primeira parte é curta (uma ou duas frases): a voz começa rápido e o resto chega enquanto ele fala
  const out = []; let atual = '';
  for (const f of pedacos) { const lim = out.length ? 450 : 200; if ((atual + ' ' + f).length > lim && atual) { out.push(atual.trim()); atual = f; } else atual = (atual + ' ' + f).trim(); }
  if (atual.trim()) out.push(atual.trim());
  return out;
}
/** Relatórios de 4 seções viram uma fala objetiva; o resto é falado inteiro. */
function paraOuvir(texto) {
  const t = String(texto || '');
  if (/^##\s*1\.\s*Status do Núcleo/m.test(t)) return resumoFalado(t);          // leitura/aporte: a fala objetiva da matriz
  const frases = (x, n) => (x.replace(/\*\*/g, '').replace(/^[-•]\s*/gm, '').replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).slice(0, n).join(' ').trim();
  if (/^##\s/m.test(t)) {   // protocolo ou outro relatório: a conclusão de cada seção, com o veredito
    const sec = t.split(/^##\s*/m).filter(Boolean).map(b => { const [h, ...c] = b.split('\n'); return { h: h.replace(/^\d+\.\s*/, '').trim(), c: c.join('\n').trim() }; });
    const ver = (t.match(/Veredito do Board[^\n]*/i) || [''])[0].replace(/\*\*/g, '');
    const fala = sec.slice(0, 4).map(x => `${x.h}: ${frases(x.c, 1)}`).join(' ');
    return (fala + (ver && !fala.includes(ver) ? ' ' + ver.replace(/[.\s]*$/, '.') : '')).slice(0, 900) + ' O detalhe completo está na conversa, em escrever.';
  }
  return t.length > 650 ? frases(t, 4) + ' O resto está na conversa, em escrever.' : t;
}
/** Voz do aparelho em sequência: nativa (Android) parte a parte; navegador encadeia sozinho. */
function marcarFalando(sim) { VOZ.falando = sim; document.body.classList.toggle('falando', !!sim); }
async function falarPartesAparelho(partes, geracao) {
  const T = TTS_NATIVO();
  if (!T) { const todo = partes.map(p => p.legivel).join(' '); rostoAberto()?.falar(paraFala(todo), { porPalavra: true, legivel: todo, mede: (c) => paraFala(c).length }); falarAparelho(paraFala(todo)); return; }
  for (const p of partes) {
    if (geracao !== FALA_GERACAO) return;
    rostoAberto()?.falar(p.limpo, { porPalavra: true, legivel: p.legivel, mede: (c) => paraFala(c).length });
    await falarNativo(T, p.limpo, { ultimaParte: p === partes[partes.length - 1] });
  }
  if (geracao === FALA_GERACAO) marcarFalando(false);
}
// Voz do aparelho: uma fala só (sem picotar por linha), voz masculina pt-BR quando existir, ritmo natural
/* Android: o WebView não tem voz (speechSynthesis fica mudo), então fala pelo motor de voz do próprio telemóvel */
let FALANDO_NATIVO = false;
const TTS_NATIVO = () => window.Capacitor?.Plugins?.TextToSpeech ?? null;
let VOZ_NATIVA = null;   // índice da voz pt-BR escolhida (masculina, se houver)
async function vozNativa(T) {
  if (VOZ_NATIVA != null) return VOZ_NATIVA;
  try {
    const { voices = [] } = await T.getSupportedVoices();
    const pt = voices.map((v, i) => ({ v, i })).filter(({ v }) => /^pt[-_]BR/i.test(v.lang));
    const m = pt.find(({ v }) => /ptd|male|masc/i.test(v.name + v.voiceURI) && !/female/i.test(v.name + v.voiceURI)) || pt.find(({ v }) => v.localService) || pt[0];
    VOZ_NATIVA = m ? m.i : -1;
  } catch { VOZ_NATIVA = -1; }
  return VOZ_NATIVA;
}
async function falarNativo(T, texto, { ultimaParte = true } = {}) {
  const minha = FALA_GERACAO;
  let ouvinte = null, marcou = false;
  try {
    ouvinte = await T.addListener?.('onRangeStart', (i) => { marcou = true; rostoAberto()?.posicao(i.start || 0); });
    const voz = await vozNativa(T);
    if (minha !== FALA_GERACAO) return; FALANDO_NATIVO = true;
    void marcou;   // sem marcas de palavra, a boca segue o tempo estimado do trecho (já iniciado por quem chamou)
    await T.speak({ text: texto, lang: 'pt-BR', rate: 1, pitch: 0.92, volume: 1, ...(voz >= 0 ? { voice: voz } : {}) });
  } catch (e) { toast('Voz do aparelho falhou: ' + (e?.message || e)); }
  finally {
    try { ouvinte?.remove?.(); } catch {}
    FALANDO_NATIVO = false;
    if (minha === FALA_GERACAO && ultimaParte) { rostoAberto()?.calar(); }
  }
}
function falarAparelho(texto) {
  const T = TTS_NATIVO(); if (T) { falarNativo(T, texto); return; }
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices().filter(v => /^pt(-|_)BR/i.test(v.lang));
  let escolhida = ''; try { escolhida = localStorage.getItem('insa.voz.aparelho') || ''; } catch {}
  const voz = vs.find(v => v.name === escolhida)
    || vs.find(v => /antonio|daniel|ptd|male|masculin|homem/i.test(v.name) && !/female|feminin/i.test(v.name))
    || vs.find(v => /natural|online|neural/i.test(v.name)) || vs[0] || null;
  // o Chrome corta falas longas: divide só em frases completas e encadeia sem pausas extras
  const frases = texto.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) || [texto];
  const blocos = []; let atual = '';
  for (const f of frases) { if ((atual + f).length > 220 && atual) { blocos.push(atual); atual = f; } else atual += f; }
  if (atual.trim()) blocos.push(atual);
  let base = 0;
  blocos.forEach((b, k) => {
    const u = new SpeechSynthesisUtterance(b.trim());
    const ini = base; base += b.length;
    u.onboundary = (e) => rostoAberto()?.posicao(ini + (e.charIndex || 0));
    u.voice = voz; u.lang = 'pt-BR'; u.rate = 1; u.pitch = voz && /antonio|daniel|ptd|male|masculin/i.test(voz.name) ? 1 : 0.85;
    if (k === blocos.length - 1) u.onend = u.onerror = () => { rostoAberto()?.calar(); marcarFalando(false); };
    speechSynthesis.speak(u);
  });
}
function pararFala() { marcarFalando(false); FALA_GERACAO++; try { speechSynthesis.cancel(); } catch {} try { TTS_NATIVO()?.stop(); } catch {} if (AUDIO) { AUDIO.pause(); AUDIO = null; } rostoAberto()?.calar(); }

// ───────── voz: ouvir o Comandante, o rosto em tela cheia e o cumprimento diário ─────────
const VOZ = { aguardando: null, prop: null, ouvindo: null };
function estadoHumor() {
  const t = S?.totais || {}, base = (t.patrimonio || 0) - (t.resultado_dia || 0);
  return { variacao_pct: base ? (t.resultado_dia || 0) / base * 100 : 0, alertas: (S?.alertas || []).length };
}
function abrirRostoManuel() {
  ESCUTA?.pausar();
  const t = S?.totais || {}, agora = new Date().toLocaleTimeString('pt-BR');
  const telemetria = [`T ${agora} :: SYS.MANUEL ONLINE`, `PATRIMONIO ${brl(t.patrimonio)}`, `CAIXA ${brl(t.caixa)} :: RENDA/MES ${brl(t.renda_mes_estimada)}`, `RESULTADO.DIA ${brl(t.resultado_dia)}`,
    ...(S?.posicoes || []).map(p => `${p.ticker} ${nf(p.preco)} ${p.var_dia >= 0 ? '+' : ''}${nf(p.var_dia ?? 0)}% :: ${String(p.zona || '').toUpperCase()} :: Q${p.qtd}`)];
  return abrirRosto({ estado: estadoHumor(), telemetria, aoTeclado: () => abrirConversa(), aoFechar: () => { pararFala(); VOZ.ouvindo?.parar(); VOZ.ouvindo = null; clearTimeout(VOZ.ocioso); setTimeout(retomarEscuta, 600); }, aoMicrofone: podeOuvir() ? (b) => ligarMic(b) : null, aoToque: tocarAvatar });
}
async function processarFala(falado) {
  const r = rostoAberto() ?? abrirRostoManuel();
  if (!falado) { r.ouvindo(false); r.legenda('Não ouvi nada. Segure o botão e fale.'); return; }
  r.ouvindo(false); r.legenda('“' + falado + '”');
  const a = interpretar(falado, { pendente: !!VOZ.prop, aguardando: VOZ.aguardando });
  if (a.tipo === 'nada') return;
  if (a.tipo === 'parar') { pararFala(); r.fechar(); return; }
  if (a.tipo === 'limpar') { limparConversa(); falar('Conversa limpa.', null, { tela: true }); return; }
  if (a.tipo === 'perguntar') { VOZ.aguardando = a.aguardar; falar(a.fala, null, { tela: true }); if (ESCUTA && (a.aguardar || a.fala.startsWith('Às suas ordens'))) ouvirDepoisDeFalar(); return; }
  if (a.tipo === 'confirmar' || a.tipo === 'recusar') {
    const p = VOZ.prop; VOZ.prop = null;
    try {
      const res = await api(`/api/manuel/propostas/${p.id}/${a.tipo === 'confirmar' ? 'confirmar' : 'recusar'}`, { method: 'POST', body: {} });
      rostoAberto()?.gesto?.(res.status === 'confirmada' ? 'sim' : 'nao');
      falar(res.status === 'confirmada' ? 'Gravado no razão.' : 'Proposta descartada.', null, { tela: true });
      if (res.status === 'confirmada') { await load().catch(() => {}); }
      atualizarConsole();
    } catch (e) { falar('Não consegui concluir: ' + e.message, null, { tela: true }); }
    return;
  }
  VOZ.aguardando = null; r.pensar();
  try {
    const res = await api('/api/manuel/mensagem', { method: 'POST', body: { texto: a.texto } });
    const pend = (res.propostas || []).find(p => p.status === 'pendente');
    if (pend) { VOZ.prop = pend; falar(lerProposta(pend, brl), null, { tela: true }); if (ESCUTA) ouvirDepoisDeFalar(); }
    else { falar(res.texto, null, { tela: true }); }   // relatório longo vira fala objetiva; o texto completo fica no console
    atualizarConsole();
  } catch (e) { falar('Falha: ' + e.message, null, { tela: true }); }
}
/** Conversa por voz sem tocar: quando o Manuel termina a pergunta, abre o microfone de novo uma vez. */
function ouvirDepoisDeFalar() {
  const esperar = () => {
    const falando = VOZ.falando || (AUDIO && !AUDIO.paused) || (FALANDO_NATIVO || (('speechSynthesis' in window) && speechSynthesis.speaking));
    if (falando) return setTimeout(esperar, 250);
    if (!rostoAberto() || VOZ.ouvindo) return;
    setTimeout(async () => {
      const r = rostoAberto(); if (!r) return;
      r.ouvindo(true, '');
      const s = ouvir({ api, auto: true, aoParcial: (t) => rostoAberto()?.ouvindo(true, t) }); VOZ.ouvindo = s;
      try { const t = await s.texto; VOZ.ouvindo = null; if (t) await processarFala(t); else rostoAberto()?.ouvindo(false); }
      catch { VOZ.ouvindo = null; rostoAberto()?.ouvindo(false); }
      fecharSeOcioso();
    }, 350);
  };
  setTimeout(esperar, 600);
}
function atualizarConsole() { const h = document.getElementById('rc-console'); if (h && h.closest('.rosto-conversa.aberta')) montarConsole(h).catch(() => {}); }

/** Liga um botão de "segure para falar" (toque curto: ouve até 8 s ou até tocar de novo). */
function ligarMic(btn) {
  if (!btn || btn._insaMic) return; btn._insaMic = true;
  let inicio = 0, sessao = null, curto = false, tempo = 0;
  const comecar = async () => {
    if (sessao) return;
    pararFala();
    await ESCUTA?.pausar();
    const r = rostoAberto() ?? abrirRostoManuel();
    r.ouvindo(true, '');
    btn.classList.add('ativo'); navigator.vibrate?.(10);
    sessao = ouvir({ api, aoParcial: (t) => rostoAberto()?.ouvindo(true, t) });
    VOZ.ouvindo = sessao;
    const s = sessao;
    s.texto.then((t) => { if (s === sessao) terminar(); processarFala(t); })
      .catch((e) => { if (s === sessao) terminar(); erroOuvir(e); });
  };
  const terminar = () => { clearTimeout(tempo); btn.classList.remove('ativo'); sessao = null; VOZ.ouvindo = null; };
  const parar = () => { const s = sessao; if (s) s.parar(); };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (sessao && curto) { curto = false; parar(); return; }
    inicio = performance.now(); comecar();
    try { btn.setPointerCapture(e.pointerId); } catch {}
  });
  const soltar = (e) => {
    e?.stopPropagation?.();
    if (!sessao) return;
    if (performance.now() - inicio < 300) { curto = true; clearTimeout(tempo); tempo = setTimeout(() => { curto = false; parar(); }, 8000); return; }
    parar();
  };
  btn.addEventListener('pointerup', soltar); btn.addEventListener('pointercancel', soltar);
  btn.addEventListener('click', (e) => e.stopPropagation());
}

// ───────── "Hey Manuel": escuta contínua no aparelho (opcional) ─────────
let ESCUTA = null;
function indicadorEscuta(estado, extra) {
  const el = document.getElementById('escuta-ind'); if (!el) return;
  el.hidden = !ESCUTA;
  el.dataset.estado = estado;
  el.querySelector('span').textContent = { ouvindo: 'ouvindo "Manuel"', pausada: 'escuta pausada', baixando: 'baixando voz…', carregando: 'iniciando escuta…', erro: 'escuta com erro' }[estado] || estado;
  el.title = estado === 'erro' ? String(extra || '') : 'Toque para desligar a escuta';
}
function ligarEscutaSePreciso() {
  if (ESCUTA || !pref('escuta', false) || !(navigator.mediaDevices?.getUserMedia)) return;
  garantirMicrofone().catch(() => avisoMicrofone());   // Android: pede o microfone antes de a escuta abrir o áudio
  ESCUTA = ligarEscuta({
    aoEstado: (e, x) => { indicadorEscuta(e, x); if (e === 'erro') { if (/permiss/i.test(x)) avisoMicrofone(); else toast('Escuta "Hey Manuel": ' + x, 6000); } },
    aoChamar: () => atenderChamada(),
  });
}
function desligarEscuta() { ESCUTA?.desligar(); ESCUTA = null; indicadorEscuta('pausada'); }
function retomarEscuta() { const r = rostoAberto(); if (ESCUTA && (!r || r.embutido) && !VOZ.ouvindo && document.visibilityState === 'visible') ESCUTA.retomar(); }
function bip() {
  try { const c = new (window.AudioContext || window.webkitAudioContext)(); const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = 880; o.frequency.setValueAtTime(1320, c.currentTime + 0.08); g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.22);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.25); setTimeout(() => c.close(), 400); } catch {}
}
/* Microfone bloqueado: explica e oferece o atalho para a tela de permissões do Android */
function erroOuvir(e) {
  const msg = e?.message || 'Falha ao ouvir.';
  rostoAberto()?.ouvindo(false); rostoAberto()?.legenda(msg);
  if (e?.codigo === 'mic-bloqueado' || /permiss/i.test(msg)) avisoMicrofone();
}
function avisoMicrofone() {
  if (document.getElementById('aviso-mic')) return;
  const d = document.createElement('div');
  d.id = 'aviso-mic'; d.className = 'aviso-mic'; d.setAttribute('role', 'alertdialog');
  d.innerHTML = `<b>Microfone sem permissão</b><span>O Manuel precisa do microfone para ouvir. ${window.Capacitor?.Plugins?.Permissoes ? 'Abra as permissões do app e ligue <b>Microfone</b>; depois volte e toque de novo.' : 'Permita o microfone nas configurações do navegador ou do Windows.'}</span>
    <div>${window.Capacitor?.Plugins?.Permissoes ? '<button type="button" class="btn" id="am-abrir">Abrir permissões</button>' : ''}<button type="button" class="btn ghost" id="am-x">Agora não</button></div>`;
  document.body.appendChild(d);
  d.querySelector('#am-abrir')?.addEventListener('click', () => { abrirAjustesApp(); d.remove(); });
  d.querySelector('#am-x').addEventListener('click', () => d.remove());
}
async function atenderChamada() {
  await ESCUTA?.pausar();
  pararFala(); bip(); navigator.vibrate?.(15);
  const r = rostoAberto() ?? abrirRostoManuel();
  r.ouvindo(true, 'Pode falar.');
  const s = ouvir({ api, auto: true, aoParcial: (t) => rostoAberto()?.ouvindo(true, t) });
  VOZ.ouvindo = s;
  try { const t = await s.texto; VOZ.ouvindo = null; await processarFala(t); }
  catch (e) { VOZ.ouvindo = null; erroOuvir(e); }
  fecharSeOcioso();
}
/** Aberto pela escuta: fecha sozinho 15 s depois de terminar de falar, se ninguém mexer. */
function fecharSeOcioso() {
  clearTimeout(VOZ.ocioso);
  const checar = () => {
    const r = rostoAberto(); if (!r) return;
    if (r.embutido) { const ocupado = VOZ.falando || (AUDIO && !AUDIO.paused) || (FALANDO_NATIVO || (('speechSynthesis' in window) && speechSynthesis.speaking)) || VOZ.ouvindo || VOZ.aguardando || VOZ.prop; if (ocupado) VOZ.ocioso = setTimeout(checar, 3000); else retomarEscuta(); return; }
    const falando = VOZ.falando || (AUDIO && !AUDIO.paused) || (FALANDO_NATIVO || (('speechSynthesis' in window) && speechSynthesis.speaking)) || VOZ.ouvindo;
    if (falando || VOZ.aguardando || VOZ.prop) { VOZ.ocioso = setTimeout(checar, 3000); return; }
    r.fechar();
  };
  VOZ.ocioso = setTimeout(checar, 15000);
}
document.addEventListener('visibilitychange', () => { if (!ESCUTA) return; if (document.hidden) ESCUTA.pausar(); else retomarEscuta(); });

const MOTIVACAO = [
  'Regra do dia: o próximo real vai para o maior desvio abaixo do alvo.',
  'Volatilidade não é perda realizada. Sem vendas, sem decisões por humor.',
  'Proventos 100% reinvestidos: custo zero de aquisição de renda.',
  'O retorno composto é função de tempo e constância do aporte, não de timing.',
  'Queda de preço com tese intacta é yield de entrada maior.',
  'Concentração acima do teto é risco, não convicção.',
  'Caixa parado tem custo de oportunidade. Alocar quando completar 1 cota.',
  'Disciplina de execução vale mais que previsão de mercado.',
  'Cada cota reinvestida reduz a dependência do aporte futuro.',
  'Meta sem aporte é premissa otimista. Mantenha o aporte mensal.',
  'Rebalancear só com dinheiro novo: zero imposto, zero corretagem extra.',
  'Liquidez primeiro: reserva de emergência fora da carteira.',
];
/* Terminal deslizante: um ponto âmbar no topo de toda tela; toque ou puxe para baixo e o Manuel desce em tela cheia */
let PUXA = null;
function puxaManuel(rotaAtual) {
  if (!PUXA) {
    PUXA = document.createElement('button');
    PUXA.type = 'button'; PUXA.className = 'puxa-manuel'; PUXA.setAttribute('aria-label', 'Abrir o M.A.N.U.E.L.');
    PUXA.innerHTML = '<span class="puxa-ponto" aria-hidden="true"></span><span class="puxa-nome">M.A.N.U.E.L.</span>';
    document.body.appendChild(PUXA);
    addEventListener('resize', () => { PUXA.style.top = (document.getElementById('hudtop')?.offsetHeight || 0) + 'px'; });
    PUXA.addEventListener('click', abrirTerminal);
    // puxar para baixo: na aba ou na barra do topo
    let y0 = null;
    const ini = (e) => { y0 = e.touches[0].clientY; };
    const mov = (e) => { if (y0 != null && e.touches[0].clientY - y0 > 45) { y0 = null; abrirTerminal(); } };
    const fim = () => { y0 = null; };
    for (const alvo of [PUXA, document.getElementById('hudtop')]) {
      alvo?.addEventListener('touchstart', ini, { passive: true }); alvo?.addEventListener('touchmove', mov, { passive: true }); alvo?.addEventListener('touchend', fim);
    }
  }
  PUXA.style.top = (document.getElementById('hudtop')?.offsetHeight || 0) + 'px';   // pendurada logo abaixo da barra do topo
  document.documentElement.style.setProperty('--topo-app', (document.getElementById('hudtop')?.offsetHeight || 70) + 'px');
  const tabs = document.querySelector('nav.tabs'); if (tabs) document.documentElement.style.setProperty('--tabs-h', (getComputedStyle(tabs).display === 'none' ? 0 : tabs.offsetHeight) + 'px');
  PUXA.hidden = !pref('rosto');
}
// Conversa por texto dentro do terminal do Manuel (aba de cima): o histórico, os atalhos, o ＋ Operação e a caixa de mensagem
async function abrirConversa() {
  const r = rostoAberto() ?? abrirRostoManuel();
  const el = r.el; if (!el) return;
  let folha = el.querySelector('.rosto-conversa');
  if (folha) { folha.classList.toggle('aberta'); if (!folha.classList.contains('aberta')) return; }
  else {
    el.insertAdjacentHTML('beforeend', `<section class="rosto-conversa aberta" aria-label="Conversa com o Manuel"><div class="rc-topo"><b>Conversa</b><span class="rc-acoes"><button type="button" class="rc-limpar" aria-label="Limpar a conversa">Limpar</button><button type="button" class="linkbtn rc-fechar" aria-label="Recolher a conversa">▾ ver o rosto</button></span></div><div id="rc-console"><p class="faint">Abrindo o canal…</p></div></section>`);
    folha = el.querySelector('.rosto-conversa');
    folha.querySelector('.rc-fechar').onclick = (e) => { e.stopPropagation(); folha.classList.remove('aberta'); };
    folha.querySelector('.rc-limpar').onclick = (e) => { e.stopPropagation(); limparConversa(); };
  }
  await montarConsole(folha.querySelector('#rc-console'));
}
function perguntarAoManuel(texto) {
  if (document.getElementById('rc-console')?.querySelector('#cf') && window.QG_ENVIAR) { document.querySelector('.rosto-conversa')?.classList.add('aberta'); return window.QG_ENVIAR(texto); }
  try { sessionStorage.setItem('insa.manuel.pergunta', texto); } catch {}
  abrirConversa();
}
async function abrirTerminal() {
  if (rostoAberto()) return;
  const r = abrirRostoManuel();
  navigator.vibrate?.(12);
  if (mostrarAvisos(r)) return;
  if (VOZ.ultimaFala) { r.legenda(VOZ.ultimaFala); return; }
  r.legenda('Pronto. Pode perguntar.');
  try {   // sem fala recente: mostra a leitura do dia (sem falar; o Comandante segura o botão se quiser)
    const sd = await api('/api/manuel/saudacao');
    const leitura = resumoFalado(sd.texto);
    r.humor({ variacao_pct: sd.variacao_pct, alertas: sd.alertas });
    if (leitura && rostoAberto() === r) r.legenda(leitura[0].toUpperCase() + leitura.slice(1));
  } catch { /* fica a saudação curta */ }
}

/* ───── 6 · toques no avatar ───── */
function tocarAvatar(tipo) {
  if (tipo === 'duplo') { pararFala(); saudacaoDiaria(true); return; }
  const r = rostoAberto(); if (!r) return;
  if (FALA_ATIVA()) { pararFala(); r.legenda('Pode falar.'); return; }   // tocar enquanto ele fala = calar
  if (AVISOS.length) { mostrarAvisos(r); return; }
  if (podeOuvir()) { atenderChamada(); return; }
  r.legenda('Toque em escrever, segure para falar, ou toque duas vezes para a leitura do dia.');
}
const FALA_ATIVA = () => !!VOZ.falando || !!AUDIO || (FALANDO_NATIVO || (('speechSynthesis' in window) && speechSynthesis.speaking));

/* ───── 7 · dados holográficos: o que ele cita aparece ao redor do rosto ───── */
function dadosDaFala(texto) {
  const t = String(texto || ''), out = [], tot = S?.totais || {};
  for (const p of S?.posicoes || []) {
    if (!new RegExp('\\b' + p.ticker + '\\b', 'i').test(t)) continue;
    const v = p.var_dia ?? 0;
    out.push({ rotulo: p.ticker, valor: brl(p.preco), extra: `${v > 0 ? '+' : ''}${nf(v)}% · ${p.qtd} cotas`, sinal: Math.sign(v) });
  }
  if (/patrim[oô]nio/i.test(t) && tot.patrimonio != null) out.unshift({ rotulo: 'Patrimônio', valor: brl(tot.patrimonio), extra: `dia ${tot.resultado_dia > 0 ? '+' : ''}${brl(tot.resultado_dia)}`, sinal: Math.sign(tot.resultado_dia || 0) });
  if (/\bcaixa\b/i.test(t) && tot.caixa != null) out.push({ rotulo: 'Caixa', valor: brl(tot.caixa) });
  if (/\brenda\b|provent/i.test(t) && tot.renda_mes_estimada != null) out.push({ rotulo: 'Renda/mês', valor: brl(tot.renda_mes_estimada), sinal: 1 });
  return out.slice(0, 4);
}

/* ───── 8 · avisos proativos: o Manuel nota sozinho e acende a aba (sem falar sem ser chamado) ───── */
let AVISOS = [];
const chaveAvisos = () => 'insa.avisos.' + hoje();
function vigiar(live = null) {
  if (!S || offline) return;
  let vistos = []; try { vistos = JSON.parse(localStorage.getItem(chaveAvisos()) || '[]'); } catch {}
  const novos = [];
  for (const a of S.alertas || []) if (a.nivel === 'critico') novos.push({ id: 'al:' + a.texto, texto: a.texto, sinal: -1 });
  const vars = new Map((live?.ativos || []).map(a => [a.ticker, a.var]));
  for (const p of S.posicoes || []) {
    const v = vars.get(p.ticker) ?? p.var_dia; if (v == null || Math.abs(v) < 3) continue;
    const forte = Math.abs(v) >= 5 ? 5 : 3;
    novos.push({ id: `mv:${p.ticker}:${Math.sign(v)}${forte}`, ticker: p.ticker, sinal: Math.sign(v),
      texto: `${p.ticker} ${v > 0 ? 'sobe' : 'cai'} ${nf(Math.abs(v))}% hoje, a ${brl(p.preco)}.${v < 0 && p.zona === 'ataque' ? ' Está em zona de ataque.' : ''}` });
  }
  const antes = AVISOS.length;
  AVISOS = novos.filter(n => !vistos.includes(n.id));
  PUXA?.classList.toggle('aviso', AVISOS.length > 0);
  if (PUXA) PUXA.dataset.n = AVISOS.length || '';
  const assinatura = AVISOS.map(a => a.id).sort().join('|');
  let jaAvisou = false; try { jaAvisou = sessionStorage.getItem('insa.avisos.toast') === assinatura; sessionStorage.setItem('insa.avisos.toast', assinatura); } catch {}
  if (AVISOS.length > antes && !jaAvisou && !(S?.edicao === 'cliente' && !S?.perfil?.onboarding_em)) {   // no primeiro acesso, nada interrompe o Manuel
    const r = rostoAberto();
    if (r) { r.humor({ ...estadoHumor(), alertas: AVISOS.length }); r.gesto('duvida'); }
    toast(`M.A.N.U.E.L.: ${AVISOS.length === 1 ? 'um aviso' : AVISOS.length + ' avisos'}. ${r ? 'Toque no rosto dele.' : 'Toque no ponto do topo.'}`, 5000);
  }
}
function mostrarAvisos(r) {
  if (!AVISOS.length) return false;
  const txt = (AVISOS.length === 1 ? 'Um aviso: ' : AVISOS.length + ' avisos. ') + AVISOS.map(a => a.texto).join(' ');
  r.humor({ ...estadoHumor(), alertas: AVISOS.length }); r.gesto?.('duvida');
  const tks = new Set(AVISOS.map(a => a.ticker).filter(Boolean));
  try { const vistos = JSON.parse(localStorage.getItem(chaveAvisos()) || '[]'); localStorage.setItem(chaveAvisos(), JSON.stringify([...vistos, ...AVISOS.map(a => a.id)])); } catch {}
  AVISOS = []; PUXA?.classList.remove('aviso'); if (PUXA) PUXA.dataset.n = '';
  falar(txt, null, { tela: true });
  setTimeout(() => r.dados?.((S?.posicoes || []).filter(p => tks.has(p.ticker)).map(p => ({ rotulo: p.ticker, valor: brl(p.preco), extra: `${p.var_dia > 0 ? '+' : ''}${nf(p.var_dia ?? 0)}%`, sinal: Math.sign(p.var_dia || 0) }))), 50);
  return true;
}
// vigia leve: a cada 10 min com o app visível, olha o mercado (o servidor já guarda as cotações em cache)
setInterval(async () => {
  if (document.visibilityState !== 'visible' || !S || offline || curView() === 'radar') return;
  try { vigiar(await api('/api/market/live')); } catch { /* sem mercado agora */ }
}, 600000);
/* Do relatório de 4 seções, a versão para falar: status, alertas principais, a ordem e o próximo marco */
function resumoFalado(texto) {
  // fala objetiva do relatório: núcleo, o alerta que importa, a ordem do aporte e o próximo marco (sem parênteses nem detalhes)
  const sec = {}; let atual = '';
  for (const l of String(texto || '').split('\n')) {
    const h = l.match(/^##\s*(\d)/); if (h) { atual = h[1]; sec[atual] = []; continue; }
    if (atual && l.trim()) sec[atual].push(l.replace(/^[-\d.]+\s+/, '').replace(/\*\*/g, '').trim());
  }
  if (!sec['1']) return String(texto || '').split('\n').filter(Boolean).slice(0, 3).join(' ');
  const semParen = (x) => x.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  const achar = (arr, re) => (arr || []).find(l => re.test(l));
  const fim = (x) => /[.!?]$/.test(x) ? x : x + '.';
  const out = [];
  const pat = achar(sec['1'], /^Patrim/); if (pat) out.push(fim(semParen(pat).replace('Patrimônio total:', 'Patrimônio de')));
  const cx = achar(sec['1'], /^Caixa\/RF/); if (cx) { const m = cx.match(/([\d,]+)%.*?(VERDE|VERMELHO)/); if (m) out.push(m[2] === 'VERDE' ? `Caixa e renda fixa em ${m[1]}%, dentro do mínimo.` : `Caixa e renda fixa em ${m[1]}%, abaixo do mínimo: trava de caixa ativa.`); }
  const dia = achar(sec['1'], /^Resultado do dia/); if (dia) out.push(fim(dia.replace(/:\s*-R\$/, ': menos R$').replace(/:\s*\+R\$/, ': mais R$')));
  const ren = achar(sec['1'], /^Renda passiva|^Renda mensal/); if (ren) out.push(fim(semParen(ren).split(' · ')[0].replace(/\/mês/g, '').replace(/^Renda passiva mensal:|^Renda passiva:|^Renda mensal estimada:/, 'Renda passiva de') + ' por mês'));
  const al = (sec['2'] || []).filter(l => !/^Nenhum|^Liquidez|^Anti-FOMO/.test(l)).map(l => semParen(l.split(/:\s|\s—\s/)[0]) + (/CONGELADO/.test(l) ? ', congelado para aportes' : '')).slice(0, 2);
  if (al.length) out.push('Alerta: ' + al.join('; ') + '.');
  const ord = (sec['3'] || []).filter(l => /→/.test(l)).map(l => {
    const [v, resto] = l.split('→').map(x => x.trim());
    if (/^Renda Fixa/i.test(resto)) return `${v} em renda fixa`;
    const m = resto.match(/^(\d+)\s*×\s*(\S+)\s*a\s*(R\$\s*\d[\d.]*,\d{2})/); return m ? `${m[1]} ${m[2]} a ${m[3]}` : semParen(resto.split('.')[0]);
  });
  if (ord.length) out.push('Ordem do aporte: ' + ord.join(' e ') + '.');
  const rd = (sec['4'] || []).find(l => /faltam/.test(l));
  if (rd) { const m = rd.match(/^(R\$\s*[\d.,]+)\/mês.*?faltam (R\$\s*[\d.,]+)\/mês/); if (m) out.push(`Próximo marco, ${m[1]} por mês: faltam ${m[2]}.`); }
  return out.join(' ');
}
async function saudacaoDiaria(forcar = false) {
  if (!forcar && (!pref('saudacao') || localStorage.getItem('insa.saudacao.dia') === hoje())) return;
  try { localStorage.setItem('insa.saudacao.dia', hoje()); } catch {}
  try {
    if (!CONV) CONV = await api('/api/manuel/conversa').catch(() => null);
    const sd = await api('/api/manuel/saudacao');
    const h = new Date().getHours();
    const oi = h < 12 ? 'Bom dia' : h < 19 ? 'Boa tarde' : 'Boa noite';
    const dia = Math.floor(Date.now() / 86400000);
    // carteira ainda vazia (começo do zero): no lugar de "patrimônio de R$ 0", a primeira missão
    const vazio = !(S?.totais?.patrimonio > 0) && !(S?.posicoes || []).length;
    const o = S?.ordem_mensal, nucleo = (S?.matriz?.regras?.blocos || []).flatMap(b => b.tickers || []);
    const leitura = vazio
      ? `${nucleo.length ? `A sua carteira está montada: ${nucleo.join(', ')}. ` : ''}A primeira missão é o primeiro aporte${o?.aporte ? ` de ${brl(o.aporte, 0)}` : ''}${o?.renda_fixa > 0 ? `: ${brl(o.renda_fixa, 0)} para a reserva` : ''}${o?.compra ? `${o?.renda_fixa > 0 ? ' e' : ':'} ${o.compra.qtd} ${o.compra.ticker} a até ${brl(o.compra.preco)}` : ''}. Abra a conta na corretora, faça o Pix e me conte quando comprar.`
      : resumoFalado(sd.texto);
    const msg = `${oi}${vazio && S?.perfil?.nome ? `, ${S.perfil.nome}` : ''}. ${leitura} ${MOTIVACAO[dia % MOTIVACAO.length]}`;
    if (!pref('rosto')) { falar(msg); return; }
    const r = abrirRostoManuel(); r.humor({ variacao_pct: sd.variacao_pct, alertas: sd.alertas });
    falar(msg, null, { tela: true });
  } catch { /* sem saudação hoje: não atrapalha o app */ }
}
function limparConversa() {
  const th = document.getElementById('thread');
  const antes = th?.innerHTML;
  if (th) th.innerHTML = '<div class="empty"><p>Conversa limpa.</p></div>';
  document.querySelector('.desfazer')?.remove();
  const bar = document.createElement('div'); bar.className = 'desfazer';
  bar.innerHTML = '<span>Conversa limpa</span><button type="button">Desfazer</button>';
  document.body.appendChild(bar);
  let desfeito = false;
  bar.querySelector('button').onclick = () => { desfeito = true; bar.remove(); if (th && document.body.contains(th)) th.innerHTML = antes; };
  setTimeout(async () => {
    bar.remove(); if (desfeito) return;
    try { await api('/api/manuel/limpar', { method: 'POST', body: {} }); if (CONV) CONV.mensagens = []; } catch (e) { toast(e.message); if (th && document.body.contains(th)) th.innerHTML = antes; }
  }, 5000);
}

async function montarConsole(host) {
  CONV = await api('/api/manuel/conversa');
  if (!document.body.contains(host)) return;
  const c = CONV, semChave = !c.chaves.claude && !c.chaves.gemini;
  const ativo = c.config.provedor === 'gemini' ? (c.chaves.gemini ? 'Gemini' : 'Claude') : (c.chaves.claude ? 'Claude' : 'Gemini');
  host.innerHTML = `
    ${semChave ? `<div class="banner">Nenhuma chave de IA configurada: só as respostas locais funcionam. <a href="#/ajustes">Cadastre a do Claude e/ou a do Gemini em Ajustes → Inteligência.</a></div>` : ''}
    <details class="sessao"><summary><i class="dot ${semChave ? '' : 'on'}"></i> ${semChave ? 'sem IA' : esc(ativo)} · hoje ${c.uso.locais || 0} locais · IA ${c.uso.chamadas}/${c.config.limite_diario}<span class="faint"> · sessão</span></summary><div class="livebar">
      <span class="chip ${semChave ? '' : 'open'}"><i class="dot ${semChave ? '' : 'on'}"></i>${semChave ? 'sem IA' : ativo + (c.chaves.claude && c.chaves.gemini ? ' + reserva' : '')}</span>
      <span class="faint">pesquisa: ${c.chaves.gemini ? 'Gemini + Google Search' : 'indisponível (sem chave Gemini)'}</span>
      <span class="faint">hoje: ${c.uso.locais || 0} locais (0 tokens) · IA ${c.uso.chamadas}/${c.config.limite_diario} · ${((c.uso.entrada + c.uso.saida) / 1000).toFixed(1)}k/${Math.round((c.config.limite_tokens || 150000) / 1000)}k tokens</span>
      <span class="faint" style="margin-left:auto">voz: ${esc({ windows: 'do aparelho', gemini: 'J.A.R.V.I.S. · ' + (c.config.voz_nome || 'Charon'), desligada: 'desligada' }[c.config.voz_motor])}</span>
      <button class="btn ghost sm" id="limpar">Limpar conversa</button>
    </div></details>
    <div class="console">
      <div id="thread" class="thread" aria-live="polite">${c.mensagens.length ? c.mensagens.map(bolha).join('') : `<div class="empty"><p>Pergunte sobre a carteira, peça uma simulação ou informe uma operação. Tudo o que for gravado passa pela sua confirmação.</p></div>`}</div>
      <div class="doca-msg">
      <div class="atalhos"><button class="chipbtn chip-op" type="button" id="op-abrir">＋ Operação</button>${['Leitura do dia', 'Onde aplico R$ 500?', 'Renda do mês', 'Próximo marco', 'Zona de ataque', 'Magic Number'].map(a => `<button class="chipbtn" data-atalho="${esc(a)}">${esc(a)}</button>`).join('')}</div>
      <form id="opr" class="op-rapida" hidden>
        <div class="op-tipo" role="radiogroup" aria-label="Tipo"><label><input type="radio" name="tipo" value="comprei" checked><span>Compra</span></label><label><input type="radio" name="tipo" value="vendi"><span>Venda</span></label></div>
        <label>Ativo<input name="tk" required maxlength="7" list="op-tks" autocapitalize="characters" autocomplete="off" placeholder="ITUB4"></label>
        <label>Cotas<input name="q" required type="number" inputmode="numeric" min="1" step="1" placeholder="10"></label>
        <label>Preço<input name="p" required inputmode="decimal" autocomplete="off" placeholder="40,81"></label>
        <datalist id="op-tks">${(S?.posicoes || []).map(p => `<option value="${esc(p.ticker)}">`).join('')}</datalist>
        <div class="op-acoes"><button type="button" class="btn ghost sm" id="op-x">Cancelar</button><button class="btn sm">Revisar lançamento</button></div>
        <p class="faint op-nota">O Manuel monta a proposta; só grava depois do seu "Confirmar".</p>
      </form>
      <form id="cf" class="composer"><label class="sr" for="ct">Mensagem</label>
        <textarea id="ct" name="t" rows="1" maxlength="4000" enterkeyhint="enter" autocomplete="off" placeholder="Pergunte ou registre…"></textarea>
        <button type="button" class="mic parar-voz" id="parar" aria-label="Parar a voz" title="Parar a voz">■</button>
        ${podeOuvir() ? '<button type="button" class="mic" id="micc" aria-label="Segure para falar com o Manuel" title="Segure para falar">🎙</button>' : ''}<button class="btn enviar" aria-label="Enviar">➤</button></form>
      </div>
      <details class="ajuda-manuel"><summary class="faint">Como o Manuel responde</summary><p class="faint">Exemplos: "comprei 3 BTLG11 a 97,80", "onde aplico R$ 500?", "ia: vale a pena BBAS3?". Perguntas de dado puro (leitura, zona, Magic Number, marcos, renda, um ativo) o próprio app responde na hora, 0 tokens. O resto — opinião, sugestão, cenário, bate-papo — já vai para a IA sozinho; o prefixo <b>ia:</b> só força a IA mesmo quando a pergunta parece simples.</p>
      <p class="faint">M.A.N.U.E.L. analisa e organiza; não envia ordens nem é recomendação de investimento. Lançamentos só entram no razão com o seu clique.</p></details>
    </div>`;
  const th = document.getElementById('thread');
  const f = document.getElementById('cf'), ta = f.t;
  // a conversa ocupa o espaço que sobrar, para a caixa de mensagem ficar sempre visível
  const celular = () => matchMedia('(max-width: 820px)').matches;
  const caixa = host.closest('.rosto-conversa');
  const aoFim = () => { if (caixa) { caixa.scrollTop = caixa.scrollHeight; return; } if (celular()) { const ult = th.lastElementChild; ult?.scrollIntoView({ block: 'end' }); scrollBy(0, 12); } else th.scrollTop = th.scrollHeight; };
  const ajustar = () => { if (!document.body.contains(th)) return removeEventListener('resize', ajustar);
    if (celular() || caixa) { th.style.maxHeight = ''; th.style.minHeight = ''; return; }
    th.style.maxHeight = Math.max(320, Math.round(innerHeight * .6)) + 'px'; th.style.minHeight = '180px'; };
  // avatar vivo no topo do console
  const av = caixa ? rostoAberto() : null;   // a conversa vive no terminal: o rosto de cima reage
  // caixa de texto cresce com o texto (até ~5 linhas)
  const crescer = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; };
  ta.addEventListener('input', crescer);
  ta.addEventListener('focus', () => av?.olharPara(ta, 2500));
  ta.addEventListener('input', () => av?.olharPara(ta, 1800));
  ajustar(); addEventListener('resize', ajustar);
  if (caixa) aoFim(); else if (celular()) th.scrollTop = 0; else th.scrollTop = th.scrollHeight;
  const enviar = async (texto) => {
    texto = texto.trim(); if (!texto) return;
    const b = f.querySelector('.enviar'); b.disabled = true; ta.value = ''; ta.style.height = '';
    th.querySelector('.empty')?.remove();
    th.insertAdjacentHTML('beforeend', bolha({ papel: 'usuario', texto }) + `<div class="msg ele pensando" id="pens"><div class="avatar">${EMBLEM}</div><div class="balao"><span class="dots"><i></i><i></i><i></i></span> analisando a carteira…</div></div>`);
    aoFim(); av?.pensar(true);
    try {
      const r = await api('/api/manuel/mensagem', { method: 'POST', body: { texto } });
      av?.pensar(false);
      const ferr = r.meta?.ferramentas?.[0]?.ferramenta;
      if (['ajuda_lancamento', 'requer_ia'].includes(ferr)) av?.gesto('duvida');
      CONV.propostas = (CONV.propostas || []).concat(r.propostas || []);
      CONV.mensagens.push({ papel: 'usuario', texto }, { papel: 'manuel', texto: r.texto, meta: r.meta });
      CONV.uso.chamadas++;
      document.getElementById('pens')?.remove();
      th.insertAdjacentHTML('beforeend', bolha({ papel: 'manuel', texto: r.texto, meta: r.meta }));
      aoFim();
      { const frase = String(r.texto || '').replace(/[#*_>`]/g, '').split(/(?<=[.!?])\s/)[0]; if (frase) QG_ESC?.falar?.('manuel', frase.length > 70 ? frase.slice(0, 68) + '…' : frase, 5200); }
      if (CONV.config.fala_auto) falar(r.texto); else av?.olharPara(th.lastElementChild, 1800);
    } catch (e) {
      document.getElementById('pens')?.remove(); av?.pensar(false); av?.gesto('nao');
      th.insertAdjacentHTML('beforeend', `<div class="alert atencao"><div>${md(e.message)}</div></div>`);
      aoFim();
      ta.value = texto;
    }
    b.disabled = false; if (!celular()) ta.focus();   // no celular o teclado não volta a cobrir a resposta
  };
  f.onsubmit = (e) => { e.preventDefault(); enviar(ta.value); };
  window.QG_ENVIAR = (t) => { ta.closest('.doca-msg')?.scrollIntoView({ block: 'end', behavior: 'smooth' }); enviar(t); };
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !celular()) { e.preventDefault(); enviar(ta.value); } });
  document.querySelectorAll('[data-atalho]').forEach(b => b.onclick = () => enviar(b.dataset.atalho));
  { let pq = null; try { pq = sessionStorage.getItem('insa.manuel.pergunta'); sessionStorage.removeItem('insa.manuel.pergunta'); } catch {}
    if (pq) setTimeout(() => enviar(pq), 300); }
  // operação rápida: 3 campos em vez de digitar a frase; vira "comprei 10 ITUB4 a 40,81" e segue o fluxo de proposta
  const op = document.getElementById('opr');
  const abrirOp = (sim) => { op.hidden = !sim; f.hidden = sim; if (sim) op.tk.focus(); };
  document.getElementById('op-abrir').onclick = () => abrirOp(op.hidden);
  document.getElementById('op-x').onclick = () => { op.reset(); abrirOp(false); };
  op.tk.addEventListener('change', () => { op.tk.value = op.tk.value.trim().toUpperCase(); const p = (S?.posicoes || []).find(x => x.ticker === op.tk.value);
    if (p?.preco && !op.p.value) op.p.value = String(p.preco.toFixed(2)).replace('.', ','); });
  op.onsubmit = (e) => { e.preventDefault();
    const tk = op.tk.value.trim().toUpperCase(), q = parseInt(op.q.value, 10), pr = op.p.value.trim().replace(/^R\$\s*/i, '');
    if (!/^[A-Z]{4}\d{1,2}$/.test(tk)) return toast('Ativo inválido (ex.: ITUB4, BTLG11).');
    if (!(q > 0) || !/^\d[\d.,]*$/.test(pr)) return toast('Confira cotas e preço.');
    const frase = `${op.tipo.value} ${q} ${tk} a ${pr}`; op.reset(); abrirOp(false); enviar(frase); };
  document.getElementById('parar').onclick = pararFala;
  document.getElementById('limpar').onclick = () => limparConversa();
  ligarMic(document.getElementById('micc'));
  th.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.falar !== undefined) { falar(FALAS.get(Number(t.dataset.falar)) ?? t.closest('.balao').innerText.replace(/🔊 ouvir[\s\S]*$/, ''), t, { tela: true }); return; }
    const id = t.dataset.conf || t.dataset.rec; if (!id) return;
    t.disabled = true;
    try {
      const r = await api(`/api/manuel/propostas/${id}/${t.dataset.conf ? 'confirmar' : 'recusar'}`, { method: 'POST', body: {} });
      const p = CONV.propostas.find(x => String(x.id) === id); if (p) p.status = r.status;
      t.closest('.proposta').outerHTML = cartaoProposta(p);
      toast(r.status === 'confirmada' ? 'Lançamento gravado no razão.' : 'Proposta recusada.');
      rostoAberto()?.gesto(r.status === 'confirmada' ? 'sim' : 'nao');
      if (r.status === 'confirmada') load().catch(() => {});
    } catch (err) { toast(err.message, 6000); t.disabled = false; }
  });
  if ('speechSynthesis' in window) speechSynthesis.getVoices();
  if (!av && matchMedia('(pointer: fine)').matches) ta.focus();   // com o avatar, o teclado só abre quando o Comandante tocar
}

// ───────── dados e rotas ─────────
async function load() {
  try { S = await api('/api/state'); offline = false; cacheSet(S); setTimeout(() => { rostoAberto()?.humor(estadoHumor()); vigiar(); }, 0); }
  catch (e) {
    if (e.message === 'Sessão expirada.') throw e;
    const c = cacheGet(); if (!c) throw e; S = c; offline = true;
  }
}
// Atualização silenciosa: dados novos não podem "piscar" a tela nem jogar você para o topo.
let VISTA_ATUAL = '', ULTIMA_INTERACAO = 0;
['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'].forEach(ev => addEventListener(ev, () => { ULTIMA_INTERACAO = Date.now(); }, { passive: true, capture: true }));
const usuarioAtivo = () => Date.now() - ULTIMA_INTERACAO < 45000 || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || !!String(getSelection?.() || '').trim();
const assinaturaEstado = (e) => { try { return JSON.stringify([e.totais, (e.posicoes || []).map(p => [p.ticker, p.preco, p.qtd, p.var_dia]), e.alertas?.length, e.ordem_mensal?.compra?.ticker]); } catch { return Math.random() + ''; } };
async function atualizarSilencioso() {
  const y = scrollY, abertos = [...document.querySelectorAll('#app details')].map(d => d.open);
  // animações contínuas (fita de cotações, anéis do reator) continuam de onde estavam, sem "pular"
  const SEL = ['.tape-trilho', '.reator .giro', '.reator .giro-r', '.tl-col'];
  const tempos = SEL.map(q => [...document.querySelectorAll(q)].map(el => el.getAnimations?.()[0]?.currentTime ?? null));
  $app.classList.add('silencioso');
  await route(undefined, { silencioso: true });
  SEL.forEach((q, i) => [...document.querySelectorAll(q)].forEach((el, k) => { const t = tempos[i][k]; const an = el.getAnimations?.()[0]; if (an && t != null) an.currentTime = t; }));
  requestAnimationFrame(() => $app.classList.remove('silencioso'));
  const novos = [...document.querySelectorAll('#app details')];
  if (novos.length === abertos.length) novos.forEach((d, i) => { d.open = abertos[i]; });
  scrollTo({ top: y, behavior: 'instant' });
}
// ───────── primeiro acesso (cliente): o Manuel conduz ─────────
function primeiroAcesso() {
  boasVindas({ S, api, falar, pararFala, esc, brl, toast,
    frameSimples: (html) => { $app.innerHTML = `<main class="ob-wrap">${html}</main>`; },
    concluir: async () => { S = null; await load(); SAUDOU = false; history.replaceState(null, '', '#/cockpit'); route('cockpit'); } });
}

async function route(view, { silencioso = false } = {}) {
  if (view === 'gate') { history.replaceState(null, '', '#/'); return gate(); }
  // rota pedida explicitamente vence a do endereço (ex.: voltar ao cockpit depois de gravar)
  const alvo = (typeof view === 'string' && view) || location.hash.slice(2) || 'cockpit';
  let [name, q] = alvo.split('?');
  if (name === 'manuel') { name = curView() === 'manuel' ? 'cockpit' : curView(); setTimeout(() => abrirConversa(), 350); }   // o Manuel vive na aba de cima
  if (!S && !offline) { try { await load(); } catch (e) { if (e.message === 'Sessão expirada.') return; } }
  // cliente sem primeiro acesso concluído: o Manuel conduz o onboarding antes de qualquer tela
  if (S?.edicao === 'cliente' && !S?.perfil?.onboarding_em) name = 'boasvindas';
  const v = ['cockpit', 'qg', 'radar', 'posicoes', 'registrar', 'estrategia', 'razao', 'plano', 'ajustes', 'migracao', 'boasvindas'].includes(name) ? name : 'cockpit';
  const hash = `#/${v}${q && v === name ? '?' + q : ''}`;
  if (hash !== location.hash) history.replaceState(null, '', hash);
  try {
    if (!S) await load();
    if (v === 'boasvindas') { primeiroAcesso(); VISTA_ATUAL = v; return; }
    await ({ cockpit, qg, radar, posicoes, registrar: () => registrar(new URLSearchParams(q || '')), estrategia, razao, plano, ajustes, migracao })[v]();
    if (!silencioso && VISTA_ATUAL !== v + (q || '')) window.scrollTo(0, 0);
    VISTA_ATUAL = v + (q || '');
    if (!SAUDOU && !offline) { SAUDOU = true; setTimeout(() => saudacaoDiaria(), 700); }
    ligarEscutaSePreciso();
    puxaManuel(v);
  } catch (e) { if (e.message !== 'Sessão expirada.') $app.innerHTML = `<div class="gate"><div class="card"><h2>Falha ao carregar</h2><p class="muted">${esc(e.message)}</p><div class="actions" style="justify-content:center"><button class="btn" id="retry">Tentar de novo</button></div></div></div>`; document.getElementById('retry')?.addEventListener('click', () => location.reload()); }
}
window.addEventListener('hashchange', () => { if (S || offline) route(); });
// Atualiza o estado a cada 2 min com o app aberto e visível (cotações chegam pelo cron)
// Atualiza os dados a cada 2 min com o app visível. A tela só é redesenhada se algo mudou de verdade,
// nunca enquanto você lê, rola ou digita, e sem mudar a posição da página nem fechar o que estava aberto.
let REDESENHO_PENDENTE = false;
setInterval(async () => {
  if (!S || document.visibilityState !== 'visible') return;
  const v = curView();
  if (['registrar', 'radar', 'migracao', 'qg', 'ajustes', 'razao'].includes(v) || document.querySelector('.rosto-conversa, .rosto')) return;
  const antes = assinaturaEstado(S);
  try { await load(); } catch { return; }
  if (assinaturaEstado(S) === antes && !REDESENHO_PENDENTE) return;
  if (!['cockpit', 'posicoes'].includes(v)) return;
  if (usuarioAtivo()) { REDESENHO_PENDENTE = true; return; }
  REDESENHO_PENDENTE = false; atualizarSilencioso();
}, 120000);
// se havia dados novos esperando, aplica quando você para de mexer por um tempo
setInterval(() => { if (REDESENHO_PENDENTE && !usuarioAtivo() && ['cockpit', 'posicoes'].includes(curView()) && document.visibilityState === 'visible' && !document.querySelector('.rosto')) { REDESENHO_PENDENTE = false; atualizarSilencioso(); } }, 15000);
if (!DESK && !SHELL && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
if (SHELL) {
  SHELL.updateStatus().then(s => { UPD = s; });
  SHELL.onUpdate((s) => { const antes = UPD?.estado; UPD = s; if (s.estado === 'pronta' && antes !== 'pronta' && S) toast(s.texto, 6000); });
  SHELL.onVisivel?.((v) => document.documentElement.classList.toggle('pausado', !v));
}
if (DESK) {
  DESK.onVisivel?.((v) => document.documentElement.classList.toggle('pausado', !v));
  DESK.updateStatus().then(s => { UPD = s; });
  DESK.onUpdate((s) => {
    const antes = UPD?.estado; UPD = s;
    const tx = document.getElementById('updtx'); if (tx) tx.textContent = s.texto || '';
    if (s.estado === 'pronta' && antes !== 'pronta' && S) toast(s.texto, 6000);
  });
}
gate();

// Bola de neve: o que VOCÊ aporta por ano contra o que a carteira GERA sozinha (cresce todo ano)
function cardBolaDeNeve(B, P) {
  if (!B?.anos?.length) return '';
  const ano = (m) => m == null ? '—' : m < 24 ? `${m} meses` : `${nf(m / 12, 1)} anos`;
  const mi = (v) => v >= 1e6 ? `R$ ${nf(v / 1e6, v >= 1e7 ? 0 : 2)} mi` : v >= 1e3 ? `R$ ${nf(v / 1e3, v >= 1e4 ? 0 : 1)} mil` : brl(v, 0);
  const max = Math.max(...B.anos.map(a => a.aporte_ano + a.gerado_ano));
  const vir = B.virada_meses ? Math.ceil(B.virada_meses / 12) : null;
  const fim = B.anos[B.anos.length - 1], u5 = B.ultimos5;
  const est = !!(P?.ativo && B.premissas.crescimento);
  const barras = B.anos.map(a => `<div class="bn-col${a.ano === vir ? ' virada' : ''}" title="Ano ${a.ano} · você aporta ${brl(a.aporte_ano, 0)} · a carteira gera ${brl(a.gerado_ano, 0)} · renda ${brl(a.renda_mes, 0)}/mês"><i class="g" style="height:${(a.gerado_ano / max * 100).toFixed(2)}%"></i><i class="a" style="height:${(a.aporte_ano / max * 100).toFixed(2)}%"></i>${a.ano === vir ? '<em>virada</em>' : ''}</div>`).join('');
  const kpi = (v, t) => `<div class="bn-kpi"><b>${v}</b><span>${t}</span></div>`;
  let hero, kpis;
  if (est) {
    const antes = B.sem_crescer_meses_meta && B.meses_meta ? (B.sem_crescer_meses_meta - B.meses_meta) / 12 : 0;
    const hoje = B.meses_meta ? B.meta / Math.pow(1 + P.ipca / 100, B.meses_meta / 12) : 0;
    hero = `<b>${ano(B.meses_meta)}</b><span>até ${brl(B.meta, 0)}/mês de renda${antes >= 0.5 ? `, <strong>${nf(antes, 1)} anos antes</strong> do que com o aporte parado` : ''}.${hoje ? `<br><span class="faint">Em dinheiro de hoje, cerca de ${mi(hoje)}/mês.</span>` : ''}</span>`;
    kpis = [vir ? kpi(ano(B.virada_meses), 'até a virada: a carteira passa a gerar mais que o aporte do ano, mesmo com ele subindo') : '',
      kpi(mi(fim.patrimonio), `de patrimônio no ano ${fim.ano}, com ${mi(fim.aportado)} aportados`),
      u5 ? kpi(`+${mi(u5.cresce)}`, 'só nos 5 anos finais: a bola de neve em velocidade máxima') : ''].join('');
  } else {
    hero = vir ? `<b>${ano(B.virada_meses)}</b><span>até a carteira gerar, por ano, mais do que você aporta. Daí em diante ela trabalha mais que você.</span>` : `<span>A bola de neve está começando.</span>`;
    kpis = [B.gerado_supera_aportado_ano ? kpi(`ano ${B.gerado_supera_aportado_ano}`, 'o que a carteira gerou passa tudo o que você aportou') : '',
      kpi(`${nf(fim.gerado / fim.patrimonio * 100, 0)}%`, `do patrimônio de ${mi(fim.patrimonio)}, na meta, veio da bola de neve`),
      u5 ? kpi(`+${mi(u5.cresce)}`, `só nos 5 anos finais, contra ${mi(u5.aportado_total)} aportados na vida toda`) : ''].join('');
  }
  const faixa = est ? `<div class="bn-plano">
      <div><span class="faint">Estratégia</span><b>Aporte +${nf(P.crescimento_real, 0)}% ao ano acima da inflação</b><span class="faint">Reajuste todo janeiro: +${nf(P.crescimento_real, 0)}% × IPCA ${nf(P.ipca, 1)}%${P.ipca_estimado ? ' (estimado)' : ''} = +${nf(P.crescimento_nominal, 1)}%</span></div>
      <div class="bn-alvo"><span class="faint">Alvo de ${P.alvo_proximo.ano}</span><b>${brl(P.alvo_proximo.valor, 0)}<small>/mês</small></b><span class="faint">${P.alvo_ano.ano}: ${brl(P.alvo_ano.valor, 0)}/mês</span></div>
    </div>` : '';
  return `<section class="card bola"><h2>Bola de neve</h2>${faixa}
    <div class="bn-hero">${hero}</div>
    <div class="bn-graf" role="img" aria-label="Por ano: o que você aporta e o que a carteira gera, que cresce até passar o aporte">${barras}</div>
    <div class="bn-eixo"><span>ano 1</span><span class="bn-leg"><i class="a"></i>você aporta<i class="g"></i>a carteira gera</span><span>ano ${fim.ano}</span></div>
    <div class="bn-marcos">${B.marcos.filter(m => m.meses).map(m => `<span class="bn-marco">${brl(m.renda, 0)}/mês <b>${ano(m.meses)}</b></span>`).join('')}</div>
    <div class="bn-kpis">${kpis}</div>
    <p class="faint bn-nota">${est ? `Aporte de ${brl(B.premissas.aporte, 0)}/mês no primeiro ano, +${nf(B.premissas.crescimento, 1)}% a cada ano` : `Seu ritmo real de ${brl(B.premissas.aporte, 0)}/mês, sem aumento`} · DY ${nf(B.premissas.dy, 1)}% reinvestido · valorização ${nf(B.premissas.valorizacao, 0)}% a.a. · valores nominais.</p>
  </section>`;
}
