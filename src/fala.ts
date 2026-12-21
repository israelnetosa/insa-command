// Texto para voz: transforma a resposta escrita (markdown, símbolos, siglas) em frases que soam naturais.
// Usado pelo servidor (voz natural do Gemini) e pelo app (voz do aparelho), para os dois lerem igual.

/** Vozes masculinas do Gemini TTS, da mais "J.A.R.V.I.S." para a mais informal. */
export const VOZES_MASCULINAS: [string, string][] = [
  ['Charon', 'barítono grave, o mentor (padrão)'],
  ['Algieba', 'suave'],
  ['Sadaltager', 'experiente'],
  ['Iapetus', 'clara'],
  ['Orus', 'firme'],
  ['Rasalgethi', 'de locutor'],
  ['Schedar', 'equilibrada'],
  ['Umbriel', 'descontraída'],
];

export type Tom = 'alerta' | 'conquista' | 'ensino' | 'padrao';

/** Lê a intenção da fala para o Manuel entregar com a emoção certa (risco, conquista, ensino ou briefing). */
export function tomDaFala(texto: string): Tom {
  const t = String(texto ?? '').toLowerCase();
  if (/\b(alerta|aten[cç][aã]o|cuidado|risco|cr[ií]tic|queda forte|stop|corte|travad|bloquead|acima do teto|perig)/.test(t)) return 'alerta';
  if (/\b(parab[eé]ns|marco (atingido|batido|alcan[cç]ado)|recorde|conquist|bateu|atingiu|superou|novo m[aá]ximo)/.test(t)) return 'conquista';
  if (/\b(significa|funciona|porque|por que|lembre|regra|princ[ií]pio|disciplina|longo prazo|li[cç][aã]o|juros compostos|paci[eê]ncia)/.test(t)) return 'ensino';
  return 'padrao';
}

const TONS: Record<Tom, string> = {
  alerta: 'Composed urgency: firmer, a touch slower and lower, grave and protective, a mentor flagging a risk without any alarm or panic.',
  conquista: 'Restrained pride: a warm smile in the voice, celebrating progress with dignity, then settling back into calm discipline.',
  ensino: 'Patient teacher: clear, warm and deliberate, as if passing on hard-won wisdom to a protégé he believes in.',
  padrao: 'Confident briefing: steady, precise and reassuring, like a trusted advisor reporting at the end of the day.',
};

/**
 * Pedido para o Gemini TTS no formato do guia oficial de prompts (perfil, cena, notas de direção e TRANSCRIPT).
 * Só o que vem depois de "#### TRANSCRIPT" é falado; antes disso é direção de atuação, que não deve ser lida.
 */
export function pedidoVoz(fala: string, tom: Tom = tomDaFala(fala)) {
  return `# AUDIO PROFILE: Manuel
## Mentor and wealth strategist of a private investment command center; the trusted counsellor of a long-term investor.
### THE SCENE
A quiet private command room. Manuel speaks to one person only, close to the microphone, like a seasoned mentor across a desk: unhurried, certain, warm.
### DIRECTOR'S NOTES
Voice: mature male baritone, rich chest resonance, polished and articulate diction.
Persona: a mentor who has lived through many market cycles; calm authority, quiet warmth and a discreet dry wit. Never salesy, never robotic, never theatrical.
Language and accent: native Brazilian Portuguese, neutral São Paulo accent, natural Brazilian intonation. Never European Portuguese, never an English accent. Spelled stock-ticker letters are said the Brazilian way.
Pacing: measured and fluid, connected phrases; slightly slower on numbers, money values and the key decision; a brief natural pause before the conclusion; statements end with settled, downward intonation.
Emphasis: lean gently on the one number or action that matters most.
Tone for this message: ${TONS[tom]}
Only speak the transcript. Never read these notes aloud.
#### TRANSCRIPT
${fala}`;
}

/** Letras como se fala no Brasil, para códigos da B3 (BTLG11 → "bê tê éle gê onze"). */
const LETRAS: Record<string, string> = {
  A: 'á', B: 'bê', C: 'cê', D: 'dê', E: 'é', F: 'éfe', G: 'gê', H: 'agá', I: 'i', J: 'jota', K: 'cá', L: 'éle', M: 'ême',
  N: 'ene', O: 'ó', P: 'pê', Q: 'quê', R: 'érre', S: 'ésse', T: 'tê', U: 'u', V: 'vê', W: 'dáblio', X: 'xis', Y: 'ípsilon', Z: 'zê',
};
const soletrar = (s: string) => s.split('').map(c => LETRAS[c] ?? c).join(' ');
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const SIGLAS: [RegExp, string][] = [
  [/\bPM\b/g, 'preço médio'],
  [/\bDY\b/g, 'dividend yield'],
  [/\bYoC\b/gi, 'yield on cost'],
  [/\bFIIs\b/g, 'fundos imobiliários'],
  [/\bFII\b/g, 'fundo imobiliário'],
  [/\bJCP\b/g, 'juros sobre capital próprio'],
  [/\bIA\b/g, 'I.A.'],
  [/\bM\.A\.N\.U\.E\.L\./g, 'Manuel'],
  [/\bvs\.?\b/gi, 'contra'],
  [/\best\.\b/g, 'estimado'],
];

const centavos = (int: string, dec?: string) => {
  const inteiro = int.replace(/\./g, '');
  const reais = Number(inteiro) === 1 ? '1 real' : `${int} reais`;
  if (!dec || /^0+$/.test(dec)) return reais;
  const c = Number(dec.padEnd(2, '0').slice(0, 2));
  return `${reais} e ${c} ${c === 1 ? 'centavo' : 'centavos'}`;
};

export function paraFala(texto: string, max = 1500): string {
  let t = String(texto ?? '');
  t = t.replace(/```[\s\S]*?```/g, ' ')                       // blocos de código
    .replace(/\[(.+?)\]\((.+?)\)/g, '$1')                     // links
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^\s*#{1,4}\s*(.+?)\s*$/gm, '$1.')            // títulos de seção viram frase
    .replace(/[*_`#>~]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')   // emojis
    .replace(/^\s*(?:[-•]|\d+\.)\s+/gm, '');                  // marcadores de lista
  // dinheiro: "+R$ 1.234,56" → "mais 1.234 reais e 56 centavos"
  t = t.replace(/([+\-−])\s?R\$\s?(\d[\d.]*)(?:,(\d{1,2}))?/g, (_, s, i, d) => `${s === '+' ? 'mais' : 'menos'} ${centavos(i, d)}`)
    .replace(/R\$\s?(\d[\d.]*)(?:,(\d{1,2}))?/g, (_, i, d) => centavos(i, d));
  t = t.replace(/\/m[eê]s\b/g, ' por mês').replace(/\/ano\b/g, ' por ano')
    .replace(/([+])(\d)/g, 'mais $2').replace(/(^|[\s(])[-−](\d)/g, '$1menos $2')
    .replace(/(\d)\s?%/g, '$1 por cento')
    .replace(/▲/g, 'alta de').replace(/▼/g, 'queda de')
    .replace(/\s?→\s?/g, ' para ').replace(/\s?×\s?/g, ' vezes ')
    .replace(/(\d+)\s*\/\s*(\d+)\s+cotas/g, '$1 de $2 cotas')
    .replace(/\b([A-Z]{4})(\d{1,2})\b/g, (_, l, n) => `${soletrar(l)} ${n}`)   // BTLG11 → "bê tê éle gê 11"
    .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (m, d, mm, a) => MESES[+mm - 1] ? `${+d} de ${MESES[+mm - 1]} de ${a}` : m)
    .replace(/\b(\d{1,2})\/(\d{1,2})\b(?!\s*cotas)/g, (m, d, mm) => (MESES[+mm - 1] && +d <= 31) ? `${+d} de ${MESES[+mm - 1]}` : m)
    .replace(/\ba\.a\./gi, 'ao ano').replace(/\ba\.m\./gi, 'ao mês')
  for (const [re, s] of SIGLAS) t = t.replace(re, s);
  // separadores visuais viram pausas curtas; quebras de linha viram fim de frase
  t = t.replace(/\s*[·|]\s*/g, ', ').replace(/\s*;\s*/g, '; ')
    .split(/\n+/).map(l => l.trim()).filter(Boolean)
    .map(l => /[.!?:;,]$/.test(l) ? l.replace(/[:;,]$/, '.') : l + '.').join(' ')
    .replace(/\s{2,}/g, ' ').replace(/\s+([.,!?])/g, '$1').replace(/([.,!?]){2,}/g, '$1').trim();
  if (t.length > max) { const corte = t.lastIndexOf('. ', max); t = t.slice(0, corte > max * 0.5 ? corte + 1 : max); }
  return t;
}
