# Tema escuro do painel administrativo

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-admin-escuro.zip -d .

npm run build
```

Não há migration nem script. Apenas dois arquivos novos:

- `src/app/admin/layout.tsx` aplica a classe do tema em todas as telas dentro de `/admin`.
- `src/app/admin/admin-escuro.css` define as cores.

Cobre o painel, o Raio-X da loja, cobrança, cupons, auditoria, erros, avisos, flags, planos e métricas. As telas das lojas (PDV, dashboard) não mudam.

## Ajustar o tom

No arquivo `admin-escuro.css`:

- Fundo geral: `#0b1120`.
- Cartões e caixas: `#111c32`.
- Faixas e blocos internos: `#16233c`.
- Bordas: `#263650`.

Trocar esses quatro valores muda o tema inteiro. O cabeçalho em degradê roxo continua igual.
