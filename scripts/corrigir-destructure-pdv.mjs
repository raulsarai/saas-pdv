#!/usr/bin/env node
// Garante que o PDV leia vendedorId e pagamentos do contexto.
// Insere apenas o que falta. Para sem gravar se a âncora não existir.

import { readFileSync, writeFileSync } from 'node:fs';

const caminho = 'src/app/(app)/pdv/page.tsx';
let texto = readFileSync(caminho, 'utf8');
const original = texto;

const ancora = '    setFormaPagamento,\n';
const ocorrencias = texto.split(ancora).length - 1;

if (ocorrencias !== 1) {
  console.error(`Esperava 1 âncora "setFormaPagamento" no destructure, encontrei ${ocorrencias}.`);
  process.exit(1);
}

const linhas = [];

if (!texto.includes('    vendedorId,')) {
  linhas.push('    vendedorId,', '    setVendedorId,');
}

if (!texto.includes('    pagamentos,')) {
  linhas.push('    pagamentos,', '    setPagamentos,');
}

if (linhas.length === 0) {
  console.log('Nada a corrigir: vendedorId e pagamentos já estão no contexto.');
  process.exit(0);
}

texto = texto.replace(ancora, ancora + linhas.join('\n') + '\n');
writeFileSync(caminho, texto);

console.log(`Adicionado ao PDV: ${linhas.map((l) => l.trim().replace(',', '')).join(', ')}`);
