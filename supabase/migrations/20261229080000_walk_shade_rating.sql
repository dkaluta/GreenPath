-- "Was the route really shaded?", on the walk summary (Figma 1762:28994):
-- the person's own rating of the shade, from 1 (not at all) to 5 (all the
-- way). Null until they rate, and for every walk before this.
--
-- Until it is applied the app keeps working: the summary shows no rating
-- (server/routes/walks.ts).

alter table public.walks
  add column if not exists shade_rating smallint
    check (shade_rating between 1 and 5);
