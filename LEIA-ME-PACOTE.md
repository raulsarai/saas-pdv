# E-mail duplicado na etapa 3

Requer o pacote `lumos-cadastro-etapas.zip`. Este zip sobrescreve `src/app/cadastro/page.tsx` com a versão que consulta o e-mail enquanto a pessoa digita.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-email-duplicado.zip -d .

npx supabase db push

npm run build
```
