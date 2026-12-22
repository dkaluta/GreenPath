import { LANG } from "../../lib/config";
import type { Lang } from "../../lib/i18n";

/*
 * A page in the guide for each common street tree (wireframe 644:28561):
 * a few sentences about it and three facts. Keyed by scientific name. Kept
 * apart from strings.ts because it is content, not interface words.
 */

export type SpeciesInfo = {
  about: string;
  facts: { value: string; label: string }[];
  /** What to look for to tell it apart, on the match card (1372:854). */
  marks?: string[];
};

const INFO: Record<string, Record<Lang, SpeciesInfo>> = {
  "Prunus dulcis": {
    he: {
      about:
        "עץ נשיר ממשפחת הוורדים, קרוב של השזיף והאפרסק. הוא פורח עוד לפני שיוצאים העלים, ככה הדבורים מוצאות את הפרחים בקלות. השקד שאוכלים הוא הזרע שבתוך הגלעין.",
      facts: [
        { value: "ינואר", label: "פורחת ראשונה מכל עצי הפרי" },
        { value: "עד 10 מ׳", label: "גובה עץ בוגר" },
        { value: "נשיר", label: "בחורף בלי עלים, ובלי צל" },
      ],
    },
    ar: {
      about:
        "شجرة متساقطة الأوراق من الفصيلة الوردية، قريبة من الخوخ والدرّاق. تزهر قبل أن تخرج أوراقها، فيجد النحل الأزهار بسهولة. اللوز الذي نأكله هو البذرة داخل النواة.",
      facts: [
        { value: "يناير", label: "أول أشجار الفاكهة إزهارًا" },
        { value: "حتى 10 م", label: "ارتفاع الشجرة البالغة" },
        { value: "متساقطة", label: "في الشتاء بلا أوراق وبلا ظل" },
      ],
    },
    en: {
      about:
        "A deciduous tree of the rose family, related to the plum and the peach. It blossoms before its leaves come out, so bees find the flowers easily. The almond we eat is the seed inside the stone.",
      facts: [
        { value: "January", label: "The first fruit tree to blossom" },
        { value: "Up to 10 m", label: "Height of a grown tree" },
        { value: "Deciduous", label: "Bare in winter, so no shade" },
      ],
    },
  },
  "Ficus microcarpa": {
    he: {
      about:
        "עץ ירוק עד מאסיה, מהעצים הנפוצים ברחובות בארץ. הנוף הצפוף שלו נותן את אחד הצללים העמוקים בעיר. מהענפים יורדים שורשי אוויר, ואת הפירות הקטנים מאביקה צרעה זעירה.",
      facts: [
        { value: "ירוק עד", label: "צל כל השנה" },
        { value: "עד 20 מ׳", label: "גובה עץ בוגר" },
        { value: "צרעה אחת", label: "מין צרעה אחד מאביק אותו" },
      ],
      marks: [
        "עלים עבים ומבריקים",
        "שורשי אוויר",
        "פירות קטנים ועגולים",
        "גזע אפור וחלק",
      ],
    },
    ar: {
      about:
        "شجرة دائمة الخضرة من آسيا، من أكثر أشجار الشوارع انتشارًا في البلاد. تاجها الكثيف يعطي من أعمق الظلال في المدينة. تتدلى من أغصانها جذور هوائية، وتلقّح ثمارها الصغيرة دبورة دقيقة.",
      facts: [
        { value: "دائمة الخضرة", label: "ظل طوال السنة" },
        { value: "حتى 20 م", label: "ارتفاع الشجرة البالغة" },
        { value: "دبورة واحدة", label: "نوع واحد من الدبابير يلقّحها" },
      ],
      marks: [
        "أوراق سميكة لامعة",
        "جذور هوائية",
        "ثمار صغيرة مستديرة",
        "جذع رمادي أملس",
      ],
    },
    en: {
      about:
        "An evergreen tree from Asia, one of the most common street trees here. Its dense crown casts some of the deepest shade in the city. Air roots hang from its branches, and a tiny wasp pollinates its small figs.",
      facts: [
        { value: "Evergreen", label: "Shade all year" },
        { value: "Up to 20 m", label: "Height of a grown tree" },
        { value: "One wasp", label: "A single wasp species pollinates it" },
      ],
      marks: [
        "Thick, glossy leaves",
        "Aerial roots",
        "Small round fruit",
        "Smooth grey trunk",
      ],
    },
  },
  "Olea europaea": {
    he: {
      about:
        "עץ ירוק עד שגדל בארץ אלפי שנים. העלים כסופים מלמטה, ומחזירים חלק מהשמש. הזיתים מבשילים בסתיו, ועץ זית יכול לחיות מאות שנים ויותר.",
      facts: [
        { value: "1,000+ שנה", label: "גיל של עצי זית עתיקים" },
        { value: "עד 10 מ׳", label: "גובה עץ בוגר" },
        { value: "סתיו", label: "עונת המסיק" },
      ],
    },
    ar: {
      about:
        "شجرة دائمة الخضرة تنمو في البلاد منذ آلاف السنين. أوراقها فضية من الأسفل وتعكس بعض الشمس. ينضج الزيتون في الخريف، وقد تعيش الشجرة مئات السنين وأكثر.",
      facts: [
        { value: "+1,000 سنة", label: "عمر أشجار الزيتون القديمة" },
        { value: "حتى 10 م", label: "ارتفاع الشجرة البالغة" },
        { value: "الخريف", label: "موسم القطاف" },
      ],
    },
    en: {
      about:
        "An evergreen that has grown here for thousands of years. Its leaves are silver underneath and reflect some of the sun. Olives ripen in autumn, and an olive tree can live for centuries and more.",
      facts: [
        { value: "1,000+ years", label: "Age of ancient olive trees" },
        { value: "Up to 10 m", label: "Height of a grown tree" },
        { value: "Autumn", label: "Harvest season" },
      ],
    },
  },
  "Ceratonia siliqua": {
    he: {
      about:
        "עץ ירוק עד, בן בית בארץ ישראל, עם נוף רחב ועגול. התרמילים מבשילים לחומים ומתוקים. יש עצים זכריים ועצים נקביים, ורק לנקביים יש תרמילים.",
      facts: [
        { value: "קרט", label: "יחידת המשקל קרויה על שם הזרע" },
        { value: "עד 15 מ׳", label: "גובה עץ בוגר" },
        { value: "ירוק עד", label: "צל כל השנה" },
      ],
    },
    ar: {
      about:
        "شجرة دائمة الخضرة أصيلة في البلاد، بتاج عريض ومستدير. تنضج قرونها بنية وحلوة. هناك أشجار ذكور وأشجار إناث، والقرون على الإناث فقط.",
      facts: [
        { value: "القيراط", label: "وحدة الوزن سُمّيت على اسم البذرة" },
        { value: "حتى 15 م", label: "ارتفاع الشجرة البالغة" },
        { value: "دائمة الخضرة", label: "ظل طوال السنة" },
      ],
    },
    en: {
      about:
        "An evergreen native to the land, with a wide, round crown. Its pods ripen brown and sweet. There are male and female trees, and only the females bear pods.",
      facts: [
        { value: "Carat", label: "The unit of weight is named after its seed" },
        { value: "Up to 15 m", label: "Height of a grown tree" },
        { value: "Evergreen", label: "Shade all year" },
      ],
    },
  },
  "Phoenix dactylifera": {
    he: {
      about:
        "דקל התמר, צמח עתיק במזרח התיכון. בוטנית הוא קרוב יותר לדשא מאשר לעצים, ואין לו טבעות שנתיות. בגלל הנוף הצר שלו הוא נותן מעט צל.",
      facts: [
        { value: "עד 25 מ׳", label: "גובה דקל בוגר" },
        { value: "זכר ונקבה", label: "רק לנקבה יש תמרים" },
        { value: "מעט צל", label: "נוף צר בראש הגזע" },
      ],
    },
    ar: {
      about:
        "نخلة التمر، نبتة قديمة في الشرق الأوسط. هي نباتيًا أقرب إلى العشب منها إلى الأشجار، وليس لها حلقات سنوية. تاجها الضيق يعطي ظلًا قليلًا.",
      facts: [
        { value: "حتى 25 م", label: "ارتفاع النخلة البالغة" },
        { value: "ذكر وأنثى", label: "التمر على الأنثى فقط" },
        { value: "ظل قليل", label: "تاج ضيق في أعلى الجذع" },
      ],
    },
    en: {
      about:
        "The date palm, an ancient plant of the Middle East. Botanically it is closer to grass than to trees, and has no growth rings. Its narrow crown gives little shade.",
      facts: [
        { value: "Up to 25 m", label: "Height of a grown palm" },
        { value: "Male and female", label: "Only females bear dates" },
        { value: "Little shade", label: "A narrow crown on top of the trunk" },
      ],
    },
  },
  "Platanus orientalis": {
    he: {
      about:
        "עץ נשיר שגדל בטבע לאורך נחלים בצפון הארץ. הקליפה מתקלפת בטלאים ומשאירה גזע מנומר. בקיץ הוא נותן צל רחב, ובחורף הוא עומד בלי עלים.",
      facts: [
        { value: "עד 30 מ׳", label: "גובה עץ בוגר" },
        { value: "נשיר", label: "בחורף בלי עלים, ובלי צל" },
        { value: "גזע מנומר", label: "הקליפה מתחלפת בטלאים" },
      ],
    },
    ar: {
      about:
        "شجرة متساقطة الأوراق تنمو برّيًا على ضفاف الجداول في شمال البلاد. يتقشّر لحاؤها رقعًا فيبقى الجذع مرقّطًا. تعطي ظلًا عريضًا في الصيف، وتقف بلا أوراق في الشتاء.",
      facts: [
        { value: "حتى 30 م", label: "ارتفاع الشجرة البالغة" },
        { value: "متساقطة", label: "في الشتاء بلا أوراق وبلا ظل" },
        { value: "جذع مرقّط", label: "يتجدد اللحاء رقعًا" },
      ],
    },
    en: {
      about:
        "A deciduous tree that grows wild along streams in the north of the country. Its bark peels in patches, leaving a mottled trunk. It casts wide shade in summer and stands bare in winter.",
      facts: [
        { value: "Up to 30 m", label: "Height of a grown tree" },
        { value: "Deciduous", label: "Bare in winter, so no shade" },
        { value: "Mottled trunk", label: "The bark renews in patches" },
      ],
    },
  },
  "Jacaranda mimosifolia": {
    he: {
      about:
        "עץ מדרום אמריקה עם עלים מנוצים כמו של שרך. בסוף האביב הוא מתכסה בפריחה סגולה, והמדרכה מתחתיו נצבעת. בחורף הוא משיר חלק מהעלים.",
      facts: [
        { value: "מאי–יוני", label: "עונת הפריחה הסגולה" },
        { value: "עד 15 מ׳", label: "גובה עץ בוגר" },
        { value: "דרום אמריקה", label: "מכאן הוא הגיע" },
      ],
    },
    ar: {
      about:
        "شجرة من أمريكا الجنوبية بأوراق ريشية تشبه السرخس. في آخر الربيع تكتسي بأزهار بنفسجية ويتلوّن الرصيف تحتها. في الشتاء تُسقط بعض أوراقها.",
      facts: [
        { value: "مايو–يونيو", label: "موسم الإزهار البنفسجي" },
        { value: "حتى 15 م", label: "ارتفاع الشجرة البالغة" },
        { value: "أمريكا الجنوبية", label: "من هناك جاءت" },
      ],
    },
    en: {
      about:
        "A tree from South America with feathery, fern-like leaves. In late spring it is covered in purple flowers, and the pavement under it turns purple too. It drops some of its leaves in winter.",
      facts: [
        { value: "May–June", label: "Purple blossom season" },
        { value: "Up to 15 m", label: "Height of a grown tree" },
        { value: "South America", label: "Where it came from" },
      ],
    },
  },
  "Tipuana tipu": {
    he: {
      about:
        "עץ צל גדול מדרום אמריקה, עם נוף רחב ושטוח. באביב הוא פורח בצהוב. הזרעים מכונפים ומסתובבים כמו מדחף כשהם נופלים.",
      facts: [
        { value: "עד 25 מ׳", label: "גובה עץ בוגר" },
        { value: "צהוב", label: "פריחת האביב" },
        { value: "מדחף", label: "הזרע המכונף מסתובב בנפילה" },
      ],
    },
    ar: {
      about:
        "شجرة ظل كبيرة من أمريكا الجنوبية بتاج عريض ومسطّح. تزهر بالأصفر في الربيع. بذورها مجنّحة وتدور كالمروحة حين تسقط.",
      facts: [
        { value: "حتى 25 م", label: "ارتفاع الشجرة البالغة" },
        { value: "أصفر", label: "إزهار الربيع" },
        { value: "مروحة", label: "البذرة المجنّحة تدور حين تسقط" },
      ],
    },
    en: {
      about:
        "A big shade tree from South America, with a wide, flat crown. It blossoms yellow in spring. Its winged seeds spin like propellers as they fall.",
      facts: [
        { value: "Up to 25 m", label: "Height of a grown tree" },
        { value: "Yellow", label: "Spring blossom" },
        { value: "Propeller", label: "The winged seed spins as it falls" },
      ],
    },
  },
  "Melia azedarach": {
    he: {
      about:
        "עץ נשיר עם פריחה סגולה-לבנה וריחנית באביב. בחורף נשארים עליו אשכולות של פירות צהובים. הפירות רעילים לבני אדם, אבל ציפורים אוכלות אותם.",
      facts: [
        { value: "אפריל", label: "פריחה ריחנית" },
        { value: "עד 12 מ׳", label: "גובה עץ בוגר" },
        { value: "נשיר", label: "בחורף בלי עלים, ובלי צל" },
      ],
    },
    ar: {
      about:
        "شجرة متساقطة الأوراق بأزهار بنفسجية بيضاء عطرة في الربيع. في الشتاء تبقى عليها عناقيد ثمار صفراء. الثمار سامة للإنسان، لكن الطيور تأكلها.",
      facts: [
        { value: "أبريل", label: "إزهار عطر" },
        { value: "حتى 12 م", label: "ارتفاع الشجرة البالغة" },
        { value: "متساقطة", label: "في الشتاء بلا أوراق وبلا ظل" },
      ],
    },
    en: {
      about:
        "A deciduous tree with fragrant lilac-white flowers in spring. In winter, bunches of yellow berries stay on it. The berries are poisonous to people, but birds eat them.",
      facts: [
        { value: "April", label: "Fragrant blossom" },
        { value: "Up to 12 m", label: "Height of a grown tree" },
        { value: "Deciduous", label: "Bare in winter, so no shade" },
      ],
    },
  },
  "Brachychiton populneus": {
    he: {
      about:
        "עץ מאוסטרליה שהגזע שלו מתעבה בבסיס כמו בקבוק ואוגר בו מים. הוא עמיד ליובש. התרמילים שלו בצורת סירה קטנה.",
      facts: [
        { value: "בקבוק", label: "הגזע אוגר מים" },
        { value: "עד 15 מ׳", label: "גובה עץ בוגר" },
        { value: "אוסטרליה", label: "מכאן הוא הגיע" },
      ],
    },
    ar: {
      about:
        "شجرة من أستراليا يتضخّم جذعها عند القاعدة كالزجاجة ويخزّن الماء. تتحمّل الجفاف. قرونها على شكل قارب صغير.",
      facts: [
        { value: "زجاجة", label: "الجذع يخزّن الماء" },
        { value: "حتى 15 م", label: "ارتفاع الشجرة البالغة" },
        { value: "أستراليا", label: "من هناك جاءت" },
      ],
    },
    en: {
      about:
        "A tree from Australia whose trunk swells at the base like a bottle and stores water. It copes well with drought. Its seed pods are shaped like little boats.",
      facts: [
        { value: "Bottle", label: "The trunk stores water" },
        { value: "Up to 15 m", label: "Height of a grown tree" },
        { value: "Australia", label: "Where it came from" },
      ],
    },
  },
};

/** A species' page content in the current language, by genus if need be. */
export function speciesInfo(scientific: string): SpeciesInfo | null {
  const exact = INFO[scientific];
  if (exact) return exact[LANG];
  const genus = scientific.split(" ")[0]?.toLowerCase();
  const key = Object.keys(INFO).find(
    (name) => name.split(" ")[0]?.toLowerCase() === genus,
  );
  return key ? INFO[key][LANG] : null;
}
