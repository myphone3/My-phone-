-- שדרוג 17: חוסרים עם פרטים מהאתר — kb_save_stock שומר גם תמונה, ותמונות/לוגואים מאתר החנות מותרים.
create or replace function public.kb_site_img(u text)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(length(u) <= 500 and u ~ '^https://kosher-phone\.com/(uploads|products|sims)/[^\s"''<>()\\]+$', false);
$$;

create or replace function public.kb_save_stock(p_shop uuid, p jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare v_id uuid; x kb_stock; st text; nm text; pl text; pt text; q int; sp text; dv text; ph text;
begin
  perform kb_need(p_shop);
  st := coalesce(nullif(p->>'status',''),'out');
  if st not in ('out','low','ordered','arrived') then raise exception 'bad status'; end if;
  nm := left(trim(coalesce(p->>'name','')),200);
  pl := case when p->>'place' = 'lab' then 'lab' else 'shop' end;
  -- סוג החלק: אחד מהקבועים, או טקסט חופשי שהעובד כתב ("אחר")
  pt := case when pl = 'lab' then left(trim(coalesce(p->>'part','')),40) else '' end;
  dv := case when pl = 'lab' then left(trim(coalesce(p->>'device','')),120) else '' end;
  q := case when coalesce(p->>'qty','') ~ '^\d{1,4}$' and (p->>'qty')::int > 0 then (p->>'qty')::int end;
  sp := left(trim(coalesce(p->>'supplier','')),80);
  ph := nullif(p->>'photo','');
  if ph is not null and not (kb_photo_ok(ph) or kb_site_img(ph) or ph ~ '^/stock/[a-z0-9-]+\.(png|jpg|webp)$') then ph := null; end if;
  v_id := nullif(p->>'id','')::uuid;
  if v_id is null then
    if nm = '' then raise exception 'empty'; end if;
    -- אותו מוצר כבר פתוח (באותו מקום)? מעדכנים אותו במקום כפילות
    select * into x from kb_stock where shop_id = p_shop and place = pl and lower(name) = lower(nm) and status in ('out','low','ordered') and deleted_at is null limit 1;
    if x.id is not null then
      update kb_stock set status = st, note = coalesce(nullif(left(p->>'note',500),''), note), company_id = coalesce(kb_company(p_shop, p->>'company_id'), company_id),
        qty = coalesce(q, qty), photo = coalesce(ph, photo), status_by_name = kb_me_name(), updated_at = now(),
        arrived_at = case when st = 'arrived' then now() else null end where id = x.id returning * into x;
      return row_to_json(x);
    end if;
    insert into kb_stock(shop_id, name, company_id, status, note, place, part, device, qty, created_by, created_by_name, status_by_name, supplier, photo, arrived_at)
      values (p_shop, nm, kb_company(p_shop, p->>'company_id'), st, left(coalesce(p->>'note',''),500), pl, pt, dv, q, auth.uid(), kb_me_name(), kb_me_name(), sp, ph,
        case when st = 'arrived' then now() end)
      returning * into x;
  else
    update kb_stock set name = coalesce(nullif(nm,''), name), company_id = case when p ? 'company_id' then kb_company(p_shop, p->>'company_id') else company_id end,
      note = case when p ? 'note' then left(coalesce(p->>'note',''),500) else note end,
      part = case when p ? 'part' and place = 'lab' then left(trim(coalesce(p->>'part','')),40) else part end,
      device = case when p ? 'device' and place = 'lab' then left(trim(coalesce(p->>'device','')),120) else device end,
      qty = case when p ? 'qty' then q else qty end,
      photo = coalesce(ph, photo),
      supplier = case when p ? 'supplier' then sp else supplier end,
      arrived_at = case when st = 'arrived' then coalesce(case when status = 'arrived' then arrived_at end, now()) else null end,
      status_by_name = case when status <> st then kb_me_name() else status_by_name end,
      status = st, updated_at = now()
    where id = v_id and shop_id = p_shop returning * into x;
  end if;
  return row_to_json(x);
end $$;

create or replace function public.kb_save_tag(p_shop uuid, p_tag jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare v_id uuid; r kb_tags; k text; nm text; par uuid; lg text;
begin
  perform kb_need(p_shop);
  k := p_tag->>'kind';
  if k not in ('company','device','topic','category') then raise exception 'bad kind'; end if;
  nm := left(trim(coalesce(p_tag->>'name','')),60);
  if nm = '' then raise exception 'empty name'; end if;
  par := (select id from kb_tags where id = nullif(p_tag->>'parent_id','')::uuid and shop_id = p_shop and kind = 'company');
  lg := nullif(p_tag->>'logo_url','');
  if lg is not null and not (kb_photo_ok(lg) or kb_site_img(lg)) then lg := null; end if;
  v_id := nullif(p_tag->>'id','')::uuid;
  if v_id is null then
    select * into r from kb_tags where shop_id = p_shop and kind = k and lower(name) = lower(nm) and deleted_at is null limit 1;
    if r.id is not null then return row_to_json(r); end if;
    insert into kb_tags(shop_id, kind, name, emoji, parent_id, logo_url, sort)
      values (p_shop, k, nm, left(p_tag->>'emoji',8), par, lg, coalesce((select max(sort)+1 from kb_tags where shop_id = p_shop), 1))
      returning * into r;
  else
    update kb_tags set name = nm, emoji = left(p_tag->>'emoji',8), parent_id = par, kind = k,
      logo_url = case when p_tag ? 'logo_url' then lg else logo_url end,
      sort = coalesce((p_tag->>'sort')::int, sort), updated_at = now(), deleted_at = null
    where id = v_id and shop_id = p_shop returning * into r;
  end if;
  return row_to_json(r);
end $$;
