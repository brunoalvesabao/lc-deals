-- Opcional para instalações anteriores. Mantém todo o histórico existente.
begin;
create or replace function public.deals_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();

  if tg_op = 'INSERT' then
    new.own_low := new.discount_price;
  else
    new.first_seen_at := old.first_seen_at;
    new.own_low := least(coalesce(old.own_low, new.discount_price), new.discount_price);
  end if;

  if new.history_low is not null then
    -- Fonte com histórico de verdade (PC via IsThereAnyDeal)
    new.is_lowest_ever := new.discount_price <= new.history_low;
  elsif tg_op = 'UPDATE' and old.first_seen_at < now() - interval '7 days' then
    -- Consoles: só confia no próprio histórico depois de 7 dias acompanhando
    new.is_lowest_ever := new.discount_price <= coalesce(old.own_low, new.discount_price);
  else
    new.is_lowest_ever := false;
  end if;

  return new;
end $$;


-- AFTER evita o INSERT especulativo de um UPSERT. Só registra o resultado real.
create or replace function public.record_deal_price() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.discount_price is not null and
     (tg_op = 'INSERT' or new.discount_price is distinct from old.discount_price) then
    insert into public.price_history(deal_id, price) values (new.id, new.discount_price);
  end if;
  return new;
end $$;

drop trigger if exists deals_after_write on public.deals;
create trigger deals_after_write
after insert or update on public.deals
for each row execute function public.record_deal_price();
commit;
