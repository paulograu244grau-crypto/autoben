create extension if not exists "pgcrypto";

create table if not exists public.reviews (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    city text,
    text text not null,
    stars integer not null check (stars between 1 and 5),
    media_type text,
    media_path text,
    media_url text,
    created_at timestamptz not null default now()
);

alter table public.reviews enable row level security;

create policy "public can read reviews"
on public.reviews
for select
to anon
using (true);

create policy "public can insert reviews"
on public.reviews
for insert
to anon
with check (true);

insert into storage.buckets (id, name, public)
values ('review-media', 'review-media', true)
on conflict (id) do nothing;

create policy "public can read review media"
on storage.objects
for select
to anon
using (bucket_id = 'review-media');

create policy "public can upload review media"
on storage.objects
for insert
to anon
with check (bucket_id = 'review-media');