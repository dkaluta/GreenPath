import { hillsSchema, type Hills } from "@shared/schemas/route";
import { useSearchParams } from "react-router";

/**
 * The hills preference, kept in the URL as `hills=seek` so it survives a
 * reload and can be shared. Avoiding climbs is the default.
 */
export function useHills(): Hills {
  const [params] = useSearchParams();
  const parsed = hillsSchema.safeParse(params.get("hills"));
  return parsed.success ? parsed.data : "avoid";
}
