```bash
cd ~/precificacao-beleza
unzip -o ~/Downloads/lumos-menu-planos.zip -d .
node scripts/menu-planos.mjs
npx supabase db push
npm run build
```
