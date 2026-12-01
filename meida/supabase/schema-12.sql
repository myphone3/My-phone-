-- שדרוג 12: לשונית בונוסים לכל העובדים. מנהל רואה את כולם, עובד רק את עצמו.
-- העובד מזוהה לפי השם ביומן הבונוסים: חיבור ידני של המנהל (bonus_name), אחרת התאמה לפי שם.

alter table public.kb_members add column if not exists bonus_name text;

create or replace function public.kb_norm(t text)
returns text language sql immutable as $$
  select lower(regexp_replace(trim(coalesce(t, '')), '\s+', ' ', 'g'));
$$;

-- השם של עובד בדוחות הבונוסים (או null אם לא נמצא)
create or replace function public.kb_bonus_name(p_shop uuid, p_user uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare m kb_members; my text; hit text;
begin
  select * into m from kb_members where shop_id = p_shop and user_id = p_user and status = 'active';
  if m.user_id is null then return null; end if;
  if coalesce(m.bonus_name, '') <> '' then return m.bonus_name; end if;
  my := kb_norm(m.name);
  if my = '' then return null; end if;
  -- שמות מכל הדוחות, חוץ משמות שהמנהל כבר חיבר לעובד אחר
  -- 1) שם מלא זהה  2) שם פרטי זהה  3) שם משפחה זהה — (2) ו-(3) רק אם הם יחידים גם בדוח וגם בצוות
  with pool as (
    select distinct x->>'name' as name from kb_bonus b, jsonb_array_elements(coalesce(b.data->'members', '[]'::jsonb)) x
    where b.shop_id = p_shop and coalesce(x->>'name', '') <> ''
      and kb_norm(x->>'name') not in (select kb_norm(o.bonus_name) from kb_members o
        where o.shop_id = p_shop and o.status = 'active' and o.user_id <> p_user and coalesce(o.bonus_name, '') <> '')),
  team as (select kb_norm(name) as n from kb_members where shop_id = p_shop and status = 'active'),
  tok as (select 1 as k, split_part(my, ' ', 1) as t union all select 2, regexp_replace(my, '^.* ', '') where my like '% %')
  select coalesce(
    (select name from pool where kb_norm(name) = my limit 1),
    (select min(p.name) from tok, pool p
      where length(tok.t) >= 2
        and (case tok.k when 1 then split_part(kb_norm(p.name), ' ', 1) else regexp_replace(kb_norm(p.name), '^.* ', '') end) = tok.t
        and (select count(*) from pool q where (case tok.k when 1 then split_part(kb_norm(q.name), ' ', 1) else regexp_replace(kb_norm(q.name), '^.* ', '') end) = tok.t) = 1
        and (select count(*) from team where (case tok.k when 1 then split_part(team.n, ' ', 1) else regexp_replace(team.n, '^.* ', '') end) = tok.t) = 1
      group by tok.k order by tok.k limit 1))
    into hit;
  return hit;
end $$;
revoke all on function public.kb_bonus_name(uuid, uuid) from public, anon, authenticated;

-- הבונוסים שלי בלבד (כל עובד)
create or replace function public.kb_bonus_mine(p_shop uuid)
returns json language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  perform kb_need(p_shop);
  nm := kb_bonus_name(p_shop, auth.uid());
  if nm is null then return json_build_object('name', null, 'months', '[]'::json); end if;
  return json_build_object('name', nm, 'months', coalesce((
    select json_agg(json_build_object('month', b.month, 'status', b.data->>'status', 'sent_at', b.sent_at,
      'me', (select x from jsonb_array_elements(coalesce(b.data->'members', '[]'::jsonb)) x where kb_norm(x->>'name') = kb_norm(nm) limit 1))
      order by b.month desc)
    from kb_bonus b where b.shop_id = p_shop), '[]'::json));
end $$;

-- למנהל: לכל עובד פעיל, לאיזה שם בדוח הוא מחובר
create or replace function public.kb_bonus_who(p_shop uuid)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform kb_need(p_shop, true);
  return coalesce((select json_agg(json_build_object('user_id', m.user_id, 'name', m.name,
      'bonus_name', kb_bonus_name(p_shop, m.user_id), 'manual', coalesce(m.bonus_name, '') <> '') order by m.name)
    from kb_members m where m.shop_id = p_shop and m.status = 'active'), '[]'::json);
end $$;

-- מנהל מחבר שם מהדוח לעובד (p_user null = לנתק את השם הזה)
create or replace function public.kb_bonus_assign(p_shop uuid, p_name text, p_user uuid)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform kb_need(p_shop, true);
  update kb_members set bonus_name = null where shop_id = p_shop and kb_norm(bonus_name) = kb_norm(p_name);
  if p_user is not null then
    update kb_members set bonus_name = left(trim(p_name), 80) where shop_id = p_shop and user_id = p_user and status = 'active';
  end if;
  return kb_bonus_who(p_shop);
end $$;

do $$
declare f text;
begin
  foreach f in array array['kb_bonus_mine(uuid)','kb_bonus_who(uuid)','kb_bonus_assign(uuid,text,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
