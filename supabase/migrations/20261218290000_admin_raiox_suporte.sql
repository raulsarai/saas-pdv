-- Papel de suporte, Raio-X da loja e notas internas.

alter table public.platform_admins
  add column if not exists papel text not null default 'admin';

do $$
begin
  alter table public.platform_admins
    add constraint platform_admins_papel_chk check (papel in ('admin', 'suporte'));
exception
  when duplicate_object then null;
end $$;

-- Administrador: pode tudo. (Quem já estava na tabela continua administrador.)
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins
    where user_id = auth.uid() and papel = 'admin'
  );
$$;

-- Equipe da plataforma: administrador ou suporte (somente leitura e notas).
create or replace function public.is_platform_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

create or replace function public.platform_papel()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select papel from public.platform_admins where user_id = auth.uid();
$$;

revoke execute on function public.is_platform_staff() from public, anon;
revoke execute on function public.platform_papel() from public, anon;
grant execute on function public.is_platform_staff() to authenticated;
grant execute on function public.platform_papel() to authenticated;

-- Lista de lojas: suporte também enxerga.
create or replace function public.admin_clientes()
returns table (
  tenant_id uuid,
  loja text,
  slug text,
  email_dono text,
  plano text,
  status text,
  ciclo text,
  forma_pagamento text,
  trial_fim timestamptz,
  periodo_fim timestamptz,
  mrr numeric,
  cancelamento_agendado boolean,
  criado_em timestamptz,
  ultimo_pagamento timestamptz,
  inativa_em timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  return query
  select t.id, t.name, t.slug, u.email::text, s.plan_id, s.status::text, s.cycle, s.payment_method,
         s.trial_ends_at, s.current_period_end,
         case when s.status = 'active'
              then coalesce(s.list_monthly_amount - s.commitment_discount_monthly,
                            case when s.cycle = 'YEARLY' then p.preco_anual_mensal else p.preco_mensal end)
              else 0 end,
         s.cancel_at_period_end, t.created_at,
         (select max(i.paid_at) from public.billing_invoices i
           where i.tenant_id = t.id and i.status in ('confirmed', 'received')),
         t.inactive_at
  from public.tenants t
  join public.subscriptions s on s.tenant_id = t.id
  join public.plans p on p.id = s.plan_id
  left join auth.users u on u.id = t.owner_user_id
  order by t.created_at desc;
end;
$$;

-- Notas internas por loja.
create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  author_id uuid,
  author_email text,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists admin_notes_tenant_idx on public.admin_notes (tenant_id, created_at desc);

alter table public.admin_notes enable row level security;
revoke all on public.admin_notes from anon, authenticated;

create or replace function public.admin_notas(p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  return (
    select coalesce(
      jsonb_agg(
        jsonb_build_object('id', n.id, 'autor', n.author_email, 'texto', n.body, 'criada_em', n.created_at)
        order by n.created_at desc
      ),
      '[]'::jsonb
    )
    from (
      select * from public.admin_notes
      where tenant_id = p_tenant_id
      order by created_at desc
      limit 50
    ) n
  );
end;
$$;

create or replace function public.admin_nota_adicionar(p_tenant_id uuid, p_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  if not exists (select 1 from public.tenants where id = p_tenant_id) then
    raise exception 'Loja não encontrada';
  end if;

  insert into public.admin_notes (tenant_id, author_id, author_email, body)
  values (
    p_tenant_id,
    auth.uid(),
    (select email::text from auth.users where id = auth.uid()),
    btrim(p_texto)
  );
end;
$$;

-- Raio-X: tudo o que o suporte precisa para entender a situação de uma loja.
create or replace function public.admin_raiox(p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plano text;
begin
  if not public.is_platform_staff() then
    raise exception 'Acesso negado';
  end if;

  if not exists (select 1 from public.tenants where id = p_tenant_id) then
    raise exception 'Loja não encontrada';
  end if;

  v_plano := public.plano_efetivo_interno(p_tenant_id);

  return jsonb_build_object(
    'loja', (
      select jsonb_build_object(
        'id', t.id, 'nome', t.name, 'slug', t.slug, 'razao_social', t.legal_name,
        'documento', t.document, 'telefone', t.phone, 'email', t.email,
        'cidade', t.city, 'estado', t.state, 'criada_em', t.created_at,
        'tipo_negocio', t.business_type, 'segmento', t.business_segment,
        'responsavel', t.owner_name,
        'email_dono', (select u.email::text from auth.users u where u.id = t.owner_user_id),
        'email_verificado', t.owner_email_verified_at is not null,
        'telefone_verificado', t.phone_verified_at is not null,
        'origem', t.referral_source, 'origem_detalhe', t.referral_detail,
        'utm', t.signup_source,
        'inativa_em', t.inactive_at, 'motivo_inativacao', t.inactive_reason
      )
      from public.tenants t where t.id = p_tenant_id
    ),
    'assinatura', (
      select jsonb_build_object(
        'plano', s.plan_id, 'plano_pendente', s.pending_plan_id, 'status', s.status,
        'ciclo', s.cycle, 'forma_pagamento', s.payment_method,
        'trial_fim', s.trial_ends_at, 'periodo_fim', s.current_period_end,
        'cancelamento_agendado', s.cancel_at_period_end,
        'primeiro_pagamento', s.first_paid_at, 'atraso_desde', s.past_due_since,
        'valor_lista_mensal', s.list_monthly_amount, 'desconto_mensal', s.commitment_discount_monthly,
        'fidelidade_ate', s.commitment_ends_at, 'cancelada_em', s.canceled_at,
        'motivo_cancelamento', s.cancel_reason, 'observacao', s.observacao,
        'criada_em', s.created_at
      )
      from public.subscriptions s where s.tenant_id = p_tenant_id
    ),
    'plano_efetivo', v_plano,
    'limite_operadores', (select p.limite_operadores from public.plans p where p.id = v_plano),
    'equipe', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'email', u.email::text, 'papel', tm.role, 'entrou_em', tm.created_at,
          'ultimo_login', u.last_sign_in_at
        ) order by tm.created_at
      ), '[]'::jsonb)
      from public.tenant_members tm
      join auth.users u on u.id = tm.user_id
      where tm.tenant_id = p_tenant_id
    ),
    'uso', jsonb_build_object(
      'produtos', (select count(*) from public.products where tenant_id = p_tenant_id),
      'produtos_ativos', (select count(*) from public.products where tenant_id = p_tenant_id and active),
      'imagens_em_uso', (
        select coalesce(sum(
          (case when coalesce(image_url, '') <> '' then 1 else 0 end)
          + (case when jsonb_typeof(gallery) = 'array' then jsonb_array_length(gallery) else 0 end)
        ), 0)
        from public.products where tenant_id = p_tenant_id
      ),
      'arquivos_armazenados', (
        select count(*) from storage.objects o
        where o.bucket_id = 'media' and o.name like p_tenant_id::text || '/%'
      ),
      'bytes_armazenados', (
        select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o
        where o.bucket_id = 'media' and o.name like p_tenant_id::text || '/%'
      ),
      'clientes', (select count(*) from public.customers where tenant_id = p_tenant_id),
      'operadores', (select count(*) from public.tenant_members where tenant_id = p_tenant_id and role <> 'owner'),
      'caixas_abertos', (select count(*) from public.cash_sessions where tenant_id = p_tenant_id and status::text = 'open'),
      'vendas_total', (select count(*) from public.sales where tenant_id = p_tenant_id and status::text = 'completed'),
      'vendas_30d', (
        select count(*) from public.sales
        where tenant_id = p_tenant_id and status::text = 'completed' and created_at > now() - interval '30 days'
      ),
      'faturamento_30d', (
        select coalesce(sum(total), 0) from public.sales
        where tenant_id = p_tenant_id and status::text = 'completed' and created_at > now() - interval '30 days'
      ),
      'vendas_canceladas', (select count(*) from public.sales where tenant_id = p_tenant_id and status::text = 'canceled')
    ),
    'engajamento', jsonb_build_object(
      'ultimo_login', (
        select max(u.last_sign_in_at) from public.tenant_members tm
        join auth.users u on u.id = tm.user_id where tm.tenant_id = p_tenant_id
      ),
      'ultima_venda', (
        select max(created_at) from public.sales where tenant_id = p_tenant_id and status::text = 'completed'
      ),
      'modulos', (
        select coalesce(jsonb_agg(
          jsonb_build_object('modulo', m.modulo, 'total', m.total, 'ultimos_30d', m.recente, 'ultimo_uso', m.ultimo)
          order by m.recente desc, m.total desc
        ), '[]'::jsonb)
        from (
          select 'Vendas'::text as modulo, count(*) as total,
                 count(*) filter (where created_at > now() - interval '30 days') as recente,
                 max(created_at) as ultimo
            from public.sales where tenant_id = p_tenant_id
          union all
          select 'Caixa', count(*), count(*) filter (where opened_at > now() - interval '30 days'), max(opened_at)
            from public.cash_sessions where tenant_id = p_tenant_id
          union all
          select 'Clientes', count(*), count(*) filter (where created_at > now() - interval '30 days'), max(created_at)
            from public.customers where tenant_id = p_tenant_id
          union all
          select 'Produtos', count(*), count(*) filter (where created_at > now() - interval '30 days'), max(created_at)
            from public.products where tenant_id = p_tenant_id
          union all
          select 'Compras', count(*), count(*) filter (where created_at > now() - interval '30 days'), max(created_at)
            from public.purchases where tenant_id = p_tenant_id
          union all
          select 'Perdas', count(*), count(*) filter (where created_at > now() - interval '30 days'), max(created_at)
            from public.stock_losses where tenant_id = p_tenant_id
          union all
          select 'Comissões', count(*), count(*) filter (where created_at > now() - interval '30 days'), max(created_at)
            from public.sale_commissions where tenant_id = p_tenant_id
          union all
          select 'Agenda', count(*), count(*) filter (where created_at > now() - interval '30 days'), max(created_at)
            from public.appointments where tenant_id = p_tenant_id
          union all
          select 'Pedidos do catálogo', count(*), count(*) filter (where created_at > now() - interval '30 days'), max(created_at)
            from public.catalog_orders where tenant_id = p_tenant_id
        ) m
      )
    ),
    'marcos', jsonb_build_object(
      'loja_cadastrada', true,
      'primeiro_produto', exists (select 1 from public.products where tenant_id = p_tenant_id),
      'primeiro_cliente', exists (select 1 from public.customers where tenant_id = p_tenant_id),
      'caixa_aberto', exists (select 1 from public.cash_sessions where tenant_id = p_tenant_id),
      'primeira_venda', exists (select 1 from public.sales where tenant_id = p_tenant_id and status::text = 'completed'),
      'catalogo_ativo', coalesce((select cs.enabled from public.catalog_settings cs where cs.tenant_id = p_tenant_id), false),
      'equipe_convidada', exists (select 1 from public.tenant_members where tenant_id = p_tenant_id and role <> 'owner')
    ),
    'faturas', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', i.id, 'tipo', i.kind, 'status', i.status, 'forma', i.billing_type,
          'valor', i.amount, 'vencimento', i.due_date, 'pago_em', i.paid_at, 'link', i.invoice_url
        ) order by i.created_at desc
      ), '[]'::jsonb)
      from (
        select * from public.billing_invoices
        where tenant_id = p_tenant_id
        order by created_at desc
        limit 12
      ) i
    ),
    'acoes', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'acao', a.action, 'quando', a.created_at, 'detalhes', a.details,
          'admin', (select u.email::text from auth.users u where u.id = a.admin_user_id)
        ) order by a.created_at desc
      ), '[]'::jsonb)
      from (
        select * from public.admin_audit
        where tenant_id = p_tenant_id
        order by created_at desc
        limit 15
      ) a
    )
  );
end;
$$;

revoke execute on function public.admin_notas(uuid) from public, anon;
revoke execute on function public.admin_nota_adicionar(uuid, text) from public, anon;
revoke execute on function public.admin_raiox(uuid) from public, anon;

grant execute on function public.admin_notas(uuid) to authenticated;
grant execute on function public.admin_nota_adicionar(uuid, text) to authenticated;
grant execute on function public.admin_raiox(uuid) to authenticated;
