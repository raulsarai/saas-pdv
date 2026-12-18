# Etapa 5B: relatórios avançados

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-5b.zip -d .

npm run build
```

Não há migration. Tudo é leitura.

## Como usar

Abra `/relatorios/avancado`. Escolha 7, 30, 90 ou 180 dias.

## O que entra

- Faturamento, número de vendas, ticket médio e variação contra o período anterior.
- CMV em valor e percentual, lucro bruto e margem.
- Perdas de estoque e comissões do período.
- Curva ABC com classe A, B ou C por produto.
- Rota `GET /api/v1/reports/advanced`, restrita a dono e gerente.

## Regras

- Plano Essencial recebe `PLAN_REQUIRED`.
- Vendas canceladas ficam fora dos totais.
- O comparativo usa janelas do mesmo tamanho, imediatamente antes.
- A curva ABC considera até 100 produtos, ordenados por faturamento.

## Limitações

- A leitura traz até 5.000 vendas e 10.000 itens por consulta. Lojas muito grandes podem precisar de agregação no banco.
- A curva usa o nome do produto como chave. Dois cadastros com o mesmo nome aparecem somados.