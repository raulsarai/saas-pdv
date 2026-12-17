```bash
cd ~/precificacao-beleza
unzip -o ~/Downloads/lumos-catalogo-atacado.zip -d .
node scripts/catalogo-atacado.mjs
npx supabase db push
npm run build
```
