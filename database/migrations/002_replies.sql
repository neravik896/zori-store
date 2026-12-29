create table zori_replies(source text primary key, stamp bigint not null, uid bigint not null, price integer, sold boolean not null);
alter table zori_replies enable row level security;
revoke all on zori_replies from public;
