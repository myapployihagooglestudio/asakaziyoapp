import React, { useState } from 'react';
import { ArrowLeft, RefreshCw, Share2, Check } from 'lucide-react';
import { pickZiyoText, shareZiyoLink } from '../../../utils/ziyoLocale';

interface ZiyoModuleShellProps {
  locale: string;
  title: string;
  subtitle: string;
  canonicalPath: string;
  onNavigatePath: (path: string) => void;
  onRefresh?: () => void;
  loading?: boolean;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}

export const ZiyoModuleShell: React.FC<ZiyoModuleShellProps> = ({
  locale,
  title,
  subtitle,
  canonicalPath,
  onNavigatePath,
  onRefresh,
  loading,
  rightAction,
  children,
}) => {
  const [sharedState, setSharedState] = useState(false);

  const handleShare = async () => {
    try {
      await shareZiyoLink({ title: `ASAKA ZIYO — ${title}`, text: subtitle, path: canonicalPath });
      setSharedState(true);
      setTimeout(() => setSharedState(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-6">
      <div className="rounded-[24px] az-iqra-hero text-[#F7F4EC] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#A8C4BA]">
            <button
              type="button"
              onClick={() => onNavigatePath('/ziyo')}
              className="inline-flex items-center gap-1.5 hover:text-[#DFC37E] transition-colors cursor-pointer font-semibold whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>
                {pickZiyoText(
                  { 'uz-Latn': 'ZIYO Raqamli Hayot', ru: 'ZIYO Цифровая жизнь', en: 'ZIYO Digital Life' },
                  locale
                )}
              </span>
            </button>
            <span aria-hidden="true" className="opacity-45">/</span>
            <span className="truncate text-[#DFC37E] font-semibold">{title}</span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#F7F4EC] [text-wrap:balance]">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-[#BFD4CC] max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {rightAction}
          <button
            type="button"
            onClick={() => void handleShare()}
            className="min-h-[44px] px-3.5 py-2 rounded-xl az-iqra-glass-tile text-xs font-semibold text-[#F7F4EC] hover:bg-white/15 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {sharedState ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Share2 className="w-3.5 h-3.5 text-[#DFC37E]" />}
            <span>
              {sharedState
                ? pickZiyoText({ 'uz-Latn': 'Nusxalandi', ru: 'Скопировано', en: 'Copied' }, locale)
                : pickZiyoText({ 'uz-Latn': 'Ulashish', ru: 'Поделиться', en: 'Share' }, locale)}
            </span>
          </button>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label={pickZiyoText({ 'uz-Latn': 'Yangilash', ru: 'Обновить', en: 'Refresh' }, locale)}
              className="min-h-[44px] min-w-[44px] p-2 rounded-xl az-iqra-glass-tile text-[#F7F4EC] hover:bg-white/15 transition-colors inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {children}
    </div>
  );
};
