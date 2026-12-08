create table rooms (
  id text primary key,
  name text not null,
  sort_order integer not null default 0,
  is_demo boolean not null default false,
  active boolean not null default true
);

create table reservations (
  id uuid primary key,
  room_id text not null references rooms (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  email text not null,
  phone text not null,
  created_at timestamptz not null default now(),
  constraint reservations_time_order check (ends_at > starts_at)
);

-- Nakładanie się terminów w tej samej sali jest zabronione kluczem przedziałów 30-minutowych.
-- Przedział jest prawostronnie otwarty: 10:00–11:00 i 11:00–12:00 nie współdzielą wiersza.
create table reservation_slots (
  room_id text not null references rooms (id),
  slot_start timestamptz not null,
  reservation_id uuid not null references reservations (id) on delete cascade,
  primary key (room_id, slot_start)
);

create index reservations_room_span on reservations (room_id, starts_at, ends_at);

create table pending_reservations (
  id uuid primary key,
  room_id text not null references rooms (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  email text,
  phone text,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  consumed_at timestamptz,
  constraint pending_time_order check (ends_at > starts_at),
  constraint pending_contact check (
    (consumed_at is null and email is not null and phone is not null)
    or
    (consumed_at is not null and email is null and phone is null)
  )
);

create index pending_expires on pending_reservations (expires_at);

create table email_send_log (
  id bigint generated always as identity primary key,
  email_normalized text not null,
  ip text not null,
  created_at timestamptz not null default now()
);

create index email_send_log_email on email_send_log (email_normalized, created_at);
create index email_send_log_ip on email_send_log (ip, created_at);
