# 13. Points

Every action that helps the map earns points, and points grow the person's tree
through its stages. The rules are Morane's points system ("שיטת הנקודות",
25.12.2026). The amounts are in `shared/points.ts`, the server gives them out in
`server/lib/points.ts`, and each time somebody earned points is a row in
`point_events` (`supabase/migrations/20261228120000_point_events.sql`).

## What earns points

| What                                               | Points | Later, once confirmed |
| -------------------------------------------------- | ------ | --------------------- |
| Checking a tree on the map                         | 10     |                       |
| ...that somebody checked in the last half year     | 3      |                       |
| First to check it                                  | +15    |                       |
| A species not yet in the person's garden           | +10    |                       |
| A remote tree                                      | +10    |                       |
| The first check of the day (Israel time)           | +10    |                       |
| A rare tree (`shared/rarity.ts`)                   | ×2     |                       |
| A surprise box, about one check in five            | 5–20   |                       |
| A new tree the map does not have                   | 25     | +50                   |
| A tree on the map that is not there                | 5      | +10                   |
| No shade where the map shows it                    | 5      | +5                    |
| Finishing a walk of 300 m or more                  | 20     |                       |
| A damaged tree (goes to the city), a photo's angle | 0      |                       |

A check is worth (base + bonuses), twice for a rare tree, plus the box. The box
holds only points: notes on trees are private
([8. Tree notes](08-tree-contributions.markdown#tree-notes)), so there is no
story of somebody else's to find in it.

Remote means nobody checked the tree for a year, or, for a tree nobody ever
checked, that nobody checked anything within 500 m of it for a year.

## Stages

נבט 0, שתיל 50, עץ צעיר 200, עץ מתבגר 500, עץ בוגר 1,200. Screens say how many
more checks that is, at about 18 points a check (`POINTS_PER_CHECK`).

## Fair play

- Points for a check need the phone within 30 m of the tree, and up to 20 m more
  when the phone says its fix is that rough. The web sends where the phone was
  at the photo; it is used once and not stored. A check from further away is
  still saved, and the card says why it earned nothing.
- One person earns for the same tree once in 30 days.
- A report earns a little at once and the rest when somebody else reports the
  same thing there, or, for a photographed new tree, when a reviewer approves
  it.
- A rejected report loses its points. So does "no tree here" when somebody then
  photographs the tree, unless a second person had also seen no tree.
- Deleting a photo deletes its check, and its points with it. The question
  before says how many. Other photos of the same species stay, with their own
  points.
- Points taken off (a deleted photo, a rejected report, a "no tree" that was
  wrong) leave a row in `point_losses`: how many, why and when, never which tree
  or photo. It is not part of any sum.

## What people see

Nobody is told what a tree is worth before checking it. After a check the card
shows the base, then each bonus on its own line, then the sum and how far the
next stage is (`client/features/points/Score.tsx`). Reports say what they earned
and what is still to come. "איך צוברים נקודות?" in the garden explains it all.

"הנקודות שלי" (`/points`, from the garden and the menu) lists the person's own
checks, reports and walks, latest first (at most 200), with what each earned,
how it adds up and its photo, and the points taken off, crossed out
(`GET /api/collection/points`, `server/lib/pointsHistory.ts`). What is not
crossed out adds up to the total. A species' page shows all the person's photos
of it.

## Setting it up

Apply the migrations **before** deploying. Until
`20261230120000_point_losses.sql` is applied, points taken off are just not
listed. As for `20261228120000_point_events.sql`: it gives everyone the points
the app showed them until now, and tops up whoever would otherwise drop a stage.
Until it is applied the app keeps working: checks are saved without a score, and
the garden counts 10 points a tree, 20 for a rare one, as before.

## Still open

- "+5 for a better photo when the last one was not good" is not built: nothing
  scores photos yet.
- A new tree does not double as rare: nobody knows its mark until it is in the
  national data.
