// Peças comuns do Escrivão: o lançamento proposto, o reconhecimento de proventos pelo valor e o que ainda pode ser desfeito.
// Quem lê o extrato e identifica cada movimento é o src/extrato.ts.

export interface Lanc { tipo: string; data: string; ticker?: string | null; qtd?: number | null; preco?: number | null; valor?: number | null; custos?: number | null; subtipo?: string | null; estimado?: boolean; nota: string }

const r2 = (x: number) => Math.round(x * 100) / 100;

export interface Possivel { ticker: string; data_com: string; valor: number; fii: boolean }

// JCP chega com IR retido (17,5% desde 2026; 15% nos declarados antes): ações podem cair pelo bruto ou pelo líquido
const LIQUIDO = [1, 0.825, 0.85];
const CENTAVO = 0.0101;

/** O valor que entrou é provento de algum ativo? Bate (± 1 centavo) com um provento, ou com dois FIIs pagos no mesmo dia.
 *  Mais de uma explicação possível = ambíguo: quem decide é o Comandante. */
export function reconhecerProvento(valor: number, possiveis: Possivel[]): { ticker: string; valor: number; fii: boolean }[][] {
  const bate = (x: number) => Math.abs(x - valor) <= CENTAVO;
  const um = possiveis.filter(p => (p.fii ? [1] : LIQUIDO).some(k => bate(r2(p.valor * k)))).map(p => [{ ticker: p.ticker, valor, fii: p.fii }])
    .filter((a, i, l) => l.findIndex(b => b[0].ticker === a[0].ticker) === i);   // dois meses iguais do mesmo ativo não são dúvida
  if (um.length) return um;
  const fiis = possiveis.filter(p => p.fii);
  return fiis.flatMap((a, i) => fiis.slice(i + 1).filter(b => b.ticker !== a.ticker && bate(r2(a.valor + b.valor)))
    .map(b => [{ ticker: a.ticker, valor: a.valor, fii: true }, { ticker: b.ticker, valor: r2(valor - a.valor), fii: true }]));
}

/** Identidade de um lote para não repetir o que foi desfeito. O valor entra na conta: desfazer um aporte ou provento bloqueia
 *  aquele valor, não todos os seguintes. O rendimento da renda fixa muda todo dia: bloqueia pelo tipo. */
export const assinaturaLote = (l: { lancamentos: Lanc[] }) =>
  l.lancamentos.map(x => `${x.tipo}${x.ticker ?? ''}${x.qtd ?? (x.tipo === 'rendimento_rf' ? '' : x.valor) ?? ''}`).join('|');

/** Lotes automáticos que ainda valem: sai o que foi desfeito e o que foi todo anulado ou reclassificado no Livro-razão. */
export function automaticosVivos<T extends { ids: number[]; desfeito?: number }>(lotes: T[], movs: { id?: number; anulado?: number | boolean | null }[]): T[] {
  const vivos = new Set(movs.filter(m => !m.anulado).map(m => m.id));
  return lotes.filter(l => !l.desfeito && l.ids.some(id => vivos.has(id)));
}
