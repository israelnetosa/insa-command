// QG vivo: escritório em pixel art onde os 8 agentes TRABALHAM em turnos.
// Cada turno é a esteira real do app: Correspondente coleta o mercado → Batedor varre → Intendente
// dimensiona → Inspetor confere → Sentinela checa travas → Escrivão confere o razão → Conselho opina →
// M.A.N.U.E.L. assina o veredito. Cada agente anda até a mesa do chefe e entrega o relatório.
// Monitores, telão e relatórios usam os dados reais do cockpit (S) e do mercado (/api/market/live).

const W = 360, H = 512, P = 2;   // mundo lógico e tamanho do "pixel"
const ROW1 = 186, ROW2 = 288, ROW3 = 388, AISLE1 = 264, AISLE2 = 368, CORR = [120, 240];

// ── layout: mesa de cada agente (cx = centro da mesa, y = topo da mesa)
const MESAS = {
  batedor:        { cx: 60,  y: ROW1, row: 1, tipo: 'mesa' },
  inspetor:       { cx: 180, y: ROW1, row: 1, tipo: 'mesa' },
  manuel:         { cx: 300, y: ROW1, row: 1, tipo: 'chefe' },
  escrivao:       { cx: 60,  y: ROW2, row: 2, tipo: 'mesa' },
  intendente:     { cx: 180, y: ROW2, row: 2, tipo: 'mesa' },
  conselho:       { cx: 300, y: ROW2, row: 2, tipo: 'biblioteca' },
  sentinela:      { cx: 60,  y: ROW3, row: 3, tipo: 'cofre' },
  correspondente: { cx: 300, y: ROW3, row: 3, tipo: 'antena' },
};
// telão curvo (visto de frente: o centro fica mais longe, as bordas de cima e de baixo se curvam para dentro)
const TX = 42, TY = 8, TW = 276, TH = 128, CURVA = 8;
function telaoCurvo(c, x, y, w, h, k, cor) {
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y + k * 2, x + w, y); c.lineTo(x + w, y + h);
  c.quadraticCurveTo(x + w / 2, y + h - k * 2, x, y + h); c.closePath(); if (cor) { c.fillStyle = cor; c.fill(); }
}
const ORDEM_TURNO = ['correspondente', 'batedor', 'intendente', 'inspetor', 'sentinela', 'escrivao', 'conselho'];
const ENTREGA = { x: 252, y: AISLE1 - 26 };   // ao lado da mesa do chefe

// ── paleta dos agentes (C corpo, D sombra, K acessório, E olhos, I insígnia)
const PAL = {
  batedor:        { C: '#e8485a', D: '#9c2636', K: '#48e5ff', E: '#e9fbff', I: '#ffd9de', acc: 'oculos' },
  intendente:     { C: '#ffb347', D: '#b9741d', K: '#6b4a1a', E: '#fff3dc', I: '#fff3dc', acc: 'faixa' },
  inspetor:       { C: '#c46bff', D: '#7d38b0', K: '#ffe28a', E: '#f6e8ff', I: '#f6e8ff', acc: 'monoculo' },
  sentinela:      { C: '#ff7a3d', D: '#b44a1b', K: '#ffd23f', E: '#fff0e6', I: '#fff0e6', acc: 'capacete' },
  escrivao:       { C: '#ffd84a', D: '#b8951c', K: '#2fa86a', E: '#2b2205', I: '#2b2205', acc: 'bone' },
  correspondente: { C: '#5b9dff', D: '#2f5fb8', K: '#c8d3e6', E: '#e6f0ff', I: '#e6f0ff', acc: 'fone' },
  conselho:       { C: '#3fdc7a', D: '#1f8a49', K: '#1b1b2e', E: '#eafff1', I: '#ffd84a', acc: 'capelo' },
  manuel:         { C: '#e6f1ff', D: '#8fa6c4', K: '#ffb347', E: '#48e5ff', I: '#ffb347', acc: 'chefe' },
};

// ── sprite do robô (12×14), montado por linhas; acessórios trocam linhas
function grade(id, { pisca, quadro, andando }) {
  const g = [
    '.....TT.....', '.....AA.....', '...CCCCCC...', '..CCCCCCCC..', '.CCCCCCCCCC.', '.CVVVVVVVVC.',
    '.CVEEVVEEVC.', '.CVVVVVVVVC.', '.CCCCCCCCCC.', '..DDDDDDDD..', '.DCCCCCCCCD.', 'HDCCCIICCCDH', '.DCCCCCCCCD.', '..LL....LL..',
  ];
  const set = (r, s) => { g[r] = s; };
  const acc = PAL[id].acc;
  if (acc === 'oculos') { set(5, '.CGGGGGGGGC.'); set(6, '.CGEEGGEEGC.'); set(7, '.CGGGGGGGGC.'); set(4, '.KKKKKKKKKK.'); }
  if (acc === 'capacete') { set(0, '.....TT.....'); set(1, '...KKKKKK...'); set(2, '..KKKKKKKK..'); set(3, '.KKKKKKKKKK.'); set(4, 'KKKKKKKKKKKK'); }
  if (acc === 'bone') { set(0, '............'); set(1, '............'); set(2, '...KKKKKK...'); set(3, '..KKKKKKKK..'); set(4, '.KKKKKKKKKKKK'.slice(0, 12)); }
  if (acc === 'fone') { set(2, '..KCCCCCCK..'); set(3, '.KCCCCCCCCK.'); set(5, 'KCVVVVVVVVCK'); set(6, 'KCVEEVVEEVCK'); set(7, 'KCVVVVVVVVCK'); }
  if (acc === 'capelo') { set(0, '...KKKKKK...'); set(1, 'KKKKKKKKKKKK'); set(2, '...CCCCCC.T.'); }
  if (acc === 'monoculo') { set(5, '.CVVVVKKKKC.'); set(6, '.CVEEVKEEKC.'); set(7, '.CVVVVKKKKC.'); }
  if (acc === 'faixa') set(4, '.KKKKKKKKKK.');
  if (acc === 'chefe') { set(0, '..T......T..'); set(1, '..K......K..'); set(11, 'HDCCCIICCCDH'); }
  if (pisca) g[6] = g[6].replace(/E/g, g[5][3] === 'G' ? 'G' : 'V');
  if (quadro % 2 && !andando) { g[10] = 'H' + g[10].slice(1); g[11] = '.' + g[11].slice(1); }        // digitando: mão esquerda sobe
  if (quadro % 2 === 0 && quadro % 4 && !andando) { g[10] = g[10].slice(0, 11) + 'H'; g[11] = g[11].slice(0, 11) + '.'; }
  if (andando) set(13, quadro % 2 ? '...LL..LL...' : '..LL....LL..');
  return g;
}
function desenharRobo(c, id, x, y, est) {
  const pal = PAL[id], cor = { ...pal, V: '#03070d', A: '#4b5873', T: est.tAntena || pal.K, H: pal.D, L: '#1c2238', G: pal.acc === 'oculos' ? pal.K : '#03070d' };
  const g = grade(id, est);
  for (let r = 0; r < g.length; r++) for (let k = 0; k < 12; k++) {
    const ch = g[r][k]; if (!ch || ch === '.') continue;
    c.fillStyle = cor[ch] || pal.C; c.fillRect(x + k * P, y + r * P, P, P);
  }
  // brilho do visor
  c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x + 4 * P, y + 2 * P, 2 * P, P);
}

// ── utilitários de desenho
const R = (c, x, y, w, h, cor) => { c.fillStyle = cor; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
function planta(c, x, y, t) {
  R(c, x + 2, y + 22, 16, 12, '#6b3b24'); R(c, x + 2, y + 22, 16, 3, '#8a4e30'); R(c, x + 4, y + 34, 12, 2, '#3c2014');
  const s = Math.sin(t / 900) * 1;
  const folhas = [[9, 0], [4, 4], [14, 4], [1, 9], [17, 9], [6, 10], [12, 10], [3, 15], [15, 15], [9, 7]];
  for (const [fx, fy] of folhas) { R(c, x + fx + s * (fy < 8 ? 1 : .5), y + fy, 3, 8, fy < 6 ? '#3fae5a' : '#2c8a47'); }
}
function monitor(c, x, y, w, h, desenho) {
  R(c, x - 2, y - 2, w + 4, h + 4, '#2a3150'); R(c, x - 1, y - 1, w + 2, h + 2, '#11162b'); R(c, x, y, w, h, '#050912');
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); desenho?.(x, y, w, h); c.restore();
  R(c, x + w / 2 - 2, y + h + 2, 4, 4, '#2a3150'); R(c, x + w / 2 - 6, y + h + 6, 12, 2, '#2a3150');
}
function linha(c, xs, cor, x, y, w, h) {
  if (!xs || xs.length < 2) return;
  const mn = Math.min(...xs), mx = Math.max(...xs), dv = mx - mn || 1;
  c.strokeStyle = cor; c.lineWidth = 1; c.beginPath();
  xs.forEach((v, i) => { const px = x + 1 + i / (xs.length - 1) * (w - 2), py = y + h - 2 - (v - mn) / dv * (h - 4); i ? c.lineTo(px, py) : c.moveTo(px, py); });
  c.stroke();
}
function barras(c, vals, x, y, w, h, corPos = '#3fdc7a', corNeg = '#ff5a5a') {
  if (!vals.length) return;
  const mx = Math.max(...vals.map(Math.abs), .01), bw = Math.max(1, Math.floor((w - 2) / vals.length) - 1), meio = y + h / 2;
  vals.forEach((v, i) => { const bh = Math.max(1, Math.abs(v) / mx * (h / 2 - 2)); R(c, x + 1 + i * (bw + 1), v >= 0 ? meio - bh : meio, bw, bh, v >= 0 ? corPos : corNeg); });
  R(c, x, meio, w, 1, 'rgba(255,255,255,.15)');
}

// ── o escritório
export function montarEscritorio(host, opts) {
  host.innerHTML = `<div class="esc-palco"><canvas class="esc-canvas" aria-hidden="true"></canvas>
    <div class="esc-telao" role="region" aria-label="Telão do QG"><div class="esc-telao-slide"></div><div class="esc-fita"><div class="esc-fita-trilho"></div></div></div>
    <div class="esc-camada"></div></div>`;
  const cv = host.querySelector('canvas'), c = cv.getContext('2d');
  const camada = host.querySelector('.esc-camada'), slideEl = host.querySelector('.esc-telao-slide'), fita = host.querySelector('.esc-fita-trilho');
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let S = opts.S, LIVE = opts.live, AG = opts.agentes, rodando = true, raf = 0;
  const mapa = () => Object.fromEntries(AG.map(a => [a.id, a]));

  // atores: posição atual, rota e estado de trabalho
  const atores = Object.keys(MESAS).map(id => {
    const m = MESAS[id];
    const assento = m.tipo === 'cofre' ? { x: m.cx + 26, y: m.y - 4 } : m.tipo === 'antena' ? { x: m.cx - 40, y: m.y + 2 } : { x: m.cx - 12, y: m.y + 12 };
    return { id, m, assento, x: assento.x, y: assento.y, rota: [], estado: 'ocioso', prog: 0, papel: false, bolha: null, bolhaAte: 0, pisca: 0, quadro: 0 };
  });
  const ator = (id) => atores.find(a => a.id === id);
  let pilha = 0, carimbo = 0, turnoN = 0, emTurno = false, ultimoTurno = 0;

  // botões acessíveis por cima de cada agente (toque abre o relatório)
  camada.innerHTML = atores.map(a => `<button type="button" class="esc-alvo" data-ag="${a.id}" aria-label="${a.id}"></button><div class="esc-bolha" data-b="${a.id}" hidden></div>`).join('');
  camada.addEventListener('click', (e) => { const b = e.target.closest('[data-ag]'); if (b) opts.onAgente?.(b.dataset.ag); });
  const pos = (el, x, y) => { el.style.left = (x / W * 100) + '%'; el.style.top = (y / H * 100) + '%'; };

  function falar(id, texto, ms = 4200) { const a = ator(id); a.bolha = texto; a.bolhaAte = performance.now() + ms; }

  // ── telão: slides com dados reais
  const brl = (v, d = 2) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
  const pc = (v, d = 2) => `${v > 0 ? '+' : ''}${(Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })}%`;
  const sinal = (v) => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
  const spark = (xs, cor) => { if (!xs || xs.length < 2) return ''; const mn = Math.min(...xs), mx = Math.max(...xs), dv = mx - mn || 1;
    return `<svg viewBox="0 0 100 30" preserveAspectRatio="none" class="esc-spark"><polyline fill="none" stroke="${cor}" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${xs.map((v, i) => `${(i / (xs.length - 1) * 100).toFixed(1)},${(28 - (v - mn) / dv * 26).toFixed(1)}`).join(' ')}"/></svg>`; };
  function slides() {
    const t = S.totais, m = S.missao, o = S.ordem_mensal, out = [];
    const ib = LIVE?.indices?.find(i => i.ticker === 'IBOV');
    const rdp = LIVE?.totais?.resultado_dia_pct ?? (t.investido ? t.resultado_dia / t.investido * 100 : 0);
    out.push(`<div class="esc-s-tit">CARTEIRA · HOJE</div><div class="esc-s-grande ${sinal(t.resultado_dia)}">${t.resultado_dia > 0 ? '+' : ''}${brl(t.resultado_dia)} <small>${pc(rdp)}</small></div>
      <div class="esc-s-sub">Patrimônio ${brl(t.patrimonio)} · ${t.n_ativos} ativos · ${S.em_pregao ? 'pregão aberto' : 'pregão fechado'}</div>`);
    if (ib?.preco) out.push(`<div class="esc-s-tit">IBOVESPA <span class="${sinal(ib.var)}">${pc(ib.var)}</span></div><div class="esc-s-grande">${Math.round(ib.preco).toLocaleString('pt-BR')} pts</div>${spark(ib.serie, ib.var >= 0 ? '#3fdc7a' : '#ff5a5a')}`);
    const idx = (LIVE?.indices || []).filter(i => i.preco && i.ticker !== 'IBOV');
    if (idx.length) out.push(`<div class="esc-s-tit">MERCADO</div><div class="esc-s-lista">${idx.map(i => `<span>${i.nome}</span><b>${i.ticker === 'USDBRL' ? brl(i.preco, 3) : i.moeda === 'USD' ? Math.round(i.preco).toLocaleString('pt-BR') : i.ticker === 'BTCBRL' ? brl(i.preco, 0) : Math.round(i.preco).toLocaleString('pt-BR')}</b><em class="${sinal(i.var)}">${i.var == null ? '—' : pc(i.var)}</em>`).join('')}</div>`);
    const pos = [...(S.posicoes || [])].filter(p => p.var_dia != null).sort((a, b) => b.var_dia - a.var_dia);
    if (pos.length) out.push(`<div class="esc-s-tit">PELOTÕES · VARIAÇÃO DO DIA</div><div class="esc-s-barras">${pos.slice(0, 11).map(p => { const h = Math.min(100, Math.abs(p.var_dia) / Math.max(...pos.map(x => Math.abs(x.var_dia)), .5) * 100);
      return `<div class="esc-b"><i class="${sinal(p.var_dia)}" style="height:${Math.max(4, h)}%"></i><span>${p.ticker.replace(/\d+$/, '')}</span></div>`; }).join('')}</div>`);
    out.push(`<div class="esc-s-tit">RENDA PASSIVA · MISSÃO</div><div class="esc-s-grande pos">${brl(t.renda_passiva_total ?? t.renda_mes_estimada)}<small>/mês</small></div>
      <div class="esc-s-barra"><i style="width:${Math.min(100, m.progresso_marco)}%"></i></div><div class="esc-s-sub">Próximo marco ${brl(m.proximo_marco, 0)}/mês · faltam ${brl(m.falta_marco)} · meta ${brl(m.meta_mensal, 0)}</div>`);
    const chefe = mapa().manuel;
    out.push(`<div class="esc-s-tit">ORDEM DO MÊS · ${turnoN ? 'TURNO ' + turnoN : 'PREPARANDO'}</div><div class="esc-s-grande">${o ? [o.renda_fixa > 0 ? brl(o.renda_fixa) + ' RF' : '', o.compra ? `${o.compra.qtd} ${o.compra.ticker}` : ''].filter(Boolean).join(' + ') || 'aguardar' : 'defina o aporte'}</div>
      <div class="esc-s-sub">${chefe?.linha || ''}</div>`);
    return out;
  }
  let slideI = 0, slideAte = 0, SLIDES = slides();
  function trocarSlide(forcar) {
    const agora = performance.now(); if (!forcar && agora < slideAte) return;
    SLIDES = slides(); slideI = (slideI + (forcar === 'fim' ? 0 : 1)) % SLIDES.length; if (forcar === 'fim') slideI = SLIDES.length - 1;
    slideEl.classList.remove('entra'); void slideEl.offsetWidth; slideEl.innerHTML = SLIDES[slideI]; slideEl.classList.add('entra');
    slideAte = agora + 7000;
  }
  function montarFita() {
    const itens = [...(LIVE?.ativos || S.posicoes.map(p => ({ ticker: p.ticker, preco: p.preco, var: p.var_dia })))].filter(x => x.preco);
    const html = itens.map(x => `<span><b>${x.ticker}</b> ${brl(x.preco)} <em class="${sinal(x.var)}">${x.var == null ? '' : (x.var >= 0 ? '▲ ' : '▼ ') + pc(x.var)}</em></span>`).join('');
    fita.innerHTML = html + html;
    fita.style.animationDuration = Math.max(20, itens.length * 4) + 's';
  }
  montarFita(); trocarSlide(true);

  // ── turno de trabalho: a esteira real, agente por agente
  const espera = (ms) => new Promise(r => setTimeout(r, reduzir ? ms / 3 : ms));
  function rotaAte(a, destino) {
    const rowA = a.m.row, pts = [];
    const corredor = a.x < 150 ? CORR[0] : CORR[1];
    const aisleProprio = rowA === 1 ? AISLE1 : rowA === 2 ? AISLE2 : AISLE2 + 8;
    pts.push({ x: a.x, y: aisleProprio - 26 });
    if (rowA !== 1) { pts.push({ x: corredor, y: aisleProprio - 26 }); pts.push({ x: corredor, y: AISLE1 - 26 }); }
    pts.push({ x: destino.x, y: AISLE1 - 26 }); pts.push(destino);
    return pts;
  }
  function rotaVolta(a) {
    const ida = rotaAte({ ...a, x: a.assento.x, y: a.assento.y }, ENTREGA).reverse();
    ida.shift(); ida.push({ ...a.assento }); return ida;
  }
  const andar = (a, rota) => new Promise(ok => { a.rota = rota; a.chegou = ok; a.estado = 'andando'; });
  async function trabalhar(id) {
    const a = ator(id), ag = mapa()[id]; if (!ag) return;
    a.estado = 'trabalhando'; a.prog = 0;
    const frases = { correspondente: 'Coletando cotações e proventos…', batedor: 'Varrendo a carteira…', intendente: 'Dimensionando o aporte…', inspetor: 'Conferindo viés e margem…',
      sentinela: 'Checando travas e tetos…', escrivao: 'Batendo o razão com o banco…', conselho: 'Consultando os mestres…' };
    falar(id, frases[id] || 'Analisando…', 2600);
    if (id === 'correspondente') opts.onColeta?.();
    const dur = 2600 + Math.random() * 1200;
    const ini = performance.now();
    while (performance.now() - ini < dur) { a.prog = (performance.now() - ini) / dur; await espera(90); if (!rodando) return; }
    a.prog = 1; a.estado = 'pronto';
    falar(id, ag.linha.length > 64 ? ag.linha.slice(0, 62) + '…' : ag.linha, 3800);
    await espera(1400);
    a.papel = true; await andar(a, rotaAte(a, ENTREGA));
    falar('manuel', `Recebido, ${ag.nome}.`, 1600); pilha = Math.min(9, pilha + 1); a.papel = false;
    opts.onRelatorio?.(ag);
    await andar(a, rotaVolta(a));
    a.estado = 'ocioso';
  }
  async function turno() {
    if (emTurno || !rodando) return; emTurno = true; turnoN++; pilha = 0; ultimoTurno = performance.now();
    opts.onTurno?.(turnoN);
    falar('manuel', `Turno ${turnoN}: todos aos postos.`, 2600); await espera(1600);
    // dois agentes trabalham em paralelo, com a esteira na ordem
    for (let i = 0; i < ORDEM_TURNO.length && rodando; i += 2) {
      const lote = ORDEM_TURNO.slice(i, i + 2);
      await Promise.all(lote.map((id, k) => espera(k * 900).then(() => trabalhar(id))));
    }
    if (!rodando) return;
    const chefe = ator('manuel'); chefe.estado = 'trabalhando'; chefe.prog = 0;
    falar('manuel', 'Compilando o Veredito do Board…', 2400);
    for (let k = 0; k < 20 && rodando; k++) { chefe.prog = k / 19; await espera(110); }
    chefe.estado = 'ocioso'; carimbo = performance.now();
    falar('manuel', mapa().manuel.linha, 5200);
    opts.onRelatorio?.(mapa().manuel);
    trocarSlide('fim');
    emTurno = false;
  }

  // ── laço de animação
  function redimensionar() {
    const w = host.clientWidth || 360, dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * H / W * dpr);
    cv.style.height = (w * H / W) + 'px';
    c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); c.imageSmoothingEnabled = false;
    const tel = host.querySelector('.esc-telao'), k = w / W;
    if (tel) { const tw = TW * k, th = TH * k, cv2 = CURVA * 2 * k;
      tel.style.clipPath = `path('M0,0 Q${(tw / 2).toFixed(1)},${cv2.toFixed(1)} ${tw.toFixed(1)},0 L${tw.toFixed(1)},${th.toFixed(1)} Q${(tw / 2).toFixed(1)},${(th - cv2).toFixed(1)} 0,${th.toFixed(1)} Z')`;
      tel.style.setProperty('--k', k.toFixed(3)); }
  }
  redimensionar(); const ro = new ResizeObserver(redimensionar); ro.observe(host);

  function cenario(t) {
    // parede do fundo
    const gp = c.createLinearGradient(0, 0, 0, 150); gp.addColorStop(0, '#0d1330'); gp.addColorStop(1, '#18204a');
    c.fillStyle = gp; c.fillRect(0, 0, W, 150);
    for (let x = 0; x < W; x += 30) R(c, x, 0, 1, 146, 'rgba(255,255,255,.04)');
    R(c, 0, 60, W, 1, 'rgba(72,229,255,.22)'); R(c, 0, 104, W, 1, 'rgba(72,229,255,.15)');
    // flâmulas do INSA
    for (const bx of [16, 318]) {
      R(c, bx - 2, 16, 30, 2, '#3a4466');
      c.fillStyle = '#121a38'; c.beginPath(); c.moveTo(bx, 18); c.lineTo(bx + 26, 18); c.lineTo(bx + 26, 62); c.lineTo(bx + 13, 72); c.lineTo(bx, 62); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(72,229,255,.45)'; c.stroke();
      c.fillStyle = '#ffb347'; c.beginPath(); for (let k = 0; k < 6; k++) { const an = Math.PI / 3 * k + Math.PI / 6; c.lineTo(bx + 13 + Math.cos(an) * 7, 38 + Math.sin(an) * 7); } c.closePath(); c.fill();
      R(c, bx + 11, 36, 4, 4, '#03070d');
    }
    planta(c, 2, 108, t); planta(c, 336, 108, t + 500);
    // neon
    const neon = .55 + Math.sin(t / 700) * .15;
    R(c, 0, 146, W, 3, `rgba(72,229,255,${neon})`); R(c, 0, 149, W, 2, 'rgba(72,229,255,.12)');
    // moldura do telão (o conteúdo é HTML por cima)
    telaoCurvo(c, TX - 3, TY - 3, TW + 6, TH + 6, CURVA + 1, '#2a3150');
    telaoCurvo(c, TX - 1, TY - 1, TW + 2, TH + 2, CURVA, '#0b1224');
    telaoCurvo(c, TX, TY, TW, TH, CURVA, '#030812');
    R(c, 168, TY + TH + 2, 24, 8, '#2a3150'); R(c, 160, TY + TH + 9, 40, 3, '#2a3150');
    // reflexo de vidro curvo
    c.save(); c.globalCompositeOperation = 'lighter'; const rf = c.createLinearGradient(TX, 0, TX + TW, 0);
    rf.addColorStop(0, 'rgba(72,229,255,.10)'); rf.addColorStop(.5, 'rgba(72,229,255,0)'); rf.addColorStop(1, 'rgba(72,229,255,.10)');
    c.fillStyle = rf; telaoCurvo(c, TX, TY, TW, TH, CURVA, null); c.fill(); c.restore();
    // piso
    for (let y = 151; y < H; y += 18) for (let x = 0; x < W; x += 18) R(c, x, y, 18, 18, ((x + y) / 18) % 2 ? '#141a3c' : '#171e44');
    const gl = c.createRadialGradient(W / 2, 330, 10, W / 2, 330, 250); gl.addColorStop(0, 'rgba(72,229,255,.08)'); gl.addColorStop(1, 'rgba(0,0,0,.25)');
    c.fillStyle = gl; c.fillRect(0, 151, W, H - 151);
    // sala de estar no centro de baixo
    R(c, 128, 418, 104, 70, 'rgba(72,229,255,.05)');
    R(c, 136, 456, 88, 22, '#4a2a22'); R(c, 136, 452, 88, 8, '#5e372c'); R(c, 132, 454, 8, 24, '#5e372c'); R(c, 220, 454, 8, 24, '#5e372c');
    R(c, 156, 428, 48, 14, '#1d2540'); R(c, 158, 430, 44, 2, '#33406a');
    // caneca de café fumegando
    R(c, 176, 424, 6, 5, '#e6f1ff'); if (!reduzir) for (let k = 0; k < 3; k++) R(c, 177 + Math.sin(t / 300 + k) * 1.5, 416 - k * 3 - (t / 120 % 3), 1, 2, 'rgba(230,241,255,.35)');
    planta(c, 112, 436, t + 200); planta(c, 230, 436, t + 800);
  }

  const dadosTela = (id) => {
    const s = S, o = s.ordem_mensal, pos = s.posicoes || [];
    return {
      batedor: (x, y, w, h) => barras(c, pos.slice(0, 10).map(p => p.var_dia || 0), x, y, w, h),
      intendente: (x, y, w, h) => { const bl = (s.matriz?.blocos || []); bl.forEach((b, i) => { const bw = (w - 2) / bl.length - 1; const bh = Math.min(h - 3, b.peso / 30 * (h - 3)); R(c, x + 1 + i * (bw + 1), y + h - 1 - bh, bw, bh, b.status === 'congelado' ? '#5b9dff' : b.peso < b.alvo ? '#ffb347' : '#3fdc7a'); }); R(c, x, y + h - 1 - 20 / 30 * (h - 3), w, 1, 'rgba(255,255,255,.4)'); },
      inspetor: (x, y, w, h) => { const tk = o?.compra?.ticker; const sr = LIVE?.ativos?.find(a => a.ticker === tk)?.serie; linha(c, sr || pos.map(p => p.preco), '#c46bff', x, y, w, h); const p = pos.find(q => q.ticker === tk); if (p && sr) { const mn = Math.min(...sr), mx = Math.max(...sr); const py = y + h - 2 - (p.preco_medio - mn) / (mx - mn || 1) * (h - 4); if (py > y && py < y + h) for (let k = 0; k < w; k += 3) R(c, x + k, py, 2, 1, '#ffe28a'); } },
      sentinela: (x, y, w, h) => { const cp = s.matriz?.caixa_pct || 0; const ok = s.matriz?.caixa_ok !== false; R(c, x + 2, y + h / 2 - 3, (w - 4) * Math.min(1, cp / 30), 6, ok ? '#3fdc7a' : '#ff5a5a'); R(c, x + 2 + (w - 4) * .5, y + 2, 1, h - 4, '#ffd23f'); },
      escrivao: (x, y, w, h, t) => { for (let k = 0; k < 6; k++) R(c, x + 2, y + 2 + ((k * 4 + t / 200) % (h - 2)), 6 + ((k * 7) % (w - 10)), 2, '#7ee787'); },
      correspondente: (x, y, w, h) => barras(c, (s.calendario || []).map(m => m.estimado || 0), x, y, w, h, '#5b9dff'),
      conselho: (x, y, w, h) => { for (let k = 0; k < 4; k++) R(c, x + 3, y + 3 + k * 4, w - 6 - (k % 2) * 8, 2, '#3fdc7a'); },
      manuel: (x, y, w, h) => { AG.filter(a => a.id !== 'manuel').forEach((a, i) => R(c, x + 3 + (i % 4) * 7, y + 3 + Math.floor(i / 4) * 7, 5, 5, a.status === 'ok' ? '#3fdc7a' : a.status === 'alerta' ? '#ff5a5a' : a.status === 'off' ? '#334' : '#ffb347')); },
    }[id];
  };
  const ibov = () => LIVE?.indices?.find(i => i.ticker === 'IBOV')?.serie;

  function estacao(a, t) {
    const m = a.m, cx = m.cx, y = m.y, ag = mapa()[a.id] || {};
    const tela = dadosTela(a.id);
    const tra = a.estado === 'trabalhando';
    const telaTrab = (x, yy, w, h) => { tela?.(x, yy, w, h, t); if (tra) { R(c, x, yy + h - 3, w * a.prog, 2, ag.cor || '#48e5ff'); R(c, x, yy + ((t / 12) % h), w, 1, 'rgba(255,255,255,.18)'); } };
    if (m.tipo === 'mesa' || m.tipo === 'chefe') {
      const larg = m.tipo === 'chefe' ? 84 : 76;
      // monitores atrás da mesa
      if (m.tipo === 'chefe') {
        R(c, cx - 8, y - 46, 30, 40, '#4a2a22'); R(c, cx - 6, y - 44, 26, 30, '#6b3b24');   // cadeira de couro
        monitor(c, cx - 38, y - 26, 26, 18, telaTrab);
      } else {
        monitor(c, cx - 36, y - 26, 30, 20, telaTrab);
        monitor(c, cx + 6, y - 26, 30, 20, (x, yy, w, h) => linha(c, ibov() || [1, 2, 1.5, 3, 2.5, 3.2], '#48e5ff', x, yy, w, h));
      }
      R(c, cx - larg / 2, y, larg, 8, '#3a4466'); R(c, cx - larg / 2, y, larg, 2, '#525e86');
      R(c, cx - larg / 2 + 2, y + 8, larg - 4, 26, '#262d4d');
      R(c, cx - larg / 2 + 4, y + 12, 18, 9, '#2f375c'); R(c, cx + larg / 2 - 22, y + 12, 18, 9, '#2f375c');
      R(c, cx - larg / 2 + 4, y + 23, 18, 9, '#2f375c'); R(c, cx + larg / 2 - 22, y + 23, 18, 9, '#2f375c');
      R(c, cx - 10, y + 2, 20, 4, '#151a30');   // teclado
      if (m.tipo === 'chefe') {
        R(c, cx + 18, y - 6, 12, 6, '#1a1f36'); R(c, cx + 20, y - 8, 8, 2, '#2c3352');   // telefone
        const brilho = .35 + Math.sin(t / 900) * .08;
        R(c, cx + 32, y - 16, 8, 6, '#ffe7a3'); R(c, cx + 35, y - 10, 2, 10, '#c9b27a');
        c.save(); c.globalCompositeOperation = 'lighter'; const lg = c.createRadialGradient(cx + 36, y - 12, 1, cx + 36, y - 12, 14); lg.addColorStop(0, `rgba(255,200,90,${brilho})`); lg.addColorStop(1, 'rgba(255,200,90,0)'); c.fillStyle = lg; c.beginPath(); c.arc(cx + 36, y - 12, 14, 0, Math.PI * 2); c.fill(); c.restore();
        for (let k = 0; k < pilha; k++) R(c, cx - 6 + (k % 2), y - 2 - k * 2, 14, 2, k % 2 ? '#dfe7f5' : '#f6f9ff');   // pilha de relatórios
        if (carimbo && t - carimbo < 1800) { const al = 1 - (t - carimbo) / 1800; c.fillStyle = `rgba(63,220,122,${al})`; c.font = 'bold 10px monospace'; c.fillText('APROVADO', cx - 30, y - 30 - (1 - al) * 6); }
      }
    }
    if (m.tipo === 'biblioteca') {
      R(c, cx - 38, y - 50, 76, 56, '#3a2a22'); for (let r = 0; r < 3; r++) { R(c, cx - 36, y - 48 + r * 18, 72, 2, '#5e372c');
        for (let k = 0; k < 11; k++) R(c, cx - 34 + k * 6.4, y - 46 + r * 18, 5, 14, ['#8a3b3b', '#3b5a8a', '#3b8a5a', '#8a7a3b', '#6a3b8a'][(k + r * 2) % 5]); }
      R(c, cx - 30, y + 14, 60, 6, '#5e372c'); R(c, cx - 26, y + 20, 4, 14, '#4a2a22'); R(c, cx + 22, y + 20, 4, 14, '#4a2a22');
      R(c, cx - 4, y + 10, 12, 4, '#f6f9ff'); monitor(c, cx + 8, y - 4, 20, 14, telaTrab);
    }
    if (m.tipo === 'cofre') {
      R(c, cx - 50, y - 8, 54, 46, '#2f375c'); R(c, cx - 48, y - 6, 50, 42, '#3a4466');
      c.strokeStyle = '#8fa6c4'; c.lineWidth = 2; c.beginPath(); c.arc(cx - 23, y + 14, 9, 0, Math.PI * 2); c.stroke();
      const ang = tra ? t / 120 : 0; R(c, cx - 23 + Math.cos(ang) * 6 - 1, y + 14 + Math.sin(ang) * 6 - 1, 3, 3, '#ffd23f');
      const alarme = ag.status === 'alerta' || ag.status === 'atencao';
      const ligado = alarme && Math.floor(t / (ag.status === 'alerta' ? 300 : 700)) % 2;
      R(c, cx - 28, y - 22, 10, 8, ligado ? (ag.status === 'alerta' ? '#ff3b3b' : '#ffb347') : '#3a2222');
      if (ligado) { c.save(); c.globalCompositeOperation = 'lighter'; const al = c.createRadialGradient(cx - 23, y - 18, 1, cx - 23, y - 18, 22); al.addColorStop(0, ag.status === 'alerta' ? 'rgba(255,59,59,.45)' : 'rgba(255,179,71,.35)'); al.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = al; c.beginPath(); c.arc(cx - 23, y - 18, 22, 0, Math.PI * 2); c.fill(); c.restore(); }
      monitor(c, cx + 12, y - 2, 28, 18, telaTrab);
      R(c, cx + 6, y + 22, 44, 6, '#3a4466'); R(c, cx + 8, y + 28, 4, 10, '#262d4d'); R(c, cx + 44, y + 28, 4, 10, '#262d4d');
    }
    if (m.tipo === 'antena') {
      // rack de servidores com LEDs
      R(c, cx + 18, y - 30, 34, 76, '#1a1f36'); R(c, cx + 20, y - 28, 30, 72, '#10142a');
      for (let r = 0; r < 9; r++) for (let k = 0; k < 4; k++) R(c, cx + 24 + k * 6, y - 24 + r * 8, 3, 2, (Math.floor(t / (150 + k * 40 + r * 13)) + k + r) % 3 ? '#3fdc7a' : '#0f3a22');
      // antena parabólica girando
      const giro = tra ? Math.sin(t / 250) * .6 : Math.sin(t / 2000) * .2;
      R(c, cx - 6, y + 10, 4, 26, '#6b7899'); R(c, cx - 12, y + 34, 16, 4, '#4b5873');
      c.save(); c.translate(cx - 4, y + 8); c.rotate(-0.5 + giro);
      c.fillStyle = '#c8d3e6'; c.beginPath(); c.ellipse(0, 0, 18, 8, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#8fa6c4'; c.beginPath(); c.ellipse(0, 1, 14, 5, 0, 0, Math.PI * 2); c.fill();
      R(c, -1, -14, 2, 14, '#c8d3e6'); R(c, -2, -16, 4, 3, '#ff5a5a');
      c.restore();
      if (tra) for (let k = 0; k < 4; k++) { const f = ((t / 500 + k / 4) % 1); R(c, cx - 4 + (180 - cx) * f * .0 - f * 40, y - f * (y - 60), 3, 3, `rgba(91,157,255,${1 - f})`); }
      monitor(c, cx - 26, y + 40, 26, 16, telaTrab);
    }
  }

  function moverAtores(dt) {
    for (const a of atores) {
      if (!a.rota.length) continue;
      const alvo = a.rota[0], dx = alvo.x - a.x, dy = alvo.y - a.y, d = Math.hypot(dx, dy), v = (reduzir ? 200 : 62) * dt / 1000;
      if (d <= v) { a.x = alvo.x; a.y = alvo.y; a.rota.shift(); if (!a.rota.length) { a.estado = a.estado === 'andando' ? 'parado' : a.estado; a.chegou?.(); } }
      else { a.x += dx / d * v; a.y += dy / d * v; a.dir = dx < -0.1 ? -1 : dx > 0.1 ? 1 : a.dir; }
    }
  }

  function desenharAtor(a, t) {
    const andando = a.rota.length > 0, ag = mapa()[a.id] || {};
    const pisca = (t + a.id.length * 997) % 4200 < 140;
    const trabalhando = a.estado === 'trabalhando';
    const quadro = andando ? Math.floor(t / 160) : trabalhando ? Math.floor(t / 110) : (Math.floor(t / 900 + a.id.length) % 7 === 0 ? Math.floor(t / 180) : 0);
    const balanca = !andando && ag.status === 'alerta' ? Math.sin(t / 80) * 1.5 : 0;
    const sentado = !andando && Math.abs(a.x - a.assento.x) < 1 && Math.abs(a.y - a.assento.y) < 1 && a.m.tipo !== 'cofre' && a.m.tipo !== 'antena';
    // cadeira
    if (sentado) { R(c, a.x + 2, a.y + 22, 20, 10, '#1c2238'); R(c, a.x + 10, a.y + 32, 4, 4, '#2a3150'); R(c, a.x + 4, a.y + 36, 16, 2, '#2a3150'); }
    // sombra
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(a.x + 12, a.y + 29, 10, 3, 0, 0, Math.PI * 2); c.fill();
    const respira = !andando && !reduzir ? Math.round(Math.sin(t / 700 + a.id.length) * .6) : 0;
    const tAntena = trabalhando ? (Math.floor(t / 200) % 2 ? '#ffffff' : (PAL[a.id].K)) : undefined;
    desenharRobo(c, a.id, a.x + balanca, a.y + respira + (andando && Math.floor(t / 160) % 2 ? -1 : 0), { pisca, quadro, andando, tAntena });
    if (a.papel) { R(c, a.x + 20, a.y + 14, 8, 10, '#f6f9ff'); R(c, a.x + 21, a.y + 16, 6, 1, '#8fa6c4'); R(c, a.x + 21, a.y + 19, 5, 1, '#8fa6c4'); }
    // placa do posto
    const ag2 = ag.posto || a.id.toUpperCase();
    c.font = 'bold 7px monospace'; const tw = c.measureText(ag2).width;
    const px = a.m.cx - tw / 2 - 3, py = a.m.tipo === 'cofre' ? a.m.y - 34 : a.m.tipo === 'antena' ? a.m.y - 40 : a.m.tipo === 'biblioteca' ? a.m.y - 60 : a.m.y - 40;
    R(c, px, py, tw + 6, 10, 'rgba(3,8,16,.85)'); c.strokeStyle = (ag.cor || '#48e5ff') + '99'; c.lineWidth = 1; c.strokeRect(px + .5, py + .5, tw + 5, 9);
    c.fillStyle = ag.cor || '#48e5ff'; c.fillText(ag2, px + 3, py + 8);
    // luz de status da estação
    const lc = { ok: '#3fdc7a', atencao: '#ffb347', alerta: '#ff5a5a', off: '#3a4466' }[ag.status] || '#3a4466';
    const pul = ag.status === 'atencao' || ag.status === 'alerta' ? (Math.sin(t / (ag.status === 'alerta' ? 90 : 260)) > 0 ? 1 : .35) : 1;
    c.globalAlpha = pul; R(c, px + tw + 9, py + 2, 6, 6, lc); c.globalAlpha = 1;
  }

  let antes = performance.now();
  function quadro(t) {
    if (!rodando) return;
    if (!document.body.contains(cv)) { parar(); return; }
    const dt = Math.min(64, t - antes); antes = t;
    moverAtores(dt);
    c.clearRect(0, 0, W, H);
    cenario(t);
    // estações (ordem por linha) e atores (ordem por profundidade)
    const porY = [...atores].sort((a, b) => a.m.y - b.m.y);
    for (const a of porY) estacao(a, t);
    for (const a of [...atores].sort((a, b) => a.y - b.y)) desenharAtor(a, t);
    // bolhas e alvos de toque (HTML)
    const agora = performance.now();
    for (const a of atores) {
      const alvo = camada.querySelector(`[data-ag="${a.id}"]`), b = camada.querySelector(`[data-b="${a.id}"]`);
      pos(alvo, a.x - 6, a.y - 6);
      const ag = mapa()[a.id]; alvo.setAttribute('aria-label', `${ag?.nome || a.id}: ${ag?.linha || ''}`);
      if (a.bolha && agora < a.bolhaAte) { if (b.hidden || b.textContent !== a.bolha) { b.textContent = a.bolha; b.hidden = false; b.style.setProperty('--cor', ag?.cor || '#48e5ff'); } pos(b, Math.max(26, Math.min(W - 26, a.x + 12)), a.y - 4); b.classList.toggle('baixo', a.y < 142); }
      else if (!b.hidden) { b.hidden = true; a.bolha = null; }
    }
    trocarSlide(false);
    // novo turno a cada 2 minutos; nos intervalos, conversas curtas
    if (!emTurno && agora - ultimoTurno > 120000) turno();
    if (!emTurno && Math.random() < dt / 9000) {
      const ocioso = atores.filter(a => a.estado !== 'andando' && !a.bolha && a.id !== 'manuel');
      const a = ocioso[Math.floor(Math.random() * ocioso.length)]; const ag = a && mapa()[a.id];
      if (ag) falar(a.id, ag.linha.length > 64 ? ag.linha.slice(0, 62) + '…' : ag.linha, 3200);
    }
    raf = requestAnimationFrame(quadro);
  }
  raf = requestAnimationFrame(quadro);
  const vis = () => { if (document.visibilityState === 'visible' && rodando) { antes = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(quadro); } };
  document.addEventListener('visibilitychange', vis);
  function parar() { rodando = false; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis); }
  setTimeout(turno, 1200);

  return {
    atualizar(novoS, novoLive, novosAg) { if (novoS) S = novoS; if (novoLive) { LIVE = novoLive; montarFita(); } if (novosAg) AG = novosAg; SLIDES = slides(); },
    turno: () => { ultimoTurno = 0; if (!emTurno) turno(); },
    falar: (id, texto, ms) => falar(id, texto, ms),
    emTurno: () => emTurno,
    parar,
  };
}
