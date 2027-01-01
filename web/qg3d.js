// QG 3D: o quartel-general do INSA em vista isométrica. Cada agente tem o seu setor envidraçado,
// com a luz da sua cor; o M.A.N.U.E.L. ocupa o palco central. Em cada turno a esteira real do app roda:
// cada agente trabalha no seu setor e envia o relatório (um pulso de luz) ao palco do chefe.
// Mesma interface do escritório em pixel art (montarEscritorio), para o app trocar um pelo outro.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const ORDEM = ['correspondente', 'batedor', 'intendente', 'inspetor', 'sentinela', 'escrivao', 'conselho'];
// setores: centro (x, z), tamanho (w, d) e o que tem dentro
const SETOR = {
  escrivao:       { x: -8.6, z: -2.6, w: 4.2, d: 3.8, mob: 'mesas' },
  correspondente: { x: -8.6, z: 2.6,  w: 4.2, d: 3.8, mob: 'antena' },
  batedor:        { x: -3.9, z: -3.6, w: 4.2, d: 3.2, mob: 'telas' },
  intendente:     { x: -3.9, z: 3.6,  w: 4.2, d: 3.2, mob: 'mesas' },
  inspetor:       { x: 3.9,  z: -3.6, w: 4.2, d: 3.2, mob: 'mesas' },
  sentinela:      { x: 3.9,  z: 3.6,  w: 4.2, d: 3.2, mob: 'cofre' },
  conselho:       { x: 8.6,  z: 0,    w: 4.2, d: 9.0, mob: 'biblioteca' },
  manuel:         { x: 0,    z: 0,    w: 4.6, d: 4.6, mob: 'palco' },
};
const COR_ST = { ok: '#3fdc7a', atencao: '#ffb347', alerta: '#ff5a5a', off: '#5a6475' };
const INICIAIS = { batedor: 'BT', intendente: 'IN', inspetor: 'IS', sentinela: 'SN', escrivao: 'ES', correspondente: 'CR', conselho: 'CO', manuel: 'M' };

export function suporta3D() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
}

// selo do agente: círculo com a cor, as iniciais, o anel de status e a luz de status
function texturaSelo(a, status, ativo) {
  const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const c = cv.getContext('2d'), cor = a.cor || '#48e5ff';
  const g = c.createRadialGradient(s / 2, s * .42, s * .05, s / 2, s / 2, s * .42);
  g.addColorStop(0, '#22344d'); g.addColorStop(1, '#070d18');
  c.beginPath(); c.arc(s / 2, s / 2, s * .4, 0, Math.PI * 2); c.fillStyle = g; c.fill();
  c.lineWidth = ativo ? 16 : 10; c.strokeStyle = cor; c.shadowColor = cor; c.shadowBlur = ativo ? 40 : 22; c.stroke(); c.shadowBlur = 0;
  c.fillStyle = cor; c.font = `700 ${a.id === 'manuel' ? 96 : 76}px Rajdhani, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(INICIAIS[a.id] || a.nome.slice(0, 2).toUpperCase(), s / 2, s / 2 + 6);
  if (a.id === 'manuel') {   // coroa do chefe
    c.fillStyle = '#ffd34d'; c.beginPath(); const y = s * .07, w = s * .3, x = s / 2 - w / 2;
    c.moveTo(x, y + 34); c.lineTo(x + 4, y + 6); c.lineTo(x + w * .3, y + 22); c.lineTo(s / 2, y); c.lineTo(x + w * .7, y + 22); c.lineTo(x + w - 4, y + 6); c.lineTo(x + w, y + 34); c.closePath(); c.fill();
  }
  c.beginPath(); c.arc(s * .8, s * .2, s * .075, 0, Math.PI * 2); c.fillStyle = COR_ST[status] || COR_ST.off; c.fill();
  c.lineWidth = 6; c.strokeStyle = '#050a14'; c.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function texturaTexto(txt, { cor = '#cfe3ff', tam = 44, peso = 600, larg = 512, alt = 96 } = {}) {
  const cv = document.createElement('canvas'); cv.width = larg; cv.height = alt;
  const c = cv.getContext('2d'); c.font = `${peso} ${tam}px Rajdhani, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = cor; c.shadowColor = cor; c.shadowBlur = 12; c.fillText(txt, larg / 2, alt / 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function montarQG3D(host, opts) {
  let S = opts.S, AG = opts.agentes, rodando = true, raf = 0, emTurno = false, turnoN = 0, ultimoTurno = 0;
  const mapa = () => Object.fromEntries(AG.map(a => [a.id, a]));
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fraco = (navigator.hardwareConcurrency || 4) <= 4 || /Android|iPhone/i.test(navigator.userAgent);

  host.innerHTML = `<div class="q3-palco"><canvas class="q3-cv" aria-label="Quartel-general em 3D: toque num agente para ver o relatório"></canvas>
    <div class="q3-bolhas"></div>
    <div class="q3-ctrl" role="toolbar" aria-label="Câmera">
      <button type="button" data-c="mais" aria-label="Aproximar">＋</button><button type="button" data-c="menos" aria-label="Afastar">－</button>
      <button type="button" data-c="esq" aria-label="Girar para a esquerda">⟲</button><button type="button" data-c="dir" aria-label="Girar para a direita">⟳</button>
      <button type="button" data-c="centro" aria-label="Centralizar">◎</button></div></div>`;
  const cv = host.querySelector('canvas'), bolhas = host.querySelector('.q3-bolhas');

  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !fraco, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, fraco ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const cena = new THREE.Scene();
  cena.fog = new THREE.Fog(0x03070f, 40, 90);

  // câmera isométrica
  const cam = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 200);
  const CASA = new THREE.Vector3(7, 17, 21);
  cam.position.copy(CASA); cam.lookAt(0, 0, 0);
  const ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.minZoom = 0.4; ctl.maxZoom = 3.2;
  ctl.minPolarAngle = Math.PI * 0.16; ctl.maxPolarAngle = Math.PI * 0.36; ctl.screenSpacePanning = true; ctl.target.set(0.6, 0, 0.8); cam.lookAt(ctl.target);

  // luz
  cena.add(new THREE.HemisphereLight(0x9fc2ff, 0x0a0f18, 1.1));
  cena.add(new THREE.AmbientLight(0x2a3a55, 0.9));
  const sol = new THREE.DirectionalLight(0xdfe9ff, 1.1); sol.position.set(-6, 14, 8); cena.add(sol);

  // chão: piso escuro com grade de circuito
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x050a12, roughness: 0.9, metalness: 0.1 }));
  piso.rotation.x = -Math.PI / 2; piso.position.y = -0.02; cena.add(piso);
  const grade = new THREE.GridHelper(120, 60, 0x123049, 0x0b1a2a); grade.material.transparent = true; grade.material.opacity = 0.45; cena.add(grade);
  // laje do QG
  const laje = new THREE.Mesh(new THREE.BoxGeometry(23.4, 0.3, 11.6), new THREE.MeshStandardMaterial({ color: 0x0a121e, roughness: 0.35, metalness: 0.5 }));
  laje.position.y = 0.15; cena.add(laje);
  const borda = new THREE.LineSegments(new THREE.EdgesGeometry(laje.geometry), new THREE.LineBasicMaterial({ color: 0x1f4d6e, transparent: true, opacity: 0.8 }));
  borda.position.copy(laje.position); cena.add(borda);

  // parede do fundo com ripas e o letreiro
  const fundo = new THREE.Group(); fundo.position.set(0, 0.3, -5.95); cena.add(fundo);
  const ripaM = new THREE.MeshStandardMaterial({ color: 0x3b2b20, roughness: 0.7, emissive: 0x120c08, emissiveIntensity: 1 });
  const ripas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 3.4, 0.12), ripaM, 110);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 110; i++) { m4.makeTranslation(-11.6 + i * 0.212, 1.7, 0); ripas.setMatrixAt(i, m4); }
  fundo.add(ripas);
  const luzFundo = new THREE.PointLight(0x7fb6ff, 8, 14, 1.5); luzFundo.position.set(0, 2.4, 2); fundo.add(luzFundo);
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.35), new THREE.MeshBasicMaterial({ map: texturaTexto('INSA · QG', { cor: '#e6f1ff', tam: 110, peso: 700, larg: 1024, alt: 192 }), transparent: true }));
  placa.position.set(0, 2.3, 0.1); fundo.add(placa);
  const sub = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.4), new THREE.MeshBasicMaterial({ map: texturaTexto('QUARTEL-GENERAL DO EXÉRCITO DE DIVIDENDOS', { cor: '#7fb6ff', tam: 30, larg: 1024, alt: 80 }), transparent: true }));
  sub.position.set(0, 1.45, 0.1); fundo.add(sub);

  // materiais comuns
  const vidro = (cor) => new THREE.MeshPhysicalMaterial({ color: cor, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
  const mesaM = new THREE.MeshStandardMaterial({ color: 0x4a5468, roughness: 0.45, metalness: 0.3 });
  const cadeiraM = new THREE.MeshStandardMaterial({ color: 0x222b3a, roughness: 0.6 });

  const setores = {};
  const telas = [];   // monitores que piscam
  function mesa(g, x, z, cor, rot = 0) {
    const m = new THREE.Group(); m.position.set(x, 0, z); m.rotation.y = rot; g.add(m);
    const tampo = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.7), mesaM); tampo.position.y = 0.75; m.add(tampo);
    const pe = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 0.05), mesaM); pe.position.set(0, 0.38, -0.3); m.add(pe);
    const telaM = new THREE.MeshBasicMaterial({ color: cor }); telaM.color.multiplyScalar(0.8);
    for (const dx of [-0.36, 0.36]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.03), telaM); t.position.set(dx, 1.05, -0.22); t.rotation.x = -0.08; m.add(t); }
    telas.push(telaM);
    const cad = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), cadeiraM); cad.position.set(0, 0.35, 0.55); m.add(cad);
    const enc = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.08), cadeiraM); enc.position.set(0, 0.85, 0.8); m.add(enc);
  }
  for (const [id, st] of Object.entries(SETOR)) {
    const a = mapa()[id] || { cor: '#48e5ff', nome: id, id };
    const cor = new THREE.Color(a.cor);
    const g = new THREE.Group(); g.position.set(st.x, 0.3, st.z); cena.add(g);
    // piso do setor com brilho da cor
    if (st.mob === 'palco') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.35, 0.32, 48), new THREE.MeshStandardMaterial({ color: 0x141c2b, roughness: 0.3, metalness: 0.6 }));
      base.position.y = 0.16; g.add(base);
      const aro = new THREE.Mesh(new THREE.TorusGeometry(2.28, 0.03, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
      aro.rotation.x = Math.PI / 2; aro.position.y = 0.33; g.add(aro);
      const aro2 = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.02, 8, 96), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.6 }));
      aro2.rotation.x = Math.PI / 2; aro2.position.y = 0.34; g.add(aro2);
      mesa(g, 0, -0.3, a.cor);
      g.children.at(-1).position.y = 0.32;
    } else {
      const chao = new THREE.Mesh(new THREE.BoxGeometry(st.w, 0.06, st.d), new THREE.MeshStandardMaterial({ color: 0x0b1320, roughness: 0.4, metalness: 0.4, emissive: cor, emissiveIntensity: 0.13 }));
      chao.position.y = 0.03; g.add(chao);
      const contorno = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(st.w, 1.6, st.d)), new THREE.LineBasicMaterial({ color: cor, transparent: true, opacity: 0.55 }));
      contorno.position.y = 0.8; g.add(contorno);
      // vidro: fundo e laterais
      const altV = 1.6;
      const fundoV = new THREE.Mesh(new THREE.PlaneGeometry(st.w, altV), vidro(cor)); fundoV.position.set(0, altV / 2, -st.d / 2); g.add(fundoV);
      const lado = new THREE.Mesh(new THREE.PlaneGeometry(st.d, altV), vidro(cor)); lado.rotation.y = Math.PI / 2; lado.position.set(st.x < 0 ? -st.w / 2 : st.w / 2, altV / 2, 0); g.add(lado);
      if (st.mob === 'mesas' || st.mob === 'telas') { mesa(g, -0.95, -0.35, a.cor); mesa(g, 0.95, -0.35, a.cor); }
      if (st.mob === 'telas') {   // parede de telas do radar
        const pm = new THREE.MeshBasicMaterial({ color: cor }); telas.push(pm);
        for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.5), pm); t.position.set(-1.4 + i * 0.93, 1.25, -st.d / 2 + 0.05); g.add(t); }
      }
      if (st.mob === 'antena') {
        mesa(g, -0.8, -0.4, a.cor);
        const mastro = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.8, 8), mesaM); mastro.position.set(1.2, 0.9, 0.2); g.add(mastro);
        const prato = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.6), new THREE.MeshStandardMaterial({ color: 0x9fb4d6, metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide }));
        prato.rotation.x = -Math.PI / 3; prato.position.set(1.2, 1.8, 0.2); g.add(prato); g.userData.prato = prato;
      }
      if (st.mob === 'cofre') {
        mesa(g, -0.9, -0.4, a.cor);
        const cofre = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 0.9), new THREE.MeshStandardMaterial({ color: 0x3a4252, metalness: 0.8, roughness: 0.35 })); cofre.position.set(1.1, 0.68, -0.6); g.add(cofre);
        const roda = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 24), new THREE.MeshBasicMaterial({ color: cor })); roda.position.set(1.1, 0.75, -0.14); g.add(roda);
      }
      if (st.mob === 'biblioteca') {
        const estM = new THREE.MeshStandardMaterial({ color: 0x2b1f16, roughness: 0.8 });
        for (let i = 0; i < 4; i++) {
          const est = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.5, 1.8), estM); est.position.set(1.7, 0.75, -3.4 + i * 2.2); g.add(est);
          const lom = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.18 })); lom.rotation.y = -Math.PI / 2; lom.position.set(1.49, 0.8, -3.4 + i * 2.2); g.add(lom);
        }
        const mr = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 40), mesaM); mr.position.set(-0.4, 0.75, 0); g.add(mr);
        for (let k = 0; k < 6; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.4), cadeiraM); const an = k / 6 * Math.PI * 2; c.position.set(-0.4 + Math.cos(an) * 1.5, 0.3, Math.sin(an) * 1.5); g.add(c); }
      }
    }
    // luz da cor do setor
    if (!fraco || st.mob === 'palco') { const luz = new THREE.PointLight(cor, st.mob === 'palco' ? 6 : 3.2, 6.5, 1.8); luz.position.set(0, 2.2, 0); g.add(luz); g.userData.luz = luz; }
    // selo flutuante do agente e o nome
    const selo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaSelo(a, a.status, false), transparent: true, depthTest: false }));
    const alto = st.mob === 'palco' ? 2.9 : 2.5;
    selo.scale.set(1.6, 1.6, 1); selo.position.set(0, alto, st.mob === 'biblioteca' ? 0 : 0.2); selo.renderOrder = 10; selo.userData.id = id; g.add(selo);
    const nome = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaTexto(a.nome, { cor: a.cor, tam: 52, peso: 700 }), transparent: true, depthTest: false }));
    nome.scale.set(3.2, 0.6, 1); nome.position.set(0, alto - 1.15, selo.position.z); nome.renderOrder = 10; g.add(nome);
    setores[id] = { g, selo, nome, alto, base: selo.position.clone(), status: a.status, ativo: false, pulso: 0 };
  }

  // pulsos de relatório: do setor até o palco do chefe
  const pulsos = [];
  const geoP = new THREE.SphereGeometry(0.13, 16, 12);
  function enviarPulso(id, aoChegar) {
    const a = mapa()[id]; const s = setores[id], alvo = setores.manuel;
    const de = new THREE.Vector3(); s.selo.getWorldPosition(de);
    const para = new THREE.Vector3(); alvo.selo.getWorldPosition(para);
    const meio = de.clone().lerp(para, 0.5); meio.y += 3;
    const curva = new THREE.QuadraticBezierCurve3(de, meio, para);
    const m = new THREE.Mesh(geoP, new THREE.MeshBasicMaterial({ color: a?.cor || '#48e5ff' }));
    const rastro = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curva.getPoints(40)), new THREE.LineBasicMaterial({ color: a?.cor || '#48e5ff', transparent: true, opacity: 0.35 }));
    cena.add(m, rastro);
    pulsos.push({ m, rastro, curva, t: 0, dur: reduzir ? 0.01 : 1.1, aoChegar });
  }

  // clique/toque nos selos
  const ray = new THREE.Raycaster(), ponteiro = new THREE.Vector2();
  let abaixo = null;
  cv.addEventListener('pointerdown', (e) => { abaixo = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointerup', (e) => {
    if (!abaixo || Math.hypot(e.clientX - abaixo.x, e.clientY - abaixo.y) > 6) return;
    const r = cv.getBoundingClientRect(); ponteiro.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ponteiro, cam);
    const hit = ray.intersectObjects(Object.values(setores).map(s => s.selo))[0];
    if (hit) opts.onAgente?.(hit.object.userData.id);
  });
  cv.addEventListener('pointermove', (e) => {
    const r = cv.getBoundingClientRect(); ponteiro.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ponteiro, cam);
    cv.style.cursor = ray.intersectObjects(Object.values(setores).map(s => s.selo)).length ? 'pointer' : 'grab';
  });

  // controles da câmera
  const girar = (ang) => { const v = cam.position.clone().sub(ctl.target); v.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang); cam.position.copy(ctl.target.clone().add(v)); };
  host.querySelector('.q3-ctrl').addEventListener('click', (e) => {
    const c = e.target.closest('[data-c]')?.dataset.c; if (!c) return;
    if (c === 'mais') cam.zoom = Math.min(ctl.maxZoom, cam.zoom * 1.2);
    if (c === 'menos') cam.zoom = Math.max(ctl.minZoom, cam.zoom / 1.2);
    if (c === 'esq') girar(Math.PI / 8); if (c === 'dir') girar(-Math.PI / 8);
    if (c === 'centro') { ctl.target.set(0.6, 0, 0.8); cam.position.copy(CASA); cam.zoom = zoomIdeal; }
    cam.updateProjectionMatrix();
  });

  // tamanho
  let zoomIdeal = 1;
  const ro = new ResizeObserver(() => {
    const w = host.clientWidth || 600, h = Math.max(320, Math.round(w * (w < 640 ? 0.9 : 0.52)));
    host.querySelector('.q3-palco').style.height = h + 'px';
    renderer.setSize(w, h, false); cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const asp = w / h, vis = 9.5;   // meia altura visível
    cam.left = -vis * asp; cam.right = vis * asp; cam.top = vis; cam.bottom = -vis;
    zoomIdeal = Math.min(1.05, vis * asp / 12.2); if (!cam.userData.z) { cam.zoom = zoomIdeal; cam.userData.z = 1; }
    cam.updateProjectionMatrix();
  });
  ro.observe(host);

  // balões de fala (HTML por cima do canvas)
  const falas = {};
  function falar(id, texto, ms = 4200) {
    let el = falas[id]?.el;
    if (!el) { el = document.createElement('div'); el.className = 'q3-bolha'; bolhas.appendChild(el); }
    el.textContent = texto; el.style.setProperty('--cor', mapa()[id]?.cor || '#48e5ff'); el.hidden = false;
    falas[id] = { el, ate: performance.now() + ms };
  }
  const proj = new THREE.Vector3();
  function posicionarFalas(agora) {
    const r = cv.getBoundingClientRect();
    for (const [id, f] of Object.entries(falas)) {
      if (agora > f.ate) { f.el.hidden = true; continue; }
      setores[id].selo.getWorldPosition(proj); proj.y += 0.9; proj.project(cam);
      f.el.style.left = ((proj.x + 1) / 2 * r.width) + 'px'; f.el.style.top = ((1 - proj.y) / 2 * r.height) + 'px';
    }
  }

  function repintar(id) {
    const s = setores[id], a = mapa()[id]; if (!s || !a) return;
    s.selo.material.map?.dispose(); s.selo.material.map = texturaSelo(a, a.status, s.ativo); s.selo.material.needsUpdate = true; s.status = a.status;
  }

  // turno: a esteira real, agente por agente, terminando no veredito do chefe
  const espera = (ms) => new Promise(r => setTimeout(r, reduzir ? Math.min(ms, 150) : ms));
  async function turno() {
    if (emTurno || !rodando) return; emTurno = true; ultimoTurno = performance.now(); turnoN++;
    opts.onTurno?.(turnoN);
    await opts.onColeta?.();
    for (const id of ORDEM) {
      if (!rodando) return;
      const s = setores[id]; s.ativo = true; repintar(id); opts.onEtapa?.(id, 'trabalhando');
      const a = mapa()[id]; if (a) falar(id, a.linha.length > 60 ? a.linha.slice(0, 58) + '…' : a.linha, 2600);
      await espera(1300);
      await new Promise(res => enviarPulso(id, res));
      s.ativo = false; repintar(id); opts.onEtapa?.(id, 'feito'); opts.onRelatorio?.(mapa()[id]);
      setores.manuel.pulso = 1;
    }
    const m = setores.manuel; m.ativo = true; repintar('manuel'); opts.onEtapa?.('manuel', 'trabalhando');
    await espera(1100);
    const mm = mapa().manuel; if (mm) falar('manuel', mm.linha, 5200);
    m.ativo = false; repintar('manuel'); opts.onEtapa?.('manuel', 'feito'); opts.onRelatorio?.(mm);
    emTurno = false;
  }

  // laço de desenho
  let antes = performance.now();
  const rel = new THREE.Clock();
  function quadro() {
    if (!rodando) return;
    const agora = performance.now(), dt = Math.min(0.05, (agora - antes) / 1000); antes = agora;
    const t = rel.getElapsedTime();
    for (const [id, s] of Object.entries(setores)) {
      const bob = reduzir ? 0 : Math.sin(t * 1.6 + s.g.position.x) * 0.08;
      s.selo.position.y = s.base.y + bob; s.nome.position.y = s.base.y - 1.15 + bob;
      const pul = s.ativo ? 1 + Math.sin(t * 9) * 0.08 : 1 + s.pulso * 0.25;
      s.selo.scale.set(1.6 * pul, 1.6 * pul, 1); s.pulso = Math.max(0, s.pulso - dt * 2.5);
      const L = s.g.userData.luz; if (L) L.intensity = (id === 'manuel' ? 6 : 3.2) * (s.ativo ? 1.9 : 1) + s.pulso * 4;
      if (s.g.userData.prato && !reduzir) s.g.userData.prato.rotation.z = Math.sin(t * 0.5) * 0.6;
    }
    if (!reduzir) telas.forEach((m, i) => { m.opacity = 1; m.color.offsetHSL(0, 0, Math.sin(t * 3 + i) * 0.0008); });
    for (let i = pulsos.length - 1; i >= 0; i--) {
      const p = pulsos[i]; p.t += dt / p.dur;
      p.m.position.copy(p.curva.getPoint(Math.min(1, p.t)));
      p.rastro.material.opacity = 0.35 * (1 - Math.min(1, p.t));
      if (p.t >= 1) { cena.remove(p.m, p.rastro); p.rastro.geometry.dispose(); p.m.material.dispose(); p.rastro.material.dispose(); pulsos.splice(i, 1); p.aoChegar?.(); }
    }
    ctl.update(); renderer.render(cena, cam); posicionarFalas(agora);
    if (!emTurno && agora - ultimoTurno > 120000 && document.visibilityState === 'visible') turno();
    raf = requestAnimationFrame(quadro);
  }
  raf = requestAnimationFrame(quadro);
  const vis = () => { if (document.visibilityState === 'visible' && rodando) { antes = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(quadro); } else cancelAnimationFrame(raf); };
  document.addEventListener('visibilitychange', vis);
  setTimeout(turno, 900);

  function parar() {
    rodando = false; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis); ctl.dispose();
    cena.traverse(o => { o.geometry?.dispose?.(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach(m => { m.map?.dispose?.(); m.dispose?.(); }); });
    renderer.dispose();
  }
  return {
    atualizar(novoS, _live, novosAg) { if (novoS) S = novoS; if (novosAg) { AG = novosAg; for (const id of Object.keys(setores)) if (mapa()[id]?.status !== setores[id].status) repintar(id); } void S; },
    turno: () => { if (!emTurno) turno(); },
    falar: (id, texto, ms) => falar(id, texto, ms),
    emTurno: () => emTurno,
    parar,
  };
}
