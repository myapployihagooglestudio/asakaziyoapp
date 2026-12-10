import { toNewUzbekAlphabet } from './newUzbekAlphabet';
import type { SupportedLocale } from '../types';

export interface ZiyoLocalizedText {
  'uz-Latn': string;
  'uz-Cyrl'?: string;
  ru: string;
  en: string;
}

const CYRL_DIGRAPHS: [RegExp, string][] = [
  [/O['ʻʼ`’]/g, 'Ў'],
  [/o['ʻʼ`’]/g, 'ў'],
  [/G['ʻʼ`’]/g, 'Ғ'],
  [/g['ʻʼ`’]/g, 'ғ'],
  [/Sh/g, 'Ш'],
  [/SH/g, 'Ш'],
  [/sh/g, 'ш'],
  [/Ch/g, 'Ч'],
  [/CH/g, 'Ч'],
  [/ch/g, 'ч'],
  [/Yo/g, 'Ё'],
  [/yo/g, 'ё'],
  [/Yu/g, 'Ю'],
  [/yu/g, 'ю'],
  [/Ya/g, 'Я'],
  [/ya/g, 'я'],
  [/Ye/g, 'Е'],
  [/ye/g, 'е'],
  [/Ng/g, 'Нг'],
  [/ng/g, 'нг'],
];

const CYRL_MAP: Record<string, string> = {
  A: 'А', a: 'а', B: 'Б', b: 'б', D: 'Д', d: 'д', E: 'Е', e: 'е',
  F: 'Ф', f: 'ф', G: 'Г', g: 'г', H: 'Ҳ', h: 'ҳ', I: 'И', i: 'и',
  J: 'Ж', j: 'ж', K: 'К', k: 'к', L: 'Л', l: 'л', M: 'М', m: 'м',
  N: 'Н', n: 'н', O: 'О', o: 'о', P: 'П', p: 'п', Q: 'Қ', q: 'қ',
  R: 'Р', r: 'р', S: 'С', s: 'с', T: 'Т', t: 'т', U: 'У', u: 'у',
  V: 'В', v: 'в', X: 'Х', x: 'х', Y: 'Й', y: 'й', Z: 'З', z: 'з',
  'ʼ': 'ъ', '’': 'ъ',
};

function latinToCyrillicFallback(text: string): string {
  let out = text;
  for (const [re, rep] of CYRL_DIGRAPHS) {
    out = out.replace(re, rep);
  }
  return Array.from(out)
    .map((ch) => CYRL_MAP[ch] ?? ch)
    .join('');
}

export function pickZiyoText(copy: ZiyoLocalizedText, locale?: string): string {
  const loc = (locale || 'uz-Latn') as SupportedLocale;
  if (loc === 'ru') return copy.ru;
  if (loc === 'en') return copy.en;
  if (loc === 'uz-Latn-new') return toNewUzbekAlphabet(copy['uz-Latn']);
  if (loc === 'uz-Cyrl') return copy['uz-Cyrl'] || latinToCyrillicFallback(copy['uz-Latn']);
  return copy['uz-Latn'];
}

export function pickTrilingual(
  uz: string,
  ru: string,
  en: string,
  locale?: string
): string {
  return pickZiyoText({ 'uz-Latn': uz, ru, en }, locale);
}

export function detectClientPlatform(): 'web' | 'pwa' | 'telegram_miniapp' | 'android' {
  if (typeof window === 'undefined') return 'web';
  const w = window as any;
  if (w.Telegram?.WebApp?.initData) return 'telegram_miniapp';
  if (/AsakaZiyoAndroid/i.test(navigator.userAgent)) return 'android';
  if (window.matchMedia?.('(display-mode: standalone)').matches) return 'pwa';
  return 'web';
}

export async function shareZiyoLink(params: {
  title: string;
  text: string;
  path: string;
}): Promise<'shared' | 'copied'> {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://asakaziyo.ai.studio';
  const url = `${origin}${params.path.startsWith('/') ? params.path : `/${params.path}`}`;
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: params.title, text: params.text, url });
      return 'shared';
    } catch {
      // fall through to clipboard
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(`${params.title} — ${url}`);
  }
  return 'copied';
}
