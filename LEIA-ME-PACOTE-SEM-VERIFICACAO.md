# Cadastro sem verificação de e-mail e celular (por enquanto)

```bash
cd ~/precificacao-beleza

rm -f src/app/api/public/cadastro/telefone/enviar/route.ts \
      src/app/api/public/cadastro/telefone/verificar/route.ts \
      src/app/api/public/cadastro/telefone/disponivel/route.ts \
      src/app/api/public/verificar-email/route.ts \
      src/app/api/v1/conta/reenviar-verificacao/route.ts \
      src/app/verificar-email/page.tsx \
      src/app/lib/firebaseClient.ts \
      src/server/modules/otp-sender.ts \
      src/server/modules/signup-token.ts

unzip -o ~/Downloads/lumos-cadastro-sem-verificacao.zip -d .

npm run build
```

O `rm -f` apaga os arquivos de verificação; se algum não existir, tudo bem. Se você rodou `npm install firebase`, pode deixar instalado ou remover com `npm uninstall firebase`.

## O que continua

- Etapas 1 a 6 do cadastro, com a etapa 4 agora só pedindo o celular (formato validado: DDD mais 9 dígitos).
- Aviso de e-mail já cadastrado enquanto a pessoa digita.
- Origem do lead, aceite dos termos e conta criada na etapa 5.

## O que sai

- Código por SMS e e-mail de confirmação.
- As colunas `phone_verified_at` e `owner_email_verified_at` ficam no banco, vazias, para quando as verificações voltarem.
