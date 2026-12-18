#!/usr/bin/env node
// Liga a escolha de vendedor ao PDV, ao provedor e ao envio da venda.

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

editar('src/app/dados/DadosProvider.tsx', [
  [
    'estado do vendedor',
    '  const [pagamentos, setPagamentos] = useState<PagamentoVenda[]>([]);',
    `  const [pagamentos, setPagamentos] = useState<PagamentoVenda[]>([]);
  const [vendedorId, setVendedorId] = useState("");`,
  ],
  [
    'envio do vendedor',
    'idempotencyKey: chaveVenda.current,',
    `idempotencyKey: chaveVenda.current,
        sellerUserId: vendedorId || null,`,
  ],
  [
    'limpar vendedor após a venda',
    '        setPagamentos([]);',
    `        setPagamentos([]);
        setVendedorId("");`,
  ],
  [
    'expor vendedor no contexto',
    '    pagamentos,\n    setPagamentos,',
    `    pagamentos,
    setPagamentos,
    vendedorId,
    setVendedorId,`,
  ],
]);

editar('src/app/(app)/pdv/page.tsx', [
  [
    'import do seletor',
    'import ComissaoVendedor from "../../components/ComissaoVendedor";',
    `import ComissaoVendedor from "../../components/ComissaoVendedor";
import VendedorVenda from "../../components/VendedorVenda";`,
  ],
  [
    'leitura do estado',
    '    pagamentos,\n    setPagamentos,',
    `    pagamentos,
    setPagamentos,
    vendedorId,
    setVendedorId,`,
  ],
  [
    'montagem do seletor',
    '{permite("pdv.pedidos_catalogo") ? <PedidosCatalogoPdv /> : null}',
    `{permite("pdv.pedidos_catalogo") ? <PedidosCatalogoPdv /> : null}
      <div className="px-1">
        <VendedorVenda
          membros={membrosEquipe}
          vendedorId={vendedorId}
          aoAlterar={setVendedorId}
          ativo={permite("pdv.comissao")}
        />
      </div>`,
  ],
]);

editar('src/server/modules/sales.ts', [
  [
    'campo do vendedor no schema',
    "  adminSenha: z.string().min(1).max(200).nullable().optional(),",
    `  adminSenha: z.string().min(1).max(200).nullable().optional(),
  sellerUserId: z.string().uuid().nullable().optional(),`,
  ],
  [
    'vendedor no envio da venda',
    '    p_courtesy_authorized_email: input.courtesy ? autorizacao?.email ?? null : null,',
    `    p_courtesy_authorized_email: input.courtesy ? autorizacao?.email ?? null : null,
    p_seller_user_id: input.sellerUserId ?? null,`,
  ],
]);
