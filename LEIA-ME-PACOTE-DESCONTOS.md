# Alterar plano, desconto manual e cupons

Requer os pacotes Raio-X e Cobrança 2 já aplicados.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-desconto-cupons.zip -d .

python3 scripts/aplicar-descontos.py

npx supabase db push

npm run build
```

Substitui `billing-checkout.ts`, `asaas-extra.ts`, a rota `/api/v1/admin/acoes`, a rota `/api/cron/billing` e a página `configuracoes/assinatura/page.tsx`.

## No painel `/admin` (somente administrador)

- Menu "Ações" da loja: **Alterar plano**, **Aplicar desconto** (ou **Remover desconto**).
- Cabeçalho: **Cupons** (criar, desativar, ver usos).

## Regras

- Um desconto por loja por vez (manual ou de cupom).
- Desconto de 1% a 90%; o valor final não pode ficar abaixo de R$ 5,00.
- Desconto com prazo: o cron diário devolve o valor cheio no Asaas quando vence.
- Cada loja usa um cupom uma única vez.
- Mexe primeiro no Asaas; se ele recusar, o banco não muda.
- Toda ação grava em `admin_audit`.

## Alterar plano

Troca o plano e atualiza o valor da assinatura no Asaas (próximas cobranças e as pendentes). Não gera cobrança de diferença nem estorno. Em plano anual pago no Pix (cobrança única), só o plano muda no sistema.

## Conferir

```sql
select code, pct, meses, uses, max_uses, active from public.coupons order by created_at desc;

select tenant_id, desconto_pct, desconto_ate, desconto_motivo
from public.subscriptions
where coalesce(desconto_pct, 0) > 0;

select created_at, action, tenant_id, details
from public.admin_audit
order by created_at desc
limit 20;
```

## Testar no Sandbox do Asaas

1. Crie um cupom de 20% e contrate um plano mensal com ele: a cobrança deve sair com o valor reduzido.
2. Em uma loja com assinatura ativa, aplique 10% por 1 mês e confira o valor no Asaas.
3. Remova o desconto e confira se o valor voltou ao cheio.
4. Altere o plano de uma loja com assinatura e confira o novo valor no Asaas.
