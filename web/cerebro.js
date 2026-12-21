// Sincronização do cérebro (cofre Obsidian) — só roda no app do PC, que enxerga a pasta do cofre.
// 1) grava no cofre o que o Manuel deixou na fila (diário, decisões);
// 2) envia para a nuvem as notas alteradas desde a última vez (e a lista completa, para tirar as apagadas).
// No celular não há cofre: o Manuel usa o índice que o PC enviou.

const ponte = () => window.insaShell?.cerebro ?? window.insaDesktop?.cerebro ?? null;
const CHAVE = 'insa.cerebro.desde';
let EM_CURSO = null;

export const temCofreNoAparelho = () => !!ponte();

async function req(url, opts = {}) {
  const r = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...opts });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `HTTP ${r.status}`);
  return j;
}

export function sincronizarCerebro({ completo = false } = {}) {
  if (EM_CURSO) return EM_CURSO;
  EM_CURSO = (async () => {
    const p = ponte(); if (!p) return null;
    const st = await p.status(); if (!st?.pasta || !st.existe) return { semCofre: true };
    // 1. escrever o que o Manuel deixou
    const fila = await req('/api/cerebro/saida');
    let escritas = 0;
    if (fila.length) { const ids = await p.escrever(fila); escritas = ids.length; if (ids.length) await req('/api/cerebro/saida/ok', { method: 'POST', body: JSON.stringify({ ids }) }); }
    // 2. ler o que mudou (o diário recém-escrito entra junto: é a memória de longo prazo)
    let desde = 0; try { desde = completo ? 0 : Number(localStorage.getItem(CHAVE) || 0); } catch {}
    const lido = await p.ler(desde);
    if (!lido) return null;
    let enviadas = 0;
    for (let i = 0; i < lido.notas.length; i += 100) {
      const lote = lido.notas.slice(i, i + 100);
      await req('/api/cerebro/notas', { method: 'POST', body: JSON.stringify({ notas: lote }) });
      enviadas += lote.length;
    }
    const fim = await req('/api/cerebro/notas', { method: 'POST', body: JSON.stringify({ notas: [], todos: lido.todos }) });
    try { localStorage.setItem(CHAVE, String(lido.agora - 2000)); } catch {}
    return { escritas, enviadas, removidas: fim.removidas, total: lido.todos.length, limite: lido.limite };
  })().finally(() => { EM_CURSO = null; });
  return EM_CURSO;
}

export async function escolherCofre() {
  const p = ponte(); if (!p) return null;
  const r = await p.escolher();
  if (r) { try { localStorage.removeItem(CHAVE); } catch {} }   // cofre novo: envia tudo
  return r;
}

/** Ciclo automático: ao abrir, a cada 5 min e ao voltar para o app. Silencioso. */
export function iniciarCerebro() {
  if (!ponte()) return;
  const rodar = () => sincronizarCerebro().catch(() => null);
  setTimeout(rodar, 6000);
  setInterval(rodar, 5 * 60_000);
  addEventListener('focus', () => { if (!EM_CURSO) rodar(); });
}
