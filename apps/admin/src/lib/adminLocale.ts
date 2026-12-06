export type AdminLocale = 'ru' | 'en';

export function adminLocale(language = navigator.language): AdminLocale {
  return language.toLowerCase().split('-')[0] === 'ru' ? 'ru' : 'en';
}

export function localizedText(locale: AdminLocale) {
  return (ru: string, en: string) => locale === 'ru' ? ru : en;
}
