```bash
cd ~/precificacao-beleza
unzip -o ~/Downloads/lumos-fase-15e.zip -d .
node scripts/aplicar-fase-15e.mjs
npx supabase db push
npm run build
```
