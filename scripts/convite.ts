// Uso no workflow: node scripts/convite.ts <slug>  (lê INSA_SETUP_TOKEN do ambiente; imprime só o código, que o workflow mascara)
import { codigoConvite, slugValido } from '../src/convite.ts';
const slug = process.argv[2] ?? '';
if (!slugValido(slug) || !process.env.INSA_SETUP_TOKEN) { console.error('slug inválido ou INSA_SETUP_TOKEN ausente'); process.exit(1); }
process.stdout.write(await codigoConvite(process.env.INSA_SETUP_TOKEN, slug));
