-- Cada coletor lê a própria faixa de IDs em ordem de chave.
create index if not exists deals_source_id_idx on public.deals (source, id);
create index if not exists deals_store_id_idx on public.deals (store, id);
create index if not exists deals_itad_extras_idx on public.deals (id)
  where source = 'itad' and id not like '%:itad-%';
-- A prévia consulta os títulos mais desejados com pelo menos uma oferta.
create index if not exists game_meta_popular_idx on public.game_meta (waitlisted desc, game_key)
  where waitlisted > 0;
