import { LANG } from "../../lib/config";
import type { Lang } from "../../lib/i18n";
import type { TreeKind } from "./kinds";

/*
 * How to know each kind of tree and where to look for one, for the kinds a
 * person has not found yet (Figma 1841:3355). Kept apart from strings.ts
 * because it is content, not interface words, as speciesInfo.ts is.
 */

type Guide = { how: string; where: string };

const GUIDE: Record<TreeKind, Record<Lang, Guide>> = {
  broad: {
    he: {
      how: "עלים רחבים וכתר צפוף ורחב, כמו של פיקוס או דולב.",
      where: "בשדרות וברחובות ותיקים",
    },
    ar: {
      how: "أوراق عريضة وتاج كثيف وواسع، مثل الفيكس والدلب.",
      where: "في الجادات والشوارع القديمة",
    },
    en: {
      how: "Broad leaves and a wide, dense crown, like a ficus or a plane tree.",
      where: "Along boulevards and older streets",
    },
  },
  flowering: {
    he: {
      how: "בעונה, כתר שלם של פרחים: ג׳קרנדה, למשל, נצבעת בסגול.",
      where: "ברחובות שקטים ובגינות",
    },
    ar: {
      how: "في موسمها يكتسي التاج كله بالأزهار: الجاكرندا مثلًا تصبح بنفسجية.",
      where: "في الشوارع الهادئة والحدائق",
    },
    en: {
      how: "In season the whole crown is flowers: a jacaranda, for one, turns purple.",
      where: "On quiet streets and in gardens",
    },
  },
  columnar: {
    he: {
      how: "צר וגבוה כמו עמוד, עם ענפים צמודים לגזע. כמו ברוש.",
      where: "בשולי פארקים וליד גדרות",
    },
    ar: {
      how: "ضيقة وعالية كالعمود، وأغصانها ملاصقة للجذع. مثل السرو.",
      where: "على أطراف الحدائق العامة وبجانب الأسوار",
    },
    en: {
      how: "Narrow and tall like a column, its branches close to the trunk. A cypress, for one.",
      where: "At the edges of parks and by fences",
    },
  },
  fruit: {
    he: {
      how: "אצל הזית: עלים צרים, ירוקים מלמעלה וכסופים מלמטה, וגזע מפותל.",
      where: "בכיכרות ובגינות ציבוריות",
    },
    ar: {
      how: "عند الزيتون: أوراق ضيقة، خضراء من فوق وفضية من تحت، وجذع ملتوٍ.",
      where: "في الساحات والحدائق العامة",
    },
    en: {
      how: "On an olive: narrow leaves, green above and silver below, and a twisted trunk.",
      where: "In squares and public gardens",
    },
  },
  pine: {
    he: {
      how: "מחטים במקום עלים, ואצטרובלים על הענפים או על הקרקע.",
      where: "בפארקים ובחורשות",
    },
    ar: {
      how: "إبر بدل الأوراق، وأكواز على الأغصان أو على الأرض.",
      where: "في الحدائق العامة والأحراش",
    },
    en: {
      how: "Needles instead of leaves, and cones on the branches or on the ground.",
      where: "In parks and small woods",
    },
  },
  palm: {
    he: {
      how: "גזע אחד בלי ענפים, ובראשו צרור של עלים ארוכים.",
      where: "בשדרות ולאורך החוף",
    },
    ar: {
      how: "جذع واحد بلا أغصان، وفي أعلاه حزمة من الأوراق الطويلة.",
      where: "في الجادات وعلى طول الشاطئ",
    },
    en: {
      how: "A single trunk with no branches, and a tuft of long leaves at the top.",
      where: "Along boulevards and by the sea",
    },
  },
  eucalyptus: {
    he: {
      how: "גזע חלק ובהיר שהקליפה שלו מתקלפת, ועלים ארוכים עם ריח חזק.",
      where: "בפארקים ולאורך נחלים",
    },
    ar: {
      how: "جذع أملس فاتح يتقشّر لحاؤه، وأوراق طويلة ذات رائحة قوية.",
      where: "في الحدائق العامة وعلى ضفاف الأودية",
    },
    en: {
      how: "A smooth, pale trunk with peeling bark, and long leaves with a strong smell.",
      where: "In parks and along streams",
    },
  },
  weeping: {
    he: {
      how: "ענפים דקים שנופלים כלפי מטה, כמו וילון.",
      where: "בגינות וליד מים",
    },
    ar: {
      how: "أغصان رفيعة تتدلى إلى الأسفل كالستارة.",
      where: "في الحدائق وبجانب الماء",
    },
    en: {
      how: "Thin branches that hang down like a curtain.",
      where: "In gardens and by water",
    },
  },
  other: {
    he: {
      how: "עץ שלא דומה לאף אחד מהסוגים האחרים.",
      where: "בכל מקום: שווה להרים את הראש",
    },
    ar: {
      how: "شجرة لا تشبه أيًّا من الأنواع الأخرى.",
      where: "في كل مكان: يكفي النظر إلى الأعلى",
    },
    en: {
      how: "A tree that looks like none of the other kinds.",
      where: "Anywhere: it pays to look up",
    },
  },
};

export function kindGuide(kind: TreeKind): Guide {
  return GUIDE[kind][LANG];
}

/** A species of the kind that has a page in the guide, if one does. */
export const KIND_PAGE: Partial<Record<TreeKind, string>> = {
  broad: "Ficus microcarpa",
  flowering: "Jacaranda mimosifolia",
  fruit: "Olea europaea",
  palm: "Phoenix dactylifera",
};
