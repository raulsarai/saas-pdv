# Correção: módulos são text[]

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-fix-modulos-array.zip -d .

npx supabase db push

npm run build
```

## O que aconteceu

A migration anterior tratou `plans.modulos` como `jsonb`, mas a coluna é `text[]`. O Postgres recusou antes de alterar qualquer linha, então nenhum plano ficou pela metade.

## O que esta faz

- Pro perde `agenda` e `perdas`.
- Essencial perde `papeis` e `auditoria`.
- Scale recebe os cinco módulos garantidos, sem duplicar.

O build já passou; esta etapa só ajusta o banco.