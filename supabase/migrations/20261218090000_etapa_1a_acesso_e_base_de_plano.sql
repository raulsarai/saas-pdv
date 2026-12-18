-- Etapa 1A: acesso por loja nas funções expostas e base do bloqueio por plano dentro do banco.
-- Segura para reaplicar: tudo usa create or replace.

-- 1) Quem pode agir em nome de uma loja.
-- Usuário logado: precisa ser membro. Chave de serviço: liberado. Anônimo: negado.
-- Sessão interna sem JWT (migrations, cron, SQL direto): liberada.
create or replace function public.pode_acessar_tenant(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when coalesce(auth.role(), '') = 'service_role' then true
    when coalesce(auth.role(), '') = 'anon' then false
    when auth.uid() is null then coalesce(auth.role(), '') = ''
    else exists (
      select 1
      from public.tenant_members tm
      where tm.tenant_id = p_tenant_id
        and tm.user_id = auth.uid()
    )
  end;
$$;

-- 2) Funções que aceitavam o id de qualquer loja sem checar o acesso.
create or replace function public.inactive_customers(p_tenant_id uuid, p_days integer default 60)
returns table(customer_id uuid, nome text, telefone text, ultima_visita timestamp with time zone, dias integer, opt_in boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with ultimas as (
    select a.customer_id, max(a.starts_at) as ultima
    from public.appointments a
    where a.tenant_id = p_tenant_id
      and public.pode_acessar_tenant(p_tenant_id)
      and a.status = 'completed'
      and a.customer_id is not null
    group by a.customer_id
  )
  select c.id, c.name, coalesce(c.phone, ''), u.ultima,
         extract(day from now() - u.ultima)::integer, c.whatsapp_opt_in
  from public.customers c
  join ultimas u on u.customer_id = c.id
  where c.tenant_id = p_tenant_id
    and c.active
    and u.ultima <= now() - (greatest(p_days, 1) || ' days')::interval
  order by u.ultima;
$$;

create or replace function public.purchase_suggestions(p_tenant_id uuid, p_days integer default 90)
returns table(variant_id uuid, product_id uuid, produto text, sku text, atributos jsonb, estoque integer, minimo integer, vendidos bigint, media_diaria numeric, dias_restantes numeric, sugestao integer, fornecedor text, prazo integer)
language sql
stable
security definer
set search_path = ''
as $$
  with vendas as (
    select si.variant_id, sum(si.quantity)::bigint as qtd
    from public.sale_items si
    join public.sales s on s.id = si.sale_id and s.tenant_id = p_tenant_id
    where si.tenant_id = p_tenant_id
      and si.variant_id is not null
      and coalesce(s.status, 'completed') <> 'canceled'
      and s.canceled_at is null
      and s.created_at >= now() - (greatest(p_days, 1) || ' days')::interval
    group by si.variant_id
  ),
  base as (
    select
      pv.id as variant_id,
      p.id as product_id,
      p.name as produto,
      pv.sku,
      pv.attributes as atributos,
      pv.stock_quantity as estoque,
      coalesce(pv.min_stock, 5) as minimo,
      coalesce(v.qtd, 0) as vendidos,
      round(coalesce(v.qtd, 0)::numeric / greatest(p_days, 1), 3) as media_diaria,
      f.name as fornecedor,
      coalesce(f.lead_time_days, 7) as prazo
    from public.product_variants pv
    join public.products p on p.id = pv.product_id and p.tenant_id = p_tenant_id
    left join public.suppliers f on f.id = p.supplier_id and f.tenant_id = p_tenant_id
    left join vendas v on v.variant_id = pv.id
    where pv.tenant_id = p_tenant_id
      and public.pode_acessar_tenant(p_tenant_id)
  )
  select
    b.variant_id,
    b.product_id,
    b.produto,
    b.sku,
    b.atributos,
    b.estoque,
    b.minimo,
    b.vendidos,
    b.media_diaria,
    case when b.media_diaria > 0 then round(b.estoque / b.media_diaria, 1) end as dias_restantes,
    greatest(
      0,
      ceil(b.media_diaria * (b.prazo + 7) + b.minimo - b.estoque)
    )::integer as sugestao,
    b.fornecedor,
    b.prazo
  from base b
  where b.estoque <= b.minimo
     or (b.media_diaria > 0 and b.estoque / b.media_diaria <= b.prazo + 3)
  order by sugestao desc, dias_restantes nulls last;
$$;

create or replace function public.limite_operadores(p_tenant_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select p.limite_operadores
  from public.subscriptions s
  join public.plans p on p.id = s.plan_id
  where s.tenant_id = p_tenant_id
    and public.pode_acessar_tenant(p_tenant_id);
$$;

create or replace function public.assinatura_regular(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.subscriptions s
    where s.tenant_id = p_tenant_id
      and public.pode_acessar_tenant(p_tenant_id)
      and (
        s.status in ('active', 'exempt')
        or (s.status = 'trialing' and s.trial_ends_at > now())
        or (s.status = 'canceled' and s.current_period_end > now())
      )
  );
$$;

create or replace function public.preco_promocional(
  p_variant_id uuid,
  p_preco_base numeric,
  p_data date default ((current_timestamp at time zone 'America/Sao_Paulo'))::date
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with alvo as (
    select pv.id as variant_id, pv.product_id, pr.subcategory_id, pr.category_id
    from public.product_variants pv
    join public.products pr on pr.id = pv.product_id
    where pv.id = p_variant_id
      and public.pode_acessar_tenant(pr.tenant_id)
  ),
  candidatos as (
    select
      p.id,
      p.nome,
      p.max_por_venda,
      p.teto_campanha,
      case t.escopo when 'variacao' then 4 when 'produto' then 3 when 'subcategoria' then 2 else 1 end as especificidade,
      round(
        case when p.tipo = 'percentual' then p_preco_base * (1 - p.valor / 100) else p.valor end,
        2
      ) as preco
    from public.promotions p
    join public.promotion_targets t on t.promotion_id = p.id
    join alvo a on
      (t.escopo = 'variacao' and t.target_id = a.variant_id)
      or (t.escopo = 'produto' and t.target_id = a.product_id)
      or (t.escopo = 'subcategoria' and t.target_id = a.subcategory_id)
      or (t.escopo = 'categoria' and t.target_id = a.category_id)
    where p.ativa
      and p.inicio <= p_data
      and (p.fim is null or p.fim >= p_data)
      and (
        p.teto_campanha = 0
        or (
          select coalesce(sum(si.quantity), 0)
          from public.sale_items si
          join public.sales s on s.id = si.sale_id
          where si.promotion_id = p.id and s.status = 'completed'
        ) < p.teto_campanha
      )
  ),
  escolhida as (
    select *
    from candidatos
    where preco < p_preco_base and preco >= (
      select p.preco_minimo from public.promotions p where p.id = candidatos.id
    )
    order by especificidade desc, preco asc, id desc
    limit 1
  )
  select coalesce(
    (
      select jsonb_build_object(
        'promotion_id', e.id,
        'nome', e.nome,
        'preco_original', p_preco_base,
        'preco', e.preco,
        'desconto', round(p_preco_base - e.preco, 2),
        'max_por_venda', e.max_por_venda,
        'teto_campanha', e.teto_campanha
      )
      from escolhida e
    ),
    jsonb_build_object(
      'promotion_id', null,
      'nome', null,
      'preco_original', p_preco_base,
      'preco', p_preco_base,
      'desconto', 0,
      'max_por_venda', 0,
      'teto_campanha', 0
    )
  );
$$;

create or replace function public.promocao_da_variacao(
  p_variant_id uuid,
  p_data date default ((current_timestamp at time zone 'America/Sao_Paulo'))::date
)
returns table(promotion_id uuid, nome text, tipo text, valor numeric, escopo text, especificidade integer)
language sql
stable
security definer
set search_path = ''
as $$
  with alvo as (
    select
      pv.id as variant_id,
      pv.product_id,
      pr.subcategory_id,
      pr.category_id
    from public.product_variants pv
    join public.products pr on pr.id = pv.product_id
    where pv.id = p_variant_id
      and public.pode_acessar_tenant(pr.tenant_id)
  )
  select
    p.id,
    p.nome,
    p.tipo,
    p.valor,
    t.escopo,
    case t.escopo
      when 'variacao' then 4
      when 'produto' then 3
      when 'subcategoria' then 2
      else 1
    end as especificidade
  from public.promotions p
  join public.promotion_targets t on t.promotion_id = p.id
  join alvo a on
    (t.escopo = 'variacao' and t.target_id = a.variant_id)
    or (t.escopo = 'produto' and t.target_id = a.product_id)
    or (t.escopo = 'subcategoria' and t.target_id = a.subcategory_id)
    or (t.escopo = 'categoria' and t.target_id = a.category_id)
  where p.ativa
    and p.inicio <= p_data
    and (p.fim is null or p.fim >= p_data)
  order by especificidade desc, p.criado_em desc
  limit 1;
$$;

-- 3) Bloqueio por plano dentro do banco: fonte única é a tabela plano_recursos.
create or replace function public.nivel_do_plano(p_plano text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_plano
    when 'essencial' then 1
    when 'pro' then 2
    when 'scale' then 3
    else 0
  end;
$$;

create or replace function public.libera_recurso_db(p_tenant_id uuid, p_recurso text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.nivel_do_plano(public.plano_efetivo_interno(p_tenant_id))
         >= public.nivel_do_plano(r.plano_minimo)
  from public.plano_recursos r
  where r.recurso = p_recurso;
$$;

create or replace function public.exigir_recurso_db(p_tenant_id uuid, p_recurso text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_minimo text;
begin
  select r.plano_minimo into v_minimo
  from public.plano_recursos r
  where r.recurso = p_recurso;

  if v_minimo is null then
    raise exception 'Recurso de plano desconhecido: %', p_recurso using errcode = 'P0001';
  end if;

  if public.nivel_do_plano(public.plano_efetivo_interno(p_tenant_id)) < public.nivel_do_plano(v_minimo) then
    raise exception 'Recurso disponível no plano %.', upper(v_minimo) using errcode = '42501';
  end if;
end;
$$;

-- 4) Funções novas não ficam expostas pela API.
revoke all on function public.pode_acessar_tenant(uuid) from public, anon, authenticated;
revoke all on function public.nivel_do_plano(text) from public, anon, authenticated;
revoke all on function public.libera_recurso_db(uuid, text) from public, anon, authenticated;
revoke all on function public.exigir_recurso_db(uuid, text) from public, anon, authenticated;
