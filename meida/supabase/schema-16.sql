-- שדרוג 16: פתקים עם כותרת + מקום גדול לפירוט (body).
-- גרסה ישנה של האפליקציה שלא שולחת body לא מוחקת אותו.
alter table public.kb_notes add column if not exists body text not null default '';

create or replace function public.kb_save_note(p_shop uuid, p jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare r text; v_id uuid; o kb_notes; x kb_notes; k text;
begin
  r := kb_need(p_shop);
  k := coalesce(nullif(p->>'kind',''),'check');
  if k not in ('check','call','want') then k := 'check'; end if;
  v_id := nullif(p->>'id','')::uuid;
  if v_id is not null then
    select * into o from kb_notes where id = v_id and shop_id = p_shop;
    if o.id is null then raise exception 'missing'; end if;
  end if;
  if coalesce(trim(p->>'title'),'') = '' then raise exception 'empty'; end if;
  if o.id is null then
    insert into kb_notes(shop_id, kind, title, body, customer, phone, company_id, remind_at, remind_to, author_id, author_name)
    values (p_shop, k, left(trim(p->>'title'),300), left(coalesce(p->>'body',''),20000), left(coalesce(p->>'customer',''),80), left(coalesce(p->>'phone',''),30),
      kb_company(p_shop, p->>'company_id'), nullif(p->>'remind_at','')::timestamptz, case when p->>'remind_to' = 'me' then 'me' else 'all' end, auth.uid(), kb_me_name())
    returning * into x;
  else
    update kb_notes set kind = k, title = left(trim(p->>'title'),300),
      body = case when p ? 'body' then left(coalesce(p->>'body',''),20000) else body end, customer = left(coalesce(p->>'customer',''),80), phone = left(coalesce(p->>'phone',''),30),
      company_id = kb_company(p_shop, p->>'company_id'), remind_at = nullif(p->>'remind_at','')::timestamptz,
      reminded_at = case when nullif(p->>'remind_at','')::timestamptz is distinct from o.remind_at then null else reminded_at end,
      remind_to = case when p->>'remind_to' = 'me' then 'me' else 'all' end, updated_at = now()
    where id = o.id returning * into x;
  end if;
  return row_to_json(x);
end $$;
