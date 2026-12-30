-- Signing in from a temporary account: what was done in it moves to the
-- account signed in to, so no tree is lost (POST /api/me/merge,
-- server/lib/mergeAccounts.ts, docs/12-design-review.markdown).
--
-- The two are put together, not one over the other: every check, report,
-- photo and walk of both stays. Where both have the only one there can be
-- (a note on the same tree), the two are joined into one.
--
-- Points: a tree earns once in p_again (SAME_TREE_DAYS, shared/points.ts),
-- so when both accounts earned for the same tree in that time only the
-- better of the two counts. Both checks stay in the garden.
--
-- All in one transaction: it moves everything or nothing, and running it
-- again finds nothing left to move. The temporary account itself stays,
-- empty, and its username is free to use at once
-- (20261223171117_profiles_temporary.sql).
--
-- Not moved: being a reviewer. That is given to one account by hand.
--
-- The photos stay where they are in Storage, under the old account's id.
-- Whose a photo is follows from the rows here, never from its path alone.

create or replace function public.merge_accounts(
  p_from uuid,
  p_to uuid,
  p_again interval
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_from = p_to then
    raise exception 'An account cannot be merged into itself';
  end if;

  -- Two merges at once take turns.
  perform 1 from public.profiles
    where id in (p_from, p_to) order by id for update;

  -- The same tree, by both, inside the time it earns once: the better stays.
  delete from public.point_events
  where id in (
    select case when mine.points > theirs.points then theirs.id else mine.id end
    from public.point_events mine
    join public.point_events theirs
      on theirs.tree_id = mine.tree_id
      and theirs.created_at > mine.created_at - p_again
      and theirs.created_at < mine.created_at + p_again
    where mine.user_id = p_from and mine.kind in ('check', 'no_tree')
      and theirs.user_id = p_to and theirs.kind in ('check', 'no_tree')
  );

  -- Points carried over from before there were events: one row a person.
  update public.point_events kept
    set points = least(kept.points + moved.points, 10000)
    from public.point_events moved
    where kept.user_id = p_to and kept.kind = 'carried'
      and moved.user_id = p_from and moved.kind = 'carried';
  delete from public.point_events moved
    where moved.user_id = p_from and moved.kind = 'carried'
      and exists (
        select 1 from public.point_events kept
        where kept.user_id = p_to and kept.kind = 'carried'
      );

  update public.tree_verifications set user_id = p_to where user_id = p_from;
  update public.tree_reports set user_id = p_to where user_id = p_from;
  update public.tree_contributions set user_id = p_to where user_id = p_from;
  update public.tree_contribution_photos
    set user_id = p_to where user_id = p_from;
  update public.tree_photos set user_id = p_to where user_id = p_from;
  update public.walks set user_id = p_to where user_id = p_from;
  update public.point_events set user_id = p_to where user_id = p_from;
  update public.point_losses set user_id = p_to where user_id = p_from;

  -- A note by both on the same tree: one note, the later words first.
  update public.tree_notes kept
    set text = left(
          case
            when kept.text = moved.text then kept.text
            when moved.updated_at > kept.updated_at
              then moved.text || E'\n\n' || kept.text
            else kept.text || E'\n\n' || moved.text
          end, 1000),
        species = coalesce(kept.species, moved.species),
        created_at = least(kept.created_at, moved.created_at),
        updated_at = greatest(kept.updated_at, moved.updated_at)
    from public.tree_notes moved
    where kept.user_id = p_to and moved.user_id = p_from
      and moved.tree_id = kept.tree_id;
  delete from public.tree_notes moved
    where moved.user_id = p_from
      and exists (
        select 1 from public.tree_notes kept
        where kept.user_id = p_to and kept.tree_id = moved.tree_id
      );
  update public.tree_notes set user_id = p_to where user_id = p_from;

  -- From screens that are gone, kept with the person all the same. One a
  -- person each: where both have one, the account signed in to keeps its own.
  update public.tree_stories moved set user_id = p_to
    where moved.user_id = p_from and not exists (
      select 1 from public.tree_stories kept
      where kept.user_id = p_to and kept.tree_id = moved.tree_id
    );
  update public.tree_story_helpful moved set user_id = p_to
    where moved.user_id = p_from and not exists (
      select 1 from public.tree_story_helpful kept
      where kept.user_id = p_to and kept.story_id = moved.story_id
    );
  update public.tree_story_reports moved set user_id = p_to
    where moved.user_id = p_from and not exists (
      select 1 from public.tree_story_reports kept
      where kept.user_id = p_to and kept.story_id = moved.story_id
    );
  update public.tree_access_notes moved set user_id = p_to
    where moved.user_id = p_from and not exists (
      select 1 from public.tree_access_notes kept
      where kept.user_id = p_to and kept.tree_id = moved.tree_id
    );

  -- How the app addresses them, if the account had not said.
  update public.profiles kept set address = moved.address
    from public.profiles moved
    where kept.id = p_to and moved.id = p_from and kept.address is null;
  update public.profiles set seen_at = 'epoch' where id = p_from;
end;
$$;

revoke execute on function public.merge_accounts(uuid, uuid, interval)
  from public, anon, authenticated;
grant execute on function public.merge_accounts(uuid, uuid, interval)
  to service_role;
