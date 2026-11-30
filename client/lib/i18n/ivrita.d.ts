// Ivrita ships plain JavaScript. We import its pure function only, not the
// DOM part (src/element.js); see client/lib/i18n/address.ts.
declare module "ivrita/src/ivrita.js" {
  export const ORIGINAL: 0;
  export const MALE: 1;
  export const FEMALE: 2;
  export const NEUTRAL: 3;
  export function genderize(text: string, gender: 0 | 1 | 2 | 3): string;
}
