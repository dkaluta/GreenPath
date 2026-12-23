# 12. Design review: the list of 23.12.2026

The design team's list "עיצוב חשוב ביותר" sits next to the newest full flow on
Figma's `שפה גרפית` page ("פלואו מלא", 1520:1055; the list is 1532:755). This is
what was done with each item, and the two lists it asks for.

## The items

| Item                                                       | Status                                                                                                                                                                                                                                       |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| להוריד צל בניינים                                          | Done, on the web and both phone apps. Routing still counts the buildings' shade; only the drawing is gone.                                                                                                                                   |
| להוריד ברזיות וספסלים                                      | Done on the web (the phone apps still draw them). The tiles, cards and tap code stay for when they come back.                                                                                                                                |
| וגם טוגלים                                                 | Done on the web: no filter chips; the map shows a fixed set.                                                                                                                                                                                 |
| (לשים ספסלים בפארקים)                                      | Open: see the questions for the designers below.                                                                                                                                                                                             |
| להוריד גרסה כהה                                            | Done on the web (one look, the Figma's light one). The phone apps still follow the phone's dark mode.                                                                                                                                        |
| להוריד תלת מימד מהמפה                                      | Done, on the web and both phone apps: the map is flat and north-up, and cannot be tilted or turned.                                                                                                                                          |
| שינוי צבעים לפי שעות יום (שישארו הצבעים שלנו לפי הסטיילים) | Done on the web: morning, midday, evening and night, mixed only from the Figma's colour styles (`client/features/map/timeOfDay.ts`). The amounts are a first guess for the designers to tune.                                                |
| לשקול שיטות geofence במובייל ווב                           | Considered and built: see Geofencing below.                                                                                                                                                                                                  |
| צליל התרעה + נוטיפיקציה                                    | Done on the web: a chime, a buzz and a notification, also on a locked phone. The chime is a placeholder until the designers choose the sound ("למצוא צליל התרעה" in the other list).                                                         |
| פלואו מורחב למשתמשים מנותקים                               | A first step: the garden opens signed out (every kind still to find, and a way in). Planning, walking and the summary already worked signed out; checking a tree asks to sign in and comes back to it. The full flow still needs its design. |
| כשלוחצים לבטל את הריבוע הכחול — ripple effect              | Done on the web: no tap square on phones, and a ripple from the finger in the control's own ink (`client/lib/ripple.ts`).                                                                                                                    |
| שאלות לסדנא, רשימת דברים שנכנסו שלא עברו אצל המעצבות       | Below.                                                                                                                                                                                                                                       |

The web also has only the full flow's screens now: home, free walk, routes, the
walk (with its report and verify sheets), the camera, match, summary and the
garden, with sign-in and settings. The leaderboard, tree reviews, tree stories
(פתקים על עצים) and the starter kit's own pages are gone from it.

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
- **ה-ripple בלחיצה:** הצבע, השקיפות והמהירות.
- **ההתרעה על עץ לאימות:** הצליל (זמני), הרטט, והנוסח בהתרעה על מסך נעול ("עץ
  לאימות", "לפניך(ם), 30 מ׳").
- **הגינה למשתמשים מנותקים:** הגינה הריקה עם "כדי לגדל את הגינה צריך להיכנס".
- **המסלול הקצר להשוואה:** הקו האפור הדק, והשורה מתחת לכרטיסים ("המסלול הקצר לשם
  השוואה...").
- **קטעי השמש במסלול:** הקטעים הכתומים על הקו הצהוב, והמקרא מתחת לכרטיסים.
- **רגעים קטנים בדרך:** "עוד 100 מ׳ לעץ הבא", "כמעט שם", קילומטר, חצי הדרך.
- **אתגרים לאזורים ממופים:** "מבט שני" ו"גיוון" בהגדרת ההליכה החופשית.
- **המסך "המשיכו בטלפון"**, כשפותחים דיווח או אימות במחשב.
- **מיקום משוער מה-IP:** השורה שאומרת שההליכה מתחילה ממיקום משוער.
- **פריסת המחשב:** הסרגל, החלונית הצפה וכפתורי המפה בפינה, בסגנון גוגל מפות.
- **פנייה בלשון זכר, נקבה או רבים** בהגדרות.
- **שיתוף והדפסה של מסלול:** תצוגת הקישור ומפת ההדפסה.
- **ההכוונה הקולית** באפליקציות לטלפון.

## Questions for the designers

- **"לשים ספסלים בפארקים":** benches only inside parks, or a bench mark on a
  park (a park with benches)? The Figma has a bench label (תווית מפה · ספסל,
  1298:268) but no map frame with one in a park. Until then the web shows no
  benches.
- **The alert sound:** the file to use. Drop it in `client/public/sounds/` and
  set `ALERT_SOUND_URL` in `client/features/walks/alert.ts`.
- **The signed-out flow:** which screens it adds beyond the garden.
