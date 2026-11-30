import type { Lang } from "./languages";

/*
 * Every word the GreenPath screens show, in each language.
 *
 * Hebrew is the source: its shape is the type every other language must
 * match, so a missing or misspelled key in Arabic or English fails
 * `npm run typecheck`. To add text: add it to `he`, then to `ar` and `en`.
 *
 * Read it anywhere with:  import { t } from "@/lib/i18n";  t.nav.map
 */

const he = {
  appName: "המסלול הירוק",
  partners: "בשיתוף הסדנא לידע ציבורי ויער עירוני דיגיטלי",
  language: "שפה",
  address: {
    label: "לשון פנייה",
    plural: "רבים",
    feminine: "נקבה",
    masculine: "זכר",
  },
  theme: {
    label: "תצוגה",
    system: "לפי המכשיר",
    light: "בהיר",
    dark: "כהה",
  },
  nav: {
    map: "מפה",
    collection: "המגדיר שלי",
    signIn: "כניסה",
    signOut: "יציאה",
    source: "קוד המקור",
    back: "חזרה",
  },
  stub: {
    next: "המשך",
    figma: "הסקיצה ב-Figma",
  },
  actions: {
    toDestination: "ליעד",
    freeWalk: "הליכה חופשית",
    myCollection: "המגדיר שלי",
    findRoute: "מצא/י/ו מסלול",
    setOff: "יוצאים לדרך",
    stopHere: "עצור/י/ו כאן",
    report: "דיווח",
    finish: "סיום",
    backToNavigation: "חזרה לניווט",
    photograph: "צלם/י/ו את העץ",
    skip: "דלג/י/ו",
    continue: "המשך",
    backToMap: "חזרה למפה",
  },
  mobileOnly: {
    title: "הניווט זמין בטלפון",
    body: "ניווט צעד אחר צעד עובד רק בטלפון. פתח/י/ו את המסלול הירוק בדפדפן של הטלפון כדי לצאת לדרך.",
  },
  notFound: {
    title: "הדף לא נמצא",
    body: "הכתובת הזו לא קיימת.",
  },
  map: {
    label: "מפת הרחובות המוצלים",
    attribution: "קרדיט למפה",
    zoomIn: "התקרבות",
    zoomOut: "התרחקות",
    myLocation: "המיקום שלי",
    locationDenied: "אין הרשאה למיקום. אפשר/י/ו אותה בהגדרות הדפדפן.",
    locationUnavailable: "לא הצלחנו למצוא את המיקום שלך(ם).",
    layers: "שכבות",
    filtersLabel: "מה להראות במפה",
    filters: {
      shade: "צל",
      parks: "פארקים",
      fountains: "ברזיות",
      benches: "ספסלים",
    },
    legendShade: "רחוב מוצל",
    sheetExpand: "הרחבה",
    sheetCollapse: "צמצום",
    sheetClose: "סגירה",
  },
  home: {
    searchLabel: "חיפוש יעד",
    searchPlaceholder: "לאן?",
    search: "חיפוש",
    profile: "פרופיל ותפריט",
    menu: "תפריט",
    recents: "אחרונים",
    recentsEmpty: "עוד לא [חיפשת|חיפשת|חיפשתם] יעדים.",
    destinationHint: "חפש/י/ו רחוב, ונמצא את הדרך המוצלת ביותר אליו.",
    results: "תוצאות החיפוש",
    searching: "מחפשים…",
    noResults: "לא מצאנו רחוב כזה בערים שבהן יש לנו נתוני צל.",
    freeWalkPill: "או סתם לצאת לסיבוב בצל",
    freeWalkActive: "סיבוב חופשי בצל",
    closeFreeWalk: "סגירת הסיבוב החופשי",
  },
  progress: {
    avatarLabel: "אני: דרגה {level}, {rank}. תפריט והמגדיר שלי",
    rankLine: "דרגה {level} · {rank}",
    toNext: "עוד {count} אימותים לדרגה הבאה: {rank}",
    top: "[הגעת|הגעת|הגעתם] לדרגה הגבוהה ביותר",
    ranks: {
      sprout: "נבט",
      sapling: "שתיל",
      young: "עץ צעיר",
      veteran: "עץ ותיק",
    },
    challengePill: "אתגר החודש: {title} · {done}/{goal}",
    challenges: {
      almondBlossom: {
        short: "שקדיות פורחות",
        title: "עונת השקדייה",
        body: "צלם/י/ו {goal} שקדיות פורחות, גם כאלה שכבר במאגר",
      },
      olive: {
        short: "זיתים בעיר",
        title: "עונת הזית",
        body: "צלם/י/ו {goal} עצי זית, גם כאלה שכבר במאגר",
      },
      jacaranda: {
        short: "ג׳קרנדות פורחות",
        title: "עונת הג׳קרנדה",
        body: "צלם/י/ו {goal} ג׳קרנדות פורחות, גם כאלה שכבר במאגר",
      },
      ficus: {
        short: "פיקוסים מצלים",
        title: "עונת הפיקוס",
        body: "צלם/י/ו {goal} פיקוסים, גם כאלה שכבר במאגר",
      },
      carob: {
        short: "חרובים מבשילים",
        title: "עונת החרוב",
        body: "צלם/י/ו {goal} עצי חרוב, גם כאלה שכבר במאגר",
      },
    },
  },
  report: {
    title: "מה רואים כאן?",
    close: "סגירה",
    kinds: {
      missing_from_map: { title: "עץ שלא מופיע במפה", hint: "" },
      gone: { title: "עץ חסר", hint: "במפה יש עץ, אבל כאן אין" },
      no_shade: {
        title: "אין כאן צל",
        hint: "במפה מסומן מוצל, אבל לא מצאתי עץ או צל",
      },
      damaged: { title: "עץ פגוע", hint: "יישלח לעירייה, לא יוצג במפה" },
    },
    locating: "מאתרים את המיקום שלך(ם)…",
    sent: "תודה! הדיווח נשלח",
    sentDamaged: "תודה! הדיווח יישלח לעירייה",
    noLocation:
      "לא הצלחנו לאתר את המיקום שלך(ם). אפשר/י/ו גישה למיקום ונסה/י/ו שוב.",
    failed: "הדיווח לא נשלח. נסה/י/ו שוב.",
  },
  verify: {
    stop: {
      title: "עץ בדרך",
      body: "כל עץ שמאמתים מדייק את המסלולים המוצלים, גם שלך(ם).",
      newSpecies: "והסוג הזה עוד לא במגדיר שלך(ם).",
      photograph: "לצלם",
      later: "לא עכשיו",
    },
    signInTitle: "כדי לעזור למפה צריך להיכנס",
    signInBody: "הדיווחים והאימותים נשמרים בשם המשתמש הבדוי שלך(ם).",
    signIn: "כניסה",
    side: {
      left: "משמאלך(ם), {distance}",
      right: "מימינך(ם), {distance}",
      ahead: "לפניך(ם), {distance}",
    },
    opposite: "מול בית מספר {number}",
    oppositeOnStreet: "מול בית מספר {number}, {street}",
    reference: "{species}, ככה הוא נראה בדרך כלל",
    capture: {
      wholeTitle: "צלם/י/ו את כל העץ",
      close: "סגירה",
      whole: "כל העץ",
      wholeHint: "הכנס/י/ו את כל העץ למסגרת",
      shutter: "צילום",
      noTree: "אין כאן עץ",
      noCamera: "אין גישה למצלמה. אפשר לצלם או לבחור תמונה במקום.",
      pickPhoto: "צלם/י/ו או בחר/י/ו תמונה",
      uploading: "מעלים את התמונה…",
      uploadFailed: "התמונה לא עלתה. נסה/י/ו שוב.",
      noTreeSaved: "תודה! סימנו שאין כאן עץ",
    },
    checking: {
      title: "בודקים איזה עץ זה…",
      body: "משווים את הצילום לעצים שבמאגר באזור",
    },
    match: {
      question: "זה {species}?",
      example: "דוגמה · {view}",
      views: { whole: "כל העץ", leaf: "עלה", trunk: "גזע", fruit: "פרי" },
      examples: "דוגמאות להשוואה",
      title: "זה אותו עץ?",
      yourPhoto: "הצילום שלך(ם)",
      usually: "ככה הוא נראה בדרך כלל",
      yes: "כן",
      no: "לא",
      notSure: "[לא בטוח|לא בטוחה|לא בטוחים]",
      savedSame: "תודה! {species} נוסף למגדיר שלך(ם)",
      saved: "תודה על הבדיקה",
      failed: "התשובה לא נשמרה. נסה/י/ו שוב.",
      noPhoto: "עוד אין צילום של העץ.",
      retake: "לצלם שוב",
    },
  },
  summary: {
    title: "[הגעת|הגעת|הגעתם] ליעד!",
    distance: "ק״מ",
    steps: "צעדים",
    shade: "בצל",
    trees: {
      one: "[אימתת|אימתת|אימתתם] עץ אחד",
      other: "[אימתת|אימתת|אימתתם] {count} עצים",
    },
    noTrees: "הפעם לא [אימתת|אימתת|אימתתם] עצים",
    toCollection: "למגדיר שלי",
    saving: "שומרים את ההליכה…",
    saveFailed: "לא הצלחנו לשמור את ההליכה.",
    retry: "נסה/י/ו שוב",
    signIn: "היכנס/י/ו כדי לשמור את ההליכה ואת העצים באוסף שלך(ם).",
    empty: "עוד לא [סיימת|סיימת|סיימתם] הליכה. צא/י/ו לדרך, והסיכום יופיע כאן.",
  },
  collection: {
    title: "המגדיר שלי",
    back: "חזרה",
    speciesCount: { one: "סוג אחד", other: "{count} סוגים" },
    streetsCount: {
      one: "[עזרת|עזרת|עזרתם] לאמת עצים ברחוב אחד",
      other: "[עזרת|עזרת|עזרתם] לאמת עצים ב־{count} רחובות",
    },
    empty:
      "עוד לא [אספת|אספת|אספתם] עצים. אמת/י/ו עץ בהליכה הבאה, והוא יופיע כאן.",
    notYet: "עוד לא",
    failed: "לא הצלחנו לטעון את האוסף.",
    retry: "נסה/י/ו שוב",
    found: "{count} מתוך {total} סוגים בעיר",
    foundLabel: "כמה סוגים [מצאת|מצאת|מצאתם]",
    about: "על העץ",
    facts: "נתונים מגניבים",
    yourChecks: "האימותים שלך(ם)",
    yourPhoto: "הצילום שלך(ם) · {date}",
    firstFind: "גילוי ראשון",
    noStreet: "בלי שם רחוב",
    notInGuide:
      "הסוג הזה עוד לא במגדיר שלך(ם). אמת/י/ו עץ כזה בהליכה, והדף שלו ייפתח.",
    page: "{species}: הדף במגדיר",
    species: {
      almond: "שקדייה",
      ficus: "פיקוס",
      olive: "זית",
      carob: "חרוב",
      datePalm: "דקל",
      plane: "דולב",
      jacaranda: "ג׳קרנדה",
      tipu: "טיפואנה",
      chinaberry: "איזדרכת",
      kurrajong: "בקבוקון",
    },
  },
  auth: {
    loading: "רגע...",
    title: "כניסה",
    intro:
      "נכנסים עם מפתח גישה (passkey): טביעת אצבע, זיהוי פנים או קוד המכשיר. בלי סיסמה.",
    emailLabel: "אימייל",
    emailHelp: "משמש רק לשחזור החשבון. לא מוצג לאף אחד.",
    signIn: "כניסה עם מפתח גישה",
    noAccount: "אין לך(ם) חשבון?",
    createAccount: "יצירת חשבון",
    lostPasskey: "[איבדת|איבדת|איבדתם] את מפתח הגישה, או נכנסים ממכשיר חדש?",
    recover: "שחזור דרך האימייל",
    signUpTitle: "יצירת חשבון",
    signUpIntro:
      "נשלח לך(ם) אימייל עם קישור כניסה. האימייל משמש רק לשחזור החשבון, ואף אחד לא יראה אותו.",
    recoverTitle: "שחזור החשבון",
    recoverIntro:
      "נשלח קישור לאימייל של החשבון, ואז [תיצור|תיצרי|תיצרו] מפתח גישה חדש במכשיר הזה.",
    sendCode: "שליחת אימייל",
    codeTitle: "בדוק/י/ו את האימייל",
    codeSent:
      "אם יש חשבון עם הכתובת הזו, שלחנו אליה אימייל. פתח/י/ו את הקישור שבו במכשיר הזה, או הקל(י)ד/י/ו כאן את הקוד אם יש בו קוד.",
    codeLabel: "הקוד מהאימייל (אם יש)",
    verify: "אישור",
    resend: "שליחה מחדש",
    resent: "שלחנו קוד חדש.",
    back: "חזרה",
    usernameTitle: "זה השם שלך(ם)",
    usernameIntro:
      "כך אחרים יראו [אותך|אותך|אתכם] באפליקציה. השם נבחר באקראי כדי לשמור על הפרטיות שלך(ם).",
    usernameLabel: "שם המשתמש שלך(ם)",
    reroll: "שם אחר",
    continue: "המשך",
    passkeyTitle: "יצירת מפתח גישה",
    passkeyIntro:
      "בפעם הבאה [תיכנס|תיכנסי|תיכנסו] עם טביעת אצבע, זיהוי פנים או קוד המכשיר.",
    createPasskey: "יצירת מפתח גישה",
    addPasskey: "הוספת מפתח גישה",
    addPasskeyTitle: "מפתח גישה נוסף",
    addPasskeyIntro:
      "אפשר מפתח גישה בכל מכשיר: הטלפון, המחשב או מפתח אבטחה. כל אחד מהם יכניס [אותך|אותך|אתכם] לאותו חשבון.",
    finishSetup: "השלמת ההרשמה",
    signedInAs: "[מחובר|מחוברת|מחוברים] בתור",
    notSetUpTitle: "Supabase עוד לא מוגדר",
    notSetUpBody:
      "העת(י)ק/י/ו את .env.example ל-.env ומלא/י/ו את הערכים. ההוראות ב-docs/02-supabase-setup.markdown.",
    support: {
      unsupported:
        "הדפדפן הזה לא תומך במפתחות גישה. נסה/י/ו גרסה עדכנית של Chrome, Safari, Edge או Firefox.",
      insecure:
        "מפתחות גישה עובדים רק בחיבור מאובטח (https). פתח/י/ו את האתר בכתובת https.",
    },
    errors: {
      cancelled: "הכניסה בוטלה או שעבר הזמן. נסה/י/ו שוב.",
      alreadyRegistered: "כבר יש מפתח גישה לחשבון הזה במכשיר הזה.",
      unknownPasskey:
        "מפתח הגישה הזה לא מוכר. אולי הוא נמחק? אפשר לשחזר את החשבון עם קוד באימייל.",
      expired: "עבר יותר מדי זמן. נסה/י/ו שוב.",
      verificationFailed:
        "לא הצלחנו לאמת את מפתח הגישה. נסה/י/ו שוב, או נסה/י/ו מנהל סיסמאות אחר.",
      passkeysOff: "הכניסה עם מפתחות גישה כבויה כרגע.",
      wrongSite: "מפתחות הגישה לא מוגדרים לכתובת הזו.",
      badCode: "הקוד שגוי או שפג תוקפו. בקש/י/ו קוד חדש.",
      badEmail: "כתובת האימייל לא תקינה.",
      tooManyTries: "יותר מדי ניסיונות. חכה/י/ו כמה דקות ונסה/י/ו שוב.",
      wrongAccount:
        "מפתח הגישה הזה שייך לחשבון אחר. בחר/י/ו את המפתח של האימייל [שהקלדת|שהקלדת|שהקלדתם].",
      tooManyPasskeys: "יש לחשבון כבר את המספר המרבי של מפתחות גישה.",
      linkFailed: "הקישור פג תוקף או שכבר השתמשו בו. בקש/י/ו חדש.",
      generic: "משהו השתבש. נסה/י/ו שוב.",
    },
  },
  screens: {
    home: {
      title: "בית",
      purpose:
        "מפת הרחובות המוצלים סביבך(ם). מכאן מחפשים יעד או יוצאים להליכה חופשית.",
    },
    walk: {
      title: "כמה ללכת?",
      purpose:
        "בוחרים כמה ללכת, בצעדים, במרחק או בזמן, ומקבלים מסלול מוצל עם משימות בדרך.",
    },
    route: {
      title: "בחירת מסלול",
      purpose: "כמה מסלולים ליעד, לכל אחד זמן ואחוז צל. הכי מוצל מופיע ראשון.",
    },
    navigate: {
      title: "ניווט",
      noRoute: "עוד לא נבחר מסלול. בחר/י/ו יעד במפה.",
    },
    report: {
      title: "מה רואים כאן?",
      purpose: "דיווח בזמן הליכה: עץ שלא מופיע במפה, עץ חסר או עץ פגוע.",
    },
    stop: {
      title: "עצור/י/ו כאן",
      purpose: "עץ בדרך שצריך אימות: מה הוא, איפה הוא ותמונה להשוואה.",
    },
    capture: {
      title: "צילום",
      purpose: "מצלמים את כל העץ, ואחר כך את העלים. אפשר גם לסמן שאין כאן עץ.",
    },
    match: {
      title: "זה אותו עץ?",
      purpose:
        "משווים את הצילום שלך(ם) לתמונה של סוג העץ: כן, לא או [לא בטוח|לא בטוחה|לא בטוחים].",
    },
    summary: {
      title: "[הגעת|הגעת|הגעתם] ליעד!",
      purpose:
        "סיכום ההליכה: מרחק, צעדים, אחוז צל ועצים [שאימתת|שאימתת|שאימתתם].",
    },
    collection: {
      title: "האוסף שלי",
      purpose:
        "סוגי העצים ש[אספת|אספת|אספתם], והרחובות [שעזרת|שעזרת|שעזרתם] לאמת.",
    },
  },
  walk: {
    units: {
      minutes: "זמן",
      meters: "מרחק",
      steps: "צעדים",
    },
    unitGroup: "איך למדוד",
    stepsUnit: "צעדים",
    decrease: "פחות",
    increase: "יותר",
    findRoute: "מצאו לי מסלול",
    question: "כמה זמן או כמה רחוק?",
    startFrom: "מתחילים מ",
    yourLocation: "המיקום שלך(ם)",
  },
  places: {
    change: "שינוי",
    startPlaceholder: "רחוב שממנו מתחילים",
    cancel: "ביטול",
  },
  route: {
    names: {
      shadiest: "המסלול הכי מוצל",
      green: "המסלול הירוק",
      fastest: "המסלול המהיר",
      discovery: "מסלול הגילוי",
    },
    details: {
      joined: "{a} · {b}",
      mostShade: "הכי הרבה צל",
      mostShadeHere: "הכי הרבה צל שיש כאן",
      minutesMore: "{count} דק׳ יותר מהמהיר",
      minutesPlus: "‎+{count} דק׳",
      fastest: "הדרך הקצרה, בלי עיקופים",
      discovery: "סיבוב בכיוון אחר",
    },
    lowShade: "מעט צל באזור",
    destinationHeading: "ליעד",
    toPlace: "אל {name}",
    freeHeading: "הליכה חופשית · סיבוב של {length}",
    goLoop: "יוצאים לסיבוב",
    shadeShare: "{percent} צל",
    trees: "עצים בדרך: {count}",
    options: "אפשרויות מסלול",
    go: "יוצאים",
    locating: "מאתרים את המיקום שלך(ם)…",
    loading: "מחפשים את הצל…",
    outsideArea:
      "מסלולים מוצלים זמינים בינתיים בגבעתיים, ברמת גן, בעכו ובנתניה.",
    error: "לא הצלחנו למצוא מסלול. נסה/י/ו שוב.",
    retry: "נסה/י/ו שוב",
    pilotStart:
      "[אתה|את|אתם] מחוץ לערים שיש לנו בהן נתוני צל, אז ההליכה מתחילה במרכז גבעתיים.",
    noDestination: "בחר/י/ו יעד במפה כדי לראות מסלולים.",
    example: "נסה/י/ו מסלול לדוגמה בגבעתיים",
    map: "מפת המסלולים",
    credits:
      "נתונים: © תורמי OpenStreetMap ‏(ODbL), יער עירוני דיגיטלי (ODbL), CHMv2 © Meta ו-WRI ‏(CC BY 4.0), Copernicus DEM ‏© DLR ו-Airbus ‏(ESA ו-EU)",
  },
  hills: {
    label: "עליות",
    avoid: "פחות עליות",
    seek: "יותר עליות",
    climb: "עלייה {height}",
    descent: "ירידה {height}",
    flat: "כמעט בלי עליות",
  },
};

export type Strings = typeof he;

const ar: Strings = {
  appName: "المسار الأخضر",
  partners: "بالتعاون مع ورشة المعرفة العامة والغابة الحضرية الرقمية",
  language: "اللغة",
  address: {
    label: "صيغة المخاطبة",
    plural: "الجمع",
    feminine: "المؤنث",
    masculine: "المذكر",
  },
  theme: {
    label: "المظهر",
    system: "حسب الجهاز",
    light: "فاتح",
    dark: "داكن",
  },
  nav: {
    map: "الخريطة",
    collection: "دليلي",
    signIn: "تسجيل الدخول",
    signOut: "تسجيل الخروج",
    source: "الشيفرة المصدرية",
    back: "رجوع",
  },
  stub: {
    next: "التالي",
    figma: "المخطط في Figma",
  },
  actions: {
    toDestination: "إلى وجهة",
    freeWalk: "نزهة حرة",
    myCollection: "دليلي",
    findRoute: "ابحث/ي/وا عن مسار",
    setOff: "انطلق/ي/وا",
    stopHere: "توقف/ي/وا هنا",
    report: "إبلاغ",
    finish: "إنهاء",
    backToNavigation: "العودة إلى الملاحة",
    photograph: "صوّر/ي/وا الشجرة",
    skip: "[تخطَّ|تخطّي|تخطّوا]",
    continue: "متابعة",
    backToMap: "العودة إلى الخريطة",
  },
  mobileOnly: {
    title: "الملاحة متاحة على الهاتف",
    body: "الملاحة خطوة بخطوة تعمل على الهاتف فقط. افتح/ي/وا المسار الأخضر في متصفح الهاتف للانطلاق.",
  },
  notFound: {
    title: "الصفحة غير موجودة",
    body: "العنوان الذي تبحث/ين/ون عنه غير موجود.",
  },
  map: {
    label: "خريطة الشوارع المظللة",
    attribution: "مصادر الخريطة",
    zoomIn: "تكبير",
    zoomOut: "تصغير",
    myLocation: "موقعي",
    locationDenied:
      "لا يوجد إذن بالوصول إلى الموقع. [فعّله|فعّليه|فعّلوه] في إعدادات المتصفح.",
    locationUnavailable: "لم نتمكن من تحديد موقعك(م).",
    layers: "الطبقات",
    filtersLabel: "ما يظهر على الخريطة",
    filters: {
      shade: "الظل",
      parks: "الحدائق",
      fountains: "برّادات الماء",
      benches: "المقاعد",
    },
    legendShade: "شارع مظلل",
    sheetExpand: "توسيع",
    sheetCollapse: "تصغير",
    sheetClose: "إغلاق",
  },
  home: {
    searchLabel: "البحث عن وجهة",
    searchPlaceholder: "إلى أين؟",
    search: "بحث",
    profile: "الملف الشخصي والقائمة",
    menu: "القائمة",
    recents: "الأخيرة",
    recentsEmpty: "لم تبحث/ي/وا عن وجهات بعد.",
    destinationHint: "ابحث/ي/وا عن شارع، وسنجد الطريق الأكثر ظلًا إليه.",
    results: "نتائج البحث",
    searching: "نبحث…",
    noResults: "لم نجد شارعًا كهذا في المدن التي لدينا بيانات ظل لها.",
    freeWalkPill: "أو فقط جولة في الظل",
    freeWalkActive: "جولة حرة في الظل",
    closeFreeWalk: "إغلاق الجولة الحرة",
  },
  progress: {
    avatarLabel: "أنا: المستوى {level}، {rank}. القائمة ودليلي",
    rankLine: "المستوى {level} · {rank}",
    toNext: "{count} تحققات أخرى للمستوى التالي: {rank}",
    top: "وصلت(م) إلى أعلى مستوى",
    ranks: {
      sprout: "برعم",
      sapling: "شتلة",
      young: "شجرة فتية",
      veteran: "شجرة معمّرة",
    },
    challengePill: "تحدي الشهر: {title} · {done}/{goal}",
    challenges: {
      almondBlossom: {
        short: "لوز مزهر",
        title: "موسم اللوز",
        body: "صوّر/ي/وا {goal} أشجار لوز مزهرة، حتى الموجودة في القاعدة",
      },
      olive: {
        short: "زيتون في المدينة",
        title: "موسم الزيتون",
        body: "صوّر/ي/وا {goal} أشجار زيتون، حتى الموجودة في القاعدة",
      },
      jacaranda: {
        short: "جاكرندا مزهرة",
        title: "موسم الجاكرندا",
        body: "صوّر/ي/وا {goal} أشجار جاكرندا مزهرة، حتى الموجودة في القاعدة",
      },
      ficus: {
        short: "فيكوس ظليل",
        title: "موسم الفيكوس",
        body: "صوّر/ي/وا {goal} أشجار فيكوس، حتى الموجودة في القاعدة",
      },
      carob: {
        short: "خرّوب ينضج",
        title: "موسم الخرّوب",
        body: "صوّر/ي/وا {goal} أشجار خرّوب، حتى الموجودة في القاعدة",
      },
    },
  },
  report: {
    title: "ماذا [ترى|ترين|ترون] هنا؟",
    close: "إغلاق",
    kinds: {
      missing_from_map: { title: "شجرة غير موجودة على الخريطة", hint: "" },
      gone: { title: "شجرة مفقودة", hint: "على الخريطة شجرة، لكن لا شجرة هنا" },
      no_shade: {
        title: "لا ظل هنا",
        hint: "مُعلَّم مظللًا في الخريطة، لكن لم أجد شجرة أو ظلًا",
      },
      damaged: {
        title: "شجرة متضررة",
        hint: "يُرسل إلى البلدية، ولا يظهر على الخريطة",
      },
    },
    locating: "نحدد موقعك(م)…",
    sent: "شكرًا! أُرسل البلاغ",
    sentDamaged: "شكرًا! سيُرسل البلاغ إلى البلدية",
    noLocation:
      "لم نتمكن من تحديد موقعك(م). اسمح/ي/وا بالوصول إلى الموقع وحاول/ي/وا مرة أخرى.",
    failed: "لم يُرسل البلاغ. حاول/ي/وا مرة أخرى.",
  },
  verify: {
    stop: {
      title: "شجرة على الطريق",
      body: "كل شجرة نتحقق منها تجعل المسارات المظللة أدق، ومساراتك(م) أيضًا.",
      newSpecies: "وهذا النوع ليس في دليلك(م) بعد.",
      photograph: "صوّر/ي/وا",
      later: "ليس الآن",
    },
    signInTitle: "سجّل/ي/وا الدخول لتساعد/ي/وا الخريطة",
    signInBody: "تُحفظ البلاغات والتحققات باسم المستخدم المستعار الخاص بك(م).",
    signIn: "تسجيل الدخول",
    side: {
      left: "على يسارك(م)، {distance}",
      right: "على يمينك(م)، {distance}",
      ahead: "أمامك(م)، {distance}",
    },
    opposite: "مقابل المبنى رقم {number}",
    oppositeOnStreet: "مقابل المبنى رقم {number}، {street}",
    reference: "{species}، هكذا تبدو عادةً",
    capture: {
      wholeTitle: "صوّر/ي/وا الشجرة كلها",
      close: "إغلاق",
      whole: "الشجرة كاملة",
      wholeHint: "أدخل/ي/وا الشجرة كلها في الإطار",
      shutter: "التقاط",
      noTree: "لا توجد شجرة هنا",
      noCamera:
        "لا يمكن الوصول إلى الكاميرا. يمكنك(م) التصوير أو اختيار صورة بدلًا من ذلك.",
      pickPhoto: "صوّر/ي/وا أو [اختر|اختاري|اختاروا] صورة",
      uploading: "نرفع الصورة…",
      uploadFailed: "لم تُرفع الصورة. حاول/ي/وا مرة أخرى.",
      noTreeSaved: "شكرًا! سجّلنا أنه لا توجد شجرة هنا",
    },
    checking: {
      title: "نفحص أي شجرة هذه…",
      body: "نقارن الصورة بالأشجار الموجودة في القاعدة في المنطقة",
    },
    match: {
      question: "هل هذه {species}؟",
      example: "مثال · {view}",
      views: {
        whole: "الشجرة كلها",
        leaf: "ورقة",
        trunk: "جذع",
        fruit: "ثمرة",
      },
      examples: "أمثلة للمقارنة",
      title: "هل هي الشجرة نفسها؟",
      yourPhoto: "صورتك(م)",
      usually: "هكذا تبدو عادةً",
      yes: "نعم",
      no: "لا",
      notSure: "[غير متأكد|غير متأكدة|غير متأكدين]",
      savedSame: "شكرًا! أُضيفت {species} إلى دليلك(م)",
      saved: "شكرًا على التحقق",
      failed: "لم تُحفظ الإجابة. حاول/ي/وا مرة أخرى.",
      noPhoto: "لا توجد صورة للشجرة بعد.",
      retake: "التصوير من جديد",
    },
  },
  summary: {
    title: "وصلت(م) إلى الوجهة!",
    distance: "كم",
    steps: "خطوات",
    shade: "في الظل",
    trees: {
      one: "تحققت(م) من شجرة واحدة",
      other: "الأشجار التي تحققت(م) منها: {count}",
    },
    noTrees: "لم تتحقق/ي/وا من أشجار هذه المرة",
    toCollection: "إلى دليلي",
    saving: "نحفظ النزهة…",
    saveFailed: "لم نتمكن من حفظ النزهة.",
    retry: "حاول/ي/وا مرة أخرى",
    signIn: "سجّل/ي/وا الدخول لحفظ النزهة والأشجار في مجموعتك(م).",
    empty: "لم [تُنهِ|تُنهي|تُنهوا] نزهة بعد. انطلق/ي/وا، وسيظهر الملخص هنا.",
  },
  collection: {
    title: "دليلي",
    back: "رجوع",
    speciesCount: { one: "نوع واحد", other: "الأنواع: {count}" },
    streetsCount: {
      one: "ساعدت(م) في التحقق من الأشجار في شارع واحد",
      other: "الشوارع التي ساعدت(م) فيها: {count}",
    },
    empty:
      "لم تجمع/ي/وا أشجارًا بعد. تحقق/ي/وا من شجرة في نزهتك(م) القادمة وستظهر هنا.",
    notYet: "ليس بعد",
    failed: "لم نتمكن من تحميل المجموعة.",
    retry: "حاول/ي/وا مرة أخرى",
    found: "{count} من {total} نوعًا في المدينة",
    foundLabel: "كم نوعًا وجدت(م)",
    about: "عن الشجرة",
    facts: "معلومات مدهشة",
    yourChecks: "تحققاتك(م)",
    yourPhoto: "صورتك(م) · {date}",
    firstFind: "اكتشاف أول",
    noStreet: "بلا اسم شارع",
    notInGuide:
      "هذا النوع ليس في دليلك(م) بعد. تحقق/ي/وا من شجرة كهذه في نزهة، وستُفتح صفحتها.",
    page: "{species}: الصفحة في الدليل",
    species: {
      almond: "لوز",
      ficus: "فيكس",
      olive: "زيتون",
      carob: "خرّوب",
      datePalm: "نخيل",
      plane: "دُلب",
      jacaranda: "جكرندا",
      tipu: "تيبوانا",
      chinaberry: "زنزلخت",
      kurrajong: "براكيكيتون",
    },
  },
  auth: {
    loading: "لحظة...",
    title: "تسجيل الدخول",
    intro:
      "ادخل/ي/وا بمفتاح مرور (passkey): بصمة الإصبع أو التعرّف على الوجه أو رمز الجهاز. بلا كلمة مرور.",
    emailLabel: "البريد الإلكتروني",
    emailHelp: "يُستخدم فقط لاستعادة الحساب. لا يظهر لأحد.",
    signIn: "الدخول بمفتاح مرور",
    noAccount: "ليس لديك(م) حساب؟",
    createAccount: "إنشاء حساب",
    lostPasskey: "فقدت(م) مفتاح المرور، أو تدخل/ين/ون من جهاز جديد؟",
    recover: "الاستعادة عبر البريد",
    signUpTitle: "إنشاء حساب",
    signUpIntro:
      "سنرسل إليك(م) رسالة فيها رابط للدخول. يُستخدم البريد فقط لاستعادة الحساب، ولن يراه أحد.",
    recoverTitle: "استعادة الحساب",
    recoverIntro:
      "سنرسل رابطًا إلى بريد الحساب، ثم تنشئ/ين/ون مفتاح مرور جديدًا على هذا الجهاز.",
    sendCode: "إرسال الرسالة",
    codeTitle: "تحقّق/ي/وا من بريدك(م)",
    codeSent:
      "إذا كان هناك حساب بهذا العنوان، فقد أرسلنا إليه رسالة. افتح/ي/وا الرابط فيها على هذا الجهاز، أو اكتب/ي/وا الرمز هنا إن وُجد.",
    codeLabel: "الرمز من البريد (إن وُجد)",
    verify: "تأكيد",
    resend: "إعادة الإرسال",
    resent: "أرسلنا رمزًا جديدًا.",
    back: "رجوع",
    usernameTitle: "هذا اسمك(م)",
    usernameIntro:
      "هكذا سيراك(م) الآخرون في التطبيق. اخترنا الاسم عشوائيًا لحماية خصوصيتك(م).",
    usernameLabel: "اسم المستخدم",
    reroll: "اسم آخر",
    continue: "متابعة",
    passkeyTitle: "إنشاء مفتاح مرور",
    passkeyIntro:
      "في المرة القادمة ستدخل/ين/ون ببصمة الإصبع أو التعرّف على الوجه أو رمز الجهاز.",
    createPasskey: "إنشاء مفتاح مرور",
    addPasskey: "إضافة مفتاح مرور",
    addPasskeyTitle: "مفتاح مرور إضافي",
    addPasskeyIntro:
      "يمكنك(م) إضافة مفتاح مرور لكل جهاز: الهاتف أو الحاسوب أو مفتاح أمان. كلٌّ منها يُدخلك(م) إلى الحساب نفسه.",
    finishSetup: "إكمال التسجيل",
    signedInAs: "[متصل|متصلة|متصلون] باسم",
    notSetUpTitle: "لم يتم إعداد Supabase بعد",
    notSetUpBody:
      "انسخ/ي/وا ‎.env.example‎ إلى ‎.env‎ و[املأ|املئي|املؤوا] القيم. التعليمات في docs/02-supabase-setup.markdown.",
    support: {
      unsupported:
        "هذا المتصفح لا يدعم مفاتيح المرور. جرّب/ي/وا إصدارًا حديثًا من Chrome أو Safari أو Edge أو Firefox.",
      insecure:
        "تعمل مفاتيح المرور فقط عبر اتصال آمن (https). افتح/ي/وا الموقع بعنوان https.",
    },
    errors: {
      cancelled: "أُلغي الدخول أو انتهى الوقت. حاول/ي/وا مرة أخرى.",
      alreadyRegistered: "يوجد مفتاح مرور لهذا الحساب على هذا الجهاز بالفعل.",
      unknownPasskey:
        "مفتاح المرور هذا غير معروف. ربما حُذف؟ يمكنك(م) استعادة الحساب برمز عبر البريد.",
      expired: "مرّ وقت طويل. حاول/ي/وا مرة أخرى.",
      verificationFailed:
        "لم نتمكن من التحقق من مفتاح المرور. حاول/ي/وا مرة أخرى، أو جرّب/ي/وا مدير كلمات مرور آخر.",
      passkeysOff: "الدخول بمفاتيح المرور متوقف حاليًا.",
      wrongSite: "مفاتيح المرور غير مُعدّة لهذا العنوان.",
      badCode: "الرمز خاطئ أو انتهت صلاحيته. اطلب/ي/وا رمزًا جديدًا.",
      badEmail: "عنوان البريد الإلكتروني غير صالح.",
      tooManyTries:
        "محاولات كثيرة جدًا. انتظر/ي/وا بضع دقائق ثم حاول/ي/وا مرة أخرى.",
      wrongAccount:
        "مفتاح المرور هذا يخص حسابًا آخر. [اختر|اختاري|اختاروا] مفتاح البريد الذي [كتبته|كتبته|كتبتموه].",
      tooManyPasskeys: "وصل الحساب إلى الحد الأقصى من مفاتيح المرور.",
      linkFailed:
        "انتهت صلاحية الرابط أو سبق استخدامه. اطلب/ي/وا رابطًا جديدًا.",
      generic: "حدث خطأ ما. حاول/ي/وا مرة أخرى.",
    },
  },
  screens: {
    home: {
      title: "الرئيسية",
      purpose:
        "خريطة الشوارع المظللة من حولك(م). من هنا تبحث/ين/ون عن وجهة أو تخرج/ين/ون في نزهة حرة.",
    },
    walk: {
      title: "كم [تريد أن تمشي|تريدين أن تمشي|تريدون أن تمشوا]؟",
      purpose:
        "[اختر|اختاري|اختاروا] مقدار المشي بالخطوات أو المسافة أو الوقت، واحصل/ي/وا على مسار مظلل مع مهام على الطريق.",
    },
    route: {
      title: "اختيار المسار",
      purpose:
        "عدة مسارات إلى وجهتك(م)، لكل منها الوقت ونسبة الظل. الأكثر ظلًا يظهر أولًا.",
    },
    navigate: {
      title: "الملاحة",
      noRoute:
        "لم [تختر|تختاري|تختاروا] مسارًا بعد. [اختر|اختاري|اختاروا] وجهة على الخريطة.",
    },
    report: {
      title: "ماذا [ترى|ترين|ترون] هنا؟",
      purpose:
        "أبلغ/ي/وا أثناء المشي: شجرة غير موجودة على الخريطة، أو شجرة مفقودة، أو شجرة متضررة.",
    },
    stop: {
      title: "توقف/ي/وا هنا",
      purpose:
        "شجرة في طريقك(م) تحتاج إلى تحقق: ما هي، وأين هي، وصورة للمقارنة.",
    },
    capture: {
      title: "التصوير",
      purpose:
        "صوّر/ي/وا الشجرة كاملة ثم أوراقها. يمكنك(م) أيضًا الإشارة إلى عدم وجود شجرة هنا.",
    },
    match: {
      title: "هل هي الشجرة نفسها؟",
      purpose:
        "قارن/ي/وا صورتك(م) بصورة نوع الشجرة: نعم، لا، أو [غير متأكد|غير متأكدة|غير متأكدين].",
    },
    summary: {
      title: "وصلت(م) إلى الوجهة!",
      purpose:
        "ملخص المشي: المسافة والخطوات ونسبة الظل والأشجار التي تحققت(م) منها.",
    },
    collection: {
      title: "مجموعتي",
      purpose:
        "أنواع الأشجار التي [جمعتها|جمعتها|جمعتموها]، والشوارع التي ساعدت(م) في التحقق منها.",
    },
  },
  walk: {
    units: {
      minutes: "الوقت",
      meters: "المسافة",
      steps: "الخطوات",
    },
    unitGroup: "كيف نقيس",
    stepsUnit: "خطوة",
    decrease: "أقل",
    increase: "أكثر",
    findRoute: "ابحثوا لي عن مسار",
    question: "كم من الوقت أو كم من المسافة؟",
    startFrom: "نبدأ من",
    yourLocation: "موقعك(م)",
  },
  places: {
    change: "تغيير",
    startPlaceholder: "الشارع الذي نبدأ منه",
    cancel: "إلغاء",
  },
  route: {
    names: {
      shadiest: "المسار الأكثر ظلًا",
      green: "المسار الأخضر",
      fastest: "المسار الأسرع",
      discovery: "مسار الاكتشاف",
    },
    details: {
      joined: "{a} · {b}",
      mostShade: "أكبر قدر من الظل",
      mostShadeHere: "أكبر قدر من الظل هنا",
      minutesMore: "{count} د أكثر من الأسرع",
      minutesPlus: "‎+{count} د",
      fastest: "الطريق الأقصر، بلا التفافات",
      discovery: "جولة في اتجاه آخر",
    },
    lowShade: "ظل قليل في المنطقة",
    destinationHeading: "إلى الوجهة",
    toPlace: "إلى {name}",
    freeHeading: "مشي حر · جولة {length}",
    goLoop: "ننطلق في الجولة",
    shadeShare: "{percent} ظل",
    trees: "أشجار على الطريق: {count}",
    options: "خيارات المسار",
    go: "انطلق/ي/وا",
    locating: "نحدد موقعك(م)…",
    loading: "نبحث عن الظل…",
    outsideArea:
      "المسارات المظللة متاحة حاليًا في جفعاتايم ورمات غان وعكا ونتانيا.",
    error: "لم نتمكن من إيجاد مسار. حاول/ي/وا مرة أخرى.",
    retry: "حاول/ي/وا مرة أخرى",
    pilotStart:
      "أنت(م) خارج المدن التي لدينا فيها بيانات الظل، لذا يبدأ المشي من مركز جفعاتايم.",
    noDestination: "[اختر|اختاري|اختاروا] وجهة على الخريطة لرؤية المسارات.",
    example: "جرّب/ي/وا مسارًا نموذجيًا في جفعاتايم",
    map: "خريطة المسارات",
    credits:
      "البيانات: © مساهمو OpenStreetMap ‏(ODbL)، الغابة الحضرية الرقمية (ODbL)، CHMv2 © Meta وWRI ‏(CC BY 4.0)، Copernicus DEM ‏© DLR وAirbus ‏(ESA والاتحاد الأوروبي)",
  },
  hills: {
    label: "الصعود",
    avoid: "صعود أقل",
    seek: "صعود أكثر",
    climb: "صعود {height}",
    descent: "نزول {height}",
    flat: "شبه مستوٍ",
  },
};

const en: Strings = {
  appName: "GreenPath",
  partners: "With the Public Knowledge Workshop and the Digital Urban Forest",
  language: "Language",
  address: {
    label: "Address me as",
    plural: "Plural",
    feminine: "Feminine",
    masculine: "Masculine",
  },
  theme: {
    label: "Appearance",
    system: "Match device",
    light: "Light",
    dark: "Dark",
  },
  nav: {
    map: "Map",
    collection: "My guide",
    signIn: "Sign in",
    signOut: "Sign out",
    source: "Source code",
    back: "Back",
  },
  stub: {
    next: "Next",
    figma: "Wireframe in Figma",
  },
  actions: {
    toDestination: "To a destination",
    freeWalk: "Free walk",
    myCollection: "My guide",
    findRoute: "Find a route",
    setOff: "Set off",
    stopHere: "Stop here",
    report: "Report",
    finish: "Finish",
    backToNavigation: "Back to navigation",
    photograph: "Photograph the tree",
    skip: "Skip",
    continue: "Continue",
    backToMap: "Back to the map",
  },
  mobileOnly: {
    title: "Navigation works on your phone",
    body: "Turn-by-turn navigation only works on a phone. Open GreenPath in your phone's browser to set off.",
  },
  notFound: {
    title: "Page not found",
    body: "The address you were looking for does not exist.",
  },
  map: {
    label: "Map of shaded streets",
    attribution: "Map credits",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    myLocation: "My location",
    locationDenied:
      "Location is turned off for this site. Allow it in your browser settings.",
    locationUnavailable: "We could not find your location.",
    layers: "Layers",
    filtersLabel: "What to show on the map",
    filters: {
      shade: "Shade",
      parks: "Parks",
      fountains: "Water fountains",
      benches: "Benches",
    },
    legendShade: "Shaded street",
    sheetExpand: "Expand",
    sheetCollapse: "Collapse",
    sheetClose: "Close",
  },
  home: {
    searchLabel: "Search for a destination",
    searchPlaceholder: "Where to?",
    search: "Search",
    profile: "Profile and menu",
    menu: "Menu",
    recents: "Recents",
    recentsEmpty: "You have not searched for anywhere yet.",
    destinationHint:
      "Search for a street, and we will find the shadiest way there.",
    results: "Search results",
    searching: "Searching…",
    noResults: "No street by that name in the cities we have shade data for.",
    freeWalkPill: "Or just go for a shady loop",
    freeWalkActive: "Free walk in the shade",
    closeFreeWalk: "Close the free walk",
  },
  progress: {
    avatarLabel: "Me: level {level}, {rank}. Menu and my guide",
    rankLine: "Level {level} · {rank}",
    toNext: "{count} more checks to the next level: {rank}",
    top: "You reached the highest level",
    ranks: {
      sprout: "Sprout",
      sapling: "Sapling",
      young: "Young tree",
      veteran: "Old tree",
    },
    challengePill: "This month: {title} · {done}/{goal}",
    challenges: {
      almondBlossom: {
        short: "Almonds in blossom",
        title: "Almond season",
        body: "Photograph {goal} almond trees in blossom, ones already on the map count too",
      },
      olive: {
        short: "Olives in the city",
        title: "Olive season",
        body: "Photograph {goal} olive trees, ones already on the map count too",
      },
      jacaranda: {
        short: "Jacarandas in bloom",
        title: "Jacaranda season",
        body: "Photograph {goal} jacarandas in bloom, ones already on the map count too",
      },
      ficus: {
        short: "Shady figs",
        title: "Fig season",
        body: "Photograph {goal} ficus trees, ones already on the map count too",
      },
      carob: {
        short: "Ripening carobs",
        title: "Carob season",
        body: "Photograph {goal} carob trees, ones already on the map count too",
      },
    },
  },
  report: {
    title: "What do you see here?",
    close: "Close",
    kinds: {
      missing_from_map: { title: "A tree that isn't on the map", hint: "" },
      gone: {
        title: "A missing tree",
        hint: "The map shows a tree, but there isn't one here",
      },
      no_shade: {
        title: "No shade here",
        hint: "The map says shaded, but I found no tree or shade",
      },
      damaged: {
        title: "A damaged tree",
        hint: "Sent to the municipality, not shown on the map",
      },
    },
    locating: "Finding your location…",
    sent: "Thank you! Report sent",
    sentDamaged: "Thank you! It will go to the municipality",
    noLocation:
      "We couldn't find your location. Allow location access and try again.",
    failed: "The report wasn't sent. Please try again.",
  },
  verify: {
    stop: {
      title: "A tree on the way",
      body: "Every tree you check makes the shaded routes more accurate, yours too.",
      newSpecies: "And this kind is not in your guide yet.",
      photograph: "Photograph",
      later: "Not now",
    },
    signInTitle: "Sign in to help the map",
    signInBody:
      "Reports and checks are saved under your pseudonymous username.",
    signIn: "Sign in",
    side: {
      left: "On your left, {distance}",
      right: "On your right, {distance}",
      ahead: "Ahead of you, {distance}",
    },
    opposite: "Opposite number {number}",
    oppositeOnStreet: "Opposite number {number}, {street}",
    reference: "{species}, as it usually looks",
    capture: {
      wholeTitle: "Photograph the whole tree",
      close: "Close",
      whole: "The whole tree",
      wholeHint: "Fit the whole tree in the frame",
      shutter: "Take photo",
      noTree: "There's no tree here",
      noCamera:
        "The camera isn't available. You can take or choose a photo instead.",
      pickPhoto: "Take or choose a photo",
      uploading: "Uploading the photo…",
      uploadFailed: "The photo didn't upload. Please try again.",
      noTreeSaved: "Thank you! We noted there's no tree here",
    },
    checking: {
      title: "Checking which tree this is…",
      body: "Comparing your photo with the trees on the map nearby",
    },
    match: {
      question: "Is this a {species}?",
      example: "Example · {view}",
      views: {
        whole: "Whole tree",
        leaf: "Leaf",
        trunk: "Trunk",
        fruit: "Fruit",
      },
      examples: "Examples to compare",
      title: "Is it the same tree?",
      yourPhoto: "Your photo",
      usually: "How it usually looks",
      yes: "Yes",
      no: "No",
      notSure: "Not sure",
      savedSame: "Thank you! {species} is in your guide",
      saved: "Thanks for checking",
      failed: "Your answer wasn't saved. Please try again.",
      noPhoto: "There's no photo of the tree yet.",
      retake: "Photograph again",
    },
  },
  summary: {
    title: "You made it!",
    distance: "km",
    steps: "steps",
    shade: "in shade",
    trees: { one: "You checked 1 tree", other: "You checked {count} trees" },
    noTrees: "You didn't check any trees this time",
    toCollection: "My guide",
    saving: "Saving your walk…",
    saveFailed: "We couldn't save your walk.",
    retry: "Try again",
    signIn: "Sign in to save the walk and its trees to your collection.",
    empty:
      "You haven't finished a walk yet. Set off, and your summary shows up here.",
  },
  collection: {
    title: "My guide",
    back: "Back",
    speciesCount: { one: "1 type", other: "{count} types" },
    streetsCount: {
      one: "you helped check trees on 1 street",
      other: "you helped check trees on {count} streets",
    },
    empty: "No trees yet. Check a tree on your next walk and it shows up here.",
    notYet: "Not yet",
    failed: "We couldn't load your collection.",
    retry: "Try again",
    found: "{count} of {total} kinds in the city",
    foundLabel: "How many kinds you found",
    about: "About the tree",
    facts: "Cool facts",
    yourChecks: "Your checks",
    yourPhoto: "Your photo · {date}",
    firstFind: "First find",
    noStreet: "No street name",
    notInGuide:
      "This kind is not in your guide yet. Check one on a walk, and its page opens.",
    page: "{species}: its page in the guide",
    species: {
      almond: "Almond",
      ficus: "Ficus",
      olive: "Olive",
      carob: "Carob",
      datePalm: "Date palm",
      plane: "Plane tree",
      jacaranda: "Jacaranda",
      tipu: "Tipu tree",
      chinaberry: "Chinaberry",
      kurrajong: "Kurrajong",
    },
  },
  auth: {
    loading: "One moment...",
    title: "Sign in",
    intro:
      "Sign in with a passkey: your fingerprint, face or device PIN. No password.",
    emailLabel: "Email",
    emailHelp: "Used only to recover your account. Never shown to anyone.",
    signIn: "Sign in with a passkey",
    noAccount: "No account yet?",
    createAccount: "Create an account",
    lostPasskey: "Lost your passkey, or on a new device?",
    recover: "Recover by email",
    signUpTitle: "Create an account",
    signUpIntro:
      "We'll email you a sign-in link. It is used only to recover your account, and nobody will see it.",
    recoverTitle: "Recover your account",
    recoverIntro:
      "We'll email a link to the account's address, then you'll make a new passkey on this device.",
    sendCode: "Send email",
    codeTitle: "Check your email",
    codeSent:
      "If there is an account with that address, we sent it an email. Open the link in it on this device, or type the code here if it has one.",
    codeLabel: "Code from the email (if it has one)",
    verify: "Confirm",
    resend: "Send again",
    resent: "We sent a new code.",
    back: "Back",
    usernameTitle: "This is your name",
    usernameIntro:
      "This is how others see you in the app. It is picked at random to keep you private.",
    usernameLabel: "Your username",
    reroll: "Another name",
    continue: "Continue",
    passkeyTitle: "Create a passkey",
    passkeyIntro:
      "Next time you'll sign in with your fingerprint, face or device PIN.",
    createPasskey: "Create a passkey",
    addPasskey: "Add a passkey",
    addPasskeyTitle: "Another passkey",
    addPasskeyIntro:
      "You can have a passkey on every device: your phone, your computer or a security key. Each one signs in to the same account.",
    finishSetup: "Finish signing up",
    signedInAs: "Signed in as",
    notSetUpTitle: "Supabase is not set up yet",
    notSetUpBody:
      "Copy .env.example to .env and fill in the values. The instructions are in docs/02-supabase-setup.markdown.",
    support: {
      unsupported:
        "This browser does not support passkeys. Try an up-to-date Chrome, Safari, Edge or Firefox.",
      insecure:
        "Passkeys only work over a secure (https) connection. Open the site at its https address.",
    },
    errors: {
      cancelled: "Sign-in was cancelled or timed out. Try again.",
      alreadyRegistered: "This device already has a passkey for this account.",
      unknownPasskey:
        "That passkey isn't recognised. Was it deleted? You can recover your account with an email code.",
      expired: "That took too long. Try again.",
      verificationFailed:
        "We couldn't verify the passkey. Try again, or try a different password manager.",
      passkeysOff: "Passkey sign-in is switched off right now.",
      wrongSite: "Passkeys aren't set up for this address.",
      badCode: "That code is wrong or has expired. Ask for a new one.",
      badEmail: "That email address isn't valid.",
      tooManyTries: "Too many tries. Wait a few minutes and try again.",
      wrongAccount:
        "That passkey belongs to a different account. Pick the one for the email you typed.",
      tooManyPasskeys: "This account already has the most passkeys allowed.",
      linkFailed:
        "That link has expired or was already used. Ask for a new one.",
      generic: "Something went wrong. Try again.",
    },
  },
  screens: {
    home: {
      title: "Home",
      purpose:
        "A map of the shaded streets around you. Search for a destination or head out on a free walk from here.",
    },
    walk: {
      title: "How far to walk?",
      purpose:
        "Choose how far to walk, in steps, distance or time, and get a shaded route with tasks along the way.",
    },
    route: {
      title: "Choose a route",
      purpose:
        "A few routes to your destination, each with its time and share of shade. The shadiest comes first.",
    },
    navigate: {
      title: "Navigation",
      noRoute: "No route chosen yet. Pick a destination on the map.",
    },
    report: {
      title: "What do you see here?",
      purpose:
        "Report while walking: a tree missing from the map, a tree that is gone, or a damaged tree.",
    },
    stop: {
      title: "Stop here",
      purpose:
        "A tree on your way that needs checking: what it is, where it is, and a photo to compare.",
    },
    capture: {
      title: "Photograph",
      purpose:
        "Photograph the whole tree, then its leaves. You can also mark that there is no tree here.",
    },
    match: {
      title: "Is it the same tree?",
      purpose:
        "Compare your photo with a picture of the tree type: yes, no, or not sure.",
    },
    summary: {
      title: "You made it!",
      purpose:
        "Your walk in numbers: distance, steps, share of shade and the trees you checked.",
    },
    collection: {
      title: "My collection",
      purpose:
        "The tree types you have collected, and the streets you helped check.",
    },
  },
  walk: {
    units: {
      minutes: "Time",
      meters: "Distance",
      steps: "Steps",
    },
    unitGroup: "How to measure",
    stepsUnit: "steps",
    decrease: "Less",
    increase: "More",
    findRoute: "Find me a route",
    question: "How long or how far?",
    startFrom: "Starting from",
    yourLocation: "Your location",
  },
  places: {
    change: "Change",
    startPlaceholder: "A street to start from",
    cancel: "Cancel",
  },
  route: {
    names: {
      shadiest: "The shadiest route",
      green: "The green route",
      fastest: "The fastest route",
      discovery: "The discovery route",
    },
    details: {
      joined: "{a} · {b}",
      mostShade: "The most shade",
      mostShadeHere: "The most shade there is here",
      minutesMore: "{count} min more than the fastest",
      minutesPlus: "+{count} min",
      fastest: "The short way, no detours",
      discovery: "A loop in another direction",
    },
    lowShade: "Little shade around here",
    destinationHeading: "To your destination",
    toPlace: "To {name}",
    freeHeading: "Free walk · a {length} loop",
    goLoop: "Start the loop",
    shadeShare: "{percent} shade",
    trees: "Trees on the way: {count}",
    options: "Route options",
    go: "Let's go",
    locating: "Finding where you are…",
    loading: "Looking for shade…",
    outsideArea:
      "Shaded routes are available in Givatayim, Ramat Gan, Akko and Netanya for now.",
    error: "We couldn't find a route. Try again.",
    retry: "Try again",
    pilotStart:
      "You're outside the cities we have shade data for, so the walk starts in central Givatayim.",
    noDestination: "Pick a destination on the map to see routes.",
    example: "Try an example route in Givatayim",
    map: "Route map",
    credits:
      "Data: © OpenStreetMap contributors (ODbL), Digital Urban Forest (ODbL), CHMv2 © Meta and WRI (CC BY 4.0), Copernicus DEM © DLR and Airbus (ESA and EU)",
  },
  hills: {
    label: "Climbs",
    avoid: "Fewer climbs",
    seek: "More climbs",
    climb: "{height} up",
    descent: "{height} down",
    flat: "Almost flat",
  },
};

export const STRINGS: Record<Lang, Strings> = { he, ar, en };
