# Fase 4 - Catálogo e pedidos

- Vitrine pública continua no Essencial, com fotos, preços e busca
- WhatsApp do catálogo: só Pro/Scale (o servidor deixa de enviar o número)
- Carrinho, pedidos, reserva de estoque e fila de pedidos: só Pro/Scale
- Página /pedidos-catalogo protegida no Essencial

```bash
cd ~/precificacao-beleza
unzip -o ~/Downloads/lumos-fase-4.zip -d .
node scripts/aplicar-fase-4.mjs
npx supabase db push
npm run build
```
