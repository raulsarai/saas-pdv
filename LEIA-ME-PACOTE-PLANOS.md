# Tela de planos igual à de upgrade, com suporte por WhatsApp

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-planos-suporte.zip -d .

python3 scripts/aplicar-suporte.py

npm run build
```

O script faz uma única troca em `src/app/components/ListaPlano.tsx` e para sem alterar nada se não achar o trecho.
