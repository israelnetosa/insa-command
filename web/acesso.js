// Formas de entrar: passkey (Face ID, digital, Windows Hello) e "Continuar com Google".
// O convite só serve no primeiro aparelho; depois o Comandante entra com um destes, ou com o código de 8 dígitos.
import { startRegistration, startAuthentication, browserSupportsWebAuthn } from '@simplewebauthn/browser';

async function req(url, body) {
  const r = await fetch(url, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.erro || `HTTP ${r.status}`); e.dados = j; throw e; }
  return j;
}

export const metodos = () => req('/api/auth/metodos');
export const temPasskey = () => { try { return browserSupportsWebAuthn(); } catch { return false; } };
const rotulo = () => /android/i.test(navigator.userAgent) ? 'Android' : /iphone/i.test(navigator.userAgent) ? 'iPhone' : /ipad/i.test(navigator.userAgent) ? 'iPad' : /windows/i.test(navigator.userAgent) ? 'PC Windows' : /mac/i.test(navigator.userAgent) ? 'Mac' : 'Aparelho';

const traduzir = (e) => {
  const n = e?.name || '';
  if (n === 'NotAllowedError' || /cancel|abort|not allowed/i.test(e?.message || '')) return 'Cancelado.';
  if (n === 'InvalidStateError') return 'Este aparelho já tem uma passkey desta nuvem.';
  return e?.message || String(e);
};

/** Cria uma passkey neste aparelho (exige estar conectado). */
export async function criarPasskey() {
  try {
    const optionsJSON = await req('/api/auth/register/options', { deviceLabel: rotulo() });
    const credential = await startRegistration({ optionsJSON });
    return await req('/api/auth/register/verify', { credential, deviceLabel: rotulo() });
  } catch (e) { throw new Error(traduzir(e)); }
}

/** Entra com a passkey (o sistema mostra as passkeys guardadas, inclusive de outro aparelho por QR). */
export async function entrarPasskey() {
  try {
    const optionsJSON = await req('/api/auth/login/options', {});
    const credential = await startAuthentication({ optionsJSON });
    return await req('/api/auth/login/verify', { credential, deviceLabel: rotulo() });
  } catch (e) { throw new Error(traduzir(e)); }
}

let GSI = null;
function carregarGSI() {
  GSI ??= new Promise((ok, falha) => {
    if (window.google?.accounts?.id) return ok();
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => ok(); s.onerror = () => { GSI = null; falha(new Error('Não consegui carregar o login do Google.')); };
    document.head.appendChild(s);
  });
  return GSI;
}

/** Desenha o botão oficial "Continuar com Google" em `el`; ao concluir chama aoConcluir(resposta) ou aoFalhar(erro). */
export async function botaoGoogle(el, clientId, { aoConcluir, aoFalhar, texto = 'continue_with', trocar = false } = {}) {
  await carregarGSI();
  window.google.accounts.id.initialize({
    client_id: clientId, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true, use_fedcm_for_prompt: true,
    callback: async ({ credential }) => {
      try { aoConcluir?.(await req('/api/auth/google', { credential, deviceLabel: rotulo(), trocar })); }
      catch (e) { aoFalhar?.(e); }
    },
  });
  window.google.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', shape: 'pill', text: texto, locale: 'pt-BR', width: Math.min(320, el.clientWidth || 320) });
}

