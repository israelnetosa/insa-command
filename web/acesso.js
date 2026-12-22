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

// ── Entrar com a Apple (Sign in with Apple JS, em popup) ──
let AJS = null;
function carregarApple() {
  AJS ??= new Promise((ok, falha) => {
    if (window.AppleID?.auth) return ok();
    const s = document.createElement('script'); s.src = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/pt_BR/appleid.auth.js'; s.async = true;
    s.onload = () => ok(); s.onerror = () => { AJS = null; falha(new Error('Não consegui carregar o login da Apple.')); };
    document.head.appendChild(s);
  });
  return AJS;
}
const LOGO_APPLE = '<svg viewBox="0 0 14 17" width="15" height="18" aria-hidden="true"><path fill="currentColor" d="M11.6 9c0-2 1.6-2.9 1.7-3-1-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7-.6 0-1.6-.7-2.6-.7C3.4 4.4 2.1 5.2 1.4 6.5c-1.5 2.6-.4 6.4 1 8.5.7 1 1.5 2.2 2.6 2.1 1 0 1.4-.7 2.7-.7 1.2 0 1.6.7 2.7.7 1.1 0 1.8-1 2.5-2 .8-1.1 1.1-2.3 1.1-2.3s-2.4-.9-2.4-3.8zM9.6 3c.6-.7 1-1.6.9-2.6-.8 0-1.8.6-2.4 1.3-.5.6-1 1.6-.9 2.5.9.1 1.8-.5 2.4-1.2z"/></svg>';

/** Botão "Entrar com a Apple" em `el` (preto, como pede a Apple). */
export function botaoApple(el, clientId, { aoConcluir, aoFalhar, texto = 'Entrar com a Apple', trocar = false } = {}) {
  el.innerHTML = `<button type="button" class="btn-apple">${LOGO_APPLE}<span>${texto}</span></button>`;
  el.querySelector('button').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      await carregarApple();
      window.AppleID.auth.init({ clientId, scope: 'email', redirectURI: `${location.origin}/`, usePopup: true });
      const r = await window.AppleID.auth.signIn();
      aoConcluir?.(await req('/api/auth/apple', { credential: r?.authorization?.id_token, deviceLabel: rotulo(), trocar }));
    } catch (err) {
      const m = err?.error === 'popup_closed_by_user' || err?.error === 'user_cancelled_authorize' ? 'Cancelado.' : err?.message || err?.error || String(err);
      aoFalhar?.(new Error(m));
    } finally { b.disabled = false; }
  };
}

// ── E-mail com código de 6 dígitos ──
export const pedirCodigoEmail = (email) => req('/api/auth/email/codigo', { email });
export const verificarCodigoEmail = (email, codigo) => req('/api/auth/email/verificar', { email, codigo, deviceLabel: rotulo() });

/** Fluxo completo em `el`: e-mail → código → confirmado. modo 'vincular' (com sessão) ou 'entrar' (sem sessão). */
export function blocoEmail(el, { modo = 'vincular', email = '', aoConcluir, aoFalhar } = {}) {
  const passo1 = () => {
    el.innerHTML = `<form class="em-f"><label>Seu e-mail<input name="email" type="email" autocomplete="email" inputmode="email" placeholder="voce@exemplo.com" value="${email.replace(/"/g, '')}" required></label>
      <button class="btn ghost" style="width:100%;margin-top:8px">${modo === 'entrar' ? 'Receber código' : 'Enviar código de verificação'}</button></form>`;
    const f = el.querySelector('form');
    f.onsubmit = async (e) => {
      e.preventDefault(); const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Enviando…';
      try { email = f.email.value.trim(); await pedirCodigoEmail(email); passo2(); }
      catch (err) { aoFalhar?.(err); b.disabled = false; b.textContent = 'Tentar de novo'; }
    };
  };
  const passo2 = () => {
    el.innerHTML = `<form class="em-f"><p class="faint" style="margin:0 0 6px">${modo === 'entrar' ? 'Se este for o e-mail da conta, o código chega em até 1 minuto' : 'Enviamos um código de 6 dígitos'} para <b>${email.replace(/</g, '&lt;')}</b>. Confira também o spam.</p>
      <label>Código<input name="cod" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" placeholder="000000" required></label>
      <button class="btn" style="width:100%;margin-top:8px">Confirmar</button>
      <button type="button" class="linkbtn em-outro" style="margin-top:6px">usar outro e-mail</button></form>`;
    const f = el.querySelector('form'); f.cod.focus();
    f.querySelector('.em-outro').onclick = passo1;
    f.onsubmit = async (e) => {
      e.preventDefault(); const b = f.querySelector('button'); b.disabled = true;
      try { aoConcluir?.(await verificarCodigoEmail(email, f.cod.value)); }
      catch (err) { aoFalhar?.(err); b.disabled = false; f.cod.value = ''; f.cod.focus(); }
    };
  };
  passo1();
}
