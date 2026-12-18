# Verificação do celular por SMS com Firebase Authentication

Substitui o `lumos-cadastro-sms.zip` (provedores Zenvia, Twilio e webhook). Requer o pacote `lumos-cadastro-etapas.zip` e o `lumos-email-duplicado.zip`.

```bash
cd ~/precificacao-beleza

npm install firebase

rm -f src/app/api/public/cadastro/telefone/enviar/route.ts

unzip -o ~/Downloads/lumos-cadastro-firebase.zip -d .

npm run build
```

Não há migration nova. A tabela `signup_otps` deixa de ser usada e pode ficar onde está.

## Configurar o Firebase (uma vez)

1. Crie um projeto em console.firebase.google.com e adicione um app Web.
2. Em Authentication > Sign-in method, ative o provedor **Telefone**.
3. Em Authentication > Settings > Authorized domains, inclua o domínio do app (localhost já vem liberado).
4. Em Authentication > Settings > SMS region policy, permita o **Brasil**. Novos projetos vêm sem nenhuma região liberada.
5. Passe o projeto para o plano **Blaze** (pago conforme o uso): o envio de SMS exige conta de faturamento.
6. Copie as chaves do app Web para o `.env.local` e para o ambiente de produção:

```
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```

Reinicie o servidor depois de alterar o `.env.local`.

## Testar sem gastar SMS

Em Authentication > Sign-in method > Telefone > "Números de telefone para teste", cadastre um número fictício, como +55 11 90000-0001, com um código fixo, como 123456.

## Como funciona

1. O navegador pede o SMS ao Firebase, com reCAPTCHA invisível.
2. O usuário digita o código, e o Firebase devolve um token.
3. O servidor valida o token na API do Google, lê o número verificado e apaga o usuário temporário do Firebase.
4. O servidor devolve nosso token assinado de 30 minutos, exigido no cadastro final.
