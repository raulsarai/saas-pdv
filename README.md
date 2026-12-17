```bash
cd ~/precificacao-beleza
unzip -o ~/Downloads/lumos-fase-15d.zip -d .
node scripts/aplicar-fase-15d.mjs
npx supabase db push
npm run build
```
