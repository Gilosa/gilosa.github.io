import en from './en';
import lt from './lt';

export type Lang = 'lt' | 'en';
export type Dict = typeof lt;

const dictionaries: Record<Lang, Dict> = { lt, en };

export function getDict(lang: Lang): Dict {
  return dictionaries[lang];
}

export const PATHS: Record<'home' | 'privacy', Record<Lang, string>> = {
  home: { lt: '/', en: '/en/' },
  privacy: { lt: '/privatumas/', en: '/en/privacy/' },
};

export function otherLang(lang: Lang): Lang {
  return lang === 'lt' ? 'en' : 'lt';
}
