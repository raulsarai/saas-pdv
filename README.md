# Etapa 1C: leituras pagas e integrações

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-1c.zip -d .

npx supabase db push

npm run build
```

## O que a migration faz

- `resgatar_cashback`: exige `pdv.cashback`.
- `inactive_customers`: exige `cli.inativos` e mantém a checagem de loja.
- `purchase_suggestions`: exige `estoque.reposicao`.
- `list_audit_logs`: exige `equipe.auditoria` e mantém a checagem de loja.
- `metricas_crm`: exige `cli.marketing`.
- `gerar_fila_campanhas`: só enfileira para lojas com `cli.marketing`.
- `save_calendar_connection` e `delete_calendar_connection`: exigem `integ.google_agenda`.
- `save_whatsapp_settings`: exige `integ.whatsapp`.
- `save_payment_gateway`: exige `integ.pagamentos`.
- `pay_commissions`: exige `comissoes.modulo`, além do gatilho que já existia.

## O que não muda

- `aniversariantes` fica liberada: a matriz coloca aniversariantes em todos os planos.
- Nenhuma tabela ou dado é alterado.
- Os gatilhos de plano continuam valendo para inserção.

## Atenção

`metricas_crm` e `gerar_fila_campanhas` usam todas as lojas do usuário. O bloqueio é feito na primeira loja para as métricas e loja a loja na fila. Se um usuário tiver acesso a mais de uma loja com planos diferentes, as métricas seguem o plano da primeira loja encontrada.
