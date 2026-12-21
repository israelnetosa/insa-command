import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerFocus, cdiDe, jurosVelho, buscarJuros } from '../src/juros.ts';
import { projecao } from '../src/engine.ts';

test('Focus: usa só o boletim mais recente, um valor por ano', () => {
  const r = lerFocus([
    { Data: '2026-12-11', DataReferencia: '2027', Mediana: 13 },
    { Data: '2026-12-11', DataReferencia: '2028', Mediana: 11 },
    { Data: '2026-12-04', DataReferencia: '2027', Mediana: 12.75 },
  ]);
  assert.equal(r.data, '2026-12-11');
  assert.deepEqual(r.focus, { '2027': 13, '2028': 11 });
});

test('CDI ≈ Selic − 0,10 e cache de 12 h', () => {
  assert.equal(cdiDe(13.75), 13.65);
  assert.equal(jurosVelho(null), true);
  assert.equal(jurosVelho({ atualizado_em: Date.now() - 3600e3 } as any), false);
});

test('buscarJuros lê SGS (dd/mm/aaaa, vírgula) e o Focus', async () => {
  const f = (async (u: string, _o?: any) => new Response(JSON.stringify(String(u).includes('sgs')
    ? [{ data: '19/12/2026', valor: '13,75' }]
    : { value: [{ Data: '2026-12-11', DataReferencia: '2029', Mediana: 10.5 }] }))) as any;
  const j = await buscarJuros(f);
  assert.equal(j.selic, 13.75); assert.equal(j.data_selic, '2026-12-19'); assert.equal(j.focus['2029'], 10.5);
});

test('projeção usa o DY real da carteira e o aporte em dobro chega antes', () => {
  const p = projecao(6600, 500, [100, 500], 10);
  assert.equal(p.cenarios.base.dy, 10);
  const base = p.marcos.base[0].meses!, dobro = p.marcos.aporte_dobrado[0].meses!;
  assert.ok(dobro < base, `${dobro} < ${base}`);
  assert.ok(base > 0 && base < 24);
});

test('aporte médio real: média por mês desde o primeiro aporte; o configurado é só o piso', async () => {
  const { aporteMedio } = await import('../src/engine.ts');
  const r = aporteMedio([
    { data: '2026-11-04', tipo: 'aporte', valor: 1386.2 },
    { data: '2026-12-02', tipo: 'aporte', valor: 1000 },
    { data: '2026-12-15', tipo: 'aporte', valor: 595.37 },
    { data: '2026-12-16', tipo: 'aporte', valor: 999, anulado: 1 },
  ], new Date('2026-12-21T12:00:00Z'));
  assert.equal(r.meses, 2);
  assert.equal(r.media, 1490.79);
});
