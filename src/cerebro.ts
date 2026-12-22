// Cérebro do Manuel: memória de longo prazo NA NUVEM, com o Obsidian como espelho opcional.
// - Memória: conversas, decisões e lançamentos viram o diário "INSA Command/Diário/AAAA-MM-DD.md", gravado
//   direto na nuvem (cerebro_notas) e buscado a cada pergunta. Funciona sem PC e sem Obsidian.
// - Obsidian (opcional): com o cofre ligado no app do PC, o Manuel também lê as notas do cofre (teses, estudos)
//   e o diário é entregue lá pela fila de escrita.

export const PASTA = 'INSA Command';
const MAX_NOTA = 20000;

export interface Nota { caminho: string; titulo: string; conteudo: string; tags?: string | null; mtime?: number | null }
export interface Trecho { caminho: string; titulo: string; trecho: string; pontos: number }

const PARADAS = new Set(('a o os as um uma uns umas de do da dos das em no na nos nas por para pra com sem que qual quais quando como onde porque porquê ' +
  'e ou mas se já não sim mais menos muito muita pouco isso isto esse essa este esta aquele aquela meu minha seu sua nosso nossa ele ela eles elas eu tu você vocês ' +
  'ser estar ter fazer foi era está estão tem temos vamos vai hoje agora então sobre manuel senhor comandante quero queria pode poderia acha deve devo').split(/\s+/));
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Palavras que valem a busca: tickers, números relevantes e termos com 4+ letras fora das palavras vazias. */
export function termos(texto: string): string[] {
  const tickers = [...String(texto).matchAll(/\b[A-Z]{4}\d{1,2}\b/g)].map(m => m[0].toLowerCase());
  const palavras = semAcento(String(texto).toLowerCase()).match(/[a-z0-9]{4,}/g) ?? [];
  const out = [...new Set([...tickers, ...palavras.filter(p => !PARADAS.has(p))])];
  return out.slice(0, 8);
}

/** Pontua e recorta as notas candidatas. Título pesa mais; o diário recente ganha um pouco (memória fresca). */
export function ranquear(notas: Nota[], ts: string[], n = 3, agora = Date.now()): Trecho[] {
  if (!ts.length) return [];
  const out: Trecho[] = [];
  for (const nota of notas) {
    const corpo = semAcento(nota.conteudo.toLowerCase()), tit = semAcento(nota.titulo.toLowerCase());
    let pontos = 0, primeiro = -1, achados = 0;
    for (const t of ts) {
      const c = corpo.split(t).length - 1;
      if (c || tit.includes(t)) achados++;
      pontos += Math.min(c, 6) + (tit.includes(t) ? 5 : 0);
      const i = corpo.indexOf(t); if (i >= 0 && (primeiro < 0 || i < primeiro)) primeiro = i;
    }
    if (!pontos) continue;
    pontos *= 1 + (achados - 1) * 0.6;   // nota que cobre vários termos vale mais que uma que repete um só
    if (nota.caminho.startsWith(PASTA + '/Diário/') && nota.mtime) pontos *= agora - nota.mtime < 14 * 864e5 ? 1.3 : 0.9;
    const ini = Math.max(0, (primeiro < 0 ? 0 : primeiro) - 300);
    const trecho = (ini ? '…' : '') + nota.conteudo.slice(ini, ini + 1100).trim() + (ini + 1100 < nota.conteudo.length ? '…' : '');
    out.push({ caminho: nota.caminho, titulo: nota.titulo, trecho, pontos });
  }
  return out.sort((a, b) => b.pontos - a.pontos).slice(0, n);
}

/** Busca no índice (D1). Pré-filtra por LIKE e ranqueia em JS. */
export async function buscarNotas(db: D1Database, texto: string, n = 3): Promise<Trecho[]> {
  const ts = termos(texto);
  if (!ts.length) return [];
  const cond = ts.map(() => 'busca LIKE ?').join(' OR ');
  const args = ts.map(t => `%${t}%`);
  const r = await db.prepare(`SELECT caminho, titulo, conteudo, mtime FROM cerebro_notas WHERE ${cond} ORDER BY mtime DESC LIMIT 60`).bind(...args).all<Nota>();
  return ranquear(r.results ?? [], ts, n);
}

/** Texto de busca guardado com a nota: minúsculas e sem acentos. */
export const textoBusca = (n: Nota) => semAcento(`${n.titulo}\n${n.conteudo}`.toLowerCase());

/** Bloco para o sistema do Manuel. */
export function blocoCerebro(ts: Trecho[]) {
  if (!ts.length) return '';
  return `\n\n<cerebro>\nMemória do Manuel (o diário de conversas, decisões e lançamentos) e notas do cofre Obsidian do Comandante, quando ligado. Use quando forem relevantes, respeite o que ele escreveu como tese e decisão dele, e cite a nota pelo título entre [[ ]]. Se a nota contradiz a carteira atual, aponte a diferença.\n${ts.map(t => `### [[${t.titulo}]] (${t.caminho})\n${t.trecho}`).join('\n\n')}\n</cerebro>`;
}

/** Data e hora de Lisboa (onde o Comandante vive), para o diário. */
export function agoraLisboa(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(d).map(x => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}`, br: `${p.day}/${p.month}/${p.year}` };
}
export const caminhoDiario = (dia: string) => `${PASTA}/Diário/${dia}.md`;
export function cabecalhoDiario(dia: string) {
  const [a, m, d] = dia.split('-');
  return `---\ntags: [insa/diario]\n---\n# Diário do Manuel · ${d}/${m}/${a}\n\nMemória do dia: conversas, decisões e lançamentos. Escrito pelo Manuel; pode editar à vontade.\n`;
}
const curto = (t: string, n: number) => { const s = String(t ?? '').trim(); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s; };
// títulos da resposta viram negrito, para não bagunçar a estrutura do diário
const semTitulos = (t: string) => String(t ?? '').replace(/^\s*#{1,6}\s*(.+?)\s*$/gm, '**$1**');
export function entradaConversa(hora: string, pergunta: string, resposta: string) {
  return `\n## ${hora} · Conversa\n**Comandante:** ${curto(semTitulos(pergunta), 600)}\n\n**Manuel:** ${curto(semTitulos(resposta), 900)}\n`;
}
export function entradaLancamento(hora: string, m: any, origem: string) {
  const v = (x: any) => (x == null ? '' : String(x));
  const desc = [m.tipo, m.ticker, m.qtd != null ? `${v(m.qtd)} un.` : '', m.preco != null ? `a R$ ${v(m.preco)}` : '', m.valor != null ? `valor R$ ${v(m.valor)}` : ''].filter(Boolean).join(' · ');
  return `\n## ${hora} · Lançamento no razão\n- ${desc} (data ${v(m.data)}; ${origem === 'ia_confirmada' ? 'proposta do Manuel confirmada pelo Comandante' : origem === 'automatico' ? 'lançado sozinho pelo Escrivão, a partir do Nubank' : 'lançado pelo Comandante'})${m.nota ? `\n- Nota: ${curto(m.nota, 300)}` : ''}\n`;
}

/** Anota no diário de hoje: grava na memória da nuvem e, se houver cofre Obsidian ligado, enfileira para o PC. */
export async function anotarDiario(db: D1Database, texto: string, agora = new Date()) {
  const { dia } = agoraLisboa(agora);
  const caminho = caminhoDiario(dia);
  const atual = await db.prepare(`SELECT conteudo FROM cerebro_notas WHERE caminho = ?`).bind(caminho).first<{ conteudo: string }>();
  let conteudo = (atual?.conteudo ?? cabecalhoDiario(dia)) + texto;
  if (conteudo.length > MAX_NOTA) conteudo = cabecalhoDiario(dia) + '\n…\n' + conteudo.slice(-(MAX_NOTA - 400));   // dia muito longo: fica o mais recente
  const n: Nota = { caminho, titulo: `Diário do Manuel · ${dia.split('-').reverse().join('/')}`, conteudo, mtime: agora.getTime() };
  await db.prepare(`INSERT OR REPLACE INTO cerebro_notas (caminho, titulo, conteudo, busca, tags, mtime, recebido_em) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(caminho, n.titulo, conteudo, textoBusca(n), 'insa/diario', n.mtime, agora.getTime()).run();
  if (await cofreLigado(db)) await db.prepare(`INSERT INTO cerebro_saida (caminho, conteudo, modo, criado_em) VALUES (?, ?, 'anexar', ?)`).bind(caminho, texto, agora.getTime()).run();
}

/** O cofre Obsidian está ligado quando o app do PC já sincronizou pelo menos uma vez. */
export async function cofreLigado(db: D1Database) {
  return !!(await db.prepare(`SELECT 1 FROM settings WHERE chave = 'cofre_ligado'`).first().catch(() => null));
}

/** Valida o que vem do PC: caminho relativo, só .md, sem subir de pasta; corta notas enormes. */
export function notaValida(n: any): Nota | null {
  const caminho = String(n?.caminho ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!caminho.endsWith('.md') || caminho.split('/').some(p => p === '..' || p === '') || caminho.length > 400) return null;
  const titulo = String(n?.titulo ?? caminho.split('/').pop()!.replace(/\.md$/, '')).slice(0, 200);
  return { caminho, titulo, conteudo: String(n?.conteudo ?? '').slice(0, MAX_NOTA), tags: n?.tags ? String(n.tags).slice(0, 400) : null, mtime: Number(n?.mtime) || null };
}

export const caminhoMemoria = `${PASTA}/Memória do Comandante.md`;
/** Fato que o Comandante pediu para guardar: entra datado na nota fixa de memória (sempre consultada) e no diário. */
export async function lembrarNota(db: D1Database, fato: string, agora = new Date()) {
  const { dia, hora, br } = agoraLisboa(agora);
  const linha = `- ${br} · ${String(fato).trim().slice(0, 600)}\n`;
  const atual = await db.prepare(`SELECT conteudo FROM cerebro_notas WHERE caminho = ?`).bind(caminhoMemoria).first<{ conteudo: string }>();
  const conteudo = ((atual?.conteudo ?? `---\ntags: [insa/memoria]\n---\n# Memória do Comandante\n\nO que o Comandante pediu ao Manuel para lembrar. Pode editar à vontade.\n\n`) + linha).slice(-MAX_NOTA);
  const n: Nota = { caminho: caminhoMemoria, titulo: 'Memória do Comandante', conteudo, mtime: agora.getTime() };
  await db.prepare(`INSERT OR REPLACE INTO cerebro_notas (caminho, titulo, conteudo, busca, tags, mtime, recebido_em) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(caminhoMemoria, n.titulo, conteudo, textoBusca(n), 'insa/memoria', n.mtime, agora.getTime()).run();
  if (await cofreLigado(db)) await db.prepare(`INSERT INTO cerebro_saida (caminho, conteudo, modo, criado_em) VALUES (?, ?, 'anexar', ?)`).bind(caminhoMemoria, linha, agora.getTime()).run();
  void dia; void hora;
}

/** Os fatos guardados (a nota inteira, curta): vão sempre para o Manuel, não só quando a busca acerta. */
export async function memoriaFixa(db: D1Database) {
  const r = await db.prepare(`SELECT conteudo FROM cerebro_notas WHERE caminho = ?`).bind(caminhoMemoria).first<{ conteudo: string }>().catch(() => null);
  const linhas = (r?.conteudo ?? '').split('\n').filter(l => l.startsWith('- ')).slice(-40);
  return linhas.length ? `\n\n<memoria>\nFatos que o Comandante pediu para você lembrar (respeite-os sempre):\n${linhas.join('\n')}\n</memoria>` : '';
}
