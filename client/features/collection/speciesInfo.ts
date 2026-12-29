import { LANG } from "../../lib/config";
import type { Lang } from "../../lib/i18n";
import { guideName } from "./speciesFacts";

/*
 * The words of each common street tree's page (Figma 1938:2476): how to
 * tell it, when it blooms and where it comes from. Keyed by scientific
 * name. Kept apart from strings.ts because it is content, not interface
 * words. The months and origins are speciesFacts.ts's, with their sources
 * in docs/14-tree-facts.markdown.
 */

export type SpeciesInfo = {
  how: string;
  /**
   * Null when no source says when it blooms here. Without months in
   * speciesFacts.ts, a source gave only the season.
   */
  bloom: string | null;
  origin: string;
};

const INFO: Record<string, Record<Lang, SpeciesInfo>> = {
  "Prunus dulcis": {
    he: {
      how: "עץ נמוך יחסית, שפורח בלבן או בוורוד עוד לפני שיוצאים העלים. בחורף הוא עומד בלי עלים.",
      bloom: "השקדייה פורחת מינואר עד מרץ.",
      origin: "מקורו של השקד התרבותי באזור הקווקז.",
    },
    ar: {
      how: "شجرة منخفضة نسبيًا، تزهر بالأبيض أو الوردي قبل أن تخرج أوراقها. في الشتاء تقف بلا أوراق.",
      bloom: "يزهر اللوز من يناير حتى مارس.",
      origin: "أصل اللوز المزروع من منطقة القوقاز.",
    },
    en: {
      how: "A fairly low tree that blossoms white or pink before its leaves come out. In winter it stands bare.",
      bloom: "The almond blossoms from January to March.",
      origin: "The cultivated almond comes from the Caucasus.",
    },
  },
  "Ficus microcarpa": {
    he: {
      how: "עלים עבים ומבריקים, גזע אפור וחלק, ושורשי אוויר שיורדים מהענפים.",
      bloom: "הפרחים של הפיקוס לא בולטים, אז לא רואים אותו פורח.",
      origin: "מקורו באסיה הטרופית והסובטרופית, עד מערב האוקיינוס השקט.",
    },
    ar: {
      how: "أوراق سميكة لامعة، جذع رمادي أملس، وجذور هوائية تتدلى من الأغصان.",
      bloom: "أزهار الفيكس غير بارزة، لذلك لا نراه مزهرًا.",
      origin: "أصله من آسيا الاستوائية وشبه الاستوائية، حتى غرب المحيط الهادئ.",
    },
    en: {
      how: "Thick, glossy leaves, a smooth grey trunk, and aerial roots hanging from the branches.",
      bloom: "A ficus has inconspicuous flowers, so you won't see it bloom.",
      origin:
        "It comes from tropical and subtropical Asia, as far as the western Pacific.",
    },
  },
  "Olea europaea": {
    he: {
      how: "עלים צרים, ירוקים מלמעלה וכסופים מלמטה, וגזע מפותל. ירוק כל השנה.",
      bloom: "הזית פורח באפריל ובמאי, בפרחים קטנים בגוון לבן-צהבהב.",
      origin: "הוא גדל בטבע באפריקה, סביב הים התיכון ומזרחה עד סין.",
    },
    ar: {
      how: "أوراق ضيقة، خضراء من فوق وفضية من تحت، وجذع ملتوٍ. دائمة الخضرة.",
      bloom: "يزهر الزيتون في أبريل ومايو، بأزهار صغيرة بيضاء مصفرّة.",
      origin: "ينمو برّيًا في أفريقيا وحول البحر المتوسط، وشرقًا حتى الصين.",
    },
    en: {
      how: "Narrow leaves, green above and silver below, and a twisted trunk. Green all year.",
      bloom:
        "The olive blooms in April and May, with small yellowish-white flowers.",
      origin:
        "It grows wild in Africa, around the Mediterranean and east as far as China.",
    },
  },
  "Ceratonia siliqua": {
    he: {
      how: "כתר רחב ועגול, ירוק כל השנה. על העצים הנקביים תלויים תרמילים חומים.",
      bloom: "החרוב פורח מאוגוסט עד נובמבר, בעיקר בסתיו.",
      origin: "הוא גדל בטבע סביב הים התיכון, גם בישראל, ועד איראן.",
    },
    ar: {
      how: "تاج عريض ومستدير، أخضر طوال السنة. على الأشجار الإناث قرون بنية متدلية.",
      bloom: "يزهر الخرّوب من أغسطس حتى نوفمبر، وخاصةً في الخريف.",
      origin: "ينمو برّيًا حول البحر المتوسط، وفي إسرائيل أيضًا، وحتى إيران.",
    },
    en: {
      how: "A wide, round crown, green all year. Brown pods hang from the female trees.",
      bloom: "The carob blooms from August to November, mostly in autumn.",
      origin:
        "It grows wild around the Mediterranean, Israel included, and as far as Iran.",
    },
  },
  "Phoenix dactylifera": {
    he: {
      how: "גזע אחד גבוה בלי ענפים, ובראשו עלים ארוכים. על הנקבות גדלים תמרים.",
      bloom: "דקל התמר פורח מסוף מרץ עד תחילת יוני.",
      origin: "מקורו באזור שבין חצי האי ערב לדרום פקיסטן.",
    },
    ar: {
      how: "جذع واحد عالٍ بلا أغصان، وفي أعلاه أوراق طويلة. التمر على الإناث.",
      bloom: "تزهر نخلة التمر من أواخر مارس حتى أوائل يونيو.",
      origin: "أصلها من المنطقة بين شبه الجزيرة العربية وجنوب باكستان.",
    },
    en: {
      how: "One tall trunk with no branches, and long leaves at the top. Dates grow on the females.",
      bloom: "The date palm blooms from the end of March to early June.",
      origin:
        "It comes from the lands between the Arabian Peninsula and southern Pakistan.",
    },
  },
  "Platanus orientalis": {
    he: {
      how: "הקליפה מתקלפת בטלאים ומשאירה גזע מנומר. בחורף הוא עומד בלי עלים.",
      bloom:
        "הדולב פורח באפריל ובמאי, לפני שיוצאים העלים. הפרחים ירקרקים ולא בולטים.",
      origin:
        "הוא גדל בטבע ממזרח הים התיכון ועד איראן. בישראל הוא נדיר בטבע, וגדל לאורך נחלים בגליל.",
    },
    ar: {
      how: "يتقشّر لحاؤه رقعًا فيبقى الجذع مرقّطًا. في الشتاء يقف بلا أوراق.",
      bloom:
        "يزهر الدُلب في أبريل ومايو، قبل أن تخرج الأوراق. أزهاره مخضرّة وغير بارزة.",
      origin:
        "ينمو برّيًا من شرق البحر المتوسط حتى إيران. في إسرائيل هو نادر في الطبيعة، وينمو على ضفاف الجداول في الجليل.",
    },
    en: {
      how: "Its bark peels in patches, leaving a mottled trunk. In winter it stands bare.",
      bloom:
        "The plane tree blooms in April and May, before its leaves come out. The flowers are greenish and easy to miss.",
      origin:
        "It grows wild from the eastern Mediterranean to Iran. In Israel it is rare in the wild, along streams in the Galilee.",
    },
  },
  "Jacaranda mimosifolia": {
    he: {
      how: "עלים מנוצים ועדינים כמו של שרך, ופרחים בצורת פעמון בגוון סגול.",
      bloom:
        "באפריל ובמאי היא מתכסה בפריחה סגולה, שנושרת וצובעת את המדרכה. בספטמבר חלק מהעצים פורחים שוב, פחות.",
      origin: "מקורה בדרום אמריקה: בבוליביה, בפרגוואי ובצפון-מערב ארגנטינה.",
    },
    ar: {
      how: "أوراق ريشية ناعمة تشبه السرخس، وأزهار بنفسجية على شكل جرس.",
      bloom:
        "في أبريل ومايو تكتسي بأزهار بنفسجية تتساقط وتلوّن الرصيف. وفي سبتمبر يزهر بعضها مرة أخرى، بشكل أقل.",
      origin:
        "أصلها من أمريكا الجنوبية: بوليفيا وباراغواي وشمال غرب الأرجنتين.",
    },
    en: {
      how: "Fine, feathery leaves like a fern's, and purple, bell-shaped flowers.",
      bloom:
        "In April and May it is covered in purple flowers, which fall and colour the pavement. In September some trees bloom again, more lightly.",
      origin:
        "It comes from South America: Bolivia, Paraguay and north-western Argentina.",
    },
  },
  "Tipuana tipu": {
    he: {
      how: "עץ גדול עם כתר רחב, פרחים צהובים וזרעים עם כנף, שמסתובבים כשהם נופלים.",
      bloom: "הטיפואנה פורחת בצהוב בתחילת הקיץ, במאי וביוני.",
      origin:
        "מקורה בדרום אמריקה: בבוליביה, בדרום ברזיל, באורוגוואי ובצפון ארגנטינה.",
    },
    ar: {
      how: "شجرة كبيرة بتاج عريض وأزهار صفراء وبذور مجنّحة تدور حين تسقط.",
      bloom: "تزهر التيبوانا بالأصفر في بداية الصيف، في مايو ويونيو.",
      origin:
        "أصلها من أمريكا الجنوبية: بوليفيا وجنوب البرازيل وأوروغواي وشمال الأرجنتين.",
    },
    en: {
      how: "A big tree with a wide crown, yellow flowers, and winged seeds that spin as they fall.",
      bloom: "The tipu tree blooms yellow in early summer, in May and June.",
      origin:
        "It comes from South America: Bolivia, southern Brazil, Uruguay and northern Argentina.",
    },
  },
  "Melia azedarach": {
    he: {
      how: "אשכולות של פרחים בסגול בהיר עם ריח נעים, ובחורף פירות צהובים על ענפים בלי עלים. הפירות רעילים.",
      bloom: "האיזדרכת פורחת באפריל ובמאי.",
      origin: "היא גדלה בטבע מדרום אסיה ועד צפון אוסטרליה ומזרחה.",
    },
    ar: {
      how: "عناقيد أزهار بنفسجية فاتحة طيبة الرائحة، وفي الشتاء ثمار صفراء على أغصان بلا أوراق. الثمار سامة.",
      bloom: "يزهر الزنزلخت في أبريل ومايو.",
      origin: "ينمو برّيًا من جنوب آسيا حتى شمال أستراليا وشرقها.",
    },
    en: {
      how: "Bunches of pale purple, sweet-smelling flowers, and in winter yellow berries on bare branches. The berries are poisonous.",
      bloom: "The chinaberry blooms in April and May.",
      origin:
        "It grows wild from southern Asia to northern and eastern Australia.",
    },
  },
  "Brachychiton populneus": {
    he: {
      how: "גזע אפור ועבה, שבעצים צעירים נראה כמו בקבוק. התרמילים בצורת סירה קטנה.",
      bloom:
        "הבקבוקון פורח בסוף האביב, בפרחים קטנים בגוון צהוב-ירקרק שקל לפספס.",
      origin: "מקורו במזרח אוסטרליה.",
    },
    ar: {
      how: "جذع رمادي سميك، يشبه الزجاجة في الأشجار الصغيرة. القرون على شكل قارب صغير.",
      bloom:
        "يزهر البراكيكيتون في أواخر الربيع، بأزهار صغيرة صفراء مخضرّة يسهل ألا نلاحظها.",
      origin: "أصله من شرق أستراليا.",
    },
    en: {
      how: "A thick grey trunk, bottle-shaped in young trees. The pods are shaped like little boats.",
      bloom:
        "The kurrajong blooms in late spring, with small yellowish-green flowers that are easy to miss.",
      origin: "It comes from eastern Australia.",
    },
  },
};

/** A species' words in the current language, if the guide has it. */
export function speciesInfo(scientific: string): SpeciesInfo | null {
  return INFO[guideName(scientific)]?.[LANG] ?? null;
}

/** What to look for to tell a ficus apart, on the match card (1372:854). */
const FICUS_MARKS: Record<Lang, string[]> = {
  he: [
    "עלים עבים ומבריקים",
    "שורשי אוויר",
    "פירות קטנים ועגולים",
    "גזע אפור וחלק",
  ],
  ar: [
    "أوراق سميكة لامعة",
    "جذور هوائية",
    "ثمار صغيرة مستديرة",
    "جذع رمادي أملس",
  ],
  en: [
    "Thick, glossy leaves",
    "Aerial roots",
    "Small round fruit",
    "Smooth grey trunk",
  ],
};

export function speciesMarks(scientific: string): string[] {
  return scientific.split(" ")[0]?.toLowerCase() === "ficus"
    ? FICUS_MARKS[LANG]
    : [];
}
