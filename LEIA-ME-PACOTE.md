# Pacote 1: base de cobrança (banco)

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-billing-base.zip -d .

npx supabase db push

npm run build
```

## Depois do push: registre você como administrador da plataforma

No SQL Editor do Supabase, troque o e-mail e rode uma vez:

```sql
insert into public.platform_admins (user_id)
select id from auth.users where lower(email) = lower('SEU-EMAIL-AQUI')
on conflict do nothing;
```

## O que esta migration cria

- `platform_admins` e `is_platform_admin()`.
- `billing_invoices`, com RLS: o dono da loja lê as próprias faturas e o admin lê todas.
- Colunas novas em `subscriptions` (forma de pagamento, fidelidade, inadimplência, cancelamento) e em `tenants` (dono, aceite dos termos, origem).
- `calcular_preco_plano(plano, ciclo, forma)`: fonte única de preço.
- `calcular_cancelamento` e `registrar_cancelamento`: arrependimento de 7 dias, devolução do desconto no cartão anual e reembolso proporcional no PIX anual.
- `registrar_fatura`, para o webhook gravar cada cobrança.
- `criar_conta_loja`, para o cadastro: gera o endereço da loja, cria o tenant e o vínculo de dono e grava o aceite dos termos.
- `expirar_trials`, para o cron marcar trials vencidos sem assinatura.
- `admin_clientes` e `admin_metricas`, para o painel.

## Correção de segurança incluída

`provisionar_tenant` devolvia a loja existente quando o endereço já estava em uso e adicionava quem chamou como dono dela. Agora ela só roda com service_role, e `criar_conta_loja` nunca reutiliza endereço.

## O que NÃO muda ainda

Nenhuma tela e nenhum código do app. As próximas etapas usam estas funções:

- 2: tela de cadastro e escolha de plano.
- 3: checkout (PIX e cartão), webhook gravando faturas e cancelamento.
- 4: painel `/admin` e cron de trials.
