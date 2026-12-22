// Cenário de juros oficial do Banco Central: Selic meta vigente (SGS 432) e mediana do Boletim Focus
// para a Selic no fim de cada ano. Guardado em settings.juros e renovado no máximo 1 vez a cada 12 h.
// A renda fixa do app (caixinhas/CDB 100% do CDI) passa a render pela Selic real, não por um número fixo.

export interface Juros {
  selic: number;                       // meta Selic vigente, % a.a.
  data_selic: string;                  // AAAA-MM-DD da leitura
  focus: Record<string, number>;       // ano → mediana da Selic no fim do ano, % a.a.
  data_focus: string | null;           // data do boletim
  ipca_12m?: number | null;            // IPCA acumulado em 12 meses, % (SGS 13522); reajusta o aporte-alvo
  data_ipca?: string | null;           // AAAA-MM-DD do mês de referência
  atualizado_em: number;               // epoch ms
}

const SGS = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json';
const FOCUS = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$top=40&$format=json"
  + "&$select=Data,DataReferencia,Mediana&$orderby=Data%20desc&$filter=Indicador%20eq%20'Selic'%20and%20baseCalculo%20eq%200";

const IPCA = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.13522/dados/ultimos/1?formato=json';

/** IPCA acumulado em 12 meses: Banco Central (SGS 13522); reserva na brapi. null se nenhum responder. */
async function ipca12m(f: typeof fetch, token?: string): Promise<{ v: number; data: string } | null> {
  const r = await f(IPCA, { headers: CAB }).catch(() => null);
  if (r?.ok) {
    const s = (await r.json().catch(() => [])) as { data: string; valor: string }[];
    const v = Number(String(s.at(-1)?.valor ?? '').replace(',', '.'));
    const [d, m, a] = String(s.at(-1)?.data ?? '').split('/');
    if (v > -5 && v < 40 && a) return { v, data: `${a}-${m}-${d}` };
  }
  const b = await f(`https://brapi.dev/api/v2/inflation?country=brazil&sortBy=date&sortOrder=desc${token ? `&token=${encodeURIComponent(token)}` : ''}`, { headers: CAB }).catch(() => null);
  if (b?.ok) {
    const j: any = await b.json().catch(() => null);
    const l = (j?.inflation ?? [])[0];
    const v = Number(String(l?.value ?? '').replace(',', '.'));
    const [d, m, a] = String(l?.date ?? '').split('/');
    if (v > -5 && v < 40) return { v, data: a ? `${a}-${m}-${d}` : '' };
  }
  return null;
}

/** CDI efetivo ≈ Selic meta − 0,10 p.p. (diferença histórica entre a taxa DI e a meta). */
export const cdiDe = (selic: number) => Math.round((selic - 0.1) * 100) / 100;

/** Lê o boletim mais recente: só as linhas da data mais nova, uma por ano de referência. */
export function lerFocus(linhas: { Data: string; DataReferencia: string; Mediana: number }[]) {
  if (!linhas.length) return { focus: {}, data: null as string | null };
  const data = linhas.reduce((m, l) => (l.Data > m ? l.Data : m), linhas[0].Data);
  const focus: Record<string, number> = {};
  for (const l of linhas) if (l.Data === data && Number.isFinite(l.Mediana)) focus[String(l.DataReferencia)] = Number(l.Mediana);
  return { focus, data };
}

// a API do BCB recusa pedidos sem cabeçalhos de navegador (403 vindo de servidores)
const CAB = { 'User-Agent': 'Mozilla/5.0 (compatible; INSA-Command/2; +https://insa-command.insa-army.workers.dev)', Accept: 'application/json' };

let ULTIMO_BRAPI = 0;
/** brapi (já usada para cotações): Selic vigente. Resposta: { 'prime-rate': [{ value: '13.75', date: 'dd/mm/aaaa' }] } */
async function selicBrapi(f: typeof fetch, token?: string) {
  const r = await f(`https://brapi.dev/api/v2/prime-rate?country=brazil&sortBy=date&sortOrder=desc${token ? `&token=${encodeURIComponent(token)}` : ''}`, { headers: CAB }).catch(() => null);
  if (!r?.ok) { ULTIMO_BRAPI = r?.status ?? 0; return null; }
  const j: any = await r.json().catch(() => null);
  const l = (j?.['prime-rate'] ?? j?.primeRate ?? [])[0];
  const v = Number(String(l?.value ?? '').replace(',', '.'));
  if (!(v > 0)) return null;
  const [d, m, a] = String(l?.date ?? '').split('/');
  return { selic: v, data: a ? `${a}-${m}-${d}` : '' };
}

export async function buscarJuros(f: typeof fetch = fetch, brapiToken?: string): Promise<Juros> {
  const [rs, rf, ip] = await Promise.all([f(SGS, { headers: CAB }).catch(() => null), f(FOCUS, { headers: CAB }).catch(() => null), ipca12m(f, brapiToken).catch(() => null)]);
  let focus: Record<string, number> = {}, dataFocus: string | null = null;
  if (rf?.ok) { const j = (await rf.json()) as { value: any[] }; const r = lerFocus(j.value ?? []); focus = r.focus; dataFocus = r.data; }
  let selic = NaN, dataSelic = '';
  if (rs?.ok) {
    const s = (await rs.json()) as { data: string; valor: string }[];
    selic = Number(String(s.at(-1)?.valor ?? '').replace(',', '.'));
    const [d, m, a] = String(s.at(-1)?.data ?? '').split('/'); dataSelic = a ? `${a}-${m}-${d}` : '';
  }
  if (!(selic > 0)) { const b = await selicBrapi(f, brapiToken); if (b) { selic = b.selic; dataSelic = b.data; } }
  // reserva: sem a série da Selic, usa a mediana do Focus para o ano corrente (no fim do ano, é a taxa vigente)
  if (!(selic > 0)) { const ano = String(new Date().getUTCFullYear()); if (focus[ano] > 0) { selic = focus[ano]; dataSelic = dataFocus ?? ''; } }
  if (!(selic > 0)) throw new Error(`Banco Central indisponível (SGS ${rs?.status ?? 'sem resposta'}, Focus ${rf?.status ?? 'sem resposta'}, brapi ${ULTIMO_BRAPI || 'sem resposta'})`);
  return { selic, data_selic: dataSelic, focus, data_focus: dataFocus, ipca_12m: ip?.v ?? null, data_ipca: ip?.data ?? null, atualizado_em: Date.now() };
}

export const jurosVelho = (j: Juros | null | undefined, agora = Date.now()) => !j || agora - (j.atualizado_em || 0) > 12 * 3600e3;
