# Etapa 4D: importar preços e estoque por planilha

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-etapa-4d.zip -d .

npx supabase db push

npm run build
```

Não há script de âncora. A tela é uma rota nova, então nada do código atual é tocado.

## Como usar

Abra `/produtos/importar` no sistema. Baixe o modelo, preencha e envie o CSV.

## O que entra

- Página `/produtos/importar`, com escolha de arquivo, prévia e resultado.
- Rota `POST /api/v1/products/import`, restrita a dono e gerente.
- Função `importar_produtos_planilha`, que atualiza por SKU dentro do tenant.

## Regras

- Só altera o campo que veio preenchido. Preço em branco não zera nada.
- SKU inexistente volta na lista de não encontrados, sem interromper o lote.
- Linha sem SKU, sem valor ou com negativo é barrada antes do envio.
- Limite de 2.000 linhas por arquivo.
- Aceita vírgula ou ponto e vírgula como separador, e preço com vírgula decimal.

## Limitação

A importação trata CSV, não XLSX. O Excel exporta CSV em Arquivo, Salvar como. Se precisar de XLSX direto, isso pede uma biblioteca nova e fica para uma etapa própria.