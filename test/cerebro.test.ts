import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { termos, ranquear, notaValida, entradaConversa, cabecalhoDiario, caminhoDiario, agoraLisboa, textoBusca } from '../src/cerebro.ts';
import { lerCofre, escreverCofre } from '../desktop/cerebro.ts';

test('termos: tickers, palavras com peso, sem palavras vazias nem acentos', () => {
  assert.deepEqual(termos('Qual é a minha tese do BTLG11 para a previdência?'), ['btlg11', 'tese', 'previdencia']);
});

test('ranquear: título pesa, várias palavras pesam mais, trecho em volta do achado', () => {
  const notas = [
    { caminho: 'Teses/BTLG11.md', titulo: 'BTLG11', conteudo: 'Galpões logísticos. Tese: renda mensal estável.', mtime: 1 },
    { caminho: 'Diversos.md', titulo: 'Diversos', conteudo: 'lista de compras, btlg11 citado uma vez', mtime: 1 },
    { caminho: 'Nada.md', titulo: 'Nada', conteudo: 'sem relação', mtime: 1 },
  ];
  const r = ranquear(notas, ['btlg11', 'tese'], 3);
  assert.equal(r.length, 2);
  assert.equal(r[0].titulo, 'BTLG11');
  assert.match(r[0].trecho, /Galpões/);
});

test('notaValida recusa caminhos perigosos e corta notas enormes', () => {
  assert.equal(notaValida({ caminho: '../fora.md', conteudo: 'x' }), null);
  assert.equal(notaValida({ caminho: 'nota.txt', conteudo: 'x' }), null);
  const n = notaValida({ caminho: 'Pasta\\Nota.md', conteudo: 'a'.repeat(30000) })!;
  assert.equal(n.caminho, 'Pasta/Nota.md'); assert.equal(n.titulo, 'Nota'); assert.equal(n.conteudo.length, 20000);
  assert.equal(textoBusca({ caminho: 'x.md', titulo: 'Previdência', conteudo: 'AÇÕES' }), 'previdencia\nacoes');
});

test('diário: caminho, cabeçalho e entrada de conversa', () => {
  const { dia } = agoraLisboa(new Date('2026-12-21T21:40:00Z'));
  assert.equal(caminhoDiario(dia), 'INSA Command/Diário/2026-12-21.md');
  assert.match(cabecalhoDiario(dia), /# Diário do Manuel · 21\/12\/2026/);
  assert.doesNotMatch(entradaConversa('21:40', 'leitura', '## 1. Status\nok'), /\n## 1\./);
  assert.match(entradaConversa('21:40', 'Onde aportar?', 'BTLG11.'), /## 21:40 · Conversa\n\*\*Comandante:\*\* Onde aportar\?\n\n\*\*Manuel:\*\* BTLG11\./);
});

test('ponte do PC: lê só .md do cofre, ignora .obsidian, escreve só dentro dele', async () => {
  const raiz = await mkdtemp(join(tmpdir(), 'cofre-'));
  await mkdir(join(raiz, '.obsidian')); await writeFile(join(raiz, '.obsidian', 'app.md'), 'config');
  await mkdir(join(raiz, 'Teses')); await writeFile(join(raiz, 'Teses', 'BTLG11.md'), '---\ntags: [fii, logistica]\n---\nTese #longo-prazo');
  await writeFile(join(raiz, 'foto.png'), 'x');
  const l = await lerCofre(raiz, 0);
  assert.deepEqual(l.todos, ['Teses/BTLG11.md']);
  assert.match(l.notas[0].tags!, /fii.*logistica.*longo-prazo/);
  const ok = await escreverCofre(raiz, [
    { id: 1, caminho: 'INSA Command/Diário/2026-12-21.md', conteudo: '\n## 21:40 · Conversa\n', modo: 'anexar' },
    { id: 2, caminho: '../fora.md', conteudo: 'mal', modo: 'anexar' },
    { id: 3, caminho: 'Teses/BTLG11.md', conteudo: 'sobrescrever', modo: 'criar' },
  ], (rel) => rel.includes('Diário') ? '# Diário\n' : '');
  assert.deepEqual(ok, [1, 3]);
  assert.equal(await readFile(join(raiz, 'INSA Command', 'Diário', '2026-12-21.md'), 'utf8'), '# Diário\n\n## 21:40 · Conversa\n');
  assert.ok(!existsSync(join(raiz, '..', 'fora.md')));
  assert.match(await readFile(join(raiz, 'Teses', 'BTLG11.md'), 'utf8'), /Tese #longo-prazo$/);   // nota do Comandante intacta
});
