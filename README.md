# Etapa 5A: hardening

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-5a.zip -d .

npx supabase db push

node scripts/aplicar-hardening.mjs

npm run build
```

## O que entra

1. `restricted_professional_id` passa a usar `search_path = ''`, igual ao resto do projeto.
2. O seletor de vendedor some para o perfil caixa, usando a nova rota `/api/v1/me`.
3. Finalizar com pagamentos abaixo do total é bloqueado antes de chamar o servidor.
4. O troco deixa de entrar no valor pago: a sobra é descontada da última forma e o banco recebe exatamente o total.

## Por que o troco importava

O banco exige que a soma dos pagamentos seja igual ao total. Antes, quem recebia R$ 100 em dinheiro numa venda de R$ 87,90 enviava 100 e a venda era recusada. Agora o PDV envia 87,90 e o troco fica fora do registro, como deve ser.

## Conferência

1. Como caixa, o seletor de vendedor não aparece.
2. Como dono, aparece.
3. Venda de R$ 50 com Pix de 30 e dinheiro de 20 fecha normalmente.
4. Venda de R$ 50 com Pix de 30 e dinheiro de 100 registra 50 no total e mostra troco de 80 no modal.
5. Venda de R$ 50 com apenas Pix de 30 é bloqueada com mensagem clara.