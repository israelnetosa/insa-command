// Auditoria diária do Escrivão: o banco (Nubank via Open Finance) prevalece. Compara posições, renda fixa, caixa
// e proventos com o razão e devolve as pendências, cada uma com a correção pronta para o Comandante confirmar.
// Nada é gravado aqui: a gravação continua exigindo o toque do dono.

export interface Proposta { tipo: string; data: string; ticker?: string | null; valor?: number | null; qtd?: number | null; preco?: number | null; nota: string }
export interface Pendencia { tipo: 'quantidade' | 'renda_fixa' | 'caixa' | 'provento'; ticker?: string; texto: string; valor?: number; proposta?: Proposta; lancamentos?: Proposta[] }

const r2 = (x: number) => Math.round(x * 100) / 100;
const brl = (x: number) => x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const br = (d: string) => d.split('-').reverse().join('/');

const PALAVRAS_PROVENTO = /dividend|rendiment|jcp|juros sobre|provent|amortiza/i;

export function auditar(entrada: {
  hoje: string;
  conferencia: { linhas: any[]; renda_fixa: { app: number; banco: number; diferenca: number; status: string } | null };
  caixa_app: number; caixa_banco: number | null;
  esperados: { ticker: string; pagamento: string; valor_estimado: number }[];   // proventos pagos pela empresa e sem lançamento
  creditos: { data: string; valor: number; descricao: string }[];               // créditos da conta no período
  proventos_lancados: { data: string; ticker: string | null; valor: number }[];
}) {
  const pend: Pendencia[] = [];
  for (const l of entrada.conferencia.linhas) {
    if (l.status === 'ok') continue;
    const qa = l.app?.qtd ?? 0, qb = l.banco?.qtd ?? 0;
    if (l.status === 'quantidade' || l.status === 'so_no_banco' || l.status === 'so_no_app')
      pend.push({ tipo: 'quantidade', ticker: l.ticker, texto: `${l.ticker}: ${qa} cotas no app, ${qb} no banco. Falta registrar ${qb > qa ? `compra de ${r2(qb - qa)}` : `venda de ${r2(qa - qb)}`} (o banco prevalece).` });
  }
  const rf = entrada.conferencia.renda_fixa;
  if (rf && rf.status === 'divergente')
    pend.push({ tipo: 'renda_fixa', texto: `Renda fixa: app ${brl(rf.app)}, banco ${brl(rf.banco)}.`, valor: -rf.diferenca,
      proposta: { tipo: 'rendimento_rf', data: entrada.hoje, valor: r2(-rf.diferenca), nota: `Conciliação automática: renda fixa igualada ao Nubank (${brl(rf.banco)})` } });
  if (entrada.caixa_banco != null && Math.abs(entrada.caixa_app - entrada.caixa_banco) > 1) {
    const d = r2(entrada.caixa_banco - entrada.caixa_app);
    pend.push({ tipo: 'caixa', texto: `Caixa: app ${brl(entrada.caixa_app)}, banco ${brl(entrada.caixa_banco)}. Se a diferença for depósito, lance como aporte; provento, como provento.`, valor: d,
      proposta: d > 0 ? { tipo: 'aporte', data: entrada.hoje, valor: d, nota: 'Conciliação automática: caixa igualado ao Nubank' } : { tipo: 'ajuste_caixa', data: entrada.hoje, valor: d, nota: 'Conciliação automática: caixa igualado ao Nubank' } });
  }
  // proventos: o que a empresa pagou e não está no razão; se o crédito aparece na conta, usa o valor do banco
  const usados = new Set<number>();
  for (const e of entrada.esperados) {
    const pg = Date.parse(e.pagamento);
    const idx = entrada.creditos.findIndex((c, i) => !usados.has(i) && Math.abs(Date.parse(c.data) - pg) <= 5 * 864e5
      && (c.descricao.toUpperCase().includes(e.ticker.slice(0, 4)) || (PALAVRAS_PROVENTO.test(c.descricao) && Math.abs(c.valor - e.valor_estimado) <= Math.max(0.05, e.valor_estimado * 0.25))));
    const c = idx >= 0 ? entrada.creditos[idx] : null;
    if (idx >= 0) usados.add(idx);
    const valor = r2(c ? c.valor : e.valor_estimado);
    const prov: Proposta = { tipo: 'provento', data: c?.data ?? e.pagamento, ticker: e.ticker, valor, nota: c ? `Conciliação automática: crédito do Nubank "${c.descricao.slice(0, 60)}"` : 'Conciliação automática: provento pago pela empresa (valor estimado)' };
    // caixa já batendo com o banco = esse dinheiro já entrou no razão como outra coisa (ajuste ou aporte):
    // reclassifica (provento + estorno do mesmo valor no caixa), sem criar dinheiro que o banco não tem
    const caixaBate = entrada.caixa_banco != null && Math.abs(entrada.caixa_app - entrada.caixa_banco) <= 1;
    pend.push({ tipo: 'provento', ticker: e.ticker, valor,
      texto: (c ? `${e.ticker}: provento de ${brl(valor)} creditado em ${br(c.data)} no banco e ausente no razão.`
               : `${e.ticker}: a empresa pagou em ${br(e.pagamento)} (≈ ${brl(valor)}) e não há lançamento.`)
        + (caixaBate ? ' O caixa já bate com o banco: o valor entrou como outro lançamento e será reclassificado como provento.' : ''),
      proposta: prov,
      lancamentos: caixaBate ? [prov, { tipo: 'ajuste_caixa', data: prov.data, valor: -valor, nota: `Reclassificação: o provento de ${e.ticker} já estava no caixa como outro lançamento` }] : [prov] });
  }
  return { em: Date.now(), em_dia: pend.length === 0, pendencias: pend };
}
