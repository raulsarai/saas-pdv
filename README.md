# Etapa 1B: bloqueio por plano dentro das funções de escrita

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-1b.zip -d .

npx supabase db push

npm run build
```

## O que a migration faz

- Cria `plano_limites` com produtos (100, 1.000, ilimitado) e fotos (3, 5, 8) e a função `limite_do_plano`.
- `finalize_sale`: exige `pdv.cortesia`, `pdv.desc_funcionario`, `pdv.kits`, `pdv.atacado` e `pdv.multi_pagamento`. Só gera comissão se o plano tiver `comissoes.modulo`.
- `replace_products`: barra produtos acima do limite quando aumenta a quantidade, e exige `prod.kits`, `prod.insumos` e `prod.fornecedores` quando aparecem no envio.
- `set_product_galleries`: respeita o limite de fotos.
- `close_cash_register_v2`: exige `caixa.por_forma`.
- `reopen_sale`: exige `pdv.reabrir`, mantendo o corpo original.
- `replace_suppliers`: exige `estoque.fornecedores`.

## O que não muda

- Nenhuma tabela de negócio é alterada. Só nasce a tabela `plano_limites`.
- As funções que já eram barradas por gatilho (insumos, promoções, comissões, papéis, WhatsApp, pagamentos, agenda, perdas) ficam como estão.
- Loja já acima do limite continua salvando. O bloqueio só impede aumentar.

## Efeito esperado

Uma loja no Essencial que chamar `finalize_sale` com cortesia, desconto de funcionário, atacado, kit ou dois pagamentos recebe erro de plano, com a mensagem do plano mínimo. O PDV normal, de um pagamento e varejo, continua funcionando.
