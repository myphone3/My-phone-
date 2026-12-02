-- שדרוג 13: שליחים (שליח צפון, מרכז, אקספרס...) — שם, טלפון, תיאור, וסדר.

create table if not exists public.kb_couriers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.kb_shops(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  phone text not null default '',
  descr text not null default '',
  sort int not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists kb_couriers_shop_idx on public.kb_couriers(shop_id);
alter table public.kb_couriers enable row level security;
revoke all on public.kb_couriers from anon, authenticated;

create or replace function public.kb_couriers(p_shop uuid)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  perform kb_need(p_shop);
  return coalesce((select json_agg(x order by x.sort, x.created_at) from kb_couriers x where x.shop_id = p_shop and x.deleted_at is null), '[]'::json);
end $$;

-- שמירה: חדש (בלי id) או עדכון
create or replace function public.kb_save_courier(p_shop uuid, p jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare x kb_couriers; v_id uuid; nm text;
begin
  perform kb_need(p_shop);
  v_id := nullif(p->>'id','')::uuid;
  nm := left(trim(coalesce(p->>'name','')), 80);
  if v_id is null then
    if nm = '' then raise exception 'empty'; end if;
    insert into kb_couriers(shop_id, name, phone, descr, sort, created_by)
    values (p_shop, nm, left(trim(coalesce(p->>'phone','')), 40), left(trim(coalesce(p->>'descr','')), 1000),
      coalesce((select max(sort) + 1 from kb_couriers where shop_id = p_shop), 1), auth.uid())
    returning * into x;
  else
    update kb_couriers set
      name = coalesce(nullif(nm,''), name),
      phone = case when p ? 'phone' then left(trim(coalesce(p->>'phone','')), 40) else phone end,
      descr = case when p ? 'descr' then left(trim(coalesce(p->>'descr','')), 1000) else descr end,
      updated_at = now()
    where id = v_id and shop_id = p_shop and deleted_at is null
    returning * into x;
    if x.id is null then raise exception 'not found'; end if;
  end if;
  return row_to_json(x);
end $$;

-- סידור: הרשימה לפי הסדר החדש
create or replace function public.kb_sort_couriers(p_shop uuid, p_ids uuid[])
returns json language plpgsql security definer set search_path = public as $$
begin
  perform kb_need(p_shop);
  update kb_couriers c set sort = o.n, updated_at = now()
  from unnest(p_ids) with ordinality as o(id, n)
  where c.id = o.id and c.shop_id = p_shop;
  return json_build_object('ok', true);
end $$;

create or replace function public.kb_delete_courier(p_shop uuid, p_id uuid)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform kb_need(p_shop);
  update kb_couriers set deleted_at = now(), updated_at = now() where id = p_id and shop_id = p_shop;
  return json_build_object('ok', true);
end $$;

do $$
declare f text;
begin
  foreach f in array array['kb_couriers(uuid)','kb_save_courier(uuid,jsonb)','kb_sort_couriers(uuid,uuid[])','kb_delete_courier(uuid,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
