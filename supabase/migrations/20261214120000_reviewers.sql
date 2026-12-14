-- Who may review tree reports (the /review screen, server/routes/review.ts).
--
-- People ask to become reviewers from the app (reviewer_requests, below),
-- and the Hasadna's people approve them: reviewers with can_grant. The
-- first of those is added by hand, in the SQL editor:
--
--     insert into public.reviewers (user_id, can_grant)
--     values ('<their user id>', true);
--
-- A person's id is the `id` that GET /api/me returns. Remove a reviewer
-- with a delete. Reviewers decide whether a report is approved or
-- rejected; that never changes the national tree data, only the report.

create table if not exists public.reviewers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- The Hasadna's people: they also approve requests to become a reviewer.
  can_grant boolean not null default false,
  -- Who approved them: a granter's id, or null when added by hand.
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now()
);

-- Only the server (service role) reads it, as every table here.
alter table public.reviewers enable row level security;

-- Why a report was rejected, from a short fixed list, so the reasons can be
-- counted; review_note keeps the reviewer's own words.
alter table public.tree_contributions
  add column if not exists review_reason text
    check (
      review_reason is null
      or review_reason in (
        'not_a_tree',
        'duplicate',
        'wrong_place',
        'unclear_photo',
        'wrong_details',
        'other'
      )
    );

-- Requests to become a reviewer, made in the app and decided by a granter.
create table if not exists public.reviewer_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Why they want to help, in their own words. Optional.
  message text check (message is null or length(message) between 1 and 1000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined')),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  decision_note text
    check (decision_note is null or length(decision_note) <= 1000),
  created_at timestamptz not null default now(),
  constraint reviewer_requests_decided_when_not_pending
    check ((status = 'pending') = (decided_at is null))
);

-- One open request a person at a time.
create unique index if not exists reviewer_requests_one_pending_idx
  on public.reviewer_requests (user_id)
  where status = 'pending';

create index if not exists reviewer_requests_status_created_at_idx
  on public.reviewer_requests (status, created_at);

alter table public.reviewer_requests enable row level security;
