# Etapa 4A: vários pagamentos na mesma venda

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-4a.zip -d .

node scripts/aplicar-pagamentos-multiplos.mjs

npm run build
```

Não há migration. O backend já aceitava uma lista de pagamentos; era a tela que enviava um só.

## O que entra

- `src/app/components/PagamentosVenda.tsx`: botão flutuante "Dividir pagamento" com modal para somar formas, ver falta e troco.
- Script que liga o componente ao PDV e ao provedor de dados, sem reescrever os arquivos inteiros.

## Como funciona

- Sem divisão, a venda sai como hoje, na forma escolhida no carrinho.
- Com divisão, o PDV envia a lista e o banco valida a soma contra o total.
- O botão só aparece com `pdv.multi_pagamento`, carrinho cheio e sem cortesia.
- Depois de finalizar, a divisão é limpa sozinha.

## O que o script altera

No `DadosProvider.tsx`: cria o tipo `PagamentoVenda`, o estado `pagamentos`, troca a lista fixa de um pagamento pela lista real, limpa após a venda e expõe no contexto.

No `pdv/page.tsx`: importa o componente, lê o estado e monta o botão.

Cada alteração usa uma âncora exata. Se alguma não existir, o script para sem gravar nada.

## Conferência depois do build

1. No Pro ou Scale, monte um carrinho e clique em "Dividir pagamento".
2. Adicione Pix de 50 e Dinheiro do resto.
3. Finalize e confira o cupom com as duas formas.
4. No Essencial, o botão não deve aparecer.
