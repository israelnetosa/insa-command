// QG 3D: a base secreta do INSA. Um andar em perspectiva com setores envidraçados, telão com os dados
// reais, mesa holográfica do comando e agentes em 3D (silhuetas humanas animadas) que trabalham nas suas
// mesas e, a cada turno, andam até o comando para entregar o relatório. A esteira é a real do app:
// Correspondente → Batedor → Intendente → Inspetor → Sentinela → Escrivão → Conselho → veredito do M.A.N.U.E.L.
// Mesma interface do escritório em pixel art (montarEscritorio), para o app trocar um pelo outro.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { clone as clonarEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';

const ORDEM = ['correspondente', 'batedor', 'intendente', 'inspetor', 'sentinela', 'escrivao', 'conselho'];
// setores (metros): centro, tamanho, lado da porta (+1 abre para a frente, -1 para o fundo) e o que tem dentro
const SETOR = {
  escrivao:       { x: -13, z: -5,   w: 6, d: 5, porta: 1,  mob: 'mesas',      rotulo: 'ESCRIVÃO · BANCO E RAZÃO' },
  batedor:        { x: -6.5, z: -5,  w: 6, d: 5, porta: 1,  mob: 'radar',      rotulo: 'BATEDOR · RADAR' },
  inspetor:       { x: 6.5, z: -5,   w: 6, d: 5, porta: 1,  mob: 'mesas',      rotulo: 'INSPETOR · CONFERÊNCIA' },
  conselho:       { x: 13, z: -5,    w: 6, d: 5, porta: 1,  mob: 'biblioteca', rotulo: 'CONSELHO DE MESTRES' },
  correspondente: { x: -13, z: 4.5,  w: 6, d: 5, porta: -1, mob: 'antena',     rotulo: 'CORRESPONDENTE · MERCADO' },
  intendente:     { x: -6.5, z: 4.5, w: 6, d: 5, porta: -1, mob: 'mesas',      rotulo: 'INTENDENTE · APORTE' },
  sentinela:      { x: 6.5, z: 4.5,  w: 6, d: 5, porta: -1, mob: 'cofre',      rotulo: 'SENTINELA · RISCO' },
  servidores:     { x: 13, z: 4.5,   w: 6, d: 5, porta: -1, mob: 'servidores', rotulo: 'NÚCLEO DE DADOS' },
};
const COMANDO = { x: 0, z: -0.3, r: 3.1 };
const COR_ST = { ok: '#3fdc7a', atencao: '#ffb347', alerta: '#ff5a5a', off: '#5a6475' };

export function suporta3D() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
}

// ── texturas desenhadas em canvas
function canvasTex(w, h, desenhar) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData.redesenhar = (...a) => { desenhar(cv.getContext('2d'), w, h, ...a); t.needsUpdate = true; };
  t.userData.redesenhar(); return t;
}
const fonte = (p, px) => `${p} ${px}px Rajdhani, "Segoe UI", system-ui, sans-serif`;
function cracha(c, w, h, a, status, ativo) {   // plaqueta sobre a cabeça: nome + luz de status
  c.clearRect(0, 0, w, h);
  const cor = a?.cor || '#48e5ff', r = h / 2 - 6;
  c.fillStyle = 'rgba(5,10,20,.86)'; c.strokeStyle = cor; c.lineWidth = ativo ? 6 : 3;
  c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, r); c.fill(); c.stroke();
  c.beginPath(); c.arc(h / 2, h / 2, h * 0.17, 0, Math.PI * 2); c.fillStyle = COR_ST[status] || COR_ST.off; c.shadowColor = c.fillStyle; c.shadowBlur = 14; c.fill(); c.shadowBlur = 0;
  c.fillStyle = '#e6f1ff'; c.font = fonte(700, h * 0.46); c.textBaseline = 'middle'; c.textAlign = 'left';
  c.fillText(a?.nome || '', h * 0.85, h / 2 + 2);
}
function rotuloChao(c, w, h, txt, cor) {
  c.clearRect(0, 0, w, h); c.font = fonte(700, h * 0.52); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = cor; c.globalAlpha = 0.9; c.fillText(txt, w / 2, h / 2); c.globalAlpha = 1;
}
const brl = (v, d = 0) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v, d = 1) => `${(Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })}%`;

// monitor de cada agente: mini painel com os dados reais do que ele vigia
function painelAgente(c, w, h, id, S, a, t = 0) {
  const cor = a?.cor || '#48e5ff';
  c.fillStyle = '#020611'; c.fillRect(0, 0, w, h);
  c.strokeStyle = cor; c.globalAlpha = 0.18; for (let y = 0; y < h; y += 4) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } c.globalAlpha = 1;
  c.fillStyle = cor; c.font = fonte(700, 30); c.textBaseline = 'top'; c.textAlign = 'left'; c.fillText((a?.nome || id).toUpperCase(), 16, 10);
  c.fillStyle = '#9fb4d6'; c.font = fonte(600, 22); c.fillText((a?.linha || '').slice(0, 44), 16, 46);
  const pos = S?.posicoes || [], o = S?.ordem_mensal;
  const barras = (xs) => { const n = xs.length || 1, bw = (w - 32) / n; const mx = Math.max(1e-6, ...xs.map(v => Math.abs(v))); xs.forEach((v, i) => { const hh = Math.abs(v) / mx * (h - 110) * 0.9; c.fillStyle = v >= 0 ? cor : '#ff5a5a'; c.fillRect(16 + i * bw + 2, h - 14 - hh, bw - 4, hh); }); };
  const linha = (xs) => { if (xs.length < 2) return; const mn = Math.min(...xs), mx = Math.max(...xs), dv = mx - mn || 1; c.strokeStyle = cor; c.lineWidth = 3; c.beginPath(); xs.forEach((v, i) => { const x = 16 + i / (xs.length - 1) * (w - 32), y = h - 16 - (v - mn) / dv * (h - 110); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); };
  if (id === 'batedor') barras(pos.map(p => p.var_dia || 0));
  else if (id === 'intendente') barras((S?.matriz?.blocos || []).map(b => b.peso || 0));
  else if (id === 'inspetor') linha(pos.map(p => p.preco_medio ? p.preco / p.preco_medio : 1));
  else if (id === 'sentinela') { const cp = S?.matriz?.caixa_pct || 0; c.fillStyle = '#18243a'; c.fillRect(16, h - 60, w - 32, 30); c.fillStyle = S?.matriz?.caixa_ok === false ? '#ff5a5a' : '#3fdc7a'; c.fillRect(16, h - 60, (w - 32) * Math.min(1, cp / 30), 30); c.fillStyle = '#ffd23f'; c.fillRect(16 + (w - 32) * 0.5, h - 66, 3, 42); c.fillStyle = '#cfe3ff'; c.font = fonte(700, 26); c.fillText(`CAIXA/RF ${pct(cp)}`, 16, h - 98); }
  else if (id === 'escrivao') { for (let k = 0; k < 7; k++) { c.fillStyle = k % 3 ? '#7ee787' : '#ffffff'; c.globalAlpha = 0.6; c.fillRect(16, 86 + ((k * 22 + t * 20) % (h - 96)), 60 + ((k * 97) % (w - 110)), 8); } c.globalAlpha = 1; }
  else if (id === 'correspondente') barras((S?.calendario || []).map(m => m.estimado || 0));
  else if (id === 'conselho') { c.fillStyle = '#f2d16b'; c.font = fonte(600, 24); ['Barsi', 'Buffett', 'Graham', 'Bazin', 'Housel'].forEach((n, i) => c.fillText(`▸ ${n}`, 16 + (i % 2) * 180, 92 + Math.floor(i / 2) * 34)); }
  else if (id === 'manuel' && o) { c.fillStyle = '#e6f1ff'; c.font = fonte(700, 30); c.fillText(`APORTE ${brl(o.aporte)}`, 16, 96); if (o.compra) c.fillText(`${o.compra.qtd} ${o.compra.ticker}`, 16, 136); }
}
// telão da parede do fundo: a carteira de hoje
function telao(c, w, h, S, AG) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#04101e'); g.addColorStop(1, '#010409'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(72,229,255,.08)'; c.lineWidth = 1; for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  c.textAlign = 'left'; c.fillStyle = '#e6f1ff'; c.font = fonte(700, 88); c.textBaseline = 'top'; c.fillText('INSA · QG', 48, 34);
  c.fillStyle = '#48e5ff'; c.font = fonte(600, 30); c.fillText('CENTRO DE COMANDO DO EXÉRCITO DE DIVIDENDOS', 52, 130);
  const t = S?.totais || {}, o = S?.ordem_mensal;
  const k = (x, tit, val, cor = '#e6f1ff') => { c.fillStyle = '#7f95b8'; c.font = fonte(600, 28); c.fillText(tit, x, 210); c.fillStyle = cor; c.font = fonte(700, 64); c.fillText(val, x, 246); };
  k(52, 'PATRIMÔNIO', brl(t.patrimonio));
  k(520, 'RENDA / MÊS', brl(t.renda_passiva_total ?? t.renda_mes_estimada, 2), '#3fdc7a');
  k(920, 'DY CARTEIRA', pct(t.dy_carteira), '#ffb347');
  k(1260, 'ORDEM DO MÊS', o?.compra ? `${o.compra.qtd} ${o.compra.ticker}` : o ? 'RESERVA' : '—', '#48e5ff');
  const vered = (AG || []).find(a => a.id === 'manuel')?.linha?.replace(/^Veredito:\s*/, '') || '';
  c.fillStyle = /^Aprovado$/.test(vered) ? '#3fdc7a' : '#ffb347'; c.font = fonte(700, 40); c.fillText(`VEREDITO: ${vered.toUpperCase()}`, 52, 360);
  const pos = S?.posicoes || []; let x = 52; c.font = fonte(700, 34);
  for (const p of pos) { const v = p.var_dia || 0; const s = `${p.ticker} ${(p.preco || 0).toFixed(2).replace('.', ',')} ${v >= 0 ? '▲' : '▼'}${Math.abs(v).toFixed(2).replace('.', ',')}%`; c.fillStyle = v >= 0 ? '#3fdc7a' : '#ff6b6b'; c.fillText(s, x, h - 70); x += c.measureText(s).width + 46; if (x > w - 200) break; }
}

export function montarQG3D(host, opts) {
  let S = opts.S, AG = opts.agentes, rodando = true, raf = 0, emTurno = false, turnoN = 0, ultimoTurno = performance.now();
  const mapa = () => Object.fromEntries(AG.map(a => [a.id, a]));
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fraco = (navigator.hardwareConcurrency || 4) <= 4 || /Android|iPhone|iPad/i.test(navigator.userAgent);

  host.innerHTML = `<div class="q3-palco"><canvas class="q3-cv" aria-label="Base do QG em 3D: toque num agente para ver o relatório"></canvas>
    <div class="q3-carregando">Abrindo a base…</div><div class="q3-bolhas"></div>
    <div class="q3-ctrl" role="toolbar" aria-label="Câmera">
      <button type="button" data-c="mais" aria-label="Aproximar">＋</button><button type="button" data-c="menos" aria-label="Afastar">－</button>
      <button type="button" data-c="esq" aria-label="Girar para a esquerda">⟲</button><button type="button" data-c="dir" aria-label="Girar para a direita">⟳</button>
      <button type="button" data-c="centro" aria-label="Centralizar">◎</button></div></div>`;
  const cv = host.querySelector('canvas'), bolhas = host.querySelector('.q3-bolhas'), carregando = host.querySelector('.q3-carregando');

  // ── renderizador, cena, câmera
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, fraco ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = fraco ? 1.3 : 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cena = new THREE.Scene(); cena.background = new THREE.Color(0x02050b);
  cena.fog = new THREE.FogExp2(0x02050b, 0.012);
  const pmrem = new THREE.PMREMGenerator(renderer);
  cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; cena.environmentIntensity = 0.35;

  const cam = new THREE.PerspectiveCamera(30, 2, 0.5, 300);
  const ALVO = new THREE.Vector3(0, 0, 0.5), CASA = new THREE.Vector3(4, 24, 31), CASA_RETRATO = new THREE.Vector3(30, 30, 7);
  cam.position.copy(CASA); cam.lookAt(ALVO);
  const ctl = new OrbitControls(cam, cv);
  ctl.target.copy(ALVO); ctl.enableDamping = true; ctl.dampingFactor = 0.07;
  ctl.minDistance = 14; ctl.maxDistance = 90; ctl.minPolarAngle = 0.35; ctl.maxPolarAngle = 1.15; ctl.screenSpacePanning = true;

  // ── luz
  cena.add(new THREE.HemisphereLight(0x6f9cff, 0x05070c, 0.35));
  const sol = new THREE.DirectionalLight(0xcfe0ff, 1.1); sol.position.set(-14, 30, 18);
  sol.castShadow = true; sol.shadow.mapSize.set(fraco ? 1024 : 2048, fraco ? 1024 : 2048);
  Object.assign(sol.shadow.camera, { left: -24, right: 24, top: 16, bottom: -16, near: 1, far: 80 }); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.03;
  cena.add(sol);

  // ── pós-processamento: brilho (bloom) nas luzes e telas
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(cena, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), fraco ? 0.55 : 0.75, 0.55, 0.82);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  // ── materiais
  const M = {
    piso: new THREE.MeshStandardMaterial({ color: 0x060b14, roughness: 0.32, metalness: 0.75 }),
    laje: new THREE.MeshStandardMaterial({ color: 0x0a1120, roughness: 0.28, metalness: 0.8 }),
    mesa: new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: 0.38, metalness: 0.55 }),
    tampo: new THREE.MeshStandardMaterial({ color: 0x2b3446, roughness: 0.22, metalness: 0.6 }),
    cadeira: new THREE.MeshStandardMaterial({ color: 0x10151f, roughness: 0.55, metalness: 0.2 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x3b4456, roughness: 0.3, metalness: 0.9 }),
    ripa: new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.6, metalness: 0.1 }),
    folha: new THREE.MeshStandardMaterial({ color: 0x1f6b3c, roughness: 0.7 }),
    vaso: new THREE.MeshStandardMaterial({ color: 0x191d24, roughness: 0.4, metalness: 0.3 }),
  };
  const neon = (cor, i = 2.5) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: cor, emissiveIntensity: i, roughness: 1 });
  const vidro = (cor) => new THREE.MeshPhysicalMaterial({ color: cor, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.5 });
  const sombra = (o) => { o.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } }); return o; };

  // ── estrutura: piso, laje, frisos, corredor, parede do fundo com telão
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), M.piso); piso.rotation.x = -Math.PI / 2; piso.position.y = -0.4; piso.receiveShadow = true; cena.add(piso);
  const grade = new THREE.GridHelper(220, 110, 0x0f2a44, 0x0a1a2c); grade.position.y = -0.39; grade.material.transparent = true; grade.material.opacity = 0.35; cena.add(grade);
  const laje = new THREE.Mesh(new THREE.BoxGeometry(34, 0.4, 20), M.laje); laje.position.y = -0.2; laje.receiveShadow = true; cena.add(laje);
  const frisoM = neon(0x1a7bd6, 1.6);
  for (const [x, z, w, d] of [[0, 10, 34, 0.08], [0, -10, 34, 0.08], [17, 0, 0.08, 20], [-17, 0, 0.08, 20]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), frisoM); f.position.set(x, 0.01, z); cena.add(f); }
  const corredor = new THREE.Mesh(new THREE.PlaneGeometry(33, 2.6), new THREE.MeshStandardMaterial({ color: 0x07101d, roughness: 0.2, metalness: 0.85 }));
  corredor.rotation.x = -Math.PI / 2; corredor.position.set(0, 0.005, -0.3); corredor.receiveShadow = true; cena.add(corredor);
  for (const z of [-1.55, 0.95]) { const l = new THREE.Mesh(new THREE.BoxGeometry(33, 0.02, 0.05), neon(0x48e5ff, 1.2)); l.position.set(0, 0.02, z); cena.add(l); }
  const fundo = new THREE.Group(); fundo.position.set(0, 0, -9.9); cena.add(fundo);
  const ripas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 5.6, 0.16), M.ripa, 190);
  const m4 = new THREE.Matrix4(); for (let i = 0; i < 190; i++) { m4.makeTranslation(-16.9 + i * 0.178, 2.8, 0); ripas.setMatrixAt(i, m4); }
  ripas.receiveShadow = true; fundo.add(ripas);
  const texTelao = canvasTex(2048, 640, (c, w, h) => telao(c, w, h, S, AG));
  texTelao.wrapS = THREE.RepeatWrapping; texTelao.repeat.x = -1; texTelao.offset.x = 1;   // o lado de dentro do cilindro espelha: desfaz
  const telaoG = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 3.4, 48, 1, true, Math.PI - 0.34, 0.68), new THREE.MeshBasicMaterial({ map: texTelao, toneMapped: false, side: THREE.BackSide }));
  telaoG.position.set(0, 3.1, 22.55); fundo.add(telaoG);
  const molduraT = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.08, 0.1), neon(0x48e5ff, 2)); molduraT.position.set(0, 4.86, 0.6); fundo.add(molduraT);
  const molduraB = molduraT.clone(); molduraB.position.y = 1.36; fundo.add(molduraB);
  const leds = [];
  function rack(g, x, z) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 1.1), M.metal); r.position.set(x, 1.2, z); sombra(r); g.add(r);
    for (let k = 0; k < 10; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.02), neon(k % 3 ? 0x3fdc7a : 0x48e5ff, 3)); l.position.set(x, 0.3 + k * 0.2, z + 0.56 * Math.sign(z || 1) * -1); g.add(l); leds.push(l); }
  }

  // ── mobília
  const telas = [];
  function mesa(g, x, z, rot, id) {
    const m = new THREE.Group(); m.position.set(x, 0, z); m.rotation.y = rot; g.add(m);
    const tampo = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.85), M.tampo); tampo.position.y = 0.76; m.add(tampo);
    for (const dx of [-0.88, 0.88]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.8), M.mesa); p.position.set(dx, 0.38, 0); m.add(p); }
    const fil = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.02, 0.02), neon(mapa()[id]?.cor || '#48e5ff', 2)); fil.position.set(0, 0.73, 0.43); m.add(fil);
    const tex = canvasTex(512, 256, (c, w, h, t) => painelAgente(c, w, h, id, S, mapa()[id], t)); telas.push({ tex, id });
    const telaM = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    for (const [dx, ry] of [[-0.45, 0.18], [0.45, -0.18]]) {
      const mon = new THREE.Group(); mon.position.set(dx, 0.8, -0.22); mon.rotation.y = ry; m.add(mon);
      const caixa = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.48, 0.03), M.mesa); caixa.position.y = 0.34; mon.add(caixa);
      const tela = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.44), telaM); tela.position.set(0, 0.34, 0.017); mon.add(tela);
      const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2), M.metal); haste.position.y = 0.1; mon.add(haste);
    }
    const teclado = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.16), M.metal); teclado.position.set(0, 0.8, 0.12); m.add(teclado);
    const cad = new THREE.Group(); cad.position.set(0, 0, 0.95); m.add(cad);
    const assento = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.55), M.cadeira); assento.position.y = 0.5; cad.add(assento);
    const encosto = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.62, 0.07), M.cadeira); encosto.position.set(0, 0.85, 0.27); encosto.rotation.x = -0.12; cad.add(encosto);
    const coluna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45), M.metal); coluna.position.y = 0.25; cad.add(coluna);
    sombra(m);
    return m;
  }
  function planta(g, x, z) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.5, 16), M.vaso); v.position.set(x, 0.25, z); g.add(v);
    for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.9, 6), M.folha); f.position.set(x + Math.cos(k) * 0.12, 0.85, z + Math.sin(k) * 0.12); f.rotation.set(Math.cos(k * 2) * 0.5, 0, Math.sin(k * 2) * 0.5); g.add(f); }
    sombra(v);
  }

  // ── setores
  const setores = {};
  for (const [id, st] of Object.entries(SETOR)) {
    const a = mapa()[id] || { cor: '#8aa4c8', nome: st.rotulo, id };
    const cor = new THREE.Color(a.cor);
    const g = new THREE.Group(); g.position.set(st.x, 0, st.z); cena.add(g);
    const chao = new THREE.Mesh(new THREE.BoxGeometry(st.w, 0.06, st.d), new THREE.MeshStandardMaterial({ color: 0x070c16, roughness: 0.25, metalness: 0.7, emissive: cor, emissiveIntensity: 0.05 }));
    chao.position.y = 0.03; chao.receiveShadow = true; g.add(chao);
    const alt = 2.6, hw = st.w / 2, hd = st.d / 2, zp = st.porta * hd;   // zp: lado da porta
    const painel = (w, x, z, ry) => { const v = new THREE.Mesh(new THREE.PlaneGeometry(w, alt), vidro(cor)); v.position.set(x, alt / 2, z); v.rotation.y = ry; g.add(v); };
    painel(st.w, 0, -zp, 0); painel(st.d, -hw, 0, Math.PI / 2); painel(st.d, hw, 0, Math.PI / 2);
    painel(st.w * 0.3, -hw + st.w * 0.15, zp, 0); painel(st.w * 0.3, hw - st.w * 0.15, zp, 0);
    const caixilho = neon(cor, 1.4);
    for (const [w, h, d, x, y, z] of [[st.w, 0.04, 0.04, 0, alt, -zp], [st.w, 0.04, 0.04, 0, alt, zp], [0.04, 0.04, st.d, -hw, alt, 0], [0.04, 0.04, st.d, hw, alt, 0],
      [0.04, alt, 0.04, -hw, alt / 2, -hd], [0.04, alt, 0.04, hw, alt / 2, -hd], [0.04, alt, 0.04, -hw, alt / 2, hd], [0.04, alt, 0.04, hw, alt / 2, hd]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), caixilho); b.position.set(x, y, z); g.add(b);
    }
    const lum = new THREE.Mesh(new THREE.BoxGeometry(st.w * 0.6, 0.04, 0.3), neon(cor, 2.2)); lum.position.set(0, alt + 0.3, 0); g.add(lum);
    const luz = new THREE.PointLight(cor, 9, 9, 1.6); luz.position.set(0, 2.2, 0); g.add(luz);
    const tr = canvasTex(1024, 96, (c, w, h) => rotuloChao(c, w, h, st.rotulo, a.cor));
    const rot = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.43), new THREE.MeshBasicMaterial({ map: tr, transparent: true, toneMapped: false, depthWrite: false }));
    rot.rotation.x = -Math.PI / 2; rot.position.set(0, 0.07, zp - st.porta * 0.45); g.add(rot);
    const lugares = [];
    // mesas encostadas no vidro do fundo (lado oposto à porta), com o agente de frente para os monitores
    const zMesa = -zp + st.porta * 1.2, rotMesa = st.porta > 0 ? 0 : Math.PI;
    if (['mesas', 'radar', 'cofre', 'antena'].includes(st.mob)) {
      const xs = st.mob === 'mesas' ? [-1.4, 1.4] : [-1.4];
      for (const x of xs) { mesa(g, x, zMesa, rotMesa, id); lugares.push(new THREE.Vector3(st.x + x, 0, st.z + zMesa + st.porta * 0.75)); }
    }
    if (st.mob === 'radar') {
      const tex = canvasTex(512, 256, (c, w, h, t) => painelAgente(c, w, h, 'batedor', S, mapa().batedor, t)); telas.push({ tex, id: 'batedor' });
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.55), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); t.position.set(0.6 + i * 1, 1.1 + j * 0.62, -zp + st.porta * 0.04); if (st.porta < 0) t.rotation.y = Math.PI; g.add(t); }
    }
    if (st.mob === 'cofre') {
      const cofre = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.7, 1.1), M.metal); cofre.position.set(1.5, 0.85, -zp + st.porta * 0.75); sombra(cofre); g.add(cofre);
      const roda = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 10, 32), neon(cor, 2.5)); roda.position.set(1.5, 0.95, -zp + st.porta * 1.32); if (st.porta < 0) roda.rotation.y = Math.PI; g.add(roda); g.userData.roda = roda;
      const laser = new THREE.Mesh(new THREE.BoxGeometry(st.w - 0.3, 0.015, 0.015), neon(0xff3040, 4)); laser.position.set(0, 0.9, 0); g.add(laser); g.userData.laser = laser;
    }
    if (st.mob === 'antena') {
      const mastro = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.2, 10), M.metal); mastro.position.set(1.6, 1.1, 0); g.add(mastro);
      const prato = new THREE.Mesh(new THREE.SphereGeometry(0.7, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2.8), new THREE.MeshStandardMaterial({ color: 0xb9c6dc, metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide }));
      prato.rotation.x = -Math.PI / 2.6; prato.position.set(1.6, 2.2, 0); sombra(prato); g.add(prato); g.userData.prato = prato;
    }
    if (st.mob === 'biblioteca') {
      for (let i = 0; i < 3; i++) {
        const est = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.4), M.ripa); est.position.set(-1.9 + i * 1.9, 1.1, -zp + st.porta * 0.3); sombra(est); g.add(est);
        for (let k = 0; k < 4; k++) { const livro = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.32, 0.3), new THREE.MeshStandardMaterial({ color: [0x5b3a29, 0x2c4a6b, 0x6b5a2c, 0x3b2c5b][(i + k) % 4], roughness: 0.7 })); livro.position.set(-1.9 + i * 1.9, 0.35 + k * 0.5, -zp + st.porta * 0.36); g.add(livro); }
      }
      const mr = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.07, 48), M.tampo); mr.position.set(0, 0.76, st.porta * 0.3); sombra(mr); g.add(mr);
      const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 0.74, 16), M.mesa); pe.position.set(0, 0.37, st.porta * 0.3); g.add(pe);
      for (let k = 0; k < 5; k++) { const an = k / 5 * Math.PI * 2; const c = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.45), M.cadeira); c.position.set(Math.cos(an) * 1.55, 0.25, st.porta * 0.3 + Math.sin(an) * 1.55); sombra(c); g.add(c); }
      lugares.push(new THREE.Vector3(st.x - 1.6, 0, st.z + st.porta * 0.3));
    }
    if (st.mob === 'servidores') { for (let i = 0; i < 5; i++) rack(g, -2.2 + i * 1.1, -zp + st.porta * 0.8); }
    planta(g, hw - 0.5, zp - st.porta * 0.5);
    setores[id] = { g, luz, lum, st, lugares, cor };
  }
  // ── comando central: plataforma, mesa holográfica e o anel dos blocos da matriz
  const cmd = new THREE.Group(); cmd.position.set(COMANDO.x, 0, COMANDO.z); cena.add(cmd);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(COMANDO.r, COMANDO.r + 0.15, 0.3, 64), M.laje); base.position.y = 0.15; base.receiveShadow = true; cmd.add(base);
  const aro = new THREE.Mesh(new THREE.TorusGeometry(COMANDO.r + 0.02, 0.035, 8, 128), neon(0xffc94d, 2.2)); aro.rotation.x = Math.PI / 2; aro.position.y = 0.31; cmd.add(aro);
  const mesaH = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.9, 48), M.mesa); mesaH.position.y = 0.75; sombra(mesaH); cmd.add(mesaH);
  const topoH = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.04, 48), neon(0x48e5ff, 1.2)); topoH.position.y = 1.22; cmd.add(topoH);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.3, 1.8, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x48e5ff, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  cone.position.y = 2.15; cmd.add(cone);
  const holo = new THREE.Group(); holo.position.y = 2.3; cmd.add(holo);
  function montarHolo() {
    holo.children.forEach(o => { o.geometry?.dispose(); o.material?.dispose(); }); holo.clear();
    const bl = (S?.matriz?.blocos || []).filter(b => (b.peso || 0) > 0);
    const tot = bl.reduce((s, b) => s + b.peso, 0) || 1, CORB = { caixa: 0x9fb4d6, bancos: 0x48e5ff, energia: 0xffb347, fiis: 0x3fdc7a, crescimento: 0xc792ff };
    let a0 = 0;
    for (const b of bl) { const ang = b.peso / tot * Math.PI * 2; const seg = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 10, 48, Math.max(0.05, ang - 0.04)), neon(CORB[b.id] ?? 0x48e5ff, 2.6)); seg.rotation.z = a0; holo.add(seg); a0 += ang; }
    holo.add(new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.012, 6, 96), neon(0x48e5ff, 2)));
    holo.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffc94d, emissiveIntensity: 2.5, wireframe: true })));
  }
  montarHolo();
  const luzCmd = new THREE.PointLight(0x48e5ff, 14, 10, 1.5); luzCmd.position.set(0, 3, 0); cmd.add(luzCmd);
  const vaga = (id) => { const i = ORDEM.indexOf(id); const an = Math.PI * 0.2 + (i / (ORDEM.length - 1)) * Math.PI * 1.6; return new THREE.Vector3(COMANDO.x + Math.sin(an) * 2.1, 0.3, COMANDO.z - Math.cos(an) * 2.1); };

  // ── agentes: silhuetas humanas animadas (carregadas do modelo)
  const atores = {}; const misturadores = []; const alvosClique = [];
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load('/modelos/agente.glb', (gltf) => {
    if (!rodando) return;
    const clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
    const criar = (id, pos, cor, chefe, comCracha = true) => {
      const obj = clonarEsqueleto(gltf.scene);
      obj.traverse(n => {
        if (!n.isMesh) return;
        n.castShadow = true; n.receiveShadow = false; n.frustumCulled = false;
        // uniforme de agente secreto: corpo escuro acetinado; articulações acendem na cor do agente
        n.material = /Joints/i.test(n.name)
          ? new THREE.MeshStandardMaterial({ color: 0x0a0d12, emissive: new THREE.Color(cor), emissiveIntensity: chefe ? 1.6 : 1.1, roughness: 0.4, metalness: 0.5 })
          : new THREE.MeshStandardMaterial({ color: chefe ? 0x2a2820 : 0x1b212b, roughness: 0.3, metalness: 0.7, envMapIntensity: 2.2 });
      });
      const cabeca = obj.getObjectByName('mixamorigHead');
      if (cabeca) {   // óculos escuros com visor de neon e ponto de escuta
        const esc = 1 / (cabeca.getWorldScale(new THREE.Vector3()).x || 1);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.15 * esc, 0.035 * esc, 0.04 * esc), neon(chefe ? 0xffc94d : cor, 3)); visor.position.set(0, 0.09 * esc, 0.095 * esc); cabeca.add(visor);
        const fone = new THREE.Mesh(new THREE.SphereGeometry(0.016 * esc, 10, 8), neon(cor, 2.5)); fone.position.set(0.085 * esc, 0.06 * esc, 0.01 * esc); cabeca.add(fone);
      }
      obj.position.copy(pos); if (chefe) obj.scale.multiplyScalar(1.08);
      cena.add(obj);
      const mix = new THREE.AnimationMixer(obj); misturadores.push(mix);
      const acoes = Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, mix.clipAction(c)]));
      acoes.idle?.play(); acoes.idle && (acoes.idle.time = Math.random() * 2);
      const tex = canvasTex(512, 96, (c, w, h, st, at) => cracha(c, w, h, mapa()[id], st ?? mapa()[id]?.status, at));
      const cr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
      cr.scale.set(2.2, 0.41, 1); cr.renderOrder = 20; cr.visible = comCracha; cena.add(cr);
      if (comCracha) { const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.2, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 1.1; hit.userData.id = id; obj.add(hit); alvosClique.push(hit); }
      return { id, obj, mix, acoes, atual: 'idle', cr, tex, casa: pos.clone(), rota: [], vel: 1.7, aoChegar: null };
    };
    for (const id of ORDEM) {
      const st = setores[id], a = mapa()[id]; if (!st) continue;
      const lugar = st.lugares[0] || new THREE.Vector3(st.st.x, 0, st.st.z);
      const at = criar(id, lugar, a?.cor || '#48e5ff', false);
      at.olharCasa = st.st.mob === 'biblioteca' ? new THREE.Vector3(st.st.x, 0, lugar.z) : new THREE.Vector3(lugar.x, 0, lugar.z - st.st.porta * 3);
      at.obj.lookAt(at.olharCasa); atores[id] = at;
    }
    const chefe = criar('manuel', new THREE.Vector3(COMANDO.x, 0.3, COMANDO.z + 1.75), mapa().manuel?.cor || '#e6f1ff', true);
    chefe.olharCasa = new THREE.Vector3(COMANDO.x, 0.3, COMANDO.z); chefe.obj.lookAt(chefe.olharCasa); atores.manuel = chefe;
    // seguranças de ronda pelo corredor
    [[-15.5, -0.3], [15.5, -0.3]].forEach(([x, z], k) => { const g2 = criar(`ronda${k}`, new THREE.Vector3(x, 0, z), '#ff3040', false, false); g2.ronda = true; g2.vel = 1.15; atores[`ronda${k}`] = g2; });
    carregando.remove();
  }, undefined, () => { carregando.textContent = 'Agentes indisponíveis: mostrando a base sem eles.'; setTimeout(() => carregando.remove(), 3500); });

  function trocar(at, nome, dur = 0.35) {
    if (!at || at.atual === nome || !at.acoes[nome]) return;
    const de = at.acoes[at.atual], para = at.acoes[nome];
    para.reset().setEffectiveWeight(1).fadeIn(dur).play(); de?.fadeOut(dur); at.atual = nome;
  }
  function uma(at, nome, depois = 'idle') {   // animação uma vez (concordar, balançar a cabeça)
    const a = at?.acoes[nome]; if (!a) return Promise.resolve();
    return new Promise(res => {
      a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; at.atual = '_'; trocar(at, nome, 0.25);
      const fim = (e) => { if (e.action !== a) return; at.mix.removeEventListener('finished', fim); trocar(at, depois, 0.3); res(); };
      at.mix.addEventListener('finished', fim);
      setTimeout(() => { at.mix.removeEventListener('finished', fim); if (at.atual === nome) trocar(at, depois, 0.3); res(); }, 4000);
    });
  }
  function andar(at, pontos) { return new Promise(res => { at.rota = pontos.map(p => p.clone()); at.aoChegar = res; trocar(at, 'walk'); }); }
  const porta = (id) => { const st = SETOR[id]; return new THREE.Vector3(st.x, 0, st.z + st.porta * (st.d / 2 + 0.5)); };
  const corredorDe = (p) => new THREE.Vector3(p.x, 0, COMANDO.z + Math.sign(p.z - COMANDO.z) * 1.1);

  // ── pulsos de relatório e balões
  const pulsos = []; const geoP = new THREE.SphereGeometry(0.14, 16, 12);
  function pulso(de, cor, aoChegar) {
    const para = new THREE.Vector3(COMANDO.x, 2.3, COMANDO.z), meio = de.clone().lerp(para, 0.5); meio.y += 2.2;
    const m = new THREE.Mesh(geoP, neon(cor, 5)); cena.add(m);
    pulsos.push({ m, curva: new THREE.QuadraticBezierCurve3(de.clone(), meio, para), t: 0, dur: reduzir ? 0.01 : 0.9, aoChegar });
  }
  const falas = {};
  function falar(id, texto, ms = 4200) {
    let el = falas[id]?.el; if (!el) { el = document.createElement('div'); el.className = 'q3-bolha'; bolhas.appendChild(el); }
    el.textContent = texto; el.style.setProperty('--cor', mapa()[id]?.cor || '#48e5ff'); el.hidden = false; falas[id] = { el, ate: performance.now() + ms };
  }
  const proj = new THREE.Vector3();
  function posicionarFalas(agora) {
    const w = cv.clientWidth, h = cv.clientHeight;
    for (const [id, f] of Object.entries(falas)) {
      const at = atores[id]; if (agora > f.ate || !at) { f.el.hidden = true; continue; }
      proj.copy(at.obj.position); proj.y += 2.9; proj.project(cam);
      f.el.style.left = ((proj.x + 1) / 2 * w) + 'px'; f.el.style.top = ((1 - proj.y) / 2 * h) + 'px';
    }
  }
  function repintar(id, ativo = false) { const at = atores[id]; if (at) at.tex.userData.redesenhar(mapa()[id]?.status, ativo); }

  // ── turno: cada agente trabalha, anda até o comando, entrega e volta
  const espera = (ms) => new Promise(r => setTimeout(r, reduzir ? Math.min(ms, 120) : ms));
  async function entregar(id) {
    const at = atores[id], st = setores[id], a = mapa()[id];
    st.luz.intensity = 18; repintar(id, true); opts.onEtapa?.(id, 'trabalhando');
    if (a) falar(id, a.linha.length > 64 ? a.linha.slice(0, 62) + '…' : a.linha, 3200);
    await espera(900);
    if (at && !reduzir) {
      const v = vaga(id), pt = porta(id);
      await andar(at, [pt, corredorDe(pt), v]);
      at.obj.lookAt(COMANDO.x, at.obj.position.y, COMANDO.z);
      const de = at.obj.position.clone(); de.y += 1.5;
      await new Promise(res => pulso(de, a?.cor || '#48e5ff', res));
      const chefe = atores.manuel; if (chefe) chefe.obj.lookAt(at.obj.position.x, chefe.obj.position.y, at.obj.position.z);
      await uma(at, a?.status === 'alerta' ? 'headShake' : 'agree');
      andar(at, [corredorDe(pt), pt, at.casa]).then(() => { at.obj.lookAt(at.olharCasa); trocar(at, 'idle'); });
    } else {
      const de = at ? at.obj.position.clone().setY(1.5) : new THREE.Vector3(st.st.x, 1.5, st.st.z);
      await new Promise(res => pulso(de, a?.cor || '#48e5ff', res));
    }
    st.luz.intensity = 9; repintar(id, false); opts.onEtapa?.(id, 'feito'); opts.onRelatorio?.(mapa()[id]);
  }
  async function turno() {
    if (emTurno || !rodando) return; emTurno = true; ultimoTurno = performance.now(); turnoN++;
    opts.onTurno?.(turnoN);
    await opts.onColeta?.();
    for (const id of ORDEM) { if (!rodando) return; await entregar(id); }
    const ch = atores.manuel; opts.onEtapa?.('manuel', 'trabalhando'); repintar('manuel', true);
    if (ch) { ch.obj.lookAt(ch.olharCasa); await uma(ch, 'agree'); } else await espera(900);
    const mm = mapa().manuel; if (mm) falar('manuel', mm.linha, 5200);
    repintar('manuel', false); opts.onEtapa?.('manuel', 'feito'); opts.onRelatorio?.(mm);
    texTelao.userData.redesenhar(); emTurno = false;
  }

  // ── toque e câmera
  const ray = new THREE.Raycaster(), ponteiro = new THREE.Vector2(); let abaixo = null;
  const alvoEm = (e) => { const r = cv.getBoundingClientRect(); ponteiro.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ponteiro, cam); return ray.intersectObjects(alvosClique, false)[0]?.object.userData.id; };
  cv.addEventListener('pointerdown', (e) => { abaixo = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointerup', (e) => { if (abaixo && Math.hypot(e.clientX - abaixo.x, e.clientY - abaixo.y) < 6) { const id = alvoEm(e); if (id) opts.onAgente?.(id); } });
  cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') cv.style.cursor = alvoEm(e) ? 'pointer' : 'grab'; });
  const girar = (ang) => { const v = cam.position.clone().sub(ctl.target); v.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang); cam.position.copy(ctl.target.clone().add(v)); };
  const aproximar = (f) => { const v = cam.position.clone().sub(ctl.target).multiplyScalar(f); if (v.length() > ctl.minDistance && v.length() < ctl.maxDistance) cam.position.copy(ctl.target.clone().add(v)); };
  let casaAtual = CASA.clone();
  host.querySelector('.q3-ctrl').addEventListener('click', (e) => {
    const c = e.target.closest('[data-c]')?.dataset.c;
    if (c === 'mais') aproximar(0.82); if (c === 'menos') aproximar(1.22);
    if (c === 'esq') girar(Math.PI / 10); if (c === 'dir') girar(-Math.PI / 10);
    if (c === 'centro') { ctl.target.copy(ALVO); cam.position.copy(casaAtual); }
  });

  // ── tamanho: enquadra o andar inteiro
  const ro = new ResizeObserver(() => {
    const w = host.clientWidth || 600, retrato = w < 640, h = Math.max(340, Math.round(w * (retrato ? 1.35 : 0.56)));
    host.querySelector('.q3-palco').style.height = h + 'px';
    renderer.setSize(w, h, false); cv.style.width = w + 'px'; cv.style.height = h + 'px';
    composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2);
    cam.aspect = w / h;
    const meiaLarg = retrato ? 12.5 : 16.8, meiaAlt = retrato ? 16 : 9.5;   // no telemóvel a base é vista de lado: o corredor corre na vertical
    const vFov = THREE.MathUtils.degToRad(cam.fov), hFov = 2 * Math.atan(Math.tan(vFov / 2) * cam.aspect);
    const dist = Math.max(meiaLarg / Math.tan(hFov / 2), meiaAlt / Math.tan(vFov / 2)) * 1.02;
    casaAtual = (retrato ? CASA_RETRATO : CASA).clone().normalize().multiplyScalar(dist).add(ALVO);
    if (cam.userData.enquadrado !== retrato) { cam.position.copy(casaAtual); ctl.target.copy(ALVO); cam.userData.enquadrado = retrato; }
    cam.updateProjectionMatrix();
  });
  ro.observe(host);

  // ── laço
  const relogio = new THREE.Clock(); let tTela = 0;
  const eixoY = new THREE.Vector3(0, 1, 0), qTmp = new THREE.Quaternion();
  function quadro() {
    if (!rodando) return;
    const dt = Math.min(0.05, relogio.getDelta()), t = relogio.elapsedTime, agora = performance.now();
    for (const mix of misturadores) mix.update(dt);
    for (const at of Object.values(atores)) {
      at.cr.position.set(at.obj.position.x, at.obj.position.y + 2.35, at.obj.position.z);
      if (at.ronda && !at.rota.length && !reduzir) { at.rota = [new THREE.Vector3(at.obj.position.x < 0 ? 15.5 : -15.5, 0, at.obj.position.z)]; trocar(at, 'walk'); }
      if (!at.rota.length) continue;
      const p = at.rota[0], pos = at.obj.position, dx = p.x - pos.x, dz = p.z - pos.z, dist = Math.hypot(dx, dz), passo = at.vel * dt;
      if (dist <= passo) { pos.x = p.x; pos.z = p.z; at.rota.shift(); if (!at.rota.length) { pos.y = p.y; if (!at.ronda) trocar(at, 'idle'); const f = at.aoChegar; at.aoChegar = null; f?.(); } continue; }
      pos.x += dx / dist * passo; pos.z += dz / dist * passo;
      pos.y = Math.hypot(pos.x - COMANDO.x, pos.z - COMANDO.z) < COMANDO.r + 0.1 ? 0.3 : 0;   // sobe na plataforma
      qTmp.setFromAxisAngle(eixoY, Math.atan2(dx, dz)); at.obj.quaternion.slerp(qTmp, Math.min(1, dt * 10));
    }
    holo.rotation.y += dt * 0.6; holo.rotation.x = Math.sin(t * 0.4) * 0.25 + 0.5; cone.material.opacity = 0.07 + Math.sin(t * 2) * 0.02;
    for (const s of Object.values(setores)) {
      if (s.g.userData.prato && !reduzir) s.g.userData.prato.rotation.z = Math.sin(t * 0.4) * 0.5;
      if (s.g.userData.laser && !reduzir) s.g.userData.laser.position.z = Math.sin(t * 1.3) * (s.st.d / 2 - 0.3);
      if (s.g.userData.roda) s.g.userData.roda.rotation.z = t * 0.6;
    }
    if (!reduzir) leds.forEach((l, i) => { l.material.emissiveIntensity = (Math.sin(t * (3 + (i % 5)) + i) > 0.2) ? 3 : 0.3; });
    for (let i = pulsos.length - 1; i >= 0; i--) { const p = pulsos[i]; p.t += dt / p.dur; p.m.position.copy(p.curva.getPoint(Math.min(1, p.t))); if (p.t >= 1) { cena.remove(p.m); p.m.material.dispose(); pulsos.splice(i, 1); p.aoChegar?.(); } }
    if (t - tTela > 3) { tTela = t; for (const x of telas) x.tex.userData.redesenhar(t); }
    ctl.update(); composer.render(); posicionarFalas(agora);
    if (!emTurno && agora - ultimoTurno > 150000 && document.visibilityState === 'visible') turno();
    raf = requestAnimationFrame(quadro);
  }
  raf = requestAnimationFrame(quadro);
  const vis = () => { cancelAnimationFrame(raf); if (document.visibilityState === 'visible' && rodando) { relogio.getDelta(); raf = requestAnimationFrame(quadro); } };
  document.addEventListener('visibilitychange', vis);
  setTimeout(turno, 3000);

  function parar() {
    rodando = false; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis); ctl.dispose();
    cena.traverse(o => { o.geometry?.dispose?.(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach(m => { m.map?.dispose?.(); m.dispose?.(); }); });
    composer.dispose?.(); pmrem.dispose(); renderer.dispose();
  }
  return {
    atualizar(novoS, _live, novosAg) {
      if (novoS) S = novoS; if (novosAg) AG = novosAg;
      for (const id of Object.keys(atores)) if (!id.startsWith('ronda')) repintar(id);
      texTelao.userData.redesenhar(); montarHolo(); for (const x of telas) x.tex.userData.redesenhar();
    },
    turno: () => { if (!emTurno) turno(); },
    falar: (id, texto, ms) => falar(id, texto, ms),
    emTurno: () => emTurno,
    parar,
  };
}
