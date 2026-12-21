// Ouvir o Comandante e entender comandos de voz.
// Caminhos para transcrever, do melhor ao reserva:
//   1. Android (app instalado): reconhecedor nativo do telemóvel, grátis e em português.
//   2. Navegador Chrome (fora do Electron): reconhecimento de voz do próprio navegador.
//   3. Windows (Electron) e reserva geral: grava até 30 s e o Gemini transcreve (conta no uso de IA).
// Nada é gravado no razão por voz sem a confirmação: comandos de lançamento viram proposta,
// o Manuel repete o valor e só "confirmo" (ou o botão) grava.

const nativo = () => window.Capacitor?.Plugins?.SpeechRecognition ?? null;
const ehElectron = /electron/i.test(navigator.userAgent);
const webSR = () => (!ehElectron && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;

export function podeOuvir() {
  return !!(nativo() || webSR() || (navigator.mediaDevices?.getUserMedia && window.MediaRecorder));
}

/**
 * Começa a ouvir. Devolve um controle: `parar()` encerra (soltar o botão) e `texto` é uma Promise
 * com a transcrição. `aoParcial(t)` recebe o texto parcial quando o motor oferece.
 */
/** Android: garante a permissão do microfone antes de ouvir. Bloqueado de vez → erro com codigo 'mic-bloqueado'. */
export async function garantirMicrofone() {
  const P = window.Capacitor?.Plugins?.Permissoes;
  if (!P) return true;                      // navegador/PC ou APK antigo: o próprio sistema pergunta
  let e = await P.estado().catch(() => null);
  if (e?.microfone === 'granted') return true;
  e = await P.pedirMicrofone().catch(() => e);
  if (e?.microfone === 'granted') return true;
  const erro = new Error('O Android está bloqueando o microfone do INSA Command. Toque em "Abrir permissões" e ligue o Microfone.');
  erro.codigo = 'mic-bloqueado'; throw erro;
}
export const abrirAjustesApp = () => window.Capacitor?.Plugins?.Permissoes?.abrirAjustes?.();

export function ouvir({ aoParcial, api, auto = false } = {}) {
  const sr = nativo();
  if (sr) return ouvirNativo(sr, aoParcial, auto);
  const W = webSR();
  if (W) return ouvirWeb(W, aoParcial, auto);
  return ouvirGravando(api, auto);
}

function ouvirNativo(sr, aoParcial, auto) {
  let resolver, rejeitar, ultimo = '', fim = false;
  const texto = new Promise((ok, erro) => { resolver = ok; rejeitar = erro; });
  let ouvinte = null, estadoOuv = null;
  const acabar = () => { if (fim) return; fim = true; setTimeout(() => { try { ouvinte?.remove?.(); estadoOuv?.remove?.(); } catch {} resolver(ultimo.trim()); }, 300); };
  (async () => {
    try {
      await garantirMicrofone();
      const perm = await sr.checkPermissions().catch(() => ({ speechRecognition: 'prompt' }));
      if (perm.speechRecognition !== 'granted') {
        const p = await sr.requestPermissions();
        if (p.speechRecognition !== 'granted') throw new Error('Sem permissão de microfone. Libere em Configurações → Apps → INSA Command → Permissões.');
      }
      ouvinte = await sr.addListener?.('partialResults', (d) => { ultimo = d.matches?.[0] ?? ultimo; aoParcial?.(ultimo); });
      // modo automático: o próprio Android encerra no silêncio
      if (auto) estadoOuv = await sr.addListener?.('listeningState', (d) => { if (d?.status === 'stopped') acabar(); });
      const r = await sr.start({ language: 'pt-BR', maxResults: 1, partialResults: true, popup: false });
      if (r?.matches?.length) { ultimo = r.matches[0]; if (auto) acabar(); }
    } catch (e) { rejeitar(e); }
  })();
  const limite = auto ? setTimeout(() => { try { sr.stop(); } catch {} acabar(); }, 12000) : 0;
  return {
    texto,
    async parar() { clearTimeout(limite); try { await sr.stop(); } catch {} acabar(); },
  };
}

function ouvirWeb(W, aoParcial, auto) {
  const rec = new W(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = !auto; rec.maxAlternatives = 1;
  let final = '', parcial = '', resolver, rejeitar, acabou = false;
  const texto = new Promise((ok, erro) => { resolver = ok; rejeitar = erro; });
  rec.onresult = (e) => {
    parcial = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) final += e.results[i][0].transcript + ' '; else parcial += e.results[i][0].transcript;
    }
    aoParcial?.((final + parcial).trim());
  };
  rec.onerror = (e) => { if (!acabou && e.error !== 'no-speech' && e.error !== 'aborted') { acabou = true; rejeitar(new Error(e.error === 'not-allowed' ? 'Sem permissão de microfone.' : 'Falha ao ouvir (' + e.error + ').')); } };
  rec.onend = () => { if (!acabou) { acabou = true; resolver((final + parcial).trim()); } };
  try { rec.start(); } catch (e) { rejeitar(e); }
  return { texto, parar() { try { rec.stop(); } catch {} } };
}

function ouvirGravando(api, auto) {
  let resolver, rejeitar, rec = null, stream = null, timer = 0, vad = 0, actx = null;
  const texto = new Promise((ok, erro) => { resolver = ok; rejeitar = erro; });
  const pedacos = [];
  const pronto = (async () => {
    await garantirMicrofone();
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'].find(m => MediaRecorder.isTypeSupported?.(m)) || '';
    rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    rec.ondataavailable = (e) => { if (e.data?.size) pedacos.push(e.data); };
    rec.onstop = async () => {
      clearInterval(vad); actx?.close().catch(() => {});
      stream.getTracks().forEach(t => t.stop());
      try {
        const blob = new Blob(pedacos, { type: rec.mimeType || 'audio/webm' });
        if (blob.size < 2500) return resolver('');
        const b64 = await new Promise((ok, erro) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = erro; fr.readAsDataURL(blob); });
        const r = await api('/api/manuel/ouvir', { method: 'POST', body: { audio: b64, mime: blob.type } });
        resolver(String(r.texto || '').trim());
      } catch (e) { rejeitar(e); }
    };
    rec.start();
    timer = setTimeout(() => { if (rec?.state === 'recording') rec.stop(); }, auto ? 10000 : 30000);
    if (auto) {   // fim da fala: 1,2 s de silêncio depois de começar a falar
      actx = new (window.AudioContext || window.webkitAudioContext)();
      const an = actx.createAnalyser(); an.fftSize = 1024; actx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize); let falou = false, quieto = 0, ult = performance.now();
      vad = setInterval(() => {
        an.getByteTimeDomainData(buf); let s2 = 0; for (const v of buf) s2 += ((v - 128) / 128) ** 2;
        const rms = Math.sqrt(s2 / buf.length), agora = performance.now(), dt = agora - ult; ult = agora;
        if (rms > 0.035) { falou = true; quieto = 0; } else if (falou) quieto += dt;
        if ((falou && quieto > 1200) || (!falou && agora - t0 > 6000)) { clearInterval(vad); if (rec?.state === 'recording') rec.stop(); }
      }, 100);
      const t0 = performance.now();
    }
  })().catch((e) => rejeitar(e?.name === 'NotAllowedError' ? new Error('Sem permissão de microfone.') : e));
  return { texto, async parar() { await pronto.catch(() => {}); clearTimeout(timer); if (rec?.state === 'recording') rec.stop(); } };
}

// ───────── entender a fala ─────────
const sem = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/** Tira a chamada ("hey Manuel", "bom dia Manuel", "Manuel,") do começo da frase. */
export function tirarChamada(t) {
  const s = String(t || '').trim();
  const m = s.match(/^\s*(?:(?:hey|ei|oi|ola|olá|alo|alô|bom dia|boa tarde|boa noite|e ai|e aí|fala)[\s,!.]+)?(?:manuel|manoel)\b[\s,!.:-]*/i);
  return { texto: m ? s.slice(m[0].length).trim() : s, chamou: !!m, saudacao: !!(m && /^\s*(hey|ei|oi|ol|al|bom|boa|e a|fala)/i.test(m[0])) };
}

const UN = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
  cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900 };

/** "mil e quinhentos reais e trinta centavos" → "1500,30". Trechos sem número por extenso ficam como estão. */
export function numerosPorExtenso(frase) {
  const palavras = sem(frase).split(' ');
  const out = []; let i = 0;
  const lerInteiro = (j) => {
    let total = 0, atual = 0, achou = false;
    while (j < palavras.length) {
      const w = palavras[j];
      if (w in UN) { atual += UN[w]; achou = true; j++; }
      else if (w === 'mil') { total += (atual || 1) * 1000; atual = 0; achou = true; j++; }
      else if (w === 'e' && achou && (palavras[j + 1] in UN)) {
        // "cento e vinte", "noventa e sete", "mil e quinhentos" juntam; "noventa e sete e oitenta" para no 97 (o 80 vira centavos)
        const v = total + atual, casa = v % 10 ? 1 : v % 100 ? 10 : v % 1000 ? 100 : 1000;
        if (UN[palavras[j + 1]] < casa) j++; else break;
      }
      else break;
    }
    return achou ? { n: total + atual, j } : null;
  };
  while (i < palavras.length) {
    if (palavras[i] === 'mil' && /\d$/.test(out[out.length - 1] || '')) { out.push('mil'); i++; continue; }   // "1,5 mil" fica para o motor
    const a = lerInteiro(i);
    if (!a || (a.n === 1 && a.j === i + 1 && !/^(mil|reais?|cotas?|centavos?|e)$/.test(palavras[i + 1] || ''))) { out.push(palavras[i]); i++; continue; }   // "um aporte" não é número
    let j = a.j, txt = String(a.n);
    if (palavras[j] === 'reais' || palavras[j] === 'real') j++;
    if (palavras[j] === 'e' || palavras[j] === 'com') {
      const c = lerInteiro(j + 1);
      if (c && c.n < 100) { txt += ',' + String(c.n).padStart(2, '0'); j = /^centavos?$/.test(palavras[c.j] || '') ? c.j + 1 : c.j; }
    }
    if (/^centavos?$/.test(palavras[j] || '') && txt === String(a.n)) { txt = '0,' + String(a.n).padStart(2, '0'); j++; }
    out.push(txt); i = j;
  }
  return out.join(' ').replace(/(\d) (virgula|ponto) (\d)/g, '$1,$3').replace(/\b([a-z]{4}\d{1,2})\b/g, (m) => m.toUpperCase());
}

const temNumero = (t) => /\d/.test(t);

/**
 * Decide o que fazer com uma fala. Devolve uma ação para o app executar:
 * - { tipo: 'confirmar' | 'recusar' }      (há proposta pendente)
 * - { tipo: 'perguntar', fala, aguardar }   (falta dado: o Manuel pergunta e espera a próxima fala)
 * - { tipo: 'parar' | 'limpar' }
 * - { tipo: 'enviar', texto }               (vai para o motor do Manuel, como se fosse digitado)
 * `ctx`: { pendente: boolean, aguardando: null | 'aporte' | 'compra' | 'venda' | 'provento' | 'retirada' }
 */
export function interpretar(falado, ctx = {}) {
  const { texto, chamou } = tirarChamada(falado);
  const t = sem(texto);
  if (!t) return chamou ? { tipo: 'perguntar', fala: 'Pode falar.', aguardar: null } : { tipo: 'nada' };
  if (/^(para|pare|silencio|chega|cala|basta)\b/.test(t)) return { tipo: 'parar' };
  if (ctx.pendente) {
    if (/^(confirmo|confirma|confirmar|pode gravar|grava|gravar|sim,? confirmo|positivo|afirmativo)\b/.test(t)) return { tipo: 'confirmar' };
    if (/^(cancela|cancelar|recusa|recusar|nao|negativo|descarta|esquece)\b/.test(t)) return { tipo: 'recusar' };
  }
  const comNum = numerosPorExtenso(texto);
  if (ctx.aguardando) {
    if (/^(cancela|esquece|deixa|nada)\b/.test(t)) return { tipo: 'perguntar', fala: 'Cancelado.', aguardar: null };
    if (temNumero(comNum)) {
      const verbo = { aporte: 'aportei', retirada: 'retirei', compra: 'comprei', venda: 'vendi', provento: 'recebi' }[ctx.aguardando];
      return { tipo: 'enviar', texto: `${verbo} ${comNum}` };
    }
  }
  const quer = /(registr|lanc|anot|vamos|quero|fazer|fiz|faca|marca)/.test(t);
  if (quer && !temNumero(comNum)) {
    if (/aport|deposit/.test(t)) return { tipo: 'perguntar', fala: 'De quanto foi o aporte?', aguardar: 'aporte' };
    if (/retirad|saque|saquei|retirei/.test(t)) return { tipo: 'perguntar', fala: 'Entendido. De quanto foi a retirada?', aguardar: 'retirada' };
    if (/compr/.test(t)) return { tipo: 'perguntar', fala: 'Qual ativo, quantas cotas e a que preço?', aguardar: 'compra' };
    if (/vend/.test(t)) return { tipo: 'perguntar', fala: 'Qual ativo, quantas cotas e a que preço?', aguardar: 'venda' };
    if (/provent|dividend|rendiment|jcp/.test(t)) return { tipo: 'perguntar', fala: 'De qual ativo e qual o valor recebido?', aguardar: 'provento' };
  }
  if (quer && temNumero(comNum)) {
    if (/aport|deposit/.test(t)) return { tipo: 'enviar', texto: 'aportei ' + comNum.replace(/^.*?(\d)/, '$1') };
  }
  if (/^limpa(r)? (a )?conversa/.test(t)) return { tipo: 'limpar' };
  return { tipo: 'enviar', texto: comNum !== sem(texto) ? comNum : texto };
}

/** Frase curta que o Manuel fala ao criar uma proposta (o valor sempre lido de volta). */
export function lerProposta(p, brl) {
  const l = p?.lancamento || {};
  const v = (n) => brl(Number(n) || 0);
  const desc = {
    aporte: `aporte de ${v(l.valor)}`, retirada: `retirada de ${v(l.valor)}`, taxa: `taxa de ${v(l.valor)}`,
    provento: `provento de ${v(l.valor)} de ${l.ticker}`,
    compra: `compra de ${l.qtd} ${l.ticker} a ${v(l.preco)}`, venda: `venda de ${l.qtd} ${l.ticker} a ${v(l.preco)}`,
  }[l.tipo] ?? `lançamento de ${l.tipo}`;
  return `Proposta pronta: ${desc}${l.data ? ', com data de ' + l.data.split('-').reverse().slice(0, 2).join('/') : ''}. Diga "confirmo" para gravar ou "cancela".`;
}

// ───────── voz do Manuel: masterização de estúdio ─────────
// A voz natural chega crua (24 kHz, mono). Aqui ela passa por uma cadeia de estúdio:
// corte de graves sujos, peito (corpo de barítono), menos "caixa", presença na dicção, ar,
// compressão suave, uma sala de comando discreta e um limitador. Só liga quando o contexto
// de áudio já está liberado pelo toque do Comandante; senão o áudio toca puro (nunca fica mudo).
let CTX = null, ENTRADA = null;
function impulsoSala(ctx, seg = 0.9) {
  const n = Math.floor(ctx.sampleRate * seg), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let ant = 0;
    for (let i = 0; i < n; i++) { const r = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.4); ant = ant * 0.55 + r * 0.45; d[i] = ant; }   // decaimento + filtro: cauda escura, sem chiado
  }
  return buf;
}
function montarCadeia(ctx) {
  const f = (type, freq, gain = 0, Q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.gain.value = gain; b.Q.value = Q; return b; };
  const hp = f('highpass', 75), peito = f('lowshelf', 170, 3), caixa = f('peaking', 380, -2, 1.1), presenca = f('peaking', 3200, 2.5, 0.9), ar = f('highshelf', 9000, 1.5);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -22; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.006; comp.release.value = 0.2;
  const seco = ctx.createGain(); seco.gain.value = 1;
  const pre = ctx.createDelay(0.1); pre.delayTime.value = 0.014;
  const sala = ctx.createConvolver(); sala.buffer = impulsoSala(ctx);
  const molhado = ctx.createGain(); molhado.gain.value = 0.085;
  const ganho = ctx.createGain(); ganho.gain.value = 1.15;
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.08;
  hp.connect(peito); peito.connect(caixa); caixa.connect(presenca); presenca.connect(ar); ar.connect(comp);
  comp.connect(seco); comp.connect(pre); pre.connect(sala); sala.connect(molhado);
  seco.connect(ganho); molhado.connect(ganho); ganho.connect(lim); lim.connect(ctx.destination);
  return hp;
}
function contextoVoz() {
  if (!CTX) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    CTX = new AC(); ENTRADA = montarCadeia(CTX);
    const liberar = () => { if (CTX.state !== 'running') CTX.resume().catch(() => {}); };
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, liberar, { passive: true }));
  }
  if (CTX.state !== 'running') CTX.resume().catch(() => {});
  return CTX;
}
/** Passa o <audio> pela cadeia de estúdio. Deixa em audio._insaAnalis o analisador para a boca do rosto. */
export function masterizar(audio) {
  try {
    const ctx = contextoVoz(); if (!ctx || ctx.state !== 'running' || audio._insaFonte) return !!audio._insaFonte;
    const src = ctx.createMediaElementSource(audio);
    const an = ctx.createAnalyser(); an.fftSize = 512;
    src.connect(an); src.connect(ENTRADA);
    audio._insaFonte = src; audio._insaAnalis = an;
    return true;
  } catch { return false; }
}
// prepara o contexto já no primeiro toque, para a primeira fala sair masterizada
if (typeof window !== 'undefined') ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => contextoVoz(), { once: true, passive: true }));

// ───────── cache persistente das falas ─────────
// A mesma fala (cumprimento, briefing repetido) volta na hora, sem esperar nem gastar a voz de novo.
const CACHE_VOZ = 'insa-voz-v1', MAX_FALAS = 120;
async function chaveVoz(t) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return '/__voz/' + [...new Uint8Array(h)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function vozGuardada(t) {
  try { if (!self.caches) return null; const r = await (await caches.open(CACHE_VOZ)).match(await chaveVoz(t)); return r ? await r.blob() : null; } catch { return null; }
}
export async function guardarVoz(t, blob) {
  try {
    if (!self.caches) return; const c = await caches.open(CACHE_VOZ);
    await c.put(await chaveVoz(t), new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/wav' } }));
    const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - MAX_FALAS))) await c.delete(k);
  } catch { /* sem espaço ou sem suporte: segue sem cache */ }
}
