#!/usr/bin/env node
// Monta a prévia de comissão no PDV. Não depende da etapa 4A.
// Para sem gravar quando não encontra a âncora. Pode rodar mais de uma vez.

import { readFileSync, writeFileSync } from 'node:fs';

const caminho = 'src/app/(app)/pdv/page.tsx';
let texto = readFileSync(caminho, 'utf8');

const ancoraImport = 'import PedidosCatalogoPdv from "../../components/PedidosCatalogoPdv";';
const ancoraMontagem = '{permite("pdv.pedidos_catalogo") ? <PedidosCatalogoPdv /> : null}';

if (!texto.includes('import ComissaoVendedor')) {
  if (!texto.includes(ancoraImport)) {
    console.error('Âncora de import (PedidosCatalogoPdv) não encontrada no PDV.');
    process.exit(1);
  }

  texto = texto.replace(
    ancoraImport,
    `${ancoraImport}\nimport ComissaoVendedor from "../../components/ComissaoVendedor";`,
  );
}

if (!texto.includes('<ComissaoVendedor')) {
  if (!texto.includes(ancoraMontagem)) {
    console.error('Âncora de montagem (PedidosCatalogoPdv) não encontrada no PDV.');
    process.exit(1);
  }

  texto = texto.replace(
    ancoraMontagem,
    `${ancoraMontagem}
      <div className="px-1">
        <ComissaoVendedor
          carrinho={carrinho}
          produtos={produtos}
          desconto={descontoAplicado}
          ativo={permite("pdv.comissao")}
        />
      </div>`,
  );
}

writeFileSync(caminho, texto);
console.log('Atualizado: src/app/(app)/pdv/page.tsx');
