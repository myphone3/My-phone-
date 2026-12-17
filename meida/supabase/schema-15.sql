-- שדרוג 15: מלאי מעבדה — מכשיר ומוצר בנפרד, חלק חופשי, ו"הגיע" שנכנס לבד למלאי של קופת המעבדה.
alter table public.kb_stock add column if not exists device text not null default '';

create or replace function public.kb_save_stock(p_shop uuid, p jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare v_id uuid; x kb_stock; st text; nm text; pl text; pt text; q int; sp text; dv text;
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
  v_id := nullif(p->>'id','')::uuid;
  if v_id is null then
    if nm = '' then raise exception 'empty'; end if;
    -- אותו מוצר כבר פתוח (באותו מקום)? מעדכנים אותו במקום כפילות
    select * into x from kb_stock where shop_id = p_shop and place = pl and lower(name) = lower(nm) and status in ('out','low','ordered') and deleted_at is null limit 1;
    if x.id is not null then
      update kb_stock set status = st, note = coalesce(nullif(left(p->>'note',500),''), note), company_id = coalesce(kb_company(p_shop, p->>'company_id'), company_id),
        qty = coalesce(q, qty), status_by_name = kb_me_name(), updated_at = now(),
        arrived_at = case when st = 'arrived' then now() else null end where id = x.id returning * into x;
      return row_to_json(x);
    end if;
    insert into kb_stock(shop_id, name, company_id, status, note, place, part, device, qty, created_by, created_by_name, status_by_name, supplier, arrived_at)
      values (p_shop, nm, kb_company(p_shop, p->>'company_id'), st, left(coalesce(p->>'note',''),500), pl, pt, dv, q, auth.uid(), kb_me_name(), kb_me_name(), sp,
        case when st = 'arrived' then now() end)
      returning * into x;
  else
    update kb_stock set name = coalesce(nullif(nm,''), name), company_id = case when p ? 'company_id' then kb_company(p_shop, p->>'company_id') else company_id end,
      note = case when p ? 'note' then left(coalesce(p->>'note',''),500) else note end,
      part = case when p ? 'part' and place = 'lab' then left(trim(coalesce(p->>'part','')),40) else part end,
      device = case when p ? 'device' and place = 'lab' then left(trim(coalesce(p->>'device','')),120) else device end,
      qty = case when p ? 'qty' then q else qty end,
      supplier = case when p ? 'supplier' then sp else supplier end,
      arrived_at = case when st = 'arrived' then coalesce(case when status = 'arrived' then arrived_at end, now()) else null end,
      status_by_name = case when status <> st then kb_me_name() else status_by_name end,
      status = st, updated_at = now()
    where id = v_id and shop_id = p_shop returning * into x;
  end if;
  return row_to_json(x);
end $$;


-- "הגיע" במעבדה → קנייה במלאי של הקופה של בעל החנות (הקופה שמחוברת לחשבון שלו).
-- המחיר עוד לא ידוע: amount = 0 ו-np = true, והקופה מבקשת ממנו להשלים. מזהה התנועה = מזהה הדיווח, לכן אין כפילויות.
create or replace function public.kb_stock_to_ledger()
returns trigger language plpgsql security definer set search_path = public as $$
declare bk uuid;
begin
  if new.place <> 'lab' then return new; end if;
  if tg_op = 'UPDATE' and old.status = new.status and old.deleted_at is not distinct from new.deleted_at then return new; end if;
  if new.status = 'arrived' and new.deleted_at is null then
    select u.item_id into bk from kb_shops s join user_apps u on u.user_id = s.owner_id and u.app = 'lab' and not u.hidden
      where s.id = new.shop_id order by u.at desc limit 1;
    if bk is null then return new; end if;
    insert into ll_tx(id, book_id, d, data) values (new.id, bk, (now() at time zone 'Asia/Jerusalem')::date, jsonb_build_object(
      'type','out','kind','stock','desc',new.name,'amount',0,'np',true,'qty',coalesce(new.qty,1),
      'cat', case new.part when 'screen' then 'מסכים' when 'battery' then 'סוללות' when 'port' then 'שקעים' when 'tool' then 'מתכלים' else 'חלקים אחרים' end,
      'supplier',coalesce(new.supplier,''),'date',to_char(now() at time zone 'Asia/Jerusalem','YYYY-MM-DD'),'photos','[]'::jsonb,'pay','','from','meida'))
    on conflict (id) do update set d = excluded.d, data = excluded.data, updated_at = now() where ll_tx.data->>'type' = 'void';
  elsif tg_op = 'UPDATE' and old.status = 'arrived' and new.status <> 'arrived' then
    -- חזר ל"חסר" לפני שהושלם מחיר: התנועה מבוטלת (לא נמחקת) והקופה מתעלמת ממנה
    update ll_tx set data = data || '{"type":"void"}'::jsonb, updated_at = now() where id = new.id and data->>'np' = 'true';
  end if;
  return new;
end $$;
revoke all on function public.kb_stock_to_ledger() from public, anon, authenticated;
create or replace trigger kb_stock_ledger after insert or update on public.kb_stock for each row execute function public.kb_stock_to_ledger();
