// Convite de cliente: o código de entrada de cada nuvem de cliente é derivado do código de configuração do dono.
// Assim nenhum segredo novo é criado nem aparece em log: o workflow calcula o mesmo código ao publicar a nuvem
// do cliente, e o app do dono calcula para mostrar ao dono, só a ele.

const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sem 0/O e 1/I, para ditar sem confusão

export const slugValido = (s: string) => /^[a-z0-9](?:[a-z0-9-]{0,22}[a-z0-9])?$/.test(s);

export async function codigoConvite(segredoDono: string, slug: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredoDono.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('convite:' + slug)));
  let out = '';
  for (let i = 0; i < 12; i++) out += B32[mac[i] % 32];
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

export const urlCliente = (slug: string, subdominio = 'insa-army') => `https://insa-${slug}.${subdominio}.workers.dev`;
