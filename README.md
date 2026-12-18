# Correção: montar pagamentos e vendedor no PDV

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-fix-pdv-montagem.zip -d .

node scripts/montar-componentes-pdv.mjs

npm run build
```

## Por que é necessário

O PDV tem as variáveis do contexto, mas não renderiza os componentes. Sem isso:

- O botão de dividir pagamento não aparece.
- O seletor de vendedor não aparece.

O banco já está pronto para os dois.

## O que o script faz

- Importa `PagamentosVenda` e `VendedorVenda`, se ainda não estiverem importados.
- Monta os dois logo após o `PedidosCatalogoPdv`.
- Se já estiverem montados, não duplica.

## Conferência

1. No Pro, com carrinho cheio, o botão flutuante de dividir pagamento aparece.
2. No Scale, o seletor de vendedor aparece acima do PDV.
3. No Essencial, nenhum dos dois aparece.