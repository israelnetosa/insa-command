// Primeiro acesso de um cliente: o Manuel conduz, passo a passo, com voz e texto.
// Nada é gravado no razão até o último passo, e só depois de o cliente aceitar os termos.
import { metodos, temPasskey, criarPasskey, botaoGoogle, botaoApple, blocoEmail } from './acesso.js';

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
    { id: 'ola', titulo: `Olá, ${n}.`, fala: `Olá, ${n}. Eu sou o Manuel, o seu mentor financeiro aqui no INSA Command. Eu e a equipe do QG fazemos o trabalho pesado: estudamos o mercado, montamos a sua carteira com método e dizemos, todo mês, o que comprar e porquê. Você decide e executa. Em uns sete minutos deixamos tudo pronto.` },
    { id: 'conta', titulo: 'Crie o seu acesso', fala: `Primeiro, o seu acesso. O convite vale uma vez só, então escolha agora como vai entrar daqui em diante. Pode ser com a Apple, com o Google, com o seu e-mail ou com o Face ID e a digital deste aparelho. Escolha pelo menos um; dois é ainda melhor.` },
    { id: 'termos', titulo: 'Como eu trabalho', fala: `Antes de tudo, o combinado entre nós. Eu organizo, calculo e ensino. Eu nunca envio ordens à corretora e nunca movo o seu dinheiro. As sugestões seguem um método com travas de segurança, mas a decisão é sempre sua. Se estiver de acordo, marque o aceite e seguimos.` },
    { id: 'ritmo', titulo: 'O seu ritmo', fala: `Agora, o seu ritmo. Quanto você consegue investir, no mínimo, todo mês? E qual renda mensal em dividendos é a sua meta? Não precisa ser perfeito: a meta é a bússola, e o hábito é o motor. Repare no exemplo ao lado: é a bola de neve.` },
    { id: 'carteira', titulo: 'A sua carteira', fala: `Agora, a carteira. Se você já investe, mostre-me o que tem e eu coloco cada ativo no bloco certo do método. Se está começando do zero, melhor ainda: eu e o QG montamos o seu núcleo inicial com os dados de hoje e mostramos o primeiro aporte, passo a passo.` },
    { id: 'aparelhos', titulo: 'Os seus aparelhos', fala: `O INSA Command acompanha você no celular e no computador, com os mesmos dados. Aqui está como instalar em cada um. Se preferir, faça isso depois: este passo fica em Ajustes.` },
    { id: 'tour', titulo: 'O seu centro de comando', fala: `Por fim, o mapa. No Cockpit está a ordem do mês: o que comprar, quanto e porquê. Na Estratégia, a sua bola de neve. No QG, a equipe trabalhando a sua carteira. E eu estou sempre na aba de cima: toque, fale ou escreva.` },
    { id: 'fim', titulo: 'Tudo pronto', fala: `Tudo pronto, ${n}. Vou gravar a sua carteira e preparar a primeira leitura. Lembre-se: disciplina vence pressa. Bem-vindo ao comando.` },
  ];
}

// simulação simples para o exemplo do passo "ritmo": DY 8% reinvestido, +2% a.a. de valorização, aporte +10% acima de 4,5% de inflação
function simular(aporte, caixa, meta) {
  const y = 0.08 / 12, g = Math.pow(1.02, 1 / 12) - 1, cres = 1.10 * 1.045 - 1;
  let pat = caixa, ap = aporte, m = 0, mil = null;
  while (m < 50 * 12) { m++; if (m > 1 && (m - 1) % 12 === 0) ap *= 1 + cres; pat = pat * (1 + g + y) + ap; if (mil == null && pat * y >= 1000) mil = m; if (pat * y >= meta) break; }
  return { meses_meta: pat * y >= meta ? m : null, meses_mil: mil, alvo_ano2: aporte * (1 + cres) };
}
const anos = (m) => m == null ? 'mais de 50 anos' : m < 24 ? `${m} meses` : `${(m / 12).toFixed(1).replace('.', ',')} anos`;

/** "ITUB4 100 31,50" (uma linha por ativo; espaço, tab ou ; entre os campos) → posições. */
export function lerColagem(texto) {
  return String(texto || '').split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => {
    const p = l.replace(/R\$\s*/gi, '').split(/[\s;\t]+/).filter(Boolean);
    return { ticker: (p[0] || '').toUpperCase(), qtd: p[1] || '', pm: p[2] || '', bloco: blocoSugerido(p[0]) };
  });
}

export function boasVindas(ctx) {
  const { S, api, falar, pararFala, esc, brl, toast, frameSimples, concluir } = ctx;
  const nome = S?.perfil?.nome || '';
  const passos = passosOnboarding(nome);
  let rasc = {}; try { rasc = JSON.parse(sessionStorage.getItem(RASCUNHO) || '{}'); } catch {}
  rasc.posicoes ??= [];
  let k = Math.min(Number(S?.perfil?.etapa) || 0, passos.length - 1);
  let vozLigada = false, metodosDisp = null;
  const guardar = () => { try { sessionStorage.setItem(RASCUNHO, JSON.stringify(rasc)); } catch {} };

  const linhaPos = (p, i) => `<div class="ob-pos" data-i="${i}">
      <input class="ob-tk" aria-label="Ativo" placeholder="ITUB4" maxlength="7" autocapitalize="characters" value="${esc(p.ticker || '')}">
      <input class="ob-q" aria-label="Quantidade" inputmode="decimal" placeholder="100" value="${esc(p.qtd ?? '')}">
      <input class="ob-pm" aria-label="Preço médio" inputmode="decimal" placeholder="31,50" value="${esc(p.pm ?? '')}">
      <select class="ob-bl" aria-label="Bloco">${Object.entries(NOMES_BLOCO).map(([v, t]) => `<option value="${v}" ${p.bloco === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <button type="button" class="linkbtn ob-del" aria-label="Remover">✕</button></div>`;

  const exemploRitmo = () => {
    const a = num(rasc.aporte_minimo), meta = num(rasc.meta_mensal) || 5000, cx = num(rasc.caixa);
    if (!(a > 0)) return `<p class="faint">Digite o aporte para ver o exemplo. Ex.: <b>R$ 500</b> por mês e meta de <b>R$ 5.000</b> de renda.</p>`;
    const r = simular(a, cx, meta);
    return `<div class="ob-exemplo"><div class="eyebrow">Exemplo com os seus números</div>
      <p>Investindo <b>${brl(a, 0)}</b>/mês e reinvestindo os dividendos:</p>
      <ul class="ob-lista"><li><b>R$ 1.000/mês</b> de renda em <b>${anos(r.meses_mil)}</b></li><li>A sua meta de <b>${brl(meta, 0)}/mês</b> em <b>${anos(r.meses_meta)}</b></li>
        <li>Estratégia de <b>aporte crescente</b>: todo janeiro o aporte sobe 10% acima da inflação. No 2º ano, ≈ <b>${brl(r.alvo_ano2, 0)}</b>/mês.</li></ul>
      <p class="faint">Premissas do exemplo: dividendos de 8% ao ano, valorização de 2% ao ano, inflação de 4,5%. No app, eu recalculo com os dados reais da sua carteira.</p></div>`;
  };

  const caminhoDasPedras = () => `<details class="ob-pedras" open><summary><b>Caminho das pedras</b> · como fazer o primeiro aporte</summary><ol class="ob-lista">
      <li><b>Abra conta numa corretora</b> com taxa zero para ações e FIIs (ex.: a do seu banco digital, Inter, XP, BTG ou Rico). Leva uns 10 minutos pelo app.</li>
      <li><b>Transfira o aporte</b> por Pix para a conta da corretora.</li>
      <li><b>Reserva primeiro:</b> a parte de renda fixa vai para um <b>CDB de liquidez diária (100% do CDI)</b> ou o Tesouro Selic. É o seu colchão; o método protege isto antes de comprar ações.</li>
      <li><b>Compre no home broker</b> com <b>ordem limitada</b>: código exato (ex.: <code>MXRF11</code>), quantidade e preço máximo. Ações abaixo de 100 unidades saem no <b>fracionário</b>: o código ganha um F (ex.: <code>ITUB4F</code>). FIIs compram-se de 1 em 1, sem F.</li>
      <li><b>Avise o Manuel</b>: "comprei 10 MXRF11 a 9,80". Ele registra (ou o Escrivão, se o banco estiver conectado).</li>
      <li><b>Todo mês, repita</b> pela ordem do Cockpit. Os dividendos caem na conta: reinvista tudo.</li></ol></details>`;

  const zeroCorpo = () => {
    const sg = rasc.sugestao;
    if (!sg) return `<div class="ob-carregando" id="ob-sg"><span class="ob-pulso-mini"></span> O Manuel e o QG estão estudando os ativos de hoje para montar o seu núcleo…</div>`;
    rasc.escolhidos ??= Object.fromEntries(sg.blocos.map(b => [b.id, b.escolhidos.map(e => e.ticker)]));
    const o = sg.ordem;
    const cards = sg.blocos.map(b => {
      const todos = [...b.escolhidos, ...b.reservas];
      return `<div class="card ob-bloco"><div class="eyebrow">${esc(NOMES_BLOCO[b.id])}</div>
        ${(rasc.escolhidos[b.id] || []).map((t, j) => { const a = todos.find(x => x.ticker === t) || {}; return `<div class="ob-esc"><select data-bl="${b.id}" data-j="${j}" aria-label="Ativo de ${esc(NOMES_BLOCO[b.id])}">${todos.map(x => `<option value="${x.ticker}" ${x.ticker === t ? 'selected' : ''}>${x.ticker}</option>`).join('')}</select>
          <span class="faint">${esc(a.motivo || '')}${a.preco ? ` · cota ${brl(a.preco)}` : ''}</span></div>`; }).join('')}</div>`;
    }).join('');
    const primeira = o ? `<div class="ob-exemplo"><div class="eyebrow">O seu primeiro aporte · ${brl(o.aporte, 0)}</div><ul class="ob-lista">
        ${o.renda_fixa > 0 ? `<li><b>${brl(o.renda_fixa)}</b> para a reserva (renda fixa de liquidez diária).</li>` : ''}
        ${o.compra ? `<li>Comprar <b>${o.compra.qtd} ${esc(o.compra.ticker)}</b> a até ${brl(o.compra.preco)} (≈ ${brl(o.compra.valor)}). ${esc(o.compra.motivo)}.</li>` : '<li>Neste mês o aporte não compra uma cota inteira: fica na reserva até o próximo.</li>'}
        ${o.sobra_para_rf > 0 ? `<li>O troco de ${brl(o.sobra_para_rf)} também vai para a reserva.</li>` : ''}</ul>
        <p class="faint">Por que assim: o método enche primeiro a reserva (15% do patrimônio) e compra um bloco por vez, o que estiver mais longe do alvo. Com pouco dinheiro, ${sg.por_bloco === 1 ? 'um ativo por bloco' : 'dois ativos por bloco'}: migalhas espalhadas não compõem.</p></div>`
      : '<p class="faint">Volte ao passo anterior e informe o aporte mensal para ver o primeiro aporte.</p>';
    return `<p class="faint">Núcleo inicial do Método INSA, escolhido hoje pelo QG entre pagadores conhecidos de cada bloco. Troque qualquer um se preferir.</p>
      <div class="grid g2 ob-blocos">${cards}</div>${primeira}${caminhoDasPedras()}
      <p class="faint">Isto é método e educação, não recomendação de investimento: a decisão é sua.</p>`;
  };

  const corpo = (p) => {
    switch (p.id) {
      case 'ola': return `<p class="ob-txt">${esc(p.fala)}</p>
        <div class="ob-exemplo"><div class="eyebrow">O que vamos fazer</div><ol class="ob-lista">
          <li><b>Criar o seu acesso</b> (Apple, Google, e-mail ou Face ID).</li><li><b>Combinar as regras</b> do jogo.</li>
          <li><b>Definir o seu ritmo</b>: quanto investe por mês e a meta de renda.</li><li><b>Montar a carteira</b>: a sua atual ou, do zero, o núcleo que o QG escolhe.</li>
          <li><b>Instalar</b> no celular e no computador.</li></ol>
          <p class="faint">Tenha à mão: o app da corretora (se já investe) e uma ideia de quanto pode investir por mês.</p></div>`;
      case 'conta': return `<div class="ob-contas">
          <div class="card"><h3>Apple</h3><p class="faint">No iPhone, iPad ou Mac: confirma com Face ID e pode esconder o seu e-mail.</p><div id="ob-apple"><span class="faint">Carregando…</span></div><p class="ob-ok" id="ob-apple-ok"></p></div>
          <div class="card"><h3>Google</h3><p class="faint">Entre em qualquer aparelho com a sua conta Google.</p><div id="ob-google" class="g-google"><span class="faint">Carregando…</span></div><p class="ob-ok" id="ob-google-ok"></p></div>
          <div class="card"><h3>E-mail</h3><p class="faint">Mandamos um código de 6 dígitos para validar. Ex.: <i>voce@gmail.com</i>.</p><div id="ob-email" class="em-caixa"><span class="faint">Carregando…</span></div><p class="ob-ok" id="ob-email-ok"></p></div>
          <div class="card"><h3>Face ID / digital</h3><p class="faint">Uma passkey guardada neste aparelho (e no iCloud ou no Google, se estiver ativo). Sem senha para lembrar.</p>
            <button type="button" class="btn ghost" id="ob-pk" ${temPasskey() ? '' : 'disabled'}>${temPasskey() ? 'Criar passkey neste aparelho' : 'Este navegador não suporta passkey'}</button><p class="ob-ok" id="ob-pk-ok"></p></div></div>
        <p class="faint">Dica: use dois. Exemplo: Apple no iPhone e e-mail para entrar no PC. Em outro aparelho, você também pode entrar com um código de 8 dígitos gerado num aparelho já conectado.</p>`;
      case 'termos': return `<ul class="ob-lista">
          <li><b>Organizo e calculo.</b> Patrimônio, renda, preço médio, travas e ordem de aporte saem do seu razão.</li>
          <li><b>Nunca envio ordens</b> à corretora nem movo dinheiro. Você executa onde investe.</li>
          <li><b>Não é recomendação de investimento regulada.</b> É método, educação e organização; a decisão é sua.</li>
          <li><b>Os seus dados são só seus:</b> ficam numa nuvem exclusiva sua, que pode ser exportada ou apagada a qualquer momento.</li></ul>
        <label class="ob-aceite"><input type="checkbox" id="ob-aceito" ${S?.perfil?.termos_em || rasc.termos ? 'checked' : ''}> Li e aceito estes termos de uso.</label>`;
      case 'ritmo': return `<div class="grid g2"><div class="ob-campos" style="display:grid;gap:10px">
          <label>Quanto você investe, no mínimo, por mês? (R$)<input id="ob-aporte" inputmode="decimal" placeholder="500" value="${esc(rasc.aporte_minimo ?? '')}"></label>
          <label>Meta de renda mensal em dividendos (R$)<input id="ob-meta" inputmode="decimal" placeholder="5.000" value="${esc(rasc.meta_mensal ?? '')}"></label>
          <label>Dinheiro guardado hoje, pronto para investir (R$)<input id="ob-caixa" inputmode="decimal" placeholder="0" value="${esc(rasc.caixa ?? '')}"></label>
          <p class="faint" style="margin:0">Se já investe, conte aqui só o que está parado (conta ou renda fixa de liquidez diária). As ações e os FIIs entram no próximo passo.</p></div>
          <div id="ob-ex">${exemploRitmo()}</div></div>`;
      case 'carteira': {
        if (!rasc.modo) return `<div class="grid g2 ob-modos">
            <button type="button" class="card ob-modo" data-modo="zero"><h3>Começo do zero</h3><p class="faint">O Manuel e o QG montam o seu núcleo inicial com os dados de hoje e mostram o primeiro aporte, passo a passo.</p></button>
            <button type="button" class="card ob-modo" data-modo="tenho"><h3>Já invisto</h3><p class="faint">Você informa o que tem (código, quantidade e preço médio) e eu coloco cada ativo no bloco certo.</p></button></div>`;
        const troca = `<p><button type="button" class="linkbtn" id="ob-troca">← ${rasc.modo === 'zero' ? 'Na verdade, já invisto' : 'Na verdade, começo do zero'}</button></p>`;
        if (rasc.modo === 'zero') return troca + zeroCorpo();
        return `${troca}<div class="ob-cab faint"><span>Ativo</span><span>Qtd</span><span>Preço médio</span><span>Bloco</span><span></span></div>
          <div id="ob-poss">${rasc.posicoes.map(linhaPos).join('')}</div>
          <div class="actions"><button type="button" class="btn ghost" id="ob-add">＋ Adicionar ativo</button></div>
          <details class="ob-colar"><summary>Colar vários de uma vez</summary><p class="faint">Um ativo por linha: código, quantidade e preço médio. Exemplo:</p>
            <pre class="ob-ex-colar">ITUB4 100 31,50\nMXRF11 250 9,72\nTAEE11 40 35,10</pre>
            <textarea id="ob-colagem" rows="4" placeholder="Cole aqui"></textarea><div class="actions"><button type="button" class="btn ghost" id="ob-colar">Adicionar à lista</button></div></details>
          <p class="faint"><b>Onde achar:</b> no app da corretora, abra <b>Carteira</b> (ou <b>Investimentos</b>) → o ativo: aparecem a <b>quantidade</b> e o <b>preço médio</b>. O bloco é sugerido sozinho; ajuste se precisar.</p>`;
      }
      case 'aparelhos': return `<div class="grid g3 ob-aps">
          <div class="card ob-ap"><h3>iPhone</h3><ol class="ob-lista">
            <li>Abra este endereço no <b>Safari</b>: <code>${esc(location.origin)}</code></li>
            <li>Toque em <b>Compartilhar</b> (o quadrado com a seta) → <b>Adicionar à Tela de Início</b>.</li>
            <li>Abra pelo ícone <b>INSA</b> e entre com a Apple, o Google, o e-mail ou o código abaixo.</li></ol>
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
          <div class="card"><h3>Cockpit</h3><p class="faint">A ordem do mês: quanto vai para a reserva e qual ativo comprar, com o motivo. Ex.: "comprar 12 MXRF11 a até R$ 9,90".</p></div>
          <div class="card"><h3>Estratégia</h3><p class="faint">A sua bola de neve: quando a carteira passa a trabalhar mais do que você e o alvo de aporte de cada ano.</p></div>
          <div class="card"><h3>QG</h3><p class="faint">Os agentes trabalhando: mercado, Mesa de Oportunidades, alertas e o Escrivão conferindo o razão.</p></div>
          <div class="card"><h3>Pelotões e Radar</h3><p class="faint">Cada ativo na ordem de compra, com preço médio e peso; e o mercado ao vivo.</p></div>
          <div class="card"><h3>Manuel</h3><p class="faint">A aba de cima. Pergunte: "o que compro este mês?", "por que TAEE11?", ou registre: "comprei 10 MXRF11 a 9,80".</p></div>
          <div class="card"><h3>Livro-razão</h3><p class="faint">Tudo o que entrou, auditável. Errou? Anule e lance de novo.</p></div></div>`;
      case 'fim': {
        const zero = rasc.modo === 'zero', tot = rasc.posicoes.reduce((a, p) => a + num(p.qtd) * num(p.pm), 0);
        const nucleo = zero ? Object.values(rasc.escolhidos || {}).flat() : [];
        return `<ul class="ob-lista">
          <li>Aporte mínimo: <b>${brl(num(rasc.aporte_minimo))}</b>/mês, subindo 10% acima da inflação todo janeiro · meta: <b>${brl(num(rasc.meta_mensal) || 5000)}</b>/mês</li>
          <li>${zero ? `Núcleo inicial: <b>${esc(nucleo.join(', ') || '—')}</b>` : `Carteira inicial: <b>${rasc.posicoes.length}</b> ativo(s), custo <b>${brl(tot)}</b>`} · caixa <b>${brl(num(rasc.caixa))}</b></li></ul>
          <div class="ob-exemplo"><div class="eyebrow">O seu primeiro mês</div><ol class="ob-lista">
            ${zero ? '<li>Abra a conta na corretora e transfira o primeiro aporte (veja o caminho das pedras no passo anterior).</li>' : ''}
            <li>Abra o <b>Cockpit</b> e siga a ordem do mês.</li><li>Depois de comprar, conte ao Manuel o que fez.</li>
            <li>Quando os dividendos caírem, reinvista na ordem seguinte.</li></ol></div>
          <p class="faint">Você pode corrigir qualquer lançamento depois, no Livro-razão (anular e lançar de novo).</p>`;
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
    if (id === 'carteira' && rasc.modo === 'tenho') {
      rasc.posicoes = [...document.querySelectorAll('.ob-pos')].map(l => ({
        ticker: l.querySelector('.ob-tk').value.trim().toUpperCase(), qtd: l.querySelector('.ob-q').value, pm: l.querySelector('.ob-pm').value, bloco: l.querySelector('.ob-bl').value,
      })).filter(p => p.ticker || p.qtd || p.pm);
    }
    if (id === 'carteira' && rasc.modo === 'zero') document.querySelectorAll('[data-bl]').forEach(sel => { (rasc.escolhidos[sel.dataset.bl] ||= [])[Number(sel.dataset.j)] = sel.value; });
    guardar();
  };

  const validar = (id) => {
    if (id === 'conta' && !rasc.conta && metodosDisp) return 'Crie pelo menos uma forma de entrar (Apple, Google, e-mail ou Face ID): o convite não serve uma segunda vez.';
    if (id === 'termos' && !document.getElementById('ob-aceito').checked) return 'Para seguir, aceite os termos de uso.';
    if (id === 'ritmo' && num(rasc.aporte_minimo) < 0) return 'Aporte inválido.';
    if (id === 'carteira' && !rasc.modo) return 'Escolha: começo do zero ou já invisto.';
    if (id === 'carteira' && rasc.modo === 'zero' && !rasc.sugestao) return 'Aguarde: o QG ainda está montando o núcleo.';
    if (id === 'carteira' && rasc.modo === 'tenho') {
      if (!rasc.posicoes.length) return 'Adicione pelo menos um ativo, ou escolha "começo do zero".';
      for (const p of rasc.posicoes) {
        if (!/^[A-Z]{4}\d{1,2}$/.test(p.ticker)) return `Código inválido: "${p.ticker || '(vazio)'}" (ex.: ITUB4, BTLG11).`;
        if (!(num(p.qtd) > 0)) return `Quantidade de ${p.ticker} precisa ser maior que zero.`;
        if (!(num(p.pm) > 0)) return `Preço médio de ${p.ticker} precisa ser maior que zero.`;
      }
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
    const erroEl = () => document.getElementById('ob-erro');
    document.getElementById('ob-voz').onclick = () => { vozLigada = true; falar(p.fala, null, { tela: false }); document.getElementById('ob-voz').textContent = '🔊 ouvir'; };
    document.getElementById('ob-volta')?.addEventListener('click', () => { lerCampos(p.id); pararFala(); k--; desenhar(); });
    document.getElementById('ob-vai').onclick = avancar;
    document.querySelectorAll('.ob-corpo input, .ob-corpo select').forEach(el => el.addEventListener('input', () => { erroEl().textContent = ''; }));
    if (p.id === 'conta') {
      const ok = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; rasc.conta = true; guardar(); erroEl().textContent = ''; };
      const falha = (e) => { erroEl().textContent = e.message; };
      metodos().then(m => {
        metodosDisp = m;
        if (m.google?.email) ok('ob-google-ok', `✓ Vinculada: ${m.google.email}`);
        if (m.apple?.email) ok('ob-apple-ok', `✓ Vinculada: ${m.apple.email}`);
        if (m.email?.email) ok('ob-email-ok', `✓ Validado: ${m.email.email}`);
        if (m.passkeys) ok('ob-pk-ok', `✓ ${m.passkeys} passkey(s) criada(s)`);
        const cg = document.getElementById('ob-google'), ca = document.getElementById('ob-apple'), ce = document.getElementById('ob-email');
        if (cg) { if (!m.google_client_id) cg.closest('.card').remove(); else { cg.innerHTML = ''; botaoGoogle(cg, m.google_client_id, { texto: 'signup_with', aoConcluir: (r) => ok('ob-google-ok', `✓ Vinculada: ${r.email}`), aoFalhar: falha }).catch(e => { cg.innerHTML = `<span class="faint">${esc(e.message)}</span>`; }); } }
        if (ca) { if (!m.apple_client_id) ca.closest('.card').remove(); else botaoApple(ca, m.apple_client_id, { texto: 'Continuar com a Apple', aoConcluir: (r) => ok('ob-apple-ok', `✓ Vinculada: ${r.email}`), aoFalhar: falha }); }
        if (ce) { if (!m.email_ativo) ce.closest('.card').remove(); else if (!m.email?.email) blocoEmail(ce, { modo: 'vincular', aoConcluir: (r) => { ce.innerHTML = ''; ok('ob-email-ok', `✓ Validado: ${r.email}`); }, aoFalhar: falha }); else ce.innerHTML = ''; }
        // sem nenhum método possível (sem provedores e navegador sem passkey), o passo não trava: fica o código de 8 dígitos
        if (!m.google_client_id && !m.apple_client_id && !m.email_ativo && !temPasskey()) metodosDisp = null;
      }).catch(() => { metodosDisp = null; });
      document.getElementById('ob-pk')?.addEventListener('click', async (e) => {
        e.target.disabled = true;
        try { await criarPasskey(); ok('ob-pk-ok', '✓ Passkey criada. Da próxima vez, entre com o Face ID ou a digital.'); }
        catch (err) { falha(err); } finally { e.target.disabled = false; }
      });
    }
    if (p.id === 'ritmo') {
      const re = () => { lerCampos('ritmo'); document.getElementById('ob-ex').innerHTML = exemploRitmo(); };
      ['ob-aporte', 'ob-meta', 'ob-caixa'].forEach(id => document.getElementById(id).addEventListener('input', re));
    }
    if (p.id === 'carteira') {
      document.querySelectorAll('.ob-modo').forEach(b => b.onclick = () => { rasc.modo = b.dataset.modo; guardar(); desenhar(); });
      document.getElementById('ob-troca')?.addEventListener('click', () => { lerCampos('carteira'); rasc.modo = rasc.modo === 'zero' ? 'tenho' : 'zero'; guardar(); desenhar(); });
      if (rasc.modo === 'zero' && !rasc.sugestao) {
        api('/api/onboarding/sugestao', { method: 'POST', body: { aporte: num(rasc.aporte_minimo), caixa: num(rasc.caixa) } })
          .then(r => { rasc.sugestao = r; rasc.escolhidos = null; guardar(); if (passos[k].id === 'carteira') desenhar(); })
          .catch(e => { const el = document.getElementById('ob-sg'); if (el) el.innerHTML = `Não consegui consultar o mercado agora (${esc(e.message)}). <button type="button" class="linkbtn" id="ob-sg-de-novo">tentar de novo</button>`; document.getElementById('ob-sg-de-novo')?.addEventListener('click', desenhar); });
      }
      if (rasc.modo === 'zero') document.querySelectorAll('[data-bl]').forEach(sel => sel.onchange = () => { lerCampos('carteira'); });
      if (rasc.modo === 'tenho') {
        const caixa = document.getElementById('ob-poss');
        const ligar = () => caixa.querySelectorAll('.ob-pos').forEach(l => {
          l.querySelector('.ob-del').onclick = () => { l.remove(); };
          l.querySelector('.ob-tk').onchange = (e) => { const t = e.target.value.trim().toUpperCase(); e.target.value = t; l.querySelector('.ob-bl').value = blocoSugerido(t); };
        });
        document.getElementById('ob-add').onclick = () => { caixa.insertAdjacentHTML('beforeend', linhaPos({}, caixa.children.length)); ligar(); caixa.lastElementChild.querySelector('.ob-tk').focus(); };
        document.getElementById('ob-colar').onclick = () => {
          lerCampos('carteira');
          const novas = lerColagem(document.getElementById('ob-colagem').value);
          if (!novas.length) return;
          rasc.posicoes = [...rasc.posicoes, ...novas]; guardar(); desenhar(); toast(`${novas.length} ativo(s) adicionados. Confira os números.`);
        };
        if (!rasc.posicoes.length) document.getElementById('ob-add').click(); else ligar();
      }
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
    // mudou o aporte depois de ver o núcleo: refaz a primeira ordem com o valor novo
    if (p.id === 'ritmo' && rasc.sugestao && num(rasc.aporte_minimo) !== rasc.sugestao.ordem?.aporte) { rasc.sugestao = null; guardar(); }
    if (p.id === 'fim') {
      const b = document.getElementById('ob-vai'); b.disabled = true; b.textContent = 'Gravando…';
      try {
        await api('/api/onboarding', { method: 'POST', body: {
          aporte_minimo: num(rasc.aporte_minimo), meta_mensal: num(rasc.meta_mensal) || 5000, caixa: num(rasc.caixa),
          posicoes: rasc.modo === 'tenho' ? rasc.posicoes.map(x => ({ ticker: x.ticker, qtd: num(x.qtd), pm: num(x.pm), bloco: x.bloco })) : [],
          escolhidos: rasc.modo === 'zero' ? rasc.escolhidos : null } });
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
