# WhatsApp: lembretes, lista de espera e inativos

## Aplicar

unzip -o ~/Downloads/whatsapp.zip -d .
npx supabase db push
python3 aplicar.py
npm run build

## Variáveis

Reutiliza CRON_SECRET, já criada na integração do Google.

## Evolution API

1. Tenha a Evolution rodando e uma instância conectada por QR Code.
2. Copie a URL base, o nome da instância e a API key global.
3. Preencha em Configurações > WhatsApp.
4. Ative a integração.

## Cron

A cada 5 minutos:

GET https://SEU-DOMINIO/api/cron/whatsapp
Header: x-cron-secret: $CRON_SECRET

## O que roda

- Lembrete: agendamentos confirmados entre 20 e 28 horas à frente entram na fila.
- Lista de espera: cancelamento nas últimas 2 horas gera convite ao primeiro da fila.
- Inativos: tela /clientes/inativos lista por 30, 60 ou 90 dias e permite enfileirar mensagem.

## Limitações

- A Evolution é não oficial: risco de bloqueio do número.
- Não há processamento de resposta (SIM) para converter a vaga em agendamento.
- O limite diário é gravado, mas o cron desta versão ainda não o aplica.
