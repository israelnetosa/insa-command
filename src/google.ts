// "Continuar com Google": verifica o ID token (JWT RS256) emitido pelo Google Identity Services.
// Sem biblioteca: chaves públicas do Google (JWKS) + WebCrypto. Confere assinatura, emissor, audiência, validade e e-mail verificado.

export interface ContaGoogle { sub: string; email: string; nome?: string; foto?: string }
type Fetch = typeof fetch;

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const json64 = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s)));

export async function verificarGoogle(token: string, clientId: string, f: Fetch = fetch, agora = Date.now()): Promise<ContaGoogle> {
  const partes = String(token || '').split('.');
  if (partes.length !== 3) throw new Error('Token do Google malformado.');
  const [h64, p64, s64] = partes;
  const cab = json64(h64), p = json64(p64);
  if (cab.alg !== 'RS256' || !cab.kid) throw new Error('Algoritmo inesperado.');
  const jwks: any = await f('https://www.googleapis.com/oauth2/v3/certs').then(r => r.json());
  const jwk = (jwks.keys ?? []).find((k: any) => k.kid === cab.kid);
  if (!jwk) throw new Error('Chave do Google não encontrada.');
  const chave = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', chave, b64url(s64), new TextEncoder().encode(`${h64}.${p64}`));
  if (!ok) throw new Error('Assinatura do Google inválida.');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(p.iss)) throw new Error('Emissor inválido.');
  if (p.aud !== clientId) throw new Error('Token emitido para outro app.');
  if (!(p.exp * 1000 > agora - 60_000)) throw new Error('Login do Google expirado. Tente de novo.');
  if (p.email_verified !== true && p.email_verified !== 'true') throw new Error('E-mail do Google não verificado.');
  return { sub: String(p.sub), email: String(p.email).toLowerCase(), nome: p.given_name || p.name, foto: p.picture };
}
