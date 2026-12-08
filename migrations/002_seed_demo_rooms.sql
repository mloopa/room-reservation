insert into rooms (id, name, sort_order, is_demo, active) values
  ('demo-a', 'Sala demonstracyjna A (przykład)', 1, true, true),
  ('demo-b', 'Sala demonstracyjna B (przykład)', 2, true, true)
on conflict (id) do nothing;
