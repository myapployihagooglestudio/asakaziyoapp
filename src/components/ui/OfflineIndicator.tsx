import React from 'react';
import { WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SupportedLocale } from '../../types';
import { toNewUzbekAlphabet } from '../../utils/newUzbekAlphabet';

interface OfflineIndicatorProps {
  isOffline: boolean;
}

const OFFLINE_COPY: Record<SupportedLocale, string> = {
  'uz-Latn':
    'Oflayn rejim: internet aloqasi yoʻq. Namoz vaqtlari, Qurʼon matnlari, hadis va zikrlar saqlangan keshdan ishlamoqda.',
  'uz-Cyrl':
    'Офлайн режим: интернет алоқаси йўқ. Намоз вақтлари, Қуръон матнлари, ҳадис ва зикрлар сақланган кешдан ишламоқда.',
  'uz-Latn-new': toNewUzbekAlphabet(
    'Oflayn rejim: internet aloqasi yoʻq. Namoz vaqtlari, Qurʼon matnlari, hadis va zikrlar saqlangan keshdan ishlamoqda.'
  ),
  ru: 'Офлайн-режим: нет подключения к интернету. Время намаза, тексты Корана, хадисы и зикры доступны из локального кеша.',
  en: 'Offline mode: no internet connection. Prayer times, Quran text, hadith, and dhikr are running from local cache.',
};

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ isOffline }) => {
  const { i18n } = useTranslation();
  const locale = (i18n.language as SupportedLocale) || 'uz-Latn';

  if (!isOffline) return null;

  return (
    <div role="status" aria-live="polite" className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-3">
      <div className="px-4 py-2.5 rounded-xl bg-amber-500/12 border border-amber-500/35 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center gap-2.5">
        <WifiOff className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
        <span>{OFFLINE_COPY[locale] || OFFLINE_COPY['uz-Latn']}</span>
      </div>
    </div>
  );
};
