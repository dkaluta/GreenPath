# 12. Design review: the list of 23.12.2026

The design team's list "עיצוב חשוב ביותר" sits next to the newest full flow on
Figma's `שפה גרפית` page ("פלואו מלא", 1520:1055; the list is 1532:755). This is
what was done with each item, and the two lists it asks for.

## The items

| Item                                                       | Status                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| להוריד צל בניינים                                          | Done, on the web and both phone apps. Routing still counts the buildings' shade; only the drawing is gone.                                                                                                                                                                                                                              |
| להוריד ברזיות וספסלים                                      | Done, on the web and both phone apps: no fountains or benches on the map, no cards for them, no words. The tiles still carry them (`scripts/country/amenities.ts`); the apps just don't draw or read them.                                                                                                                              |
| וגם טוגלים                                                 | Done, on the web and both phone apps: no filter chips, no layers menu, nothing that shows or hides a layer. The map always shows the shade, the parks and the trees.                                                                                                                                                                    |
| (לשים ספסלים בפארקים)                                      | Done, pending the designers' approval: the bench icon now marks a park. Each named park gets a light badge with the bench glyph from zoom 15 (`PARK_MARKER`, `parkBadgeIcon`), on the web and both phone apps. See the questions below.                                                                                                 |
| להוריד גרסה כהה                                            | Done, on the web and both phone apps: one look, the Figma's light one. The phones stay light whatever the phone is set to (`userInterfaceStyle: "light"`), with no dark colours or dark map.                                                                                                                                            |
| להוריד תלת מימד מהמפה                                      | Done, on the web and both phone apps: the map is flat and north-up, and cannot be tilted or turned.                                                                                                                                                                                                                                     |
| שינוי צבעים לפי שעות יום (שישארו הצבעים שלנו לפי הסטיילים) | Done on the web: morning, midday, evening and night, mixed only from the Figma's colour variables (`client/features/map/timeOfDay.ts`). The amounts are a first guess for the designers to tune.                                                                                                                                        |
| לשקול שיטות geofence במובייל ווב                           | Considered and built: see Geofencing below.                                                                                                                                                                                                                                                                                             |
| צליל התרעה + נוטיפיקציה                                    | Done on the web: a chime, a buzz and a notification, also on a locked phone, for trees to verify and for turns, each with its own sound (the work table's "צליל לפנייה וצליל לעץ"). The tree's is the chosen recording, also in the phone apps; the turn's is a placeholder until one is chosen ("למצוא צליל התרעה" in the other list). |
| פלואו מורחב למשתמשים מנותקים                               | Done on the web: no sign-in wall. The first thing that needs an account (verifying a tree, a report, saving a walk) makes a temporary one with a generated name. "Save the account" in the menu and the garden adds an email and a passkey to it, and everything stays. See Temporary accounts below.                                   |
| כשלוחצים לבטל את הריבוע הכחול — ripple effect              | Done on the web, as a soft press rather than a ripple: no tap square on phones; a pressed control sinks to 97% under a faint wash of the brand green and springs back (`client/lib/press.ts`).                                                                                                                                          |
| שאלות לסדנא, רשימת דברים שנכנסו שלא עברו אצל המעצבות       | Below.                                                                                                                                                                                                                                                                                                                                  |

The web also has only the full flow's screens now: home, free walk, routes, the
walk (with its report and verify sheets), the camera, match, summary and the
garden, with sign-in and settings, and the reviewers' own screen (`/review`,
docs/08, Reviewing), which has no design in the Figma. The leaderboard, the tree
stories page (פתקים על עצים) and the starter kit's own pages are gone from it;
the card after a check takes a private note instead (docs/08, Tree notes). The
phone apps now have the same set: their tree stories screen went too, and, as on
the web, their map draws the tree crowns with the sun's shadows.

## Temporary accounts

The work table's "התחברות שקופה" (a passkey only as an option), as you described
it: people without a login get a temporary account with a random name, which
they can save with an email and a passkey.

- It is a Supabase anonymous user (`signInAnonymously`), made by
  `ensureAccount()` in `client/lib/auth.tsx` the first time something needs an
  account: opening the camera to check or report a tree, sending a report, or
  saving a walk. Just looking at the map, planning or walking makes none. The
  phone apps do the same (`mobile/src/lib/auth.tsx`).
- Saving it adds the email to the same user (`updateUser({ email })`, then the
  emailed link or code), then a passkey. The user id stays the same, so the
  name, the garden and the walks stay. An email that already has an account
  cannot be added: they can sign in to that account instead.
- Signing in to another account from a temporary one brings everything along:
  its checks, trees, photos, walks, notes and points move to the account signed
  in to (`POST /api/me/merge`, `merge_accounts` in
  `supabase/migrations/20261230141405_merge_accounts.sql`). The server moves
  things only out of an anonymous account, and only for someone holding that
  account's own token. If both accounts earned points for the same tree within
  30 days, both checks stay and the better points count, once. Notes on the same
  tree are joined. If the move fails, the browser or phone keeps the token and
  tries again the next time the app opens, for up to 7 days.
- The menu shows "Temporary account as" with the name, and "Save the account" in
  place of signing out (signing out would lose it).
- A temporary account that has not opened the app for 30 days leaves its name
  free to use. Nothing happens to it on its own: only when the name generator
  picks that same name for someone else does the old account get a new name. If
  nobody asks for it, the name stays (`server/lib/profiles.ts`,
  `supabase/migrations/20261223171117_profiles_temporary.sql`). Everything an
  account did is kept under its user id (a UUID), not its name, so a new name
  loses nothing.
- Nothing asks for an account: reporting, checking and saving a walk start the
  temporary one by themselves (`useAccount()`), on the web and in the phone apps
  (`mobile/src/lib/auth.tsx`). The garden, the points and the notes open empty
  before it. When it cannot be made (no connection), those screens offer to try
  again, never to sign up. Signing in is a choice, in the menu and the garden.
- Anonymous sign-ins must be turned on in Supabase (Authentication → Sign In /
  Providers → Allow anonymous sign-ins). Supabase advises a captcha with them,
  since anyone can make accounts.

## The work table

The rows of the team's work table (the Google Doc) that this covers, and the
ones it does not:

- **Covered:** notifications with the phone in a pocket (a sound for a turn and
  one for a tree), transparent sign-in (temporary accounts, a passkey only when
  saving), press feedback in place of the blue square.
- **Done with the screens of 27.12, on the web and the iPhone:** the summary
  against its design (without the shade rating on the phone), and the level-up
  screens with their turning trees. Android shares them but cannot reach the
  level-up yet ([11. Android](11-android.markdown#the-check-and-the-summary)).
- **Done with the screens of 29.12, on the web:** navigating to the nearest
  missing tree from the garden, and the tree page.
- **Already done before:** the tree-to-verify mark that does not cover the tree
  (on navigation).
- **Not covered here:** the design font in new texts on route choice; the
  free-walk setup by time or distance; fixing the three loops' shapes; badges;
  "report or camera" (a decision, then a name and an icon in place of the flag);
  little shade and a planting request; variable scoring and a question mark on
  trees; the map texture; Arabic; the workshop data, the street-walk video and
  the class presentation (not code).

## Geofencing on the mobile web

A browser has no background geofence: Apple and Google offer one only to native
apps. What a page can do:

- **While the walk's page is in view**, it follows the location
  (`watchPosition`) and checks itself how far the next tree to verify is: 30 m
  ahead, its panel opens with the chime. The screen is kept on (Wake Lock), so a
  phone in the hand stays on the walk.
- **With the screen locked**, the page stops: iOS stops it at once, and
  Android's Chrome soon after, location and all. So as the page goes out of view
  it hands the server the trees still ahead, each with the time the walker
  should be 30 m from it at the route's pace. The server sends each alert by
  **Web Push** at its time (`server/walkAlerts.ts`, a Durable Object per
  browser), and the service worker (`client/public/sw.js`) shows it on the lock
  screen. Back in view, the page cancels what is left and geofences again
  itself.

The pushed alert is an estimate: it goes by the walk's pace, not by where the
phone is, so it can be early or late if the walker stops or hurries. It needs
Android's Chrome (or Firefox), or on an iPhone the site added to the Home Screen
(iOS 16.4 on), and notifications allowed. They are asked for at "יוצאים", the
tap that starts the walk. The server needs its VAPID keys:
`node scripts/vapid-keys.ts`, then the three `VAPID_*` secrets
([4. Deploy](04-deploy.markdown)). Without them, the walk alerts only while its
page is open.

What the server keeps is a browser's push address and the alerts' words and
times, until they are sent or the page comes back: no location, no account.

Native geofencing (a region around each tree, which the phone watches even when
the app is closed) is for the phone apps.

## שאלות לסדנא

1. **גובה העצים:** בדצמבר 2026 רק בירושלים יש גובה, ולכרבע מהעצים שנסקרו. יש
   מקור לגובה בערים אחרות (סקר עירוני, מודל גובה חופה)? בינתיים הגובה מוערך
   מרוחב החופה.
2. **אימותים:** איך האימותים והדיווחים שלנו חוזרים ליע"ד? באיזה פורמט, באיזו
   תדירות, ומי מאשר אותם אצלכם?
3. **תמונות:** באיזה רישיון התמונות שמשתמשים מצלמים יכולות להיכנס ליע"ד? צריך
   נוסח הסכמה בזמן הצילום?
4. **קרדיט:** מספיק שם משתמש בדוי (שלוש מילים באנגלית) כקרדיט על אימות, או שאתם
   צריכים מזהה אחר?
5. **עצים נדירים:** הורדנו את "עץ ענק". מה ההגדרה שלכם לעץ נדיר, מורשת או נדיר
   בעיר, ומאיפה היא מתעדכנת?
6. **מינים:** רשימת המינים והשמות בעברית ובערבית: יש רשימה רשמית שכדאי להתיישר
   אליה?
7. **עדכונים:** כל כמה זמן יע"ד מתעדכן, ויש API או רק קבצים?
8. **עצים חסרים:** עץ שמשתמש אומר שאינו במקום, מה עושים איתו אצלכם?
9. **הערים:** באילו ערים הנתונים מלאים מספיק לפיילוט אחרי גבעתיים?
10. **הערבית:** יש אצלכם מי שיכול לעבור על הנוסחים בערבית?

## רשימת דברים שנכנסו שלא עברו אצל המעצבות

אלה דברים שנבנו בלי פריים בפיגמה שמצאתי. צריך לאשר אותם או לעצב אותם:

- **צבעי המפה לפי שעות היום:** כמה מכל סטייל נכנס בבוקר, בערב ובלילה.
- **התגובה ללחיצה:** כמה הכפתור שוקע, כמה ירוק, ובאיזו מהירות הוא חוזר.
- **ההתרעה על עץ לאימות:** הצליל (שלוש נקישות קצרות), הרטט, והנוסח בהתרעה על מסך
  נעול ("עץ לאימות", "לפניך(ם), 30 מ׳").
- **הגינה למשתמשים מנותקים:** הגינה הריקה עם "כדי לגדל את הגינה צריך להיכנס".
- **החשבון הזמני:** "חשבון זמני בתור" בתפריט, "שמירת החשבון", המסך עם האימייל,
  וההערה בגינה על 30 הימים.
- **צליל לפנייה:** שני צלצולים קצרים, שונים מהצליל של עץ לאימות.
- **סוג שעוד לא נמצא בגינה:** הטקסטים של "איך מזהים" ו"איפה לחפש" לתשעת הסוגים.
- **המסך במחשב:** במקום האפליקציה, מסך צהוב עם הלוגו וקוד QR שפותח את האתר
  בטלפון.
- **תמונות המאגר במסך ההתאמה:** 16 מינים, מ-iNaturalist, עם שם הצלם על התמונה
  והתווית "זיהוי לפי הצילום" עם אחוז הוודאות.
- **מסך ההתאמה למין בלי תמונות מאגר:** הצילום של המשתמש ממלא את המסך, וסימני
  הזיהוי של המין מופיעים במקום התוויות.
- **קטעי השמש במסלול:** הקטעים הכתומים על הקו הצהוב, והמקרא מתחת לכרטיסים.
- **רגעים קטנים בדרך:** "עוד 100 מ׳ לעץ הבא", "כמעט שם", קילומטר, חצי הדרך.
- **אתגרים לאזורים ממופים:** "מבט שני" ו"גיוון" בהגדרת ההליכה החופשית.
- **המסך "המשיכו בטלפון"**, כשפותחים דיווח או אימות במחשב.
- **מיקום משוער מה-IP:** השורה שאומרת שההליכה מתחילה ממיקום משוער.
- **פריסת המחשב:** הסרגל, החלונית הצפה וכפתורי המפה בפינה, בסגנון גוגל מפות.
- **פנייה בלשון זכר, נקבה או רבים** בהגדרות.
- **שיתוף והדפסה של מסלול:** תצוגת הקישור ומפת ההדפסה.
- **ההכוונה הקולית** באפליקציות לטלפון.
- **צל הוא צל:** כשמתרחקים, הצל של העצים צבע אחד אחיד ("מפה ירוק צל") בכל מקום
  שיש בו צל, בלי שהוא מתכהה היכן שעצים רבים חופפים.
- **הקרדיטים בהגדרות, וה-(i) במפה:** בהגדרות יש שורה "קרדיט למפה": OpenStreetMap
  / OpenFreeMap / MapLibre / יע״ד / Apple Weather, כל שם קישור (MapLibre פותח את
  הרישיון שלה). באתר ובגיליון הקרדיטים של האייפון הסימן של אפל עצמה; באנדרואיד
  "Apple Weather" באנגלית. מתחתם: נתוני מזג האוויר של Apple עובדו ושונו, כפי
  שהתנאים של אפל מבקשים. על המפה חזר כפתור ה-(i) של MapLibre, בעיצוב של
  האפליקציה, עם "© OpenMapTiles © OpenStreetMap contributors".
- **סימון הפארקים:** תג בהיר עם אייקון הספסל על כל פארק עם שם, מזום 15, באתר
  ובאפליקציות. אייקון הספסל מסמן עכשיו פארק, עד שהמעצבות יאשרו.

## Questions for the designers

- **The summary's rating** ("המסלול באמת היה מוצל?"): it is saved with the walk
  now. The Figma does not say which end of the five circles is "very shaded", so
  words were added at both ends ("בכלל לא", "לגמרי"). Are they right, and what
  should the answers be used for?
- **"92%" on the match screen, and "ממופה 80%" on the summary:** nothing in the
  app knows these numbers. Both are left out.

- **"לשים ספסלים בפארקים":** benches are gone as a feature; the bench icon now
  marks a park instead (a light badge with our bench glyph on each named park,
  from zoom 15, on the web and the phones). Is a bench right for a park, or
  should it be a glyph of its own? The Figma has a bench label (תווית מפה ·
  ספסל, 1298:268) but no map frame with one in a park.
- **The turn's alert sound:** a file, as the tree now has
  (`client/public/sounds/tree.wav`). Drop it beside that one and set
  `ALERT_SOUND_URL` in `client/features/walks/alert.ts`.
- **The temporary account:** where saving it is offered, beyond the menu and the
  garden, and whether the summary should ask too.
