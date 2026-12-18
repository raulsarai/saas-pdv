#!/usr/bin/env node
// Aplica os pagamentos múltiplos no DadosProvider e no PDV.
// Para sem gravar quando não encontra a âncora ou o padrão de envio.

import { readFileSync, writeFileSync } from 'node:fs';

function editar(caminho, alteracoes) {
  let texto = readFileSync(caminho, 'utf8');
  const original = texto;

  for (const [rotulo, de, para] of alteracoes) {
    if (!texto.includes(de)) {
      if (texto.includes(para)) continue;

      console.error(`Âncora não encontrada em ${caminho}: ${rotulo}`);
      process.exit(1);
    }

    texto = texto.split(de).join(para);
  }

  if (texto !== original) {
    writeFileSync(caminho, texto);
    console.log(`Atualizado: ${caminho}`);
  } else {
    console.log(`Sem mudanças: ${caminho}`);
  }
}

editar('src/app/dados/DadosProvider.tsx', [
  [
    'tipo do pagamento dividido',
    'export type Aba =',
    `export type PagamentoVenda = { method: FormaPagamento; amount: number };

export type Aba =`,
  ],
  [
    'estado dos pagamentos',
    '  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("Pix");',
    `  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("Pix");
  const [pagamentos, setPagamentos] = useState<PagamentoVenda[]>([]);`,
  ],
  [
    'limpar pagamentos após a venda',
    'setFormaPagamento(config.comercial.formaPagamentoPadrao);',
    `setFormaPagamento(config.comercial.formaPagamentoPadrao);
        setPagamentos([]);`,
  ],
  [
    'expor pagamentos no contexto',
    '    formaPagamento,\n    setFormaPagamento,',
    `    formaPagamento,
    setFormaPagamento,
    pagamentos,
    setPagamentos,`,
  ],
]);

// O envio da lista de pagamentos é localizado por padrão, porque a formatação varia.
{
  const caminho = 'src/app/dados/DadosProvider.tsx';
  let texto = readFileSync(caminho, 'utf8');

  if (!texto.includes('pagamentos.length > 0')) {
    const padrao = /payments:\s*\[\s*\{\s*method:\s*formaPagamento,\s*amount:\s*Number\(totalCarrinho\.toFixed\(2\)\)\s*,?\s*\}\s*,?\s*\]/s;

    if (!padrao.test(texto)) {
      console.error('Padrão de envio de pagamento não encontrado em DadosProvider.tsx.');
      process.exit(1);
    }

    texto = texto.replace(
      padrao,
      `payments:
              pagamentos.length > 0
                ? pagamentos.map((item) => ({
                    method: item.method,
                    amount: Number(Number(item.amount || 0).toFixed(2)),
                  }))
                : [{ method: formaPagamento, amount: Number(totalCarrinho.toFixed(2)) }]`,
    );

    writeFileSync(caminho, texto);
    console.log('Atualizado: envio da lista de pagamentos');
  } else {
    console.log('Sem mudanças: envio da lista de pagamentos');
  }
}

editar('src/app/(app)/pdv/page.tsx', [
  [
    'import do componente',
    'import PedidosCatalogoPdv from "../../components/PedidosCatalogoPdv";',
    `import PedidosCatalogoPdv from "../../components/PedidosCatalogoPdv";
import PagamentosVenda from "../../components/PagamentosVenda";`,
  ],
  [
    'leitura do estado',
    '    formaPagamento,\n    setFormaPagamento,',
    `    formaPagamento,
    setFormaPagamento,
    pagamentos,
    setPagamentos,`,
  ],
  [
    'montagem do componente',
    '      {permite("pdv.pedidos_catalogo") ? <PedidosCatalogoPdv /> : null}',
    `      {permite("pdv.pedidos_catalogo") ? <PedidosCatalogoPdv /> : null}
      <PagamentosVenda
        total={totalCarrinho}
        pagamentos={pagamentos}
        aoAlterar={setPagamentos}
        ativo={permite("pdv.multi_pagamento") && carrinho.length > 0 && !cortesia}
      />`,
  ],
]);
