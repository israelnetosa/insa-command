// Entrar com Google e com Apple: verifica o ID token (JWT RS256) emitido pelo provedor.
// Sem biblioteca: chaves públicas do provedor (JWKS) + WebCrypto. Confere assinatura, emissor, audiência,
// validade e e-mail verificado. O mesmo verificador serve aos dois provedores.

export interface ContaGoogle { sub: string; email: string; nome?: string; foto?: string }
export type Provedor = 'google' | 'apple';
type Fetch = typeof fetch;

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const json64 = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s)));

const PROVEDORES: Record<Provedor, { jwks: string; emissores: string[] }> = {
  google: { jwks: 'https://www.googleapis.com/oauth2/v3/certs', emissores: ['accounts.google.com', 'https://accounts.google.com'] },
  apple: { jwks: 'https://appleid.apple.com/auth/keys', emissores: ['https://appleid.apple.com'] },
};

export async function verificarIdToken(provedor: Provedor, token: string, clientId: string, f: Fetch = fetch, agora = Date.now()): Promise<ContaGoogle> {
  const P = PROVEDORES[provedor];
  const partes = String(token || '').split('.');
  if (partes.length !== 3) throw new Error(`Token ${provedor === 'google' ? 'do Google' : 'da Apple'} malformado.`);
  const [h64, p64, s64] = partes;
  const cab = json64(h64), p = json64(p64);
  if (cab.alg !== 'RS256' || !cab.kid) throw new Error('Algoritmo inesperado.');
  const jwks: any = await f(P.jwks).then(r => r.json());
  const jwk = (jwks.keys ?? []).find((k: any) => k.kid === cab.kid);
  if (!jwk) throw new Error(`Chave ${provedor === 'google' ? 'do Google' : 'da Apple'} não encontrada.`);
  const chave = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', chave, b64url(s64), new TextEncoder().encode(`${h64}.${p64}`));
  if (!ok) throw new Error(`Assinatura ${provedor === 'google' ? 'do Google' : 'da Apple'} inválida.`);
  if (!P.emissores.includes(p.iss)) throw new Error('Emissor inválido.');
  if (p.aud !== clientId) throw new Error('Token emitido para outro app.');
  if (!(p.exp * 1000 > agora - 60_000)) throw new Error('Login expirado. Tente de novo.');
  // a Apple só manda o e-mail no primeiro login e pode escondê-lo (relay); o "sub" é a identidade estável
  if (provedor === 'google' && p.email_verified !== true && p.email_verified !== 'true') throw new Error('E-mail do Google não verificado.');
  if (provedor === 'apple' && p.email && p.email_verified !== true && p.email_verified !== 'true') throw new Error('E-mail da Apple não verificado.');
  return { sub: String(p.sub), email: String(p.email ?? '').toLowerCase(), nome: p.given_name || p.name, foto: p.picture };
}

export const verificarGoogle = (token: string, clientId: string, f: Fetch = fetch, agora = Date.now()) => verificarIdToken('google', token, clientId, f, agora);
