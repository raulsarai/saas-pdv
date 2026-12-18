# Pacote admin 2: inativar loja e zerar dados

Requer o pacote 4 (painel `/admin`) já aplicado.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-admin-2.zip -d .

python3 scripts/aplicar-admin-inativar.py

npx supabase db push

npm run build
```

Este pacote substitui `src/app/admin/page.tsx` e `src/app/api/v1/admin/acoes/route.ts`.

## Inativar / reativar

Marca a loja como inativa. Quem é da loja não entra mais: a API responde 403 e o login mostra "Esta conta está desativada". As políticas do banco também bloqueiam. Os dados ficam guardados. A cobrança no Asaas não é alterada.

## Zerar dados

Apaga cadastros e movimento. Mantém loja, equipe, papéis, configurações, assinatura, faturas e auditoria.

Apaga: produtos, categorias, atributos, fornecedores, insumos, clientes, vendas, caixa, compras, perdas, promoções, catálogo (pedidos), agenda (serviços, profissionais, agendamentos), comissões, cashback, campanhas e fila de avisos.

Exige digitar o endereço da loja. Em loja com assinatura paga, exige uma confirmação extra.

Não apaga imagens guardadas no Storage.

## Registro

Toda ação do painel grava uma linha em `admin_audit` (quem, qual loja, o quê). Zerar também grava na auditoria da própria loja.

```sql
select created_at, action, tenant_id, details
from public.admin_audit
order by created_at desc
limit 20;
```
