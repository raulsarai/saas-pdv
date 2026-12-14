# Reposição v2

## Aplicar

unzip -o ~/Downloads/reposicao-v2.zip -d .
npx supabase db push
python3 aplicar.py

O script:
1. adiciona o item Reposição no menu (grupo Cadastros);
2. insere o componente EstoqueMinimo no dashboard, acima das promoções.

## O que mudou

- purchase_suggestions agora ignora vendas com status canceled ou canceled_at preenchido.
- Novo bloco Estoque minimo no dashboard, usando o mínimo por variação.
- Link direto para /reposicao.

## Observação

O bloco antigo "Estoque baixo", baseado no limite global, continua na tela.
Ele será removido quando o DadosProvider passar a calcular por min_stock,
o que exige refatorar um arquivo de 87 KB.
