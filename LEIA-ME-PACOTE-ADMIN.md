# Pacote 4: painel da plataforma

Abre `/admin` para quem está em `platform_admins`, mesmo sem loja vinculada.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-admin.zip -d .

python3 scripts/aplicar-admin.py

npx supabase db push

npm run build
```

O script confere os trechos de login antes de gravar. Se algum não existir, ele para sem alterar nada. Rodar duas vezes não duplica nada.

## O que muda

- **Login**: quem está em `platform_admins` entra e vai para `/admin`, sem loja. Quem não é administrador continua precisando de loja.
- **Painel**: MRR, ARR, ativas, em teste, inadimplentes, canceladas, lojas, busca e filtro por status.
- **Ações por loja**: dar 7, 14 ou 30 dias de teste (reativa o trial) e isentar de cobrança.
- **Origem dos cadastros**: tabela com origem, UTM, cadastros, em teste e ativos.
- **Banco**: funções `admin_estender_trial` e `admin_isentar`, ambas restritas a `platform_admins`.

## Teste

1. Entre com `contato.saraitech@gmail.com`. Deve cair em `/admin`, não no cadastro.
2. Confira os cartões: 2 lojas em teste, 1 ativa, MRR de R$ 129,90.
3. Dê 7 dias de teste para a `uyutu67` e veja o vencimento mudar.
4. Saia e entre com `raulmauro.sj@gmail.com`: deve ir para o dashboard da loja, não para o painel.

## Observações

- As ações não geram cobrança nem alteram o Asaas. Isentar muda só o status no sistema.
- Estender teste em loja que já paga rebaixa para `trialing` e interrompe a contagem de MRR até o fim do novo prazo. Use com intenção.
- Dar teste a uma loja cancelada não reativa a assinatura no Asaas, apenas o acesso no sistema.
