// next-intl configuration — Vietnamese as default, English as secondary.
// See WEB_FRONTEND_DESIGN.md §10 (i18n).
import { getRequestConfig } from "next-intl/server";

export const locales = ["vi", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "vi";

const messageLoaders: Record<Locale, () => Promise<{ default: Record<string, unknown> }>> = {
  vi: () => import("./messages/vi.json"),
  en: () => import("./messages/en.json"),
};

function isLocale(value: string | undefined): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}

// `getRequestConfig` is consumed by next-intl's RSC integration.
// We always resolve a valid locale (cookie → default) so missing-locale errors do not surface.
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const resolved: Locale = isLocale(requested) ? requested : defaultLocale;
  const { default: messages } = await messageLoaders[resolved]();
  return { locale: resolved, messages };
});
