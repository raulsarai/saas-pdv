# Pacote 3: contratação (PIX e cartão), faturas, fidelidade e cancelamento

Requer os pacotes 1, 2 e o do trial com Scale já aplicados.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-cobranca.zip -d .

npx supabase db push

npm run build
```

Este pacote substitui estes arquivos existentes: `billing-checkout.ts`, `billing-webhook.ts` e a página `configuracoes/assinatura/page.tsx` (já inclui os ajustes do teste com Scale).

## Cron diário

A rota `/api/cron/billing` marca como atrasadas as assinaturas cujo período venceu e os testes expirados. Agende uma chamada diária com o cabeçalho `Authorization: Bearer <CRON_SECRET>`, do mesmo jeito das outras rotas `/api/cron/*`.

## Teste no Sandbox do Asaas (obrigatório antes de produção)

Use `ASAAS_ENV` diferente de `production`.

1. Mensal no PIX: gerar, pagar no sandbox, conferir `subscriptions.status = active` e uma linha em `billing_invoices`.
2. Anual no PIX: cobrança única com o valor anual com desconto.
3. Anual no cartão: abrir o link, pagar a primeira com cartão de teste e conferir se o Asaas cobra a 2ª mensalidade sozinho (cartão salvo). Se não cobrar sozinho, avise: o caminho alternativo é coletar o cartão no sistema.
4. Cancelar dentro de 7 dias: deve estornar e encerrar o acesso.
5. Cancelar o anual no cartão depois de 7 dias: deve gerar a cobrança da devolução do desconto.
6. Cancelar o anual no PIX depois de 7 dias: deve estornar o valor proporcional.
