-- No modo de reserva, consultar apenas as chaves presentes na página.
-- Evita reler todas as notas e calcular a prévia a cada nova página.
-- Catálogo público compacto. Mesmas permissões e políticas da consulta direta.
-- A prévia traz todas as lojas dos títulos mais desejados em promoção.
-- Nas outras páginas o cursor evita deslocamentos se a coleta ocorrer durante a leitura.
create or replace function public.lc_catalog_page(
  after_id text default '', through_id text default null, preview boolean default false
) returns json
language sql stable security invoker set search_path = '' set plan_cache_mode = force_custom_plan as $$
  with popular as materialized (
    select m.game_key from public.game_meta m
    where preview and m.waitlisted > 0 and exists (
      select 1 from public.deals d where d.game_key = m.game_key
        and d.category = 'game_deal' and (d.expires_at is null or d.expires_at > now())
    )
    order by m.waitlisted desc, m.game_key limit 60
  ), page as (
    select d.* from popular p join public.deals d using(game_key)
    where preview and d.category = 'game_deal' and (d.expires_at is null or d.expires_at > now())
    union all
    (select d.* from public.deals d
    where not preview and d.id > after_id and (through_id is null or d.id <= through_id)
      and (d.expires_at is null or d.expires_at > now())
    order by d.id limit 4000)
  )
  select coalesce(json_agg(json_build_array(
    d.id, d.game_key, d.title, d.store, d.platform, d.category,
    d.original_price, d.discount_price, d.discount_pct, d.currency,
    d.history_low, d.own_low, d.is_lowest_ever, d.image_url, d.deal_url,
    d.expires_at, d.first_seen_at, m.metascore, m.waitlisted
  ) order by d.id), '[]'::json)
  from page d left join lateral (
    select gm.metascore, gm.waitlisted from public.game_meta gm
    where gm.game_key = d.game_key limit 1
  ) m on true;
$$;
revoke all on function public.lc_catalog_page(text,text,boolean) from public;
grant execute on function public.lc_catalog_page(text,text,boolean) to anon, authenticated, service_role;

-- 'z' vem depois dos dígitos e letras dos UUIDs inclusive na ordenação
-- do banco de produção, em que '~' precede os dígitos.
-- Os cursores só dividem o trabalho. O cliente percorre até o último ID
-- de cada intervalo, inclusive quando a faixa precisa de várias requisições.
-- Amostrar apenas os limites evita varrer todas as ofertas em cada visita.
create or replace function public.lc_catalog_cursors() returns text[]
language sql stable security invoker set search_path = '' as $$
  select array(
    select id from (
      select id, row_number() over(order by id) as n
      from public.deals tablesample system (3) repeatable (41)
    ) sample where n % 350 = 0
    union select 'steam:itad-'
    union select 'steam:itad-z'
    order by id
  );
$$;
revoke all on function public.lc_catalog_cursors() from public;
grant execute on function public.lc_catalog_cursors() to anon, authenticated, service_role;

-- Apenas a versão completa mais recente. A leitura não libera a listagem do bucket.
create table if not exists public.lc_catalog_release (
  id boolean primary key default true check (id),
  stamp bigint not null check (stamp between 1000000000000 and 9999999999999)
);
alter table public.lc_catalog_release enable row level security;
revoke all on public.lc_catalog_release from public, anon, authenticated;
grant select on public.lc_catalog_release to anon, authenticated;
grant select, insert, update on public.lc_catalog_release to service_role;
create policy catalog_release_read on public.lc_catalog_release
  for select to anon, authenticated using (true);

insert into public.lc_catalog_release(stamp)
  select substring(name from 4 for 13)::bigint from storage.objects
  where bucket_id = 'lc-public-catalog' and name ~ '^v1-[0-9]{13}/index[.]json$'
  order by name desc limit 1
on conflict (id) do nothing;
