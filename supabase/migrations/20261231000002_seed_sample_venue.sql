-- ============================================================
-- Labeled sample venue + menu (dev/demo only; is_sample = true).
-- Production venues are owner-created and never sample data.
-- ============================================================
insert into public.venues (id, name, slug, area, cuisine, currency,
  tax_rate_percent, service_charge_rate_percent, status, verification_status, is_sample)
values (
  '11111111-1111-4111-8111-111111111111',
  'Kora Bistro', 'kora-bistro', 'Pune, Maharashtra', 'Indian', 'INR',
  5, 0, 'active', 'unverified', true
)
on conflict (slug) do nothing;

insert into public.menus (id, venue_id)
values ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111')
on conflict (venue_id) do nothing;

insert into public.menu_versions (id, menu_id, version, status, published_at)
values (
  '33333333-3333-4333-8333-333333333333',
  '22222222-2222-4222-8222-222222222222',
  1, 'published', now()
)
on conflict (menu_id, version) do nothing;

insert into public.categories (id, menu_version_id, name, position)
values
  ('44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333333', 'Starters', 1),
  ('44444444-4444-4444-8444-444444444402', '33333333-3333-4333-8333-333333333333', 'Mains', 2),
  ('44444444-4444-4444-8444-444444444403', '33333333-3333-4333-8333-333333333333', 'Desserts', 3)
on conflict (id) do nothing;

insert into public.dishes (id, menu_version_id, category_id, name, description,
  price_minor, currency, dietary, allergens, badges, available, position, source, verified)
values
  ('55555555-5555-4555-8555-555555555501', '33333333-3333-4333-8333-333333333333',
   '44444444-4444-4444-8444-444444444401', 'Paneer Tikka',
   'Char-grilled cottage cheese with spices', 32000, 'INR', 'veg', '{dairy}',
   '{"Chef Special"}', true, 1, 'seed', true),
  ('55555555-5555-4555-8555-555555555502', '33333333-3333-4333-8333-333333333333',
   '44444444-4444-4444-8444-444444444401', 'Chicken Tikka',
   'Tender chicken pieces, smoky grill', 42000, 'INR', 'nonveg', '{}',
   '{}', true, 2, 'seed', true),
  ('55555555-5555-4555-8555-555555555503', '33333333-3333-4333-8333-333333333333',
   '44444444-4444-4444-8444-444444444402', 'Dal Makhani',
   'Slow-cooked black lentils, cream finish', 28000, 'INR', 'veg', '{dairy}',
   '{"Must Reorder"}', true, 1, 'seed', true),
  ('55555555-5555-4555-8555-555555555504', '33333333-3333-4333-8333-333333333333',
   '44444444-4444-4444-8444-444444444402', 'Butter Chicken',
   'Tomato-cream gravy, tender chicken', 46000, 'INR', 'nonveg', '{dairy}',
   '{}', true, 2, 'seed', true),
  ('55555555-5555-4555-8555-555555555505', '33333333-3333-4333-8333-333333333333',
   '44444444-4444-4444-8444-444444444402', 'Paneer Butter Masala',
   'Cottage cheese in rich tomato gravy', 40000, 'INR', 'veg', '{dairy}',
   '{}', true, 3, 'seed', true),
  ('55555555-5555-4555-8555-555555555506', '33333333-3333-4333-8333-333333333333',
   '44444444-4444-4444-8444-444444444402', 'Garlic Naan',
   'Freshly baked with garlic butter', 4500, 'INR', 'veg', '{gluten,dairy}',
   '{"Shareable"}', true, 4, 'seed', true),
  ('55555555-5555-4555-8555-555555555507', '33333333-3333-4333-8333-333333333333',
   '44444444-4444-4444-8444-444444444403', 'Gulab Jamun',
   'Warm milk-solid dumplings in syrup', 14000, 'INR', 'veg', '{dairy}',
   '{}', true, 1, 'seed', true),
  ('55555555-5555-4555-8555-555555555508', '33333333-3333-4333-8333-333333333333',
   '44444444-4444-4444-8444-444444444403', 'Masala Chai',
   'Spiced tea, served hot', 3500, 'INR', 'veg', '{dairy}',
   '{}', true, 2, 'seed', true),
  ('55555555-5555-4555-8555-555555555509', '33333333-3333-4333-8333-333333333333',
   '44444444-4444-4444-8444-444444444402', 'Veg Biryani',
   'Basmati rice with mixed vegetables', 34000, 'INR', 'veg', '{}',
   '{}', true, 5, 'seed', true)
on conflict (id) do nothing;
