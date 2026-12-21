// Ponte do cérebro: o app do PC lê o cofre Obsidian do Comandante e grava o diário do Manuel nele.
// O cofre fica só no PC; a página (nuvem ou local) pede as notas alteradas e manda o que deve ser escrito.
// Segurança: só arquivos .md dentro da pasta escolhida, nunca fora dela, nunca a pasta .obsidian.

import { readdir, stat, readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, resolve, sep, dirname } from 'node:path';

const MAX_ARQUIVOS = 4000, MAX_BYTES = 300_000, MAX_CONTEUDO = 20_000;
const IGNORAR = new Set(['.obsidian', '.trash', '.git', 'node_modules', '.stfolder']);

export interface NotaCofre { caminho: string; titulo: string; conteudo: string; tags: string | null; mtime: number }

async function listar(raiz: string) {
  const out: { abs: string; rel: string; mtime: number; size: number }[] = [];
  const andar = async (dir: string) => {
    if (out.length >= MAX_ARQUIVOS) return;
    const itens = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const it of itens) {
      if (out.length >= MAX_ARQUIVOS) return;
      if (it.name.startsWith('.') || IGNORAR.has(it.name)) continue;
      const abs = join(dir, it.name);
      if (it.isDirectory()) await andar(abs);
      else if (it.isFile() && it.name.toLowerCase().endsWith('.md')) {
        const s = await stat(abs).catch(() => null);
        if (s && s.size <= MAX_BYTES) out.push({ abs, rel: relative(raiz, abs).split(sep).join('/'), mtime: Math.round(s.mtimeMs), size: s.size });
      }
    }
  };
  await andar(raiz);
  return out;
}

function tagsDe(txt: string) {
  const fm = txt.match(/^---\n([\s\S]*?)\n---/);
  const t = new Set<string>();
  const linha = fm?.[1].match(/^tags:\s*(.+)$/m)?.[1];
  if (linha) for (const x of linha.replace(/[[\]]/g, '').split(/[,\s]+/)) if (x) t.add(x.replace(/^#/, ''));
  for (const m of txt.matchAll(/(?:^|\s)#([\p{L}\d_/-]{2,40})/gu)) t.add(m[1]);
  return t.size ? [...t].slice(0, 20).join(' ') : null;
}

/** Notas alteradas desde `desde` (ms) e a lista completa de caminhos (para tirar do índice o que foi apagado). */
export async function lerCofre(raiz: string, desde = 0) {
  if (!raiz || !existsSync(raiz)) throw new Error('Pasta do cofre não encontrada.');
  const arqs = await listar(raiz);
  const notas: NotaCofre[] = [];
  for (const a of arqs.filter(a => a.mtime > desde)) {
    const txt = await readFile(a.abs, 'utf8').catch(() => null);
    if (txt == null) continue;
    notas.push({ caminho: a.rel, titulo: a.rel.split('/').pop()!.replace(/\.md$/i, ''), conteudo: txt.slice(0, MAX_CONTEUDO), tags: tagsDe(txt), mtime: a.mtime });
  }
  return { notas, todos: arqs.map(a => a.rel), agora: Date.now(), limite: arqs.length >= MAX_ARQUIVOS };
}

/** Grava o que o Manuel escreveu (diário, decisões). Devolve os ids gravados. */
export async function escreverCofre(raiz: string, itens: { id: number; caminho: string; conteudo: string; modo: 'anexar' | 'criar' }[], cabecalho: (caminho: string) => string) {
  if (!raiz || !existsSync(raiz)) throw new Error('Pasta do cofre não encontrada.');
  const base = resolve(raiz), ok: number[] = [];
  for (const it of itens) {
    const rel = String(it.caminho || '').replace(/\\/g, '/');
    if (!rel.endsWith('.md') || rel.split('/').some(p => p === '..' || p.startsWith('.'))) continue;
    const abs = resolve(base, ...rel.split('/'));
    if (!abs.startsWith(base + sep)) continue;   // nunca fora do cofre
    await mkdir(dirname(abs), { recursive: true });
    if (it.modo === 'criar' && existsSync(abs)) { ok.push(it.id); continue; }   // não sobrescreve nota do Comandante
    if (!existsSync(abs)) await writeFile(abs, cabecalho(rel), 'utf8');
    await appendFile(abs, String(it.conteudo ?? ''), 'utf8');
    ok.push(it.id);
  }
  return ok;
}
