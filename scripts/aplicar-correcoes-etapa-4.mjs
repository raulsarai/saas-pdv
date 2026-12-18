#!/usr/bin/env node
// Correções da etapa 4: vendedor na prévia da comissão.
// Para sem gravar quando não encontra a âncora. Idempotente.

import { readFileSync, writeFileSync } from 'node:fs';

function editar(caminho, passos) {
  let texto = readFileSync(caminho, 'utf8');
  const original = texto;

  for (const [rotulo, de, para] of passos) {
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
  }
}

editar('src/server/modules/commission-simulate.ts', [
  [
    'campo do vendedor',
    '  desconto: z.number().nonnegative().default(0),',
    `  desconto: z.number().nonnegative().default(0),
  vendedorId: z.string().uuid().nullable().optional(),`,
  ],
  [
    'envio do vendedor',
    '    p_desconto: input.desconto,',
    `    p_desconto: input.desconto,
    p_seller_user_id: input.vendedorId ?? null,`,
  ],
]);

editar('src/app/components/ComissaoVendedor.tsx', [
  [
    'prop do vendedor',
    '  desconto: number;\n  ativo: boolean;',
    `  desconto: number;
  vendedorId?: string;
  ativo: boolean;`,
  ],
  [
    'assinatura do componente',
    'export default function ComissaoVendedor({ carrinho, produtos, desconto, ativo }: Props) {',
    'export default function ComissaoVendedor({ carrinho, produtos, desconto, vendedorId, ativo }: Props) {',
  ],
  [
    'chave da consulta',
    '    const chave = JSON.stringify({ itens, desconto });',
    '    const chave = JSON.stringify({ itens, desconto, vendedorId });',
  ],
  [
    'corpo da consulta',
    '          body: JSON.stringify({ itens, desconto }),',
    '          body: JSON.stringify({ itens, desconto, vendedorId: vendedorId || null }),',
  ],
  [
    'dependências',
    '  }, [ativo, itens, desconto]);',
    '  }, [ativo, itens, desconto, vendedorId]);',
  ],
]);

editar('src/app/(app)/pdv/page.tsx', [
  [
    'vendedor na prévia',
    '          desconto={descontoAplicado}',
    `          desconto={descontoAplicado}
          vendedorId={vendedorId}`,
  ],
]);
