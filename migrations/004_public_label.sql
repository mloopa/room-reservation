alter table reservations add column display_name text;
alter table reservations add column purpose text;
alter table pending_reservations add column display_name text;
alter table pending_reservations add column purpose text;

alter table reservations
  add constraint reservations_public_label check (
    (display_name is null and purpose is null)
    or (
      display_name is not null
      and purpose is not null
      and char_length(display_name) between 1 and 80
      and char_length(purpose) between 1 and 80
      and position(E'\n' in display_name) = 0
      and position(E'\r' in display_name) = 0
      and position(E'\n' in purpose) = 0
      and position(E'\r' in purpose) = 0
    )
  );
