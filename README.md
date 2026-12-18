# Etapa 4C: vendedor da venda

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-4c.zip -d .

npx supabase db push

node scripts/aplicar-vendedor-pdv.mjs

npm run build
```

## O que entra

- A função `finalize_sale` passa a aceitar `p_seller_user_id`. Sem ele, vale o usuário logado.
- A venda é gravada com `seller_id` do vendedor escolhido.
- A comissão vai para o vendedor escolhido e usa as regras de vendedor dele.
- O seletor de vendedor aparece acima do PDV, apenas no Scale.
- O `sales.ts` aceita e repassa `sellerUserId`.

## Regras de segurança

- Só dono e gerente podem registrar venda no nome de outra pessoa. Caixa vendendo para outro vendedor recebe erro.
- O vendedor precisa pertencer à equipe do tenant.
- Preço editado continua dependendo do papel de quem opera, não do vendedor escolhido.
- O dono isento de comissão é avaliado pelo papel do vendedor.

## Dependência

A 4C assume a 4B aplicada, porque o seletor usa o mesmo recurso `pdv.comissao` e o mesmo bloco do PDV. Se a 4B ainda não estiver no PDV, rode antes `node scripts/aplicar-comissao-pdv.mjs`.

## Conferência

1. Entre como dono, escolha um caixa como vendedor e finalize uma venda.
2. Confira em Vendas que o vendedor é o caixa escolhido.
3. Veja a comissão em Comissões, no nome dele.
4. Entre como caixa e confirme que o seletor não permite escolher outra pessoa.