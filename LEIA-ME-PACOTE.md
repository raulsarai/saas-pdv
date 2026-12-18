# Pacote 2: cadastro, escolha de plano, termos e privacidade

Requer o pacote 1 (`lumos-billing-base.zip`) já aplicado: o cadastro usa a função `criar_conta_loja`.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-cadastro.zip -d .

python3 scripts/aplicar-cadastro.py

npx supabase db push

npm run build
```

O script só troca uma linha do `GuardaLogin.tsx` e para sem alterar nada se não achar o trecho.

## O que entra

| Caminho | Função |
| --- | --- |
| `/cadastro` | Formulário: nome, loja, e-mail, WhatsApp, senha e aceite. Cria a conta, entra sozinho e vai para a escolha de plano |
| `/escolher-plano` | Três planos, mensal ou anual, preços lidos do banco |
| `/termos` e `/privacidade` | Rascunhos com as regras combinadas |
| `/api/public/cadastro` | Cria usuário, loja, trial e aceite; desfaz o usuário se a loja falhar |
| `/api/public/planos` | Planos e destaques para a tela |
| `/api/v1/assinatura/plano-trial` | Grava o plano escolhido durante o trial |

## Antes de publicar

Preencha os campos `[PREENCHER]` em `src/app/lib/legal.ts` (razão social, CNPJ, e-mail, foro). Peça a revisão de um advogado nos dois textos.

## Teste no navegador

1. Abra `http://localhost:3000/cadastro?plano=pro` numa janela anônima.
2. Crie uma conta de teste. Você deve cair em `/escolher-plano` já logado.
3. Escolha um plano. Você deve ir para `/dashboard`.
4. Confira no Supabase: `tenants` (dono, termos, WhatsApp) e `subscriptions` (`trialing`, 14 dias, `plan_chosen_at`).

## Link da landing page

O botão da landing deve apontar para `https://app.SEU-DOMINIO/cadastro`, podendo levar `?plano=pro` e parâmetros `utm_`.
