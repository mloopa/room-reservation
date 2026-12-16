create table booking_users (
  email text primary key,
  is_priority boolean not null default false,
  created_at timestamptz not null default now(),
  constraint booking_users_email check (email = lower(email) and email like '%@agh.edu.pl')
);

insert into booking_users (email) values
  ('tuhl@agh.edu.pl'),
  ('asw@agh.edu.pl'),
  ('topolska@agh.edu.pl'),
  ('molek@agh.edu.pl'),
  ('kdp@agh.edu.pl'),
  ('jilnicki@agh.edu.pl')
on conflict (email) do nothing;

create table login_tokens (
  token_hash text primary key,
  email text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index login_tokens_expires on login_tokens (expires_at);

create table user_sessions (
  token_hash text primary key,
  email text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index user_sessions_email on user_sessions (email);

alter table reservations add column series_id uuid;
alter table reservations add column priority boolean not null default false;
-- Rezerwacja ustąpiona rezerwacji priorytetowej nie zajmuje slotów, ale zostaje widoczna z wykrzyknikiem.
alter table reservations add column displaced_by uuid;
alter table reservations add column updated_at timestamptz;

create index reservations_series on reservations (series_id);
create index reservations_displaced on reservations (displaced_by);

create table reservation_log (
  id bigint generated always as identity primary key,
  reservation_id uuid,
  actor text not null,
  action text not null,
  details text not null,
  created_at timestamptz not null default now()
);

create index reservation_log_created on reservation_log (created_at desc);
