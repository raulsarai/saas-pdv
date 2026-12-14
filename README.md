# Google Agenda por profissional

## Arquivos

- supabase/migrations/20261215000060_google_agenda.sql
- src/server/modules/google-calendar.ts
- src/app/api/integracao/google/conectar/route.ts
- src/app/api/integracao/google/callback/route.ts
- src/app/api/cron/google-calendar/route.ts
- src/app/(app)/configuracoes/google-agenda/page.tsx

## 1. Google Cloud

1. Crie um projeto em console.cloud.google.com.
2. Ative a Google Calendar API.
3. Em "Tela de consentimento OAuth", configure como externo e adicione seu e-mail como testador.
4. Em "Credenciais", crie um ID do cliente OAuth do tipo Aplicativo da Web.
5. Em "URIs de redirecionamento autorizados", adicione:
   http://localhost:3000/api/integracao/google/callback
   https://SEU-DOMINIO/api/integracao/google/callback

## 2. Variáveis de ambiente

GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_STATE_SECRET=uma-frase-aleatoria-longa
CRON_SECRET=outra-frase-aleatoria

A CRON_SECRET protege a rota de sincronização.

## 3. Banco

npx supabase db push

Confira:

SELECT proname FROM pg_proc WHERE proname IN
('save_calendar_connection','list_calendar_connections',
 'delete_calendar_connection','get_calendar_refresh_token');

## 4. Menu

Adicione em src/app/components/Shell.tsx, grupo Administração:

{ href: "/configuracoes/google-agenda", label: "Google Agenda" },

## 5. Cron

Configure um agendador chamando a cada 5 minutos:

GET https://SEU-DOMINIO/api/cron/google-calendar
Header: x-cron-secret: $CRON_SECRET

No Vercel, use vercel.json:

{
  "crons": [
    { "path": "/api/cron/google-calendar", "schedule": "*/5 * * * *" }
  ]
}

Atenção: o cron da Vercel não envia cabeçalho customizado. Nesse caso, troque a
validação por um parâmetro na query ou por um segredo na URL.

## 6. Testar

1. Acesse Configurações > Google Agenda.
2. Clique em Conectar Google no profissional desejado.
3. Autorize com a conta que tem a agenda.
4. Crie um agendamento confirmado para esse profissional.
5. Rode a rota do cron manualmente e confira o evento na agenda.

## Limitações desta fase

- Sincronização apenas do sistema para o Google.
- Bloqueios criados direto no Google ainda não viram indisponibilidade no /agendar.
- Eventos são atualizados pelo cron, com atraso de até 5 minutos.
