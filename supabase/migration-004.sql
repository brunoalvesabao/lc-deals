-- Catálogo público compacto. Mesmas permissões e políticas da consulta direta.
-- A prévia traz todas as lojas dos títulos mais desejados em promoção.
-- Nas outras páginas o cursor evita deslocamentos se a coleta ocorrer durante a leitura.
create or replace function public.lc_catalog_page(
  after_id text default '', through_id text default null, preview boolean default false
) returns json
language sql stable security invoker set search_path = '' as $$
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
  from page d left join public.game_meta m on m.game_key = d.game_key;
$$;
revoke all on function public.lc_catalog_page(text,text,boolean) from public;
grant execute on function public.lc_catalog_page(text,text,boolean) to anon, authenticated, service_role;

-- Divisões equilibradas para ler páginas em paralelo, sem depender do tamanho de cada loja.
create or replace function public.lc_catalog_cursors() returns text[]
language sql stable security invoker set search_path = '' as $$
  select array(select id from (
    select id, row_number() over(order by id) as n from public.deals
  ) d where n % 4000 = 0 order by id);
$$;
revoke all on function public.lc_catalog_cursors() from public;
grant execute on function public.lc_catalog_cursors() to anon, authenticated, service_role;
