# Sinal na reserva + Gateway de pagamento (Mercado Pago)

Pacote com a migration e o código da primeira fase.

## Conteúdo

- supabase/migrations/20261215000059_pagamentos_sinal.sql
- src/server/modules/payments.ts
- src/app/api/public/agendamento/sinal/route.ts
- src/app/api/public/webhooks/mercado-pago/route.ts
- src/app/(app)/configuracoes/pagamentos/page.tsx

## 1. Aplicar a migration

Opção A, com a CLI:

    npx supabase db push

Opção B, pelo painel: abra o SQL Editor do Supabase, cole o conteúdo do arquivo
20261215000059_pagamentos_sinal.sql e execute.

Confira se as funções existem:

    SELECT proname FROM pg_proc
    WHERE proname IN ('list_payment_gateways', 'save_payment_gateway',
                      'get_payment_gateway_secret', 'confirm_deposit');

Devem aparecer 4 linhas.

## 2. Copiar o código

Copie as pastas `src` para a raiz do projeto, mantendo os caminhos.

A tela fica em /configuracoes/pagamentos. Para chegar nela pelo menu, adicione um
link para `/configuracoes/pagamentos` em src/app/(app)/configuracoes/page.tsx.

## 3. Variáveis de ambiente

Nenhuma variável nova é necessária. O projeto já usa:

- NEXT_PUBLIC_SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY (obrigatória nas rotas de sinal e webhook)

## 4. Configurar o Mercado Pago

1. Acesse o painel de desenvolvedores do Mercado Pago.
2. Crie uma aplicação e copie o Access Token (teste ou produção).
3. No sistema, abra Configurações > Pagamentos.
4. Escolha Mercado Pago, o ambiente, informe o Access Token e o percentual do sinal.
5. Salve. O token vai para o Supabase Vault.
6. No painel do Mercado Pago, cadastre a URL de webhook:

    https://SEU-DOMINIO/api/public/webhooks/mercado-pago

   Marque o evento "Pagamentos".

## 5. Testar

1. Faça uma reserva pública e guarde o token do agendamento.
2. Chame a rota de sinal:

    curl -X POST https://SEU-DOMINIO/api/public/agendamento/sinal \
      -H "Content-Type: application/json" \
      -d '{"token":"TOKEN_DO_AGENDAMENTO"}'

3. A resposta traz qr_code, qr_code_base64 e expires_at.
4. Pague o PIX no sandbox. O Mercado Pago chama o webhook.
5. Confira o resultado:

    SELECT a.id, a.status, a.deposit_status, d.status, d.paid_at
    FROM appointments a
    JOIN appointment_deposits d ON d.appointment_id = a.id
    ORDER BY d.created_at DESC;

O esperado é deposit_status = 'paid' e o agendamento saindo de pending para confirmed.

## Observações

- O webhook ainda não valida a assinatura x-signature. Antes de produção, implemente
  a validação com o segredo salvo em webhookSecret.
- O bloqueio temporário da vaga (deposit_hold_minutes) ainda não tem job de expiração.
- A integração com o Google Agenda por profissional é a fase seguinte.
