# Cobrança: bloqueio gradual, lembretes e inadimplência

Requer o pacote do Raio-X já aplicado e o cron diário ligado.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-cobranca-2.zip -d .

python3 scripts/aplicar-soft-lock.py

npx supabase db push

npm run build
```

Substitui `src/app/components/FaixaTeste.tsx`, `src/app/api/cron/billing/route.ts` e `.github/workflows/billing-cron.yml`.

## Estágios

| Dias de atraso | Estágio | O que acontece |
|---|---|---|
| 0 a 7 | Aviso | Tudo funciona, com faixa na tela |
| 8 a 15 | Restrito | Configurações e relatórios bloqueados; PDV segue vendendo |
| 16 ou mais | Bloqueado | Só a tela de assinatura e a saída da conta |

A contagem começa no fim do teste (sem pagamento) ou na data do atraso da assinatura. Assinatura cancelada e já vencida vai direto para bloqueado.

## Lembretes por e-mail (automáticos, 1 por marco)

- Teste: 3 dias antes e 1 dia antes do fim.
- Atraso: dia 0, dia 5, dia 8 e dia 13.

O painel `/admin/cobranca` também envia um lembrete manual (no máximo 1 por dia por loja).

## Para o e-mail sair de verdade

Os avisos usam a fila já existente (`/api/cron/notifications`) com o Resend. Configure no ambiente:

- `RESEND_API_KEY`
- `NOTIFICATIONS_FROM` com um remetente de domínio verificado (o padrão `onboarding@resend.dev` só entrega para o dono da conta Resend)

Sem `RESEND_API_KEY`, os avisos ficam marcados como "skipped" e não são reenviados.

## Testar o bloqueio sem esperar 16 dias

Use uma loja descartável (por exemplo a `uyutu67`) e simule o atraso:

```sql
update public.subscriptions
set status = 'past_due', past_due_since = now() - interval '9 days'
where tenant_id = (select id from public.tenants where slug = 'uyutu67');
```

Troque `9 days` por `3 days` (aviso) ou `20 days` (bloqueado). Para desfazer:

```sql
update public.subscriptions
set status = 'trialing', past_due_since = null
where tenant_id = (select id from public.tenants where slug = 'uyutu67');
```
