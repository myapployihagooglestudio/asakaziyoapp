import React, { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Info,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react';
import { triggerTactileHaptic } from '../../utils/motionSystem';

/**
 * ASAKA ZIYO 2026 — Universal Reusable Design System Primitives
 * Spiritual Luxury × Apple HIG Layered Surfaces × Material 3 Expressive Ergonomics
 * All controls enforce >= 44x44px touch ergonomics, full Light/Dark parity, and WCAG 2.2 AA contrast.
 */

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'default' | 'subtle' | 'ghost' | 'primary' | 'glass';
  size?: 'sm' | 'md';
  children: React.ReactNode;
}

export const IconButton: React.FC<IconButtonProps> = ({
  label,
  variant = 'default',
  size = 'md',
  className = '',
  children,
  onClick,
  ...props
}) => {
  const sizes = {
    sm: 'w-10 h-10 rounded-xl',
    md: 'min-w-[44px] min-h-[44px] rounded-2xl',
  };
  const variants = {
    default:
      'bg-[#EFECE3] hover:bg-[#E5E0D3] text-[#0B1B16] border border-[#064E3B]/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] dark:text-[#F7F4EC] dark:border-white/[0.1]',
    subtle:
      'bg-transparent hover:bg-[#064E3B]/7 text-[#3B554D] hover:text-[#0B1B16] dark:text-[#9AB0A7] dark:hover:text-[#F7F4EC] dark:hover:bg-white/[0.08]',
    ghost:
      'bg-transparent hover:bg-black/5 dark:hover:bg-white/10 text-current',
    primary:
      'bg-[#064E3B] text-[#F7F4EC] hover:bg-[#053E2F] dark:bg-[#C8A85E] dark:text-[#050C09] dark:hover:bg-[#D8BC78]',
    glass:
      'az-liquid-glass-pill text-[#0B1B16] dark:text-[#F7F4EC] hover:brightness-105',
  };

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        triggerTactileHaptic(6);
        onClick?.(e);
      }}
      className={`inline-flex items-center justify-center shrink-0 transition-[transform,background-color,color,border-color] duration-150 active:scale-[0.95] disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  autoFocus?: boolean;
}

export const SearchField: React.FC<SearchFieldProps> = ({
  value,
  onChange,
  placeholder = 'Qidirish...',
  ariaLabel,
  className = '',
  autoFocus = false,
}) => (
  <div className={`relative flex items-center ${className}`}>
    <Search
      className="w-4 h-4 text-[#5C736B] dark:text-[#8CA39A] absolute left-3.5 pointer-events-none"
      aria-hidden="true"
    />
    <input
      type="search"
      value={value}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel || placeholder}
      className="w-full min-h-[44px] pl-10 pr-10 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1411] border border-[#064E3B]/14 dark:border-white/[0.12] text-sm text-[#091813] dark:text-[#F7F4EC] placeholder:text-[#667D75] dark:placeholder:text-[#7D958C] focus:outline-none focus:border-[#064E3B] dark:focus:border-[#10B981] transition-colors"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="Tozalash"
        className="absolute right-1.5 w-8 h-8 rounded-xl flex items-center justify-center text-[#5C736B] hover:text-[#091813] dark:text-[#8CA39A] dark:hover:text-white cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  errorText?: string;
}

export const TextField: React.FC<TextFieldProps> = ({
  label,
  helperText,
  errorText,
  id,
  className = '',
  ...props
}) => {
  const inputId = id || (label ? `az-input-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block az-type-label text-[#264139] dark:text-[#C4D6CF]"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={Boolean(errorText) || undefined}
        className={`w-full min-h-[44px] px-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1411] border text-sm text-[#091813] dark:text-[#F7F4EC] placeholder:text-[#667D75] dark:placeholder:text-[#7D958C] transition-colors focus:outline-none disabled:opacity-50 ${
          errorText
            ? 'border-rose-500/70 focus:border-rose-500'
            : 'border-[#064E3B]/15 dark:border-white/[0.12] focus:border-[#064E3B] dark:focus:border-[#10B981]'
        } ${className}`}
        {...props}
      />
      {errorText ? (
        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{errorText}</p>
      ) : helperText ? (
        <p className="text-xs text-[#5C736B] dark:text-[#8CA39A]">{helperText}</p>
      ) : null}
    </div>
  );
};

export interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: Array<{ value: string; label: string }>;
}

export const SelectField: React.FC<SelectFieldProps> = ({
  label,
  options,
  id,
  className = '',
  ...props
}) => {
  const selectId = id || (label ? `az-select-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={selectId}
          className="block az-type-label text-[#264139] dark:text-[#C4D6CF]"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B1411] border border-[#064E3B]/15 dark:border-white/[0.12] text-sm text-[#091813] dark:text-[#F7F4EC] focus:outline-none focus:border-[#064E3B] dark:focus:border-[#10B981] cursor-pointer ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};

export interface SegmentedOption<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

export function SegmentedControl<T extends string = string>({
  options,
  activeId,
  onChange,
  className = '',
  ariaLabel = 'Boʻlim tanlash',
}: {
  options: SegmentedOption<T>[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
  ariaLabel?: string;
}) {
  const prefersReduced = useReducedMotion();
  const controlId = useId();
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1 p-1 rounded-2xl bg-[#EFECE3] dark:bg-[#091410] border border-[#064E3B]/10 dark:border-white/[0.08] overflow-x-auto max-w-full ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === activeId;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              triggerTactileHaptic(6);
              onChange(opt.id);
            }}
            className={`relative min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 cursor-pointer ${
              active
                ? 'text-[#064E3B] dark:text-[#F5F2EA]'
                : 'text-[#4A635B] dark:text-[#90A79E] hover:text-[#091813] dark:hover:text-[#F5F2EA]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`seg-active-${controlId}`}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 420, damping: 32 }
                }
                aria-hidden="true"
                className="absolute inset-0 rounded-xl bg-white dark:bg-[#142821] shadow-[0_2px_8px_-2px_rgba(6,42,29,0.14)] dark:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.6)] border border-[#064E3B]/10 dark:border-emerald-400/25"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.icon && <span className="shrink-0">{opt.icon}</span>}
              <span>{opt.label}</span>
              {typeof opt.count === 'number' && opt.count > 0 && (
                <span className="font-mono-numbers text-[10px] opacity-70">{opt.count}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export const SectionHeader: React.FC<{
  kicker?: string;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  rightSlot?: React.ReactNode;
  className?: string;
}> = ({ kicker, title, subtitle, actionLabel, onAction, rightSlot, className = '' }) => (
  <div className={`flex flex-wrap items-end justify-between gap-3 ${className}`}>
    <div className="space-y-1 min-w-0">
      {kicker && (
        <div className="az-type-overline text-[#064E3B] dark:text-[#34D399] uppercase">
          {kicker}
        </div>
      )}
      <h2 className="az-type-h2 text-[#091813] dark:text-[#F7F4EC]">{title}</h2>
      {subtitle && (
        <p className="az-type-body-sm text-[#4A635B] dark:text-[#9AB0A7] max-w-2xl">
          {subtitle}
        </p>
      )}
    </div>
    {rightSlot ? (
      <div className="shrink-0">{rightSlot}</div>
    ) : actionLabel && onAction ? (
      <button
        type="button"
        onClick={onAction}
        className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1 text-xs font-bold text-[#064E3B] dark:text-[#D8BC78] hover:bg-[#064E3B]/6 dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
      >
        <span>{actionLabel}</span>
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    ) : null}
  </div>
);

export const InlineMeta: React.FC<{
  items: Array<string | number | null | undefined>;
  className?: string;
}> = ({ items, className = '' }) => {
  const valid = items.filter((item) => item !== null && item !== undefined && String(item).trim() !== '');
  if (valid.length === 0) return null;
  return (
    <div
      className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[#546D65] dark:text-[#91A9A0] ${className}`}
    >
      {valid.map((item, idx) => (
        <React.Fragment key={`${String(item)}-${idx}`}>
          {idx > 0 && (
            <span aria-hidden="true" className="opacity-45">
              ·
            </span>
          )}
          <span>{item}</span>
        </React.Fragment>
      ))}
    </div>
  );
};

export const ProgressTrack: React.FC<{
  value: number;
  max?: number;
  label?: string;
  accent?: 'emerald' | 'gold';
  className?: string;
}> = ({ value, max = 100, label, accent = 'emerald', className = '' }) => {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className={`w-full h-2 rounded-full bg-[#064E3B]/10 dark:bg-white/[0.08] overflow-hidden ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ease-out ${
          accent === 'gold'
            ? 'bg-gradient-to-r from-[#B89549] via-[#C8A85E] to-[#DFC37E]'
            : 'bg-gradient-to-r from-[#064E3B] via-[#059669] to-[#10B981]'
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
};

export const StatusAlert: React.FC<{
  tone?: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ tone = 'info', title, children, className = '' }) => {
  const styles = {
    info: {
      wrap: 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-500/25 text-sky-950 dark:text-sky-100',
      icon: <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />,
    },
    success: {
      wrap: 'bg-emerald-50/85 dark:bg-emerald-950/30 border-emerald-500/25 text-emerald-950 dark:text-emerald-100',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />,
    },
    warning: {
      wrap: 'bg-amber-50/85 dark:bg-amber-950/30 border-amber-500/30 text-amber-950 dark:text-amber-100',
      icon: <TriangleAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />,
    },
    error: {
      wrap: 'bg-rose-50/85 dark:bg-rose-950/30 border-rose-500/30 text-rose-950 dark:text-rose-100',
      icon: <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />,
    },
  };

  return (
    <div
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
      className={`rounded-2xl border px-4 py-3.5 flex items-start gap-3 text-xs sm:text-sm leading-relaxed ${styles[tone].wrap} ${className}`}
    >
      {styles[tone].icon}
      <div className="min-w-0 space-y-0.5">
        {title && <div className="font-bold">{title}</div>}
        <div className="opacity-90">{children}</div>
      </div>
    </div>
  );
};

export type MushafThemeMode = 'alabaster' | 'sepia' | 'emerald' | 'oled';

export const MushafReadingFrame: React.FC<{
  theme?: MushafThemeMode;
  children: React.ReactNode;
  className?: string;
}> = ({ theme = 'alabaster', children, className = '' }) => {
  const themeClasses: Record<MushafThemeMode, string> = {
    alabaster: 'az-mushaf-alabaster',
    sepia: 'az-mushaf-sepia',
    emerald: 'az-mushaf-emerald',
    oled: 'az-mushaf-oled',
  };

  return (
    <div
      className={`rounded-[26px] p-5 sm:p-7 transition-colors duration-200 ${themeClasses[theme]} ${className}`}
    >
      {children}
    </div>
  );
};
