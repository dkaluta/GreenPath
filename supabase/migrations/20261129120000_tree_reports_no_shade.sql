-- A report kind from the 28.11 wireframes: the map marks this stretch as
-- shaded, but there is no tree or shade here. It replaces "gone" on the
-- report sheet; "gone" stays valid for rows already sent.

alter table public.tree_reports
  drop constraint if exists tree_reports_kind_check;

alter table public.tree_reports
  add constraint tree_reports_kind_check
  check (kind in ('missing_from_map', 'no_shade', 'gone', 'damaged'));
