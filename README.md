# Correção final das interfaces

Aplica os bloqueios de plano que faltavam no PDV e nas Configurações.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-correcao-final.zip -d .

node scripts/aplicar-fase-15.mjs

node scripts/aplicar-fase-15b.mjs

npx supabase db push

npm run build
```

## O que cada script faz

- `aplicar-fase-15.mjs`: protege cashback (PRO), desconto de funcionário (PRO) e cortesia (SCALE)
  no PDV, e a aba Impressora (PRO) e o campo "Exigir nome do cliente" (PRO) nas Configurações.
- `aplicar-fase-15b.mjs`: protege o botão "Reabrir venda" (PRO) e a aba "Tela de login" (PRO).

Os dois são idempotentes: rodar de novo não duplica nada e imprime "Já aplicado".
Cada arquivo alterado ganha um backup `.bak-fase15` ou `.bak-fase15b`.

## Conferir depois

```bash
grep -c 'permite("pdv.cashback")' "src/app/(app)/pdv/page.tsx"
grep -c 'permite("equipe.login")' "src/app/(app)/configuracoes/page.tsx"
```

As duas respostas devem ser 1.
