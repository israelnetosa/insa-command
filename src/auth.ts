// Autenticação de dono único com passkey (WebAuthn).
// Sem senha, sem OAuth de terceiros. O primeiro registro exige o SETUP_TOKEN (segredo do Worker);
// novos dispositivos só podem ser adicionados por quem já está logado.

import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { verificarIdToken, type Provedor } from './google.ts';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SETUP_TOKEN?: string;
  BRAPI_TOKEN?: string;
  PLUGGY_CLIENT_ID?: string;
  PLUGGY_CLIENT_SECRET?: string;
  PLUGGY_ITEM_ID?: string;
  RP_ID?: string;          // ex.: insa.seudominio.com (padrão: host da requisição)
  ANTHROPIC_API_KEY?: string;
  GEMINI_API_KEY?: string;
  /** 'cliente' numa nuvem de cliente (matriz limpa, onboarding, Manuel genérico); ausente na nuvem do dono. */
  EDICAO?: string;
  /** ID do cliente OAuth do Google (público). Sem ele, o botão "Continuar com Google" não aparece. */
  GOOGLE_CLIENT_ID?: string;
  /** Services ID do "Entrar com a Apple" (público). Sem ele, o botão da Apple não aparece. */
  APPLE_CLIENT_ID?: string;
  /** Envio do código de verificação por e-mail (Resend). Sem a chave, o cadastro por e-mail não aparece. */
  RESEND_API_KEY?: string;
  EMAIL_DE?: string;       // remetente verificado, ex.: "INSA Command <acesso@seudominio.com>"
  /** Presente só no app de Windows: troca passkey + cookie por bloqueio local com PIN. */
  DESKTOP?: {
    session(): Promise<Record<string, unknown>>;
    handle(req: Request, path: string): Promise<Response | null>;
    isUnlocked(): boolean;
    backup?(motivo: string): Promise<string>;
  };
}

const SESSION_COOKIE = '__Host-insa_s';
const CHALLENGE_COOKIE = '__Host-insa_c';
const SESSION_DAYS = 30;
const DEVICE_DAYS = 365;

export const enc = new TextEncoder();
export async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return isoBase64URL.fromBuffer(new Uint8Array(d));
}
function randomToken(bytes = 32) {
  return isoBase64URL.fromBuffer(crypto.getRandomValues(new Uint8Array(bytes)));
}
export function timingSafeEqual(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export function getCookie(req: Request, name: string) {
  const h = req.headers.get('Cookie') ?? '';
  for (const part of h.split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return null;
}
const cookie = (name: string, value: string, maxAge: number) =>
  `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

function rp(req: Request, env: Env) {
  const url = new URL(req.url);
  return { rpID: env.RP_ID || url.hostname, origin: url.origin };
}

async function audit(env: Env, acao: string, dados?: unknown) {
  await env.DB.prepare('INSERT INTO audit (acao, dados) VALUES (?, ?)').bind(acao, dados ? JSON.stringify(dados) : null).run();
}

export async function isConfigured(env: Env) {
  const r = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM credentials) + (SELECT COUNT(*) FROM settings WHERE chave = 'dono_configurado') AS n`).first<{ n: number }>();
  return (r?.n ?? 0) > 0;
}

/** Token da sessão: cookie (navegador/celular) ou cabeçalho Authorization: Bearer (app de Windows falando com a nuvem). */
function tokenDaRequisicao(req: Request) {
  const a = req.headers.get('Authorization') ?? '';
  if (a.startsWith('Bearer ')) return a.slice(7).trim() || null;
  return getCookie(req, SESSION_COOKIE);
}

export async function currentSession(req: Request, env: Env) {
  const tok = tokenDaRequisicao(req);
  if (!tok) return null;
  const row = await env.DB.prepare('SELECT token_hash, expires_at, id, ultimo_uso FROM sessions WHERE token_hash = ?')
    .bind(await sha256(tok)).first<{ token_hash: string; expires_at: number; id: string | null; ultimo_uso: number | null }>();
  if (!row || row.expires_at < Date.now()) return null;
  // registra o uso no máximo a cada 10 min (evita escrita a cada requisição)
  if (!row.ultimo_uso || Date.now() - row.ultimo_uso > 600_000)
    await env.DB.prepare('UPDATE sessions SET ultimo_uso = ? WHERE token_hash = ?').bind(Date.now(), row.token_hash).run();
  return row;
}

async function saveChallenge(env: Env, challenge: string, kind: 'register' | 'login') {
  const id = randomToken(16);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM challenges WHERE expires_at < ?').bind(Date.now()),
    env.DB.prepare('INSERT INTO challenges (id, challenge, kind, expires_at) VALUES (?, ?, ?, ?)')
      .bind(id, challenge, kind, Date.now() + 5 * 60_000),
  ]);
  return cookie(CHALLENGE_COOKIE, id, 300);
}

/** Consome o desafio (uso único). */
async function takeChallenge(req: Request, env: Env, kind: 'register' | 'login') {
  const id = getCookie(req, CHALLENGE_COOKIE);
  if (!id) return null;
  const row = await env.DB.prepare('DELETE FROM challenges WHERE id = ? AND kind = ? RETURNING challenge, expires_at')
    .bind(id, kind).first<{ challenge: string; expires_at: number }>();
  if (!row || row.expires_at < Date.now()) return null;
  return row.challenge;
}

async function criarSessao(req: Request, env: Env, dias: number, rotulo?: string) {
  const tok = randomToken();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, created_at, expires_at, user_agent, id, rotulo, ultimo_uso) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(await sha256(tok), now, now + dias * 86400_000, (req.headers.get('User-Agent') ?? '').slice(0, 200), randomToken(9), (rotulo ?? '').slice(0, 60) || null, now),
  ]);
  return { tok, cookie: cookie(SESSION_COOKIE, tok, dias * 86400) };
}
async function newSession(req: Request, env: Env) { return (await criarSessao(req, env, SESSION_DAYS)).cookie; }

async function tentativasRecentes(env: Env, acao: string) {
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM audit WHERE acao = ? AND em > datetime('now','-1 hour')`).bind(acao).first<{ n: number }>();
  return r?.n ?? 0;
}
const rotuloDe = (b: any, req: Request) => String(b.rotulo ?? '').trim().slice(0, 60) || (/android/i.test(req.headers.get('User-Agent') ?? '') ? 'Celular Android' : 'Aparelho');

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });

async function setupBlocked(env: Env) {
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM audit WHERE acao = 'setup_token_invalido' AND em > datetime('now','-1 hour')`).first<{ n: number }>();
  return (r?.n ?? 0) >= 5;
}

export async function handleAuth(req: Request, env: Env, path: string): Promise<Response | null> {
  const { rpID, origin } = rp(req, env);

  if (path === '/api/auth/register/options' && req.method === 'POST') {
    const body: any = await req.json().catch(() => ({}));
    const configured = await isConfigured(env);
    const session = await currentSession(req, env);
    if (configured && !session) return json({ erro: 'Já existe um dono. Entre com a passkey para adicionar outro dispositivo.' }, 403);
    if (!configured) {
      if (!env.SETUP_TOKEN) return json({ erro: 'SETUP_TOKEN não configurado no servidor.' }, 500);
      if (await setupBlocked(env)) return json({ erro: 'Muitas tentativas. Aguarde 1 hora.' }, 429);
      if (!timingSafeEqual(String(body.setupToken ?? ''), env.SETUP_TOKEN)) {
        await audit(env, 'setup_token_invalido');
        return json({ erro: 'Código de configuração inválido.' }, 401);
      }
    }
    const existing = await env.DB.prepare('SELECT id, transports FROM credentials').all<{ id: string; transports: string | null }>();
    const pf = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'perfil'`).first<{ valor: string }>().catch(() => null);
    const nomeDono = (pf ? JSON.parse(pf.valor).nome : '') || 'Comandante';
    const options = await generateRegistrationOptions({
      rpName: 'INSA Command', rpID, userName: `${nomeDono} · ${rpID.split('.')[0]}`, userDisplayName: nomeDono,
      userID: new Uint8Array(enc.encode('insa-owner')),
      attestationType: 'none',
      excludeCredentials: existing.results.map(c => ({ id: c.id, transports: c.transports ? JSON.parse(c.transports) : undefined })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    return json(options, 200, { 'Set-Cookie': await saveChallenge(env, options.challenge, 'register') });
  }

  if (path === '/api/auth/register/verify' && req.method === 'POST') {
    const body: any = await req.json();
    const configured = await isConfigured(env);
    if (configured && !(await currentSession(req, env))) return json({ erro: 'Não autorizado.' }, 403);
    const expectedChallenge = await takeChallenge(req, env, 'register');
    if (!expectedChallenge) return json({ erro: 'Desafio expirado. Tente de novo.' }, 400);
    let v;
    try {
      v = await verifyRegistrationResponse({ response: body.credential, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
    } catch (e) { return json({ erro: 'Falha na verificação da passkey.', detalhe: String(e) }, 400); }
    if (!v.verified || !v.registrationInfo) return json({ erro: 'Passkey não verificada.' }, 400);
    const c = v.registrationInfo.credential;
    await env.DB.prepare('INSERT INTO credentials (id, public_key, counter, transports, device_label) VALUES (?, ?, ?, ?, ?)')
      .bind(c.id, isoBase64URL.fromBuffer(c.publicKey), c.counter, JSON.stringify(c.transports ?? []), String(body.deviceLabel ?? 'Dispositivo').slice(0, 60)).run();
    await audit(env, 'passkey_registrada', { device: body.deviceLabel });
    const headers = new Headers({ 'Content-Type': 'application/json' });
    headers.append('Set-Cookie', cookie(CHALLENGE_COOKIE, '', 0));
    headers.append('Set-Cookie', await newSession(req, env));
    return new Response(JSON.stringify({ ok: true }), { headers });
  }

  if (path === '/api/auth/login/options' && req.method === 'POST') {
    const creds = await env.DB.prepare('SELECT id, transports FROM credentials').all<{ id: string; transports: string | null }>();
    if (!creds.results.length) return json({ erro: 'Nenhuma passkey registrada.' }, 409);
    const options = await generateAuthenticationOptions({
      rpID, userVerification: 'required',
      allowCredentials: creds.results.map(c => ({ id: c.id, transports: c.transports ? JSON.parse(c.transports) : undefined })),
    });
    return json(options, 200, { 'Set-Cookie': await saveChallenge(env, options.challenge, 'login') });
  }

  if (path === '/api/auth/login/verify' && req.method === 'POST') {
    const body: any = await req.json();
    const expectedChallenge = await takeChallenge(req, env, 'login');
    if (!expectedChallenge) return json({ erro: 'Desafio expirado. Tente de novo.' }, 400);
    const row = await env.DB.prepare('SELECT id, public_key, counter, transports FROM credentials WHERE id = ?')
      .bind(body.credential?.id ?? '').first<{ id: string; public_key: string; counter: number; transports: string | null }>();
    if (!row) { await audit(env, 'login_credencial_desconhecida'); return json({ erro: 'Passkey desconhecida.' }, 401); }
    let v;
    try {
      v = await verifyAuthenticationResponse({
        response: body.credential, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
        credential: { id: row.id, publicKey: isoBase64URL.toBuffer(row.public_key), counter: row.counter, transports: row.transports ? JSON.parse(row.transports) : undefined },
      });
    } catch (e) { await audit(env, 'login_falhou', { e: String(e) }); return json({ erro: 'Falha na verificação.' }, 401); }
    if (!v.verified) return json({ erro: 'Não verificado.' }, 401);
    await env.DB.prepare(`UPDATE credentials SET counter = ?, last_used_at = datetime('now') WHERE id = ?`)
      .bind(v.authenticationInfo.newCounter, row.id).run();
    await audit(env, 'login_ok');
    const headers = new Headers({ 'Content-Type': 'application/json' });
    headers.append('Set-Cookie', cookie(CHALLENGE_COOKIE, '', 0));
    headers.append('Set-Cookie', await newSession(req, env));
    return new Response(JSON.stringify({ ok: true }), { headers });
  }

  // ───────── aparelhos pareados ─────────
  // 1º aparelho: código de configuração (segredo SETUP_TOKEN), só enquanto não existir dono.
  if (path === '/api/auth/dispositivo/configurar' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    if (await isConfigured(env)) return json({ erro: 'A nuvem já tem dono. Use um código de pareamento gerado num aparelho conectado.' }, 409);
    if (!env.SETUP_TOKEN) return json({ erro: 'SETUP_TOKEN não configurado no servidor.' }, 500);
    if (await tentativasRecentes(env, 'setup_token_invalido') >= 5) return json({ erro: 'Muitas tentativas. Aguarde 1 hora.' }, 429);
    const norm = (x: string) => env.EDICAO === 'cliente' ? x.toUpperCase().replace(/[^A-Z0-9]/g, '') : x;   // convite: aceita minúsculas e traços
    if (!timingSafeEqual(norm(String(b.setupToken ?? '')), norm(env.SETUP_TOKEN))) { await audit(env, 'setup_token_invalido'); return json({ erro: 'Código de convite inválido.' }, 401); }
    const nome = String(b.nome ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (nome) await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('perfil', ?)`).bind(JSON.stringify({ nome, desde: new Date().toISOString() })).run();
    const s = await criarSessao(req, env, DEVICE_DAYS, rotuloDe(b, req));
    await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('dono_configurado', ?)`).bind(JSON.stringify(new Date().toISOString())).run();
    await audit(env, 'dispositivo_configurado', { rotulo: rotuloDe(b, req) });
    return json({ ok: true, ...(new URL(req.url).searchParams.get('token') === '1' ? { token: s.tok } : {}) }, 200, { 'Set-Cookie': s.cookie });
  }

  // Aparelho conectado gera um código de 8 dígitos, válido por 10 minutos e de uso único.
  if (path === '/api/auth/dispositivo/codigo' && req.method === 'POST') {
    if (!(await currentSession(req, env))) return json({ erro: 'Não autorizado.' }, 401);
    const n = crypto.getRandomValues(new Uint32Array(1))[0] % 100_000_000;
    const codigo = String(n).padStart(8, '0');
    const expira = Date.now() + 10 * 60_000;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM pareamentos WHERE expira < ?').bind(Date.now()),
      env.DB.prepare('INSERT OR REPLACE INTO pareamentos (codigo_hash, expira) VALUES (?, ?)').bind(await sha256(codigo), expira),
    ]);
    await audit(env, 'codigo_pareamento_gerado');
    return json({ codigo, expira });
  }

  // Aparelho novo entra com o código. Limite global de 10 erros por hora (8 dígitos = 100 milhões de combinações).
  if (path === '/api/auth/dispositivo/parear' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    if (await tentativasRecentes(env, 'pareamento_invalido') >= 10) return json({ erro: 'Muitas tentativas. Aguarde 1 hora.' }, 429);
    const codigo = String(b.codigo ?? '').replace(/\D/g, '');
    const row = codigo.length === 8
      ? await env.DB.prepare('DELETE FROM pareamentos WHERE codigo_hash = ? RETURNING expira').bind(await sha256(codigo)).first<{ expira: number }>()
      : null;
    if (!row || row.expira < Date.now()) { await audit(env, 'pareamento_invalido'); return json({ erro: 'Código inválido ou expirado. Gere um novo no aparelho conectado.' }, 401); }
    const s = await criarSessao(req, env, DEVICE_DAYS, rotuloDe(b, req));
    await audit(env, 'dispositivo_pareado', { rotulo: rotuloDe(b, req) });
    return json({ ok: true, ...(new URL(req.url).searchParams.get('token') === '1' ? { token: s.tok } : {}) }, 200, { 'Set-Cookie': s.cookie });
  }

  // Métodos de entrada disponíveis nesta nuvem (para a tela de login).
  if (path === '/api/auth/metodos' && req.method === 'GET') {
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM credentials').first<{ n: number }>();
    const g = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'google'`).first<{ valor: string }>();
    const gv = g ? JSON.parse(g.valor) : null;
    const logado = !!(await currentSession(req, env));
    const ler = async (k: string) => { const r = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = ?`).bind(k).first<{ valor: string }>(); return r ? JSON.parse(r.valor) : null; };
    const av = await ler('apple'), ev = await ler('email');
    const mostra = (v: any) => v ? (logado ? { email: v.email || '(e-mail oculto pela Apple)' } : { vinculado: true }) : null;
    return json({ google_client_id: env.GOOGLE_CLIENT_ID?.trim() || null, apple_client_id: env.APPLE_CLIENT_ID?.trim() || null, email_ativo: !!env.RESEND_API_KEY,
      passkeys: n?.n ?? 0, google: mostra(gv), apple: mostra(av), email: mostra(ev) });
  }

  // Continuar com Google / com a Apple: com sessão, vincula a conta ao Comandante; sem sessão, entra se for a conta vinculada.
  const prov = path === '/api/auth/google' ? 'google' : path === '/api/auth/apple' ? 'apple' : null;
  if (prov && req.method === 'POST') {
    const P: Provedor = prov, nomeP = P === 'google' ? 'Google' : 'Apple', clientId = (P === 'google' ? env.GOOGLE_CLIENT_ID : env.APPLE_CLIENT_ID)?.trim();
    if (!clientId) return json({ erro: `Entrar com ${nomeP === 'Google' ? 'o Google' : 'a Apple'} não está ativo nesta nuvem.` }, 404);
    if (await tentativasRecentes(env, `${P}_recusado`) >= 10) return json({ erro: 'Muitas tentativas. Aguarde 1 hora.' }, 429);
    const b: any = await req.json().catch(() => ({}));
    let conta;
    try { conta = await verificarIdToken(P, String(b.credential ?? ''), clientId); }
    catch (e) { await audit(env, `${P}_recusado`, { motivo: (e as Error).message }); return json({ erro: (e as Error).message }, 401); }
    const sessao = await currentSession(req, env);
    const g = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = ?`).bind(P).first<{ valor: string }>();
    const vinc = g ? JSON.parse(g.valor) : null;
    if (sessao) {
      if (vinc && vinc.sub !== conta.sub && !b.trocar) return json({ erro: `Já existe outra conta ${nomeP} vinculada${vinc.email ? ` (${vinc.email})` : ''}.`, trocar: true }, 409);
      // a Apple só envia o e-mail no primeiro login: guarda o que veio antes
      const email = conta.email || (vinc?.sub === conta.sub ? vinc.email : '') || '';
      await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES (?, ?)`).bind(P, JSON.stringify({ sub: conta.sub, email, em: new Date().toISOString() })).run();
      await audit(env, `${P}_vinculado`, { email });
      return json({ ok: true, vinculado: true, email: email || '(e-mail oculto pela Apple)' });
    }
    if (!vinc || vinc.sub !== conta.sub) { await audit(env, `${P}_recusado`, { email: conta.email }); return json({ erro: `Esta conta ${nomeP} não é a do Comandante desta nuvem.` }, 403); }
    const s = await criarSessao(req, env, DEVICE_DAYS, rotuloDe(b, req));
    await audit(env, `login_${P}`, { email: conta.email, rotulo: rotuloDe(b, req) });
    return json({ ok: true, ...(new URL(req.url).searchParams.get('token') === '1' ? { token: s.tok } : {}) }, 200, { 'Set-Cookie': s.cookie });
  }

  // E-mail com código de verificação (6 dígitos, 10 minutos, 5 tentativas): com sessão, valida e vincula o e-mail;
  // sem sessão, entra se for o e-mail vinculado.
  if (path === '/api/auth/email/codigo' && req.method === 'POST') {
    if (!env.RESEND_API_KEY) return json({ erro: 'Entrar com e-mail não está ativo nesta nuvem.' }, 404);
    const b: any = await req.json().catch(() => ({}));
    const email = String(b.email ?? '').trim().toLowerCase();
    if (!/^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,}$/i.test(email)) return json({ erro: 'E-mail inválido.' }, 400);
    if (await tentativasRecentes(env, 'email_codigo_enviado') >= 6) return json({ erro: 'Muitos códigos pedidos. Aguarde 1 hora.' }, 429);
    const sessao = await currentSession(req, env);
    const ev = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'email'`).first<{ valor: string }>();
    const vinc = ev ? JSON.parse(ev.valor) : null;
    // sem sessão, só o e-mail já vinculado recebe código (resposta igual nos dois casos: não revela quem é o dono)
    if (!sessao && vinc?.email !== email) { await audit(env, 'email_recusado', { email }); return json({ ok: true, enviado: true }); }
    const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
    await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('email_codigo', ?)`).bind(JSON.stringify({ email, hash: await sha256(`${email}:${codigo}`), ate: Date.now() + 10 * 60_000, tentativas: 0 })).run();
    const host = new URL(req.url).host;
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.EMAIL_DE?.trim() || 'INSA Command <onboarding@resend.dev>', to: [email], subject: `Seu código do INSA Command: ${codigo}`,
        text: `Seu código de acesso ao INSA Command é ${codigo}.\n\nEle vale por 10 minutos e só pode ser usado uma vez, em ${host}.\nSe não foi você, ignore este e-mail.`,
        html: `<div style="font-family:system-ui,sans-serif;max-width:420px"><p>Seu código de acesso ao <b>INSA Command</b>:</p><p style="font-size:32px;letter-spacing:6px;font-weight:700;margin:16px 0">${codigo}</p><p style="color:#555">Vale por 10 minutos e só pode ser usado uma vez, em ${host}. Se não foi você, ignore este e-mail.</p></div>` }) }).catch(() => null);
    await audit(env, 'email_codigo_enviado', { email, ok: !!r?.ok });
    if (!r?.ok) return json({ erro: 'Não consegui enviar o e-mail agora. Tente de novo em instantes.' }, 502);
    return json({ ok: true, enviado: true });
  }
  if (path === '/api/auth/email/verificar' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({}));
    const email = String(b.email ?? '').trim().toLowerCase(), codigo = String(b.codigo ?? '').replace(/\D/g, '');
    const row = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'email_codigo'`).first<{ valor: string }>();
    const c = row ? JSON.parse(row.valor) : null;
    if (!c || c.email !== email || Date.now() > c.ate || c.tentativas >= 5) return json({ erro: 'Código expirado. Peça um novo.' }, 400);
    if (!timingSafeEqual(await sha256(`${email}:${codigo}`), c.hash)) {
      await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('email_codigo', ?)`).bind(JSON.stringify({ ...c, tentativas: c.tentativas + 1 })).run();
      await audit(env, 'email_recusado', { email, motivo: 'código errado' });
      return json({ erro: `Código incorreto. ${4 - c.tentativas > 0 ? `Restam ${4 - c.tentativas} tentativa(s).` : 'Peça um novo.'}` }, 401);
    }
    await env.DB.prepare(`DELETE FROM settings WHERE chave = 'email_codigo'`).run();
    const sessao = await currentSession(req, env);
    if (sessao) {
      await env.DB.prepare(`INSERT OR REPLACE INTO settings (chave, valor) VALUES ('email', ?)`).bind(JSON.stringify({ email, em: new Date().toISOString() })).run();
      await audit(env, 'email_vinculado', { email });
      return json({ ok: true, vinculado: true, email });
    }
    const ev = await env.DB.prepare(`SELECT valor FROM settings WHERE chave = 'email'`).first<{ valor: string }>();
    if (!ev || JSON.parse(ev.valor).email !== email) return json({ erro: 'Este e-mail não é o do Comandante desta nuvem.' }, 403);
    const s = await criarSessao(req, env, DEVICE_DAYS, rotuloDe(b, req));
    await audit(env, 'login_email', { email, rotulo: rotuloDe(b, req) });
    return json({ ok: true, ...(new URL(req.url).searchParams.get('token') === '1' ? { token: s.tok } : {}) }, 200, { 'Set-Cookie': s.cookie });
  }

  if (path === '/api/auth/dispositivos' && req.method === 'GET') {
    const atual = await currentSession(req, env);
    if (!atual) return json({ erro: 'Não autorizado.' }, 401);
    const r = await env.DB.prepare('SELECT id, rotulo, user_agent, created_at, ultimo_uso, expires_at FROM sessions WHERE expires_at > ? ORDER BY ultimo_uso DESC').bind(Date.now()).all<any>();
    return json(r.results.map(x => ({ ...x, atual: x.id === atual.id })));
  }

  const rev = path.match(/^\/api\/auth\/dispositivos\/([\w-]{6,20})\/revogar$/);
  if (rev && req.method === 'POST') {
    if (!(await currentSession(req, env))) return json({ erro: 'Não autorizado.' }, 401);
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(rev[1]).run();
    await audit(env, 'dispositivo_revogado', { id: rev[1] });
    return json({ ok: true });
  }

  if (path === '/api/auth/logout' && req.method === 'POST') {
    const tok = getCookie(req, SESSION_COOKIE);
    if (tok) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(tok)).run();
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(SESSION_COOKIE, '', 0) });
  }

  if (path === '/api/auth/logout-all' && req.method === 'POST') {
    if (!(await currentSession(req, env))) return json({ erro: 'Não autorizado.' }, 401);
    await env.DB.prepare('DELETE FROM sessions').run();
    await audit(env, 'logout_todos');
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(SESSION_COOKIE, '', 0) });
  }

  return null;
}

export { json };
