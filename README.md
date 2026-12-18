# Etapa 2: mapa único de rota para recurso

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-2.zip -d .

npm run build
```

Não há migration. Só o arquivo `src/server/modules/plan-guard.ts` é substituído.

## O que mudou

- A lista de cinco prefixos de escrita virou um mapa único, com rota, métodos e recurso.
- O mapa agora vale também para leitura nas rotas pagas.
- A mensagem de erro é sempre `PLAN_REQUIRED`, com o nome do plano no texto.
- `/api/v1/sales/[id]/reopen` é reconhecida por padrão de caminho, então só a reabertura exige `pdv.reabrir`. A venda normal não é afetada.

## Rotas cobertas

| Rota | Recurso |
|---|---|
| `/api/v1/customers` em PATCH, PUT e DELETE | `cli.completo` |
| `/api/v1/customers/cashback` | `cli.fidelidade` |
| `/api/v1/commissions` | `comissoes.modulo` |
| `/api/v1/agenda` | `agenda.modulo` |
| `/api/v1/materials` | `estoque.insumos` |
| `/api/v1/promotions` e `/api/v1/pricing/promotions` | `estoque.promocoes` |
| `/api/v1/stock/losses` | `estoque.perdas` |
| `/api/v1/suppliers` | `estoque.fornecedores` |
| `/api/v1/catalogo/pedidos` | `catalogo.pedidos` |
| `/api/v1/catalogo/settings` | `catalogo.vitrine` |
| `/api/v1/cash/close` | `caixa.por_forma` |
| `/api/v1/sales/authorize-employee-discount` | `pdv.desc_funcionario` |
| `/api/v1/sales/[id]/reopen` | `pdv.reabrir` |
| `/api/v1/audit` | `equipe.auditoria` |
| `/api/v1/reports/cmv`, `estoque`, `curva-abc`, `promocoes`, `reposicao`, `perdas`, `uso-interno` e `comissoes` | Relatório correspondente |
| `/api/integracao/google` | `integ.google_agenda` |

## O que continua fora, de propósito

- `/api/v1/sales` em POST: a venda é liberada em todos os planos. O que é pago dentro dela já é barrado no banco.
- `/api/v1/products`: os limites e os recursos de kit, insumo e fornecedor são barrados na função do banco.
- `/api/v1/reports/profit` e `/api/v1/reports`: lucro existe nos três planos.
- `/api/v1/webhooks/asaas` e `/api/public/*`: rotas públicas, sem sessão.

## Efeito esperado

Uma chamada direta a `/api/v1/suppliers` no Essencial recebe `403` com código `PLAN_REQUIRED` e o texto "Recurso disponível no plano Pro." A mesma rota no Pro segue normal.
