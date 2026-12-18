# Cron diário da cobrança

Encerra os testes vencidos e as assinaturas cujo período acabou sem renovação.

## 1. Criar o segredo

```bash
openssl rand -hex 32
```

Cole o resultado no `.env.local`, na mesma linha que já tem as outras variáveis:

```
CRON_SECRET=cole-o-valor-gerado-aqui
```

O mesmo valor vai no GitHub, em **Settings → Secrets and variables → Actions → New repository secret**, com o nome `CRON_SECRET`.

## 2. Testar localmente

Com `npm run dev` rodando em outro terminal:

```bash
unzip -o ~/Downloads/lumos-cron-diario.zip -d .
bash scripts/testar-cron-billing.sh
```

A resposta esperada é algo como:

```json
{"ok":true,"trialsExpirados":0,"periodosExpirados":0,"erros":[]}
```

## 3. Ligar o agendamento

O arquivo `.github/workflows/billing-cron.yml` roda todo dia às 06:10 de Brasília. Ele só executa quando existirem duas configurações no repositório:

- **Variable** `APP_URL`: o endereço público do sistema, sem barra no final (ex.: `https://app.lumospdv.com.br`).
- **Secret** `CRON_SECRET`: o mesmo valor do `.env.local`.

Em **Settings → Secrets and variables → Actions**, crie a variable `APP_URL` na aba *Variables* e o secret `CRON_SECRET` na aba *Secrets*. Sem os dois, o workflow roda, avisa no log e não chama nada.

Para rodar na hora, abra **Actions → Cobrança diária → Run workflow**.

## 4. Conferir o efeito

```sql
select status, count(*)
from public.subscriptions
group by status;

select tenant_id, status, current_period_end, past_due_since, grace_ends_at
from public.subscriptions
where status in ('past_due', 'canceled')
order by updated_at desc
limit 20;
```

Loja em teste com prazo vencido vira `canceled`. Assinatura ativa com período vencido há mais de 3 dias vira `past_due`.

## Se o sistema for para a Vercel

A Vercel tem agendamento próprio e dispensa o GitHub Actions. Nesse caso, crie `vercel.json` na raiz com a rotina e o segredo:

```json
{
  "crons": [
    { "path": "/api/cron/billing", "schedule": "10 9 * * *" }
  ]
}
```

A Vercel envia o cabeçalho `Authorization: Bearer $CRON_SECRET` automaticamente quando a variável existe no projeto. Use uma das duas opções, não as duas.
