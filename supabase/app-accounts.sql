-- חשבון אישי בכל האפליקציות: לכל משתמש (Google) רשימה של הדברים שלו — רשימות קניות, ספר מתכונים, קופה, משחקים.
-- מי שיש לו את המזהה (הקישור הסודי) יכול לצרף אותו לחשבון שלו. אין גישה ישירה לטבלה.
create table if not exists public.user_apps (
  user_id uuid not null references auth.users(id) on delete cascade,
  app text not null check (app in ('shop','recipes','lab','game')),
  item_id uuid not null,
  name text not null default '',
  hidden boolean not null default false,
  at timestamptz not null default now(),
  primary key (user_id, app, item_id)
);
alter table public.user_apps enable row level security;
revoke all on public.user_apps from anon, authenticated;

-- n = כמה יש בפנים (מתכונים / תנועות), המלא ביותר ראשון
create or replace function public.ua_list(p_app text)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'signin'; end if;
  return coalesce((select json_agg(json_build_object('id', x.item_id, 'name', x.name, 'n', x.n) order by x.n desc, x.at desc) from (
    select u.item_id, u.name, u.at, case u.app
      when 'recipes' then (select count(*) from rc_recipes r where r.kitchen_id = u.item_id)
      when 'lab' then (select count(*) from ll_tx t where t.book_id = u.item_id)
      else 0 end as n
    from user_apps u where u.user_id = auth.uid() and u.app = p_app and not u.hidden) x), '[]'::json);
end $$;

create or replace function public.ua_add(p_app text, p_id uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  if auth.uid() is null then raise exception 'signin'; end if;
  ok := case p_app when 'shop' then exists (select 1 from sl_lists where id = p_id)
    when 'recipes' then exists (select 1 from rc_kitchens where id = p_id)
    when 'game' then exists (select 1 from rc_kitchens where id = p_id)
    when 'lab' then exists (select 1 from ll_books where id = p_id) else false end;
  if not ok then raise exception 'not-found'; end if;
  insert into user_apps(user_id, app, item_id, name) values (auth.uid(), p_app, p_id, left(coalesce(p_name,''),80))
  on conflict (user_id, app, item_id) do update set name = coalesce(nullif(excluded.name,''), user_apps.name), hidden = false, at = now();
end $$;

-- הסרה מהחשבון: רק מסתירים, הנתונים עצמם לא נמחקים
create or replace function public.ua_remove(p_app text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'signin'; end if;
  update user_apps set hidden = true where user_id = auth.uid() and app = p_app and item_id = p_id;
end $$;

revoke all on function public.ua_list(text), public.ua_add(text,uuid,text), public.ua_remove(text,uuid) from public, anon;
grant execute on function public.ua_list(text), public.ua_add(text,uuid,text), public.ua_remove(text,uuid) to authenticated;
