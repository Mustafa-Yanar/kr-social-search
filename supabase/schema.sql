-- ============================================================================
-- Social Searc - Supabase Veritabanı Şeması
-- Bu dosyanın tamamını Supabase Dashboard -> SQL Editor içine yapıştırıp
-- "Run" butonuna basarak tek seferde çalıştırabilirsin.
-- ============================================================================

-- 1. Arama işleri tablosu
create table if not exists public.search_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text not null,
  query text not null,
  provider text not null default 'serper',
  ai_engine text not null default 'agy',
  platforms text[] not null default array['youtube', 'tiktok', 'instagram', 'x'],
  status text not null default 'pending'
    check (status in ('pending', 'expanding', 'searching', 'ranking', 'done', 'error')),
  status_detail text,
  generated_queries jsonb,
  results jsonb not null default '[]'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- Mevcut tablo varsa ai_engine kolonunu güvenli şekilde ekle
alter table public.search_jobs
  add column if not exists ai_engine text not null default 'agy';

-- Hızlı geçmiş sorguları ve worker taraması için indeksler
create index if not exists idx_search_jobs_user_created
  on public.search_jobs (user_id, created_at desc);

create index if not exists idx_search_jobs_status_created
  on public.search_jobs (status, created_at asc);

-- 2. Admin e-postaları tablosu (tüm kullanıcıların aramalarını görebilen hesaplar)
create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);

-- ÖRNEK: Kendi ana admin e-postanı aşağıya ekleyip yorum satırını kaldırabilirsin:
-- insert into public.admin_users (email) values ('senin-mailin@example.com') on conflict do nothing;

-- 3. Yardımcı domain ve admin kontrol fonksiyonları
create or replace function public.is_allowed_domain()
returns boolean
language sql
stable
as $$
  select lower(trim(coalesce(auth.jwt() ->> 'email', ''))) like '%@krakademi.com';
$$;

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1
    from public.admin_users
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 3b. Sadece @krakademi.com uzantılı e-postaların kayıt olabilmesi için sunucu kilidi
create or replace function public.enforce_krakademi_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(trim(coalesce(new.email, ''))) not like '%@krakademi.com' then
    raise exception 'Sadece @krakademi.com uzantılı e-posta adresleri kayıt olabilir.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_krakademi_signup on auth.users;
create trigger trg_enforce_krakademi_signup
  before insert on auth.users
  for each row
  execute function public.enforce_krakademi_signup();

-- 4. Row Level Security (RLS)
alter table public.search_jobs enable row level security;
alter table public.admin_users enable row level security;

-- admin_users: Sadece kendi admin durumunu sorgulayabilsin (doğrudan liste sızmasın)
drop policy if exists "admin_users_read_own" on public.admin_users;
create policy "admin_users_read_own"
  on public.admin_users
  for select
  to authenticated
  using (
    public.is_allowed_domain()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- search_jobs: Normal kullanıcı sadece kendi aramalarını görür; admin hepsini görür
drop policy if exists "search_jobs_select" on public.search_jobs;
create policy "search_jobs_select"
  on public.search_jobs
  for select
  to authenticated
  using (
    public.is_allowed_domain()
    and (auth.uid() = user_id or public.is_admin())
  );

-- search_jobs: Giriş yapmış kullanıcı sadece kendi adına yeni arama oluşturabilir
drop policy if exists "search_jobs_insert" on public.search_jobs;
create policy "search_jobs_insert"
  on public.search_jobs
  for insert
  to authenticated
  with check (
    public.is_allowed_domain()
    and auth.uid() = user_id
    and lower(user_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- search_jobs: Kullanıcı kendi kaydını silebilir (admin hepsini silebilir)
drop policy if exists "search_jobs_delete" on public.search_jobs;
create policy "search_jobs_delete"
  on public.search_jobs
  for delete
  to authenticated
  using (
    public.is_allowed_domain()
    and (auth.uid() = user_id or public.is_admin())
  );

-- Not: Windows Worker SUPABASE_SERVICE_ROLE_KEY kullanacağı için RLS'yi atlayarak
-- tüm pending işleri okuyup güncelleyebilir.

-- 5. Realtime aktifleştirme (Vercel UI ve Windows Worker anlık güncelleme için)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'search_jobs'
  ) then
    alter publication supabase_realtime add table public.search_jobs;
  end if;
end $$;
