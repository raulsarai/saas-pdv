# Correção: dois pontos da matriz de planos

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-fix-matriz-planos.zip -d .

npx supabase db push

npm run build
```

## O que fecha

| Função | Recurso | Plano |
| --- | --- | --- |
| `save_employee_discount_tiers` | `pdv.desc_funcionario` | Pro |
| `set_variant_min_stock` | `dash.estoque_baixo` | Pro |

Ambas mantêm as regras de permissão que já tinham. Só ganharam o bloqueio de plano, com `exigir_recurso_db`.

## Efeito prático

- Dono de Essencial consegue salvar as faixas de desconto de funcionário, mas não consegue mais configurar a faixa, porque o recurso é Pro. Antes, salvava e o PDV não usava.
- Essencial também deixa de definir estoque mínimo por variação, que alimenta o alerta de estoque baixo, recurso Pro.

## O terceiro ponto, ainda aberto

`aniversariantes` não tem bloqueio de `cli.aniversariantes` porque a função não recebe `p_tenant_id`: ela usa `user_tenant_ids()` e devolve aniversários de todas as lojas do usuário. Para bloquear por plano seria preciso mudar a assinatura ou filtrar por tenant. Fica registrado como pendência consciente, não como esquecimento.