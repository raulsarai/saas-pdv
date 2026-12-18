# Painel escuro neutro e menu Ações

Requer o pacote do tema escuro já aplicado (o layout do painel).

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-admin-escuro-2.zip -d .

python3 scripts/aplicar-admin-menu.py

npm run build
```

- Substitui `src/app/admin/admin-escuro.css`: cinza neutro, sem roxo, sem degradê. Botões de destaque ficam em cinza claro com texto escuro.
- `scripts/aplicar-admin-menu.py` muda o menu "Ações" para abrir por cima do cartão, ancorado no botão. Abre para cima quando falta espaço embaixo, fecha com Esc, clique fora, rolagem ou redimensionamento.

Cores de significado (verde, âmbar, vermelho e azul dos selos de status) continuam, porque indicam estado.

Ajuste de tom no CSS: fundo `#0a0a0b`, cartões `#141416`, blocos internos `#1b1b1f`, bordas `#2a2a2f`.
