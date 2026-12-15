-- משחק "סולמות וחבלים" ליום השנה: תוכן לכל מטבח (תמונות, טקסטים, הקלטה)
create table if not exists public.rc_games (
  kitchen_id uuid primary key references public.rc_kitchens(id) on delete cascade,
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.rc_games enable row level security;

create or replace function public.rc_game_get(p_kitchen uuid)
returns jsonb language sql security definer set search_path = public as $$
  select content from public.rc_games where kitchen_id = p_kitchen
$$;

create or replace function public.rc_game_save(p_kitchen uuid, p_content jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.rc_kitchens where id = p_kitchen) then raise exception 'no kitchen'; end if;
  insert into public.rc_games (kitchen_id, content, updated_at) values (p_kitchen, p_content, now())
  on conflict (kitchen_id) do update set content = excluded.content, updated_at = now();
end $$;

revoke all on function public.rc_game_get(uuid), public.rc_game_save(uuid, jsonb) from public;
grant execute on function public.rc_game_get(uuid), public.rc_game_save(uuid, jsonb) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rc-game', 'rc-game', true, 26214400, array['image/jpeg','image/png','image/webp','audio/mpeg','audio/mp4','audio/aac','audio/x-m4a','audio/m4a','audio/ogg','audio/webm','audio/wav','audio/opus','video/mp4'])
on conflict (id) do nothing;

drop policy if exists "rc game upload" on storage.objects;
create policy "rc game upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'rc-game');

-- סרטונים בתחנות (עד 50MB)
update storage.buckets set file_size_limit = 52428800, allowed_mime_types = array['image/jpeg','image/png','image/webp','audio/mpeg','audio/mp4','audio/aac','audio/x-m4a','audio/m4a','audio/ogg','audio/webm','audio/wav','audio/opus','video/mp4','video/quicktime','video/webm','video/3gpp'] where id = 'rc-game';
-- "מטבח" קבוע למשחק (GAME_ID ב-lib/game/data.js) נוצר עם: select public.rc_create_kitchen('משחק 3 שנים');
