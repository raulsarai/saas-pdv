# Etapa 1A: acesso por loja e base do bloqueio de plano no banco

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-1a.zip -d .

npx supabase db push

npm run build
```

## O que a migration faz

- Cria `pode_acessar_tenant`: usuário logado precisa ser membro da loja, chave de serviço passa, anônimo é negado e sessão interna sem JWT passa.
- Fecha seis funções que aceitavam o id de qualquer loja: `inactive_customers`, `purchase_suggestions`, `limite_operadores`, `assinatura_regular`, `preco_promocional`, `promocao_da_variacao`.
- Cria `libera_recurso_db` e `exigir_recurso_db`, que leem `plano_recursos` e serão usadas nas próximas etapas.
- Remove das funções novas o acesso de `anon` e `authenticated`.

## O que não muda

- Nenhuma tabela, nenhum dado e nenhuma tela.
- `restricted_professional_id` fica como está: ela devolve nulo para anônimo e é chamada por políticas de segurança liberadas para `public`. Revogar o acesso anônimo poderia gerar erro nessas consultas.

## Passo manual

Ligar a proteção contra senhas vazadas: Authentication > Sign In / Providers > Email > Prevent use of leaked passwords. Exige o plano Pro do Supabase.
