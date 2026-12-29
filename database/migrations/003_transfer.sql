create table zori_transfer(
  id int primary key check (id=1),
  sealed text not null,
  confirmed_at timestamptz not null default now()
);
alter table zori_transfer enable row level security;
revoke all on zori_transfer from public;
create trigger change_transfer after insert or update or delete or truncate on zori_transfer
for each statement execute function public.bump_catalog_revision();
