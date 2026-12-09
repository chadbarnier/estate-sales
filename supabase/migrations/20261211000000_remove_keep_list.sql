-- Owner, 8 Dec 2026 (decision 79): no keep list. Everything in the rooms a family photographs is for
-- sale; anything the family keeps is moved out or into a room that isn't part of the sale. So:
--   * items lose the 'keep' status and its two columns (keep_note, public_label);
--   * rooms lose the 'nothing_for_sale' status (a room that isn't part of the sale is simply removed);
--   * public_rooms() no longer returns a not-for-sale list.

-- Existing data (development only; nothing is live). Keep items and their photo rows go. Rooms marked
-- "nothing for sale" are removed; photos and items in them stay with the sale (room_id is set null).
delete from public.items where status = 'keep';
delete from public.sale_rooms where status = 'nothing_for_sale';

alter table public.sale_rooms drop constraint sale_rooms_status_check;
alter table public.sale_rooms add constraint sale_rooms_status_check check (status in ('todo', 'done'));

-- The trigger no longer touches public_label; replace it before the column goes.
create or replace function public.protect_item_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.title := nullif(trim(new.title), '');

  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.created_by := (select auth.uid());
      new.created_at := now();
      new.published_at := null;
    elsif new.sale_id is distinct from old.sale_id
      or new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at
      or new.published_at is distinct from old.published_at then
      raise exception 'This can''t be changed directly.' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT'
    and (select count(*) from public.items where sale_id = new.sale_id) >= public.setting_int('catalogue_max_items', 500) then
    raise exception 'A sale can have up to % items.', public.setting_int('catalogue_max_items', 500) using errcode = '22023';
  end if;

  if new.room_id is not null
    and not exists (select 1 from public.sale_rooms r where r.id = new.room_id and r.sale_id = new.sale_id) then
    raise exception 'That room belongs to another sale.' using errcode = '22023';
  end if;

  if new.status in ('for_sale', 'sold') then
    if new.title is null or new.category is null then
      raise exception 'Give it a name and a category before it goes on sale.' using errcode = '22023';
    end if;
    -- First time on sale. Never moves after that, so the catalogue window can't be gamed.
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end;
$$;

drop function public.public_rooms(uuid);

alter table public.items drop column keep_note;
alter table public.items drop column public_label;
alter table public.items drop constraint items_status_check;
alter table public.items add constraint items_status_check check (status in ('draft', 'for_sale', 'sold'));

-- ---------------------------------------------------------------------------
-- Rooms of a public sale, for everyone: rooms with at least one photo
-- ---------------------------------------------------------------------------
create function public.public_rooms(p_sale_id uuid)
returns table (id uuid, name text, kind text, sort int, photo_count int)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.name, r.kind, r.sort,
    (select count(*)::int from public.sale_photos p where p.room_id = r.id)
  from public.sale_rooms r
  where r.sale_id = p_sale_id
    and public.is_public_sale(p_sale_id)
    and exists (select 1 from public.sale_photos p where p.room_id = r.id)
  order by r.sort, r.created_at;
$$;

revoke all on function public.public_rooms(uuid) from public;
grant execute on function public.public_rooms(uuid) to anon, authenticated, service_role;
