# Administração completa

Requer os pacotes anteriores já aplicados (Raio-X, Cobrança 2 e Descontos e cupons).

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-admin-completo.zip -d .

python3 scripts/aplicar-admin-completo.py

npx supabase db push

npm run build
```

Rode o `db push` antes de abrir o painel.

Substitui: `FaixaTeste.tsx`, `RaioX.tsx`, a rota da loja no painel, a rota do webhook do Asaas, `billing-webhook.ts`, a rota do cron e `/api/v1/auth/plataforma`.

## O que entra

| Item | Onde |
|---|---|
| Entrar como cliente (somente leitura) | Botão no Raio-X da loja |
| Auditoria | `/admin/auditoria` |
| Erros de cobrança (reprocessar) | `/admin/erros` |
| Avisos e banners | `/admin/avisos` (e faixa no topo das lojas) |
| Flags por loja | `/admin/flags` e cartão no Raio-X |
| Exportação de dados (ZIP de planilhas) | Botão no Raio-X (administrador) |
| Planos e preços | `/admin/planos` |
| Métricas de SaaS e saúde do sistema | `/admin/metricas` |

## Modo suporte

- Exige motivo (mínimo de 10 caracteres), dura 30 minutos e fica registrado na auditoria.
- A leitura é liberada pelo banco; toda escrita é recusada (pela API e pelas políticas do banco).
- Use a conta de suporte dedicada, sem loja. Quem também é membro de uma loja continua vendo a própria loja.
- Algumas telas podem não abrir no modo suporte: caixas, promoções e campanhas só são legíveis por quem administra a loja.

## Correção importante

A migration desta etapa corrige um defeito do webhook do Asaas: um evento que falhava no meio do processamento era marcado como já recebido, e o reenvio do Asaas era ignorado. Agora o reenvio é processado, e o motivo da falha aparece em `/admin/erros`.

## Conferir

```sql
select code from public.coupons limit 1;
select chave from public.feature_flags;
select action, created_at from public.admin_audit order by created_at desc limit 10;
```

## Testar

1. Entre com a conta de suporte, abra o Raio-X de uma loja e use "Entrar como cliente". Confira a faixa preta e que nenhuma alteração é aceita.
2. Crie um aviso em `/admin/avisos` e veja a faixa no topo de uma loja.
3. Crie uma flag e ligue para uma loja no Raio-X.
4. Em `/admin/metricas`, lance um gasto de marketing e veja o CAC.
5. Em uma loja descartável, use "Exportar dados" e abra o ZIP.
