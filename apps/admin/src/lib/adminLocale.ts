export type AdminLocale = 'ru' | 'en';

export const defaultAdminLocale: AdminLocale = 'ru';

export function localizedText(locale: AdminLocale) {
  return (ru: string, en: string) => locale === 'ru' ? ru : en;
}
