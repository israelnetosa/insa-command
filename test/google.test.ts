import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verificarGoogle } from '../src/google.ts';

const b64u = (b: Uint8Array | string) => Buffer.from(typeof b === 'string' ? b : b).toString('base64url');

async function emitir(payload: any, kid = 'k1') {
  const par = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk: any = await crypto.subtle.exportKey('jwk', par.publicKey);
  const h = b64u(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' })), p = b64u(JSON.stringify(payload));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', par.privateKey, new TextEncoder().encode(`${h}.${p}`)));
  const f = (async () => new Response(JSON.stringify({ keys: [{ ...jwk, kid }] }))) as unknown as typeof fetch;
  return { token: `${h}.${p}.${b64u(sig)}`, f };
}
const base = { iss: 'https://accounts.google.com', aud: 'app.apps.googleusercontent.com', sub: '123', email: 'Ana@Gmail.com', email_verified: true, exp: Math.floor(Date.now() / 1000) + 600 };

test('Google: token válido vira conta (e-mail em minúsculas)', async () => {
  const { token, f } = await emitir(base);
  const c = await verificarGoogle(token, 'app.apps.googleusercontent.com', f);
  assert.deepEqual([c.sub, c.email], ['123', 'ana@gmail.com']);
});

test('Google: recusa outro app, expirado, e-mail não verificado e assinatura adulterada', async () => {
  const outro = await emitir({ ...base, aud: 'outro' });
  await assert.rejects(verificarGoogle(outro.token, 'app.apps.googleusercontent.com', outro.f), /outro app/);
  const velho = await emitir({ ...base, exp: 1000 });
  await assert.rejects(verificarGoogle(velho.token, 'app.apps.googleusercontent.com', velho.f), /expirado/);
  const nv = await emitir({ ...base, email_verified: false });
  await assert.rejects(verificarGoogle(nv.token, 'app.apps.googleusercontent.com', nv.f), /não verificado/);
  const ok = await emitir(base);
  const [h, , s] = ok.token.split('.');
  const forjado = `${h}.${b64u(JSON.stringify({ ...base, sub: '999' }))}.${s}`;
  await assert.rejects(verificarGoogle(forjado, 'app.apps.googleusercontent.com', ok.f), /Assinatura/);
});

