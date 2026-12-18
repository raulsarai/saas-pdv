# Trial de 14 dias com todos os recursos do Scale

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-trial-scale.zip -d .

python3 scripts/aplicar-trial-scale.py

npx supabase db push

npm run build
```

O script confere os três trechos antes de gravar e não altera nada se algum faltar.

## O que muda

- Banco: `plano_efetivo`, `plano_efetivo_interno`, `limite_operadores` e `minha_assinatura` passam a tratar a loja em teste como Scale.
- Servidor: `plan-guard.ts` (`calcularPlano`) devolve `scale` no teste.
- Tela de assinatura: no teste mostra "Período de teste com todos os recursos do Scale" e nenhum plano aparece como "atual".
- Escolha de plano: explica que o plano escolhido vale depois do teste.
