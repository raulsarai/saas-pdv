# LumosPDV - Pacote completo de planos (fases 1 e 2)

Extraia na raiz do repositório. Substitui tudo que foi enviado antes.

## Conteúdo

- supabase/migrations/20261216210000_plano_recursos.sql (tabela de recursos + tenant_planos + meu_plano)
- supabase/migrations/20261216210100_relatorios_recursos.sql (recursos de relatórios)
- src/app/lib/planos.ts (Dashboard + Relatórios, 25 recursos)
- src/app/lib/usePlano.ts
- src/app/components/BloqueioPlano.tsx
- src/app/components/GuardaPlano.tsx
- src/app/(app)/relatorios/page.tsx (cartões com hover)
- src/app/(app)/relatorios/curva-abc/layout.tsx (guarda por URL)

## Comandos

```bash
cd ~/precificacao-beleza
unzip -o ~/Downloads/lumos-planos-completo.zip -d .
npx supabase db push
npm run build
```

## Dashboard

O page.tsx do Dashboard NÃO está neste pacote: ele ainda não foi alterado para usar
o hook. As peças estão prontas; a integração dos blocos segue o README da fase 1.

## Validar

- /relatorios no Pro: Curva ABC e Comissões tracejados, com balão no hover.
- /relatorios/curva-abc digitado direto: tela de bloqueio.
- /relatorios no Essencial: 8 cartões bloqueados.
