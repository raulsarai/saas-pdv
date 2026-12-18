# Etapa 3: fonte única e paridade testada

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-3.zip -d .

npx supabase db push

npm run test

npm run build
```

## O que a etapa entrega

- Migration que corrige a paridade: `cli.completo` passa a ser Pro, como diz a matriz.
- Limites de produtos, fotos e operadores reafirmados no banco, iguais aos de `planos.ts`.
- `scripts/gerar-plano-recursos.mjs`, que gera a migration de `plano_recursos` a partir do código. Fim das duas listas escritas à mão.
- `tests/planos-paridade.test.ts`, com testes locais e testes contra o banco.

## Como usar o gerador

```bash
node scripts/gerar-plano-recursos.mjs > supabase/migrations/20261219000000_plano_recursos.sql
```

O script lê `RECURSOS` de `src/app/lib/planos.ts`, monta o `insert ... on conflict` e apaga do banco o recurso que não existe mais no código. A área de cada recurso vem do prefixo, então `pdv.cashback` entra como `pdv`.

## Testes locais (sempre rodam)

- Todo recurso tem plano válido e nome com mais de dois caracteres.
- O recurso libera no plano mínimo e em todos acima, e só neles.
- Os limites crescem de Essencial para Pro, e Scale é ilimitado em produtos e clientes.

## Testes contra o banco (opcionais)

Rodam só com `SUPABASE_TEST_URL` e `SUPABASE_TEST_SERVICE_ROLE_KEY` definidos:

```bash
export SUPABASE_TEST_URL="https://SEU-PROJETO.supabase.co"
export SUPABASE_TEST_SERVICE_ROLE_KEY="SUA-SERVICE-KEY"
```

Eles comparam `plano_recursos`, `plano_limites` e `plans.limite_operadores` com o código e falham listando o recurso que diverge.

## Mudança de comportamento

`cli.completo` deixa de ser liberado no Essencial. É a correção que alinha o código à matriz: no Essencial o cadastro de cliente é o rápido, com nome e telefone. Quem usa a edição completa no Essencial passa a ver o bloqueio do Pro.

## Fora do escopo

A coluna `plans.modulos` continua desatualizada e sem uso pelo bloqueio. Nada no fluxo depende dela.
