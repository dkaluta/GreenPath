-- Each report as a record in the national urban forest database's terms
-- (יער עירוני דיגיטלי, app.digital-forest.org.il), ready to send on:
--
--   tree_code      the tree's מזעץ (מזהה עץ): the 12-character Plus Code of
--                  where it stands, e.g. 8G4P3QMF+MV8Q. For confirm and
--                  update it is the יע"ד tree's own id; for a new tree the
--                  server makes it from the pin (shared/treeCode.ts).
--   ai_species_he  the species' Hebrew name as that database names it
--                  (זית אירופי), next to the scientific ai_species.

alter table public.tree_contributions
  add column if not exists tree_code text
    check (tree_code is null or tree_code ~ '^[2-9CFGHJMPQRVWX]{8}\+[2-9CFGHJMPQRVWX]{4}$');

alter table public.tree_contributions
  add column if not exists ai_species_he text
    check (ai_species_he is null or length(ai_species_he) <= 200);

-- Reports made before this: the dataset trees' ids are already their codes.
update public.tree_contributions
set tree_code = tree_id
where tree_code is null
  and tree_id ~ '^[2-9CFGHJMPQRVWX]{8}\+[2-9CFGHJMPQRVWX]{4}$';
