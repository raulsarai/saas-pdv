# Etapa 4B: correção do build e da montagem

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-4b-fix.zip -d .

node scripts/aplicar-comissao-pdv.mjs

npm run build
```

Não há migration. A migration da 4B já foi aplicada.

## O que corrige

- Remove `export const runtime = 'nodejs'` da rota de simulação. Com Cache Components ligado, o Next recusa esse export, e o Node já é o padrão.
- O script agora ancora no import e no ponto de montagem de `PedidosCatalogoPdv`, que existem no PDV. Antes ele esperava o `PagamentosVenda`, que só existe se a 4A foi aplicada.

## Sobre a 4A

O erro "Âncora de import não encontrada" indica que o PDV não tem o `PagamentosVenda`. Se você ainda não rodou a versão corrigida da 4A, rode depois desta:

```bash
unzip -o ~/Downloads/lumos-etapa-4a.zip -d .
node scripts/aplicar-pagamentos-multiplos.mjs
npm run build
```

As duas etapas são independentes e podem ser aplicadas em qualquer ordem.
