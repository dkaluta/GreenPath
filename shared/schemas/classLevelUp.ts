import { z } from "zod";

/*
 * Demo mode's "level up, everyone" (server/routes/demo.ts): the last one
 * sent, or none. How long ago is the server's own count, so a phone whose
 * clock is wrong still knows a new one from an old one.
 */
export const classLevelUpSchema = z.object({
  id: z.string().nullable(),
  age_ms: z.number().nonnegative(),
});
export type ClassLevelUp = z.infer<typeof classLevelUpSchema>;
