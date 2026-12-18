# Raio-X da loja e papel de suporte

Requer os pacotes admin e admin 2 já aplicados.

```bash
cd ~/precificacao-beleza

unzip -o ~/Downloads/lumos-raiox.zip -d .

npx supabase db push

npm run build
```

Rode o `db push` antes de abrir o painel. Este pacote substitui `src/app/admin/page.tsx`, `src/server/http/with-platform-admin.ts` e as rotas `/api/v1/admin` e `/api/v1/auth/plataforma`.

## Criar um usuário de suporte

1. No Supabase, em Authentication, Users, Add user: crie a conta com e-mail e senha, com Auto Confirm User marcado.
2. Rode no SQL Editor, trocando o e-mail:

```sql
insert into public.platform_admins (user_id, papel)
select id, 'suporte' from auth.users where lower(email) = lower('EMAIL-DO-SUPORTE')
on conflict (user_id) do update set papel = 'suporte';
```

Para voltar ao administrador, troque `'suporte'` por `'admin'`.

## O que cada papel faz

| | Administrador | Suporte |
|---|---|---|
| Lista de lojas, busca e filtros | sim | sim |
| Raio-X da loja | sim | sim |
| Notas internas | sim | sim |
| MRR, ARR e origem dos cadastros | sim | não |
| Dar teste, isentar, inativar, zerar | sim | não |

## Conferir

```sql
select u.email, a.papel from public.platform_admins a join auth.users u on u.id = a.user_id;
```
