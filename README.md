# Etapa 1D: testes dos bloqueios de plano

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-1d.zip -d .

npm run test

npm run build
```

Não há migration nesta etapa. Só nasce `tests/planos-bloqueios.test.ts`.

## Como ligar os testes

O arquivo é pulado quando as variáveis não existem. Para rodar, crie três contas reais, uma em cada plano, e exporte:

```bash
export SUPABASE_TEST_URL="https://SEU-PROJETO.supabase.co"
export SUPABASE_TEST_ANON_KEY="SUA-ANON-KEY"

export SUPABASE_TEST_ESSENCIAL_EMAIL="essencial@teste.com"
export SUPABASE_TEST_ESSENCIAL_PASSWORD="..."
export SUPABASE_TEST_ESSENCIAL_TENANT="uuid-da-loja-essencial"

export SUPABASE_TEST_PRO_EMAIL="pro@teste.com"
export SUPABASE_TEST_PRO_PASSWORD="..."
export SUPABASE_TEST_PRO_TENANT="uuid-da-loja-pro"

export SUPABASE_TEST_SCALE_EMAIL="scale@teste.com"
export SUPABASE_TEST_SCALE_PASSWORD="..."
export SUPABASE_TEST_SCALE_TENANT="uuid-da-loja-scale"
```

## O que cada teste prova

- Uso interno, vários pagamentos, fechamento por forma, reabrir venda, auditoria, inativos, reposição, Google Agenda e WhatsApp são barrados com `42501` no plano errado.
- O Scale passa pelo bloqueio e para na validação seguinte, provando que o caminho legítimo segue aberto.
- O Essencial continua lendo o próprio plano efetivo.

## Por que nenhum teste grava dados

Todas as chamadas usam carrinho vazio, caixa inexistente ou id aleatório. A checagem de plano acontece antes de qualquer escrita, então o teste mede só a barreira. Nenhuma venda, caixa ou configuração é criada.

## Segurança

Use um projeto de teste ou uma loja descartável. Não rode contra a produção com lojas de clientes.
