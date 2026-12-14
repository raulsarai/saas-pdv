# Permissões fase 2 — aplicação genérica

## Aplicar

unzip -o ~/Downloads/permissoes-fase2.zip -d .
python3 aplicar.py
npm run build

Não há migration nem db push nesta fase.

## O que o script faz no Shell.tsx

1. Importa GuardaRota e usePermissoes.
2. Instancia podeRota.
3. Envolve {children} no GuardaRota.
4. Filtra os itens do menu; grupo sem item permitido desaparece.

## Como a regra é decidida

Nada de cargo no código. A tela /configuracoes/papeis grava a matriz,
minhas_permissoes() devolve o que o usuário pode, e o front obedece.

## Comportamento

- Dono: vê tudo, porque o RPC devolve todos os módulos.
- Membro sem custom_role_id: herda a matriz do cargo padrão daquele papel base.
- Sem permissão: item some do menu e a URL mostra Acesso restrito.

## Cache

A matriz é carregada uma vez por sessão de página. Depois de mudar
permissões, recarregue com F5.
