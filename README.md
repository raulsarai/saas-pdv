```bash
cd ~/precificacao-beleza
unzip -o ~/Downloads/lumos-fase-15b.zip -d .
node scripts/aplicar-fase-15b.mjs
npx supabase db push
npm run build
```
