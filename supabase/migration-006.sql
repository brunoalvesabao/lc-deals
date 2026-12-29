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
    union select 'steam:itad-~'
    order by id
  );
$$;
revoke all on function public.lc_catalog_cursors() from public;
grant execute on function public.lc_catalog_cursors() to anon, authenticated, service_role;
