// Helpers to resolve the active locale on the server.
// Reads cookie `NEXT_LOCALE` then falls back to the default.
// Kept tiny so it works in middleware (Edge runtime) too.
import { cookies } from "next/headers";

import { defaultLocale, locales, type Locale } from "./request";

const COOKIE_NAME = "NEXT_LOCALE";

export function isValidLocale(value: string | undefined): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}

export function readLocaleFromCookies(): Locale {
  const value = cookies().get(COOKIE_NAME)?.value;
  return isValidLocale(value) ? value : defaultLocale;
}

export const LOCALE_COOKIE = COOKIE_NAME;
