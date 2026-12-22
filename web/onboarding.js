// Primeiro acesso de um cliente: o Manuel conduz, passo a passo, com voz e texto.
// Nada é gravado no razão até o último passo, e só depois de o cliente aceitar os termos.
import { metodos, temPasskey, criarPasskey, botaoGoogle } from './acesso.js';

const BANCOS = ['ITUB4', 'ITUB3', 'BBAS3', 'BBDC4', 'BBDC3', 'SANB11', 'BPAC11', 'ABCB4', 'BRSR6', 'BBSE3', 'CXSE3', 'ITSA4', 'ITSA3', 'BPAN4'];
const ENERGIA = ['TAEE11', 'TAEE4', 'CMIG4', 'CMIG3', 'EQTL3', 'CPLE6', 'CPLE3', 'ISAE4', 'TRPL4', 'EGIE3', 'ALUP11', 'AURE3', 'CPFE3', 'ENGI11', 'NEOE3', 'SAPR11', 'SAPR4', 'SBSP3', 'CSMG3', 'ELET3', 'ELET6'];
const NOMES_BLOCO = { bancos: 'Bancos', energia: 'Energia / Utilidades', fiis: 'FIIs', crescimento: 'Crescimento / ETFs' };

/** Bloco sugerido para um ticker: listas conhecidas primeiro (units como TAEE11 terminam em 11 e não são FIIs). */
export function blocoSugerido(t) {
  t = String(t || '').toUpperCase();
  if (BANCOS.includes(t)) return 'bancos';
  if (ENERGIA.includes(t)) return 'energia';
  if (/^[A-Z]{4}11$/.test(t)) return 'fiis';
  return 'crescimento';
}

const iOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalado = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
const num = (v) => { const n = Number(String(v ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : 0; };
const RASCUNHO = 'insa.onboarding';

export function passosOnboarding(nome) {
  const n = nome || 'Comandante';
  return [
    { id: 'ola', titulo: `Olá, ${n}.`, fala: `Olá, ${n}. Eu sou o Manuel, o seu mentor financeiro aqui no INSA Command. A partir de agora eu cuido dos números, das regras e da disciplina, para que cada real seu trabalhe com método. Vamos montar o seu centro de comando juntos. Leva uns cinco minutos.` },
    { id: 'conta', titulo: 'A sua chave de entrada', fala: `Primeiro, a sua chave. O convite só serve uma vez. Escolha como vai entrar daqui em diante: com a sua conta Google, ou com o Face ID e a digital deste aparelho. Pode usar os dois: quanto mais simples for entrar, mais presente eu estou.` },
    { id: 'termos', titulo: 'Como eu trabalho', fala: `Antes de tudo, o combinado entre nós. Eu organizo, calculo e ensino. Eu nunca envio ordens à corretora e nunca movo o seu dinheiro. As sugestões seguem um método com travas de segurança, mas a decisão é sempre sua. Se estiver de acordo, marque o aceite e seguimos.` },
    { id: 'ritmo', titulo: 'O seu ritmo', fala: `Agora, o seu ritmo. Quanto você consegue aportar, no mínimo, todo mês? E qual renda mensal em dividendos é a sua meta? Não precisa ser perfeito: a meta é a bússola, e o hábito é o motor.` },
    { id: 'carteira', titulo: 'A sua carteira', fala: `Mostre-me o que você já tem. Para cada ativo, o código, a quantidade e o preço médio que a sua corretora informa. Eu coloco cada um no bloco certo do método. Se está começando do zero, melhor ainda: começamos sem vícios.` },
    { id: 'aparelhos', titulo: 'Os seus aparelhos', fala: `O INSA Command acompanha você no celular e no computador, com os mesmos dados. Aqui está como instalar em cada um. Se quiser, faça isso depois: este passo fica salvo em Ajustes.` },
    { id: 'tour', titulo: 'O seu centro de comando', fala: `Por fim, o mapa. No Cockpit está o essencial do dia. No QG, a equipe de agentes trabalhando a sua carteira. Em Pelotões, cada ativo na ordem de compra. No Radar, o mercado ao vivo. E eu estou sempre na aba de cima: toque, fale ou escreva.` },
    { id: 'fim', titulo: 'Tudo pronto', fala: `Tudo pronto, ${n}. Vou gravar a sua carteira e preparar a primeira leitura. Lembre-se: disciplina vence pressa. Bem-vindo ao comando.` },
  ];
}

export function boasVindas(ctx) {
  const { S, api, falar, pararFala, esc, brl, toast, frameSimples, concluir } = ctx;
  const nome = S?.perfil?.nome || '';
  const passos = passosOnboarding(nome);
  let rasc = {}; try { rasc = JSON.parse(sessionStorage.getItem(RASCUNHO) || '{}'); } catch {}
  rasc.posicoes ??= [];
  let k = Math.min(Number(S?.perfil?.etapa) || 0, passos.length - 1);
  let vozLigada = false;
  const guardar = () => { try { sessionStorage.setItem(RASCUNHO, JSON.stringify(rasc)); } catch {} };

  const linhaPos = (p, i) => `<div class="ob-pos" data-i="${i}">
      <input class="ob-tk" aria-label="Ativo" placeholder="BTLG11" maxlength="7" autocapitalize="characters" value="${esc(p.ticker || '')}">
      <input class="ob-q" aria-label="Quantidade" inputmode="decimal" placeholder="Qtd" value="${esc(p.qtd ?? '')}">
      <input class="ob-pm" aria-label="Preço médio" inputmode="decimal" placeholder="PM R$" value="${esc(p.pm ?? '')}">
      <select class="ob-bl" aria-label="Bloco">${Object.entries(NOMES_BLOCO).map(([v, t]) => `<option value="${v}" ${p.bloco === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <button type="button" class="linkbtn ob-del" aria-label="Remover">✕</button></div>`;

  const corpo = (p) => {
    switch (p.id) {
      case 'ola': return `<p class="ob-txt">${esc(p.fala)}</p>`;
      case 'conta': return `<div class="ob-contas">
          <div class="card"><h3>Conta Google</h3><p class="faint">Entre em qualquer aparelho com o Google.</p><div id="ob-google" class="g-google"><span class="faint">Carregando…</span></div><p class="ob-ok" id="ob-google-ok"></p></div>
          <div class="card"><h3>Face ID / digital</h3><p class="faint">Uma passkey guardada neste aparelho (e no iCloud ou no Google, se estiver ativo).</p>
            <button type="button" class="btn ghost" id="ob-pk" ${temPasskey() ? '' : 'disabled'}>${temPasskey() ? 'Criar passkey neste aparelho' : 'Este navegador não suporta passkey'}</button><p class="ob-ok" id="ob-pk-ok"></p></div></div>
        <p class="faint">Sem nenhum dos dois, você ainda entra com um código de 8 dígitos gerado num aparelho já conectado.</p>`;
      case 'termos': return `<ul class="ob-lista">
          <li><b>Organizo e calculo.</b> Patrimônio, renda, preço médio, travas e ordem de aporte saem do seu razão.</li>
          <li><b>Nunca envio ordens</b> à corretora nem movo dinheiro. Você executa onde investe.</li>
          <li><b>Não é recomendação de investimento regulada.</b> É método, educação e organização; a decisão é sua.</li>
          <li><b>Os seus dados são só seus:</b> ficam numa nuvem exclusiva sua, que pode ser exportada ou apagada a qualquer momento.</li></ul>
        <label class="ob-aceite"><input type="checkbox" id="ob-aceito" ${S?.perfil?.termos_em || rasc.termos ? 'checked' : ''}> Li e aceito estes termos de uso.</label>`;
      case 'ritmo': return `<div class="grid g2 ob-campos">
          <label>Aporte mínimo por mês (R$)<input id="ob-aporte" inputmode="decimal" placeholder="500" value="${esc(rasc.aporte_minimo ?? '')}"></label>
          <label>Meta de renda mensal em dividendos (R$)<input id="ob-meta" inputmode="decimal" placeholder="5.000" value="${esc(rasc.meta_mensal ?? '')}"></label>
          <label>Caixa disponível hoje (R$, inclui renda fixa de liquidez diária)<input id="ob-caixa" inputmode="decimal" placeholder="0" value="${esc(rasc.caixa ?? '')}"></label></div>
        <p class="faint">O Manuel usa o aporte mínimo para projetar prazos, e passa a usar a sua média real assim que os aportes forem registrados.</p>`;
      case 'carteira': return `<div class="ob-cab faint"><span>Ativo</span><span>Qtd</span><span>Preço médio</span><span>Bloco</span><span></span></div>
        <div id="ob-poss">${rasc.posicoes.map(linhaPos).join('')}</div>
        <div class="actions"><button type="button" class="btn ghost" id="ob-add">＋ Adicionar ativo</button><button type="button" class="btn ghost" id="ob-zero">Começo do zero</button></div>
        <p class="faint">Use a quantidade e o preço médio da sua corretora. O bloco é sugerido automaticamente; ajuste se precisar.</p>`;
      case 'aparelhos': return `<div class="grid g3 ob-aps">
          <div class="card ob-ap"><h3>iPhone</h3><ol class="ob-lista">
            <li>Abra este endereço no <b>Safari</b>: <code>${esc(location.origin)}</code></li>
            <li>Toque em <b>Compartilhar</b> (o quadrado com a seta) → <b>Adicionar à Tela de Início</b>.</li>
            <li>Abra pelo ícone <b>INSA</b>. Se pedir código, gere um abaixo.</li></ol>
            ${iOS() && !instalado() ? '<p class="tag espera">Você está no Safari agora: instale pelo passo 2 e continue pelo ícone.</p>' : ''}</div>
          <div class="card ob-ap"><h3>Android</h3><ol class="ob-lista">
            <li>Abra este endereço no <b>Chrome</b>: <code>${esc(location.origin)}</code></li>
            <li>Toque no menu <b>⋮</b> → <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).</li>
            <li>Abra pelo ícone <b>INSA</b>: a sessão do Chrome continua valendo.</li></ol>
            <button type="button" class="btn ghost instalar-android" hidden>Instalar app agora</button></div>
          <div class="card ob-ap"><h3>PC com Windows</h3><ol class="ob-lista">
            <li>Baixe o instalador: <a href="https://github.com/israelnetosa/insa-command/releases/latest" target="_blank" rel="noopener noreferrer">INSA Command para Windows</a> (arquivo <b>INSA-Command-Setup.exe</b>).</li>
            <li>Ao abrir, escolha <b>Tenho um convite / Conectar à minha nuvem</b>.</li>
            <li>Endereço: <code>${esc(location.origin)}</code> e o código de 8 dígitos abaixo.</li></ol></div></div>
        <div class="actions"><button type="button" class="btn ghost" id="ob-cod">Gerar código para outro aparelho</button></div>
        <p id="ob-cod-v" class="ob-codigo" aria-live="polite"></p>`;
      case 'tour': return `<div class="grid g2 ob-tour">
          <div class="card"><h3>Cockpit</h3><p class="faint">Patrimônio, renda, resultado do dia e a próxima ordem de aporte.</p></div>
          <div class="card"><h3>QG</h3><p class="faint">Os agentes trabalhando: telão do mercado, relatórios e alertas.</p></div>
          <div class="card"><h3>Pelotões</h3><p class="faint">Cada ativo na ordem de compra, com preço médio, mercado e peso.</p></div>
          <div class="card"><h3>Radar</h3><p class="faint">Mercado ao vivo e os marcos de renda no seu ritmo real.</p></div>
          <div class="card"><h3>Manuel</h3><p class="faint">A aba de cima: pergunte, registre ("comprei 3 BTLG11 a 97,80") ou peça a leitura do dia.</p></div>
          <div class="card"><h3>Registrar</h3><p class="faint">Compras, proventos e aportes entram com prévia e confirmação. Nada é gravado sem o seu toque.</p></div></div>`;
      case 'fim': {
        const tot = rasc.posicoes.reduce((a, p) => a + num(p.qtd) * num(p.pm), 0);
        return `<ul class="ob-lista">
          <li>Aporte mínimo: <b>${brl(num(rasc.aporte_minimo))}</b>/mês · meta: <b>${brl(num(rasc.meta_mensal) || 5000)}</b>/mês</li>
          <li>Carteira inicial: <b>${rasc.posicoes.length}</b> ativo(s), custo <b>${brl(tot)}</b> · caixa <b>${brl(num(rasc.caixa))}</b></li></ul>
          <p class="faint">Você poderá corrigir qualquer lançamento depois, no Razão (anular e lançar de novo).</p>`;
      }
    }
    return '';
  };

  const lerCampos = (id) => {
    if (id === 'ritmo') {
      rasc.aporte_minimo = document.getElementById('ob-aporte').value;
      rasc.meta_mensal = document.getElementById('ob-meta').value;
      rasc.caixa = document.getElementById('ob-caixa').value;
    }
    if (id === 'carteira') {
      rasc.posicoes = [...document.querySelectorAll('.ob-pos')].map(l => ({
        ticker: l.querySelector('.ob-tk').value.trim().toUpperCase(), qtd: l.querySelector('.ob-q').value, pm: l.querySelector('.ob-pm').value, bloco: l.querySelector('.ob-bl').value,
      })).filter(p => p.ticker || p.qtd || p.pm);
    }
    guardar();
  };

  const validar = (id) => {
    if (id === 'termos' && !document.getElementById('ob-aceito').checked) return 'Para seguir, aceite os termos de uso.';
    if (id === 'ritmo' && num(rasc.aporte_minimo) < 0) return 'Aporte inválido.';
    if (id === 'carteira') for (const p of rasc.posicoes) {
      if (!/^[A-Z]{4}\d{1,2}$/.test(p.ticker)) return `Código inválido: "${p.ticker || '(vazio)'}" (ex.: ITUB4, BTLG11).`;
      if (!(num(p.qtd) > 0)) return `Quantidade de ${p.ticker} precisa ser maior que zero.`;
      if (!(num(p.pm) > 0)) return `Preço médio de ${p.ticker} precisa ser maior que zero.`;
    }
    return '';
  };

  const desenhar = () => {
    const p = passos[k];
    frameSimples(`<div class="ob">
      <div class="ob-topo"><div class="ob-manuel" aria-hidden="true"><span class="ob-pulso"></span>M</div>
        <div><div class="eyebrow">Primeiro acesso · ${k + 1}/${passos.length}</div><h1>${esc(p.titulo)}</h1></div>
        <button type="button" class="linkbtn ob-voz" id="ob-voz" title="Ouvir o Manuel">${vozLigada ? '🔊' : '🔈'} ouvir</button></div>
      <div class="ob-barra"><i style="width:${Math.round((k + 1) / passos.length * 100)}%"></i></div>
      ${p.id !== 'ola' ? `<p class="ob-fala">“${esc(p.fala)}”</p>` : ''}
      <div class="ob-corpo">${corpo(p)}</div>
      <p class="ob-erro" id="ob-erro" role="alert"></p>
      <div class="actions ob-nav">${k > 0 && p.id !== 'fim' ? '<button type="button" class="btn ghost" id="ob-volta">Voltar</button>' : ''}
        <button type="button" class="btn" id="ob-vai">${p.id === 'ola' ? 'Começar' : p.id === 'fim' ? 'Entrar no comando' : 'Continuar'}</button></div></div>`);
    if (vozLigada) falar(p.fala, null, { tela: false });
    if (window.INSA_PODE_INSTALAR) document.querySelectorAll('.instalar-android').forEach(b => { b.hidden = false; });
    document.getElementById('ob-voz').onclick = () => { vozLigada = true; falar(p.fala, null, { tela: false }); document.getElementById('ob-voz').textContent = '🔊 ouvir'; };
    document.getElementById('ob-volta')?.addEventListener('click', () => { lerCampos(p.id); pararFala(); k--; desenhar(); });
    document.getElementById('ob-vai').onclick = avancar;
    document.querySelectorAll('.ob-corpo input, .ob-corpo select').forEach(el => el.addEventListener('input', () => { document.getElementById('ob-erro').textContent = ''; }));
    if (p.id === 'conta') {
      const ok = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; rasc.conta = true; guardar(); };
      metodos().then(m => {
        const caixaG = document.getElementById('ob-google'); if (!caixaG) return;
        if (m.google?.email) ok('ob-google-ok', `✓ Vinculada: ${m.google.email}`);
        if (m.passkeys) ok('ob-pk-ok', `✓ ${m.passkeys} passkey(s) criada(s)`);
        if (!m.google_client_id) { caixaG.innerHTML = '<span class="faint">Ainda não disponível nesta nuvem.</span>'; return; }
        caixaG.innerHTML = '';
        botaoGoogle(caixaG, m.google_client_id, { texto: 'signup_with',
          aoConcluir: (r) => ok('ob-google-ok', `✓ Vinculada: ${r.email}`), aoFalhar: (e) => { document.getElementById('ob-erro').textContent = e.message; } })
          .catch(e => { caixaG.innerHTML = `<span class="faint">${esc(e.message)}</span>`; });
      }).catch(() => null);
      document.getElementById('ob-pk')?.addEventListener('click', async (e) => {
        e.target.disabled = true;
        try { await criarPasskey(); ok('ob-pk-ok', '✓ Passkey criada. Da próxima vez, entre com o Face ID ou a digital.'); }
        catch (err) { document.getElementById('ob-erro').textContent = err.message; } finally { e.target.disabled = false; }
      });
    }
    if (p.id === 'carteira') {
      const caixa = document.getElementById('ob-poss');
      const ligar = () => caixa.querySelectorAll('.ob-pos').forEach(l => {
        l.querySelector('.ob-del').onclick = () => { l.remove(); };
        l.querySelector('.ob-tk').onchange = (e) => { const t = e.target.value.trim().toUpperCase(); e.target.value = t; l.querySelector('.ob-bl').value = blocoSugerido(t); };
      });
      document.getElementById('ob-add').onclick = () => { caixa.insertAdjacentHTML('beforeend', linhaPos({}, caixa.children.length)); ligar(); caixa.lastElementChild.querySelector('.ob-tk').focus(); };
      document.getElementById('ob-zero').onclick = () => { caixa.innerHTML = ''; rasc.posicoes = []; guardar(); avancar(); };
      if (!rasc.posicoes.length) document.getElementById('ob-add').click(); else ligar();
    }
    document.getElementById('ob-cod')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { const r = await api('/api/auth/dispositivo/codigo', { method: 'POST' }); document.getElementById('ob-cod-v').innerHTML = `Código: <b>${esc(r.codigo.replace(/(\d{4})(\d{4})/, '$1 $2'))}</b> · vale 10 minutos, uso único`; }
      catch (err) { toast(err.message); } finally { e.target.disabled = false; }
    });
  };

  async function avancar() {
    const p = passos[k], erro = document.getElementById('ob-erro');
    lerCampos(p.id);
    const v = validar(p.id); if (v) { erro.textContent = v; return; }
    if (p.id === 'ola') vozLigada = true;   // o toque em "Começar" libera o áudio: daqui em diante o Manuel fala
    if (p.id === 'termos') { rasc.termos = true; guardar(); await api('/api/perfil', { method: 'POST', body: { termos: true } }).catch(() => null); }
    if (p.id === 'fim') {
      const b = document.getElementById('ob-vai'); b.disabled = true; b.textContent = 'Gravando…';
      try {
        await api('/api/onboarding', { method: 'POST', body: {
          aporte_minimo: num(rasc.aporte_minimo), meta_mensal: num(rasc.meta_mensal) || 5000, caixa: num(rasc.caixa),
          posicoes: rasc.posicoes.map(x => ({ ticker: x.ticker, qtd: num(x.qtd), pm: num(x.pm), bloco: x.bloco })) } });
        try { sessionStorage.removeItem(RASCUNHO); } catch {}
        pararFala(); return concluir();
      } catch (err) { erro.textContent = err.message; b.disabled = false; b.textContent = 'Entrar no comando'; return; }
    }
    pararFala(); k++;
    api('/api/perfil', { method: 'POST', body: { etapa: k } }).catch(() => null);
    desenhar(); window.scrollTo(0, 0);
  }

  desenhar();
}
