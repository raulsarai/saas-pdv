# Perdas e cortesia no Scale
```bash
cd ~/precificacao-beleza
unzip -o ~/Downloads/lumos-scale-perdas-cortesia.zip -d .
node scripts/mover-para-scale.mjs
npx supabase db push
npm run build
```
