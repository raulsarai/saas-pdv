# Correção do PDV: variáveis do contexto

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-fix-pdv-vendedor.zip -d .

node scripts/corrigir-destructure-pdv.mjs

npm run build
```

## O que faz

Lê o destructure do `useDados` no PDV e adiciona apenas o que estiver faltando:

- `vendedorId` e `setVendedorId`, usados pelo seletor e pela prévia de comissão.
- `pagamentos` e `setPagamentos`, usados pelo botão de dividir pagamento.

Se as quatro já existirem, não grava nada. Se a âncora `setFormaPagamento` não aparecer exatamente uma vez, para sem alterar o arquivo.