import { t } from "../../lib/i18n";
import { speciesNameIn } from "./catalogue";

export { CATALOGUE } from "./catalogue";

/** The name to show for a species, in the current language. */
export function speciesName(scientific: string | null | undefined): string {
  return speciesNameIn(t.collection.species, scientific);
}
