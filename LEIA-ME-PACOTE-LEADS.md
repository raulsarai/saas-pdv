# Inteligência de leads

Requer os pacotes anteriores (Admin completo e Tema escuro) já aplicados.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-leads.zip -d .

python3 scripts/aplicar-leads.py

npx supabase db push

npm run build
```

Substitui `src/app/admin/AdminNav.tsx` (novo link "Leads").

## Variável opcional (webhook de formulários)

Defina `LEADS_WEBHOOK_TOKEN` no ambiente para aceitar contatos de formulários externos:

```bash
curl -X POST https://SEU-DOMINIO/api/v1/webhooks/leads \
  -H "Content-Type: application/json" \
  -H "x-leads-token: SEU_TOKEN" \
  -d '{"nome":"Maria","telefone":"11999990000","fonte":"instagram","campanha":"lancamento","consentimento":true}'
```

## O que passa a ser coletado

- Nas páginas públicas (`/`, `/cadastro`, `/escolher-plano`, `/login`, `/termos`, `/privacidade`): um id anônimo, UTMs, ids de clique, site de origem e tipo de dispositivo. Sem IP, sem nome, sem e-mail.
- O rastreio respeita "Não rastrear" e o sinal GPC do navegador.
- Eventos de navegação são apagados após 13 meses (rotina diária do cron).
- Atualize a Política de Privacidade para mencionar o cookie `lumos_attr` (90 dias).

## Telas

`/admin/leads` (somente administrador): visão geral, origem, geografia, negócio, coortes, lista com ações em lote, gaveta do lead (acompanhamento, notas, linha do tempo) e relatórios em CSV.

## Pontuação (0 a 100)

Telefone 15, CNPJ 10, endereço 5, 5+ produtos 15, primeira venda 25, 10+ vendas 10, plano Pro/Scale 10, indicação ou evento 10.

## Limites

- Faixa de faturamento e quantidade de funcionários não são coletadas no cadastro; a aba Negócio usa produtos e vendas como indicador de porte.
- Visitantes e quem iniciou o cadastro só aparecem depois da instalação (o funil mostra "sem rastreio" antes).
- Cadastros antigos não têm dispositivo, último toque nem página de entrada.
- Sem consulta de CNPJ na Receita, sem resumo semanal por e-mail e sem XLSX (os relatórios saem em CSV).
