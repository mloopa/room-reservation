insert into rooms (id, name, sort_order, is_demo, active) values
  ('2-06', 'Sala 2.06', 1, false, true)
on conflict (id) do update
  set name = excluded.name,
      sort_order = excluded.sort_order,
      is_demo = false,
      active = true;

update rooms set active = false where is_demo = true;
