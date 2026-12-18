import type { AreaChallenges } from "@shared/schemas/areaChallenge";
import type { Strings } from "../../lib/i18n/strings";

/*
 * The words of an area's challenges (shared/schemas/areaChallenge.ts), for
 * the web's walk setup and the phone's. No browser code; numbers come in
 * through Intl in the language.
 */

export type AreaWords = {
  title: string;
  body: string;
  items: {
    key: AreaChallenges["challenges"][number]["key"];
    title: string;
    body: string;
    progress: string;
    done: number;
    goal: number;
  }[];
};

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);

/** Null where the area still has trees waiting, or nothing to offer. */
export function areaWords(
  area: AreaChallenges,
  t: Strings,
  lang: string,
): AreaWords | null {
  if (!area.mapped || area.challenges.length === 0) return null;
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(lang, {
    style: "percent",
    maximumFractionDigits: 0,
  });
  const words = t.walk.area;
  return {
    title: words.title,
    body: fill(words.body, { percent: percent.format(area.share) }),
    items: area.challenges.map(({ key, goal, done }) => ({
      key,
      title: words[key].title,
      body: fill(words[key].body, { goal: number.format(goal) }),
      progress: fill(words.progress, {
        done: number.format(done),
        goal: number.format(goal),
      }),
      done,
      goal,
    })),
  };
}
