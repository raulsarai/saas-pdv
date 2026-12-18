# Verificação do celular por SMS

Substitui a verificação por WhatsApp do pacote `lumos-cadastro-etapas.zip`. Aplique o pacote das etapas antes, ou junto com este.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-cadastro-sms.zip -d .

npm run build
```

Não há migration nova.

## Variáveis de ambiente (escolha um provedor)

| `SMS_PROVIDER` | Demais variáveis |
| --- | --- |
| `zenvia` | `ZENVIA_API_TOKEN`, `ZENVIA_SMS_FROM` |
| `twilio` | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` e `TWILIO_FROM` (ou `TWILIO_MESSAGING_SERVICE_SID`) |
| `webhook` | `SMS_WEBHOOK_URL`, que recebe `{ to, body, kind: "otp" }` |

Em desenvolvimento, sem provedor, o código aparece no terminal do servidor. Em produção, sem provedor, a etapa 4 avisa que não consegue enviar.
