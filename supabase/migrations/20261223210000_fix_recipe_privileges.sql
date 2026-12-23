begin;

-- Remove broad table-level permissions.
revoke all privileges on table public.recipes
  from public, anon, authenticated;

-- Remove existing column-level insert/update grants too.
revoke insert (
  user_id, name, author, category, minutes, servings,
  description, ingredients, steps, photo_path
), update (
  name, author, category, minutes, servings,
  description, ingredients, steps, photo_path
) on table public.recipes
  from public, anon, authenticated;

-- Restore public recipe browsing.
grant select on table public.recipes to anon, authenticated;

-- Restore recipe deletion for signed-in cooks.
grant delete on table public.recipes to authenticated;

-- Allow recipe content creation and editing only.
grant insert (
  user_id, name, author, category, minutes, servings,
  description, ingredients, steps, photo_path
) on table public.recipes to authenticated;

grant update (
  name, author, category, minutes, servings,
  description, ingredients, steps, photo_path
) on table public.recipes to authenticated;

commit;