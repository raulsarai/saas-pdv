#!/usr/bin/env node
// Gera a migration de plano_recursos a partir de src/app/lib/planos.ts.
// Uso: node scripts/gerar-plano-recursos.mjs > supabase/migrations/NOVA_plano_recursos.sql

import { readFileSync } from 'node:fs';

const fonte = readFileSync(new URL('../src/app/lib/planos.ts', import.meta.url), 'utf8');

const bloco = fonte.slice(fonte.indexOf('export const RECURSOS'));
const regex = /"([a-z0-9_.]+)":\s*\{\s*plano:\s*"(essencial|pro|scale)",\s*nome:\s*"([^"]+)"/g;

const linhas = [];
let encontrado;

while ((encontrado = regex.exec(bloco)) !== null) {
  const [, recurso, plano, nome] = encontrado;
  linhas.push({ recurso, plano, nome, area: recurso.split('.')[0] });
}

if (linhas.length === 0) {
  console.error('Nenhum recurso encontrado em planos.ts.');
  process.exit(1);
}

const valores = linhas
  .map(({ recurso, plano, nome, area }) => `  ('${recurso}', '${area}', '${nome.replace(/'/g, "''")}', '${plano}')`)
  .join(',\n');

console.log(`-- Gerado por scripts/gerar-plano-recursos.mjs em ${new Date().toISOString()}
-- Não edite à mão: rode o script de novo.

insert into public.plano_recursos (recurso, area, nome, plano_minimo) values
${valores}
on conflict (recurso) do update
  set plano_minimo = excluded.plano_minimo,
      nome = excluded.nome;

delete from public.plano_recursos
where recurso not in (
${linhas.map(({ recurso }) => `  '${recurso}'`).join(',\n')}
);
`);
