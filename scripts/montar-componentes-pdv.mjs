#!/usr/bin/env node
// Monta os componentes de pagamentos e vendedor no PDV.
// Idempotente e com âncoras verificadas.

import { readFileSync, writeFileSync } from 'node:fs';

const caminho = 'src/app/(app)/pdv/page.tsx';
let texto = readFileSync(caminho, 'utf8');

const ancoraImport = 'import PedidosCatalogoPdv from "../../components/PedidosCatalogoPdv";';
const ancoraMontagem = '{permite("pdv.pedidos_catalogo") ? <PedidosCatalogoPdv /> : null}';

if (!texto.includes(ancoraImport) || !texto.includes(ancoraMontagem)) {
  console.error('Âncoras do PedidosCatalogoPdv não encontradas no PDV.');
  process.exit(1);
}

const imports = [];

if (!texto.includes('import PagamentosVenda')) {
  imports.push('import PagamentosVenda from "../../components/PagamentosVenda";');
}

if (!texto.includes('import VendedorVenda')) {
  imports.push('import VendedorVenda from "../../components/VendedorVenda";');
}

if (imports.length > 0) {
  texto = texto.replace(ancoraImport, [ancoraImport, ...imports].join('\n'));
}

const blocos = [];

if (!texto.includes('<VendedorVenda')) {
  blocos.push(`      <div className="px-1">
        <VendedorVenda
          membros={membrosEquipe}
          vendedorId={vendedorId}
          aoAlterar={setVendedorId}
          ativo={permite("pdv.comissao")}
        />
      </div>`);
}

if (!texto.includes('<PagamentosVenda')) {
  blocos.push(`      <PagamentosVenda
        total={totalCarrinho}
        pagamentos={pagamentos}
        aoAlterar={setPagamentos}
        ativo={permite("pdv.multi_pagamento") && carrinho.length > 0 && !cortesia}
      />`);
}

if (blocos.length > 0) {
  texto = texto.replace(ancoraMontagem, [ancoraMontagem, ...blocos].join('\n'));
}

writeFileSync(caminho, texto);
console.log(`Atualizado: PDV (${blocos.length} bloco(s) montado(s), ${imports.length} import(s))`);
