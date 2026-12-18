# Correção: disponibilidade vazia com explicação

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-fix-agenda-grade.zip -d .

node scripts/explicar-grade-vazia.mjs

npm run build
```

## O que muda

- O servidor devolve `motivo: sem_grade` quando o profissional não tem faixa de horário no dia.
- Devolve `motivo: fora_janela` quando a data está fora do limite de agendamento.
- A tela mostra uma mensagem clara em vez de lista vazia sem explicação.

## Por que importa

Há 5 profissionais ativos e apenas 5 registros de grade no banco. Sem essa mensagem, a agenda parece quebrada quando o problema é configuração.

## Nada mais é alterado

Sem migration. O fluxo de criação, status e faturamento continua igual.