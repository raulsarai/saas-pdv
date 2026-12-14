# Estoque mínimo + sugestão de compra

## Arquivos

- supabase/migrations/20261215000061_reposicao_estoque.sql
- src/app/(app)/reposicao/page.tsx

## Aplicar

unzip -o ~/Downloads/reposicao.zip -d .
npx supabase db push

Confira as funções:

SELECT proname FROM pg_proc
WHERE proname IN ('purchase_suggestions', 'set_variant_min_stock');

## Menu

Em src/app/components/Shell.tsx, grupo Cadastros:

{ href: "/reposicao", label: "Reposição" },

## O que mudou

- product_variants.min_stock: mínimo por variação. Vazio usa 5 como padrão.
- suppliers.lead_time_days: prazo de entrega, padrão 7 dias.
- purchase_suggestions: calcula giro dos últimos N dias e a quantidade a comprar.
- set_variant_min_stock: atualiza o mínimo pela própria tela.

## Fórmula

comprar = media_diaria * (prazo + 7) + minimo - estoque

O item entra na lista quando o estoque está abaixo do mínimo ou quando
os dias restantes são menores que o prazo mais 3 dias.

## Limitações

- Vendas canceladas ainda entram no giro, porque a tabela de vendas não é
  filtrada por status nesta consulta.
- O prazo do fornecedor é editável apenas no banco ou na tela de fornecedores,
  se ela expuser o campo.
- Ainda não gera pedido de compra automaticamente.
