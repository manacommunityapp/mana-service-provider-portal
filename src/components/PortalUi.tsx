import type { ReactNode } from 'react';
import { cn } from '@manacommunityapp/ui-kit';

export function MaterialIcon({
  name,
  filled = false,
  className,
}: {
  name: string;
  filled?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn('material-symbols-outlined', filled && 'material-symbols-filled', className)}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'primary' | 'neutral';

const STATUS_BADGE_STYLES: Record<StatusTone, { pill: string; dot: string }> = {
  success: {
    pill: 'bg-[#E6FAF5] text-[#00513B]',
    dot: 'bg-[#006247]',
  },
  warning: {
    pill: 'bg-[#FEF3C7] text-[#684000]',
    dot: 'bg-[#855300]',
  },
  error: {
    pill: 'bg-[#FFDAD6] text-[#93000A]',
    dot: 'bg-[#BA1A1A]',
  },
  info: {
    pill: 'bg-[#CFFAFE] text-[#164E63]',
    dot: 'bg-[#0E7490]',
  },
  primary: {
    pill: 'bg-[#EAEDFF] text-[#004AC6]',
    dot: 'bg-[#004AC6]',
  },
  neutral: {
    pill: 'bg-[#EAEDFF] text-[#434655]',
    dot: 'bg-[#64748B]',
  },
};

export function StatusBadge({
  tone = 'neutral',
  dot = true,
  children,
  className,
}: {
  tone?: StatusTone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const styles = STATUS_BADGE_STYLES[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold leading-4 whitespace-nowrap',
        styles.pill,
        className,
      )}
    >
      {dot ? <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', styles.dot)} aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  );
}

export function FeedbackBanner({
  variant,
  children,
  onDismiss,
}: {
  variant: 'success' | 'error' | 'warning' | 'info';
  children: ReactNode;
  onDismiss?: () => void;
}) {
  const palette = {
    success: 'bg-[#E6FAF5] border-[#006247]/20 text-[#00513B]',
    error: 'bg-[#FFDAD6] border-[#BA1A1A]/25 text-[#93000A]',
    warning: 'bg-[#FEF3C7] border-[#855300]/25 text-[#684000]',
    info: 'bg-[#CFFAFE] border-[#0E7490]/25 text-[#164E63]',
  }[variant];
  const icon = {
    success: 'check_circle',
    error: 'error',
    warning: 'warning',
    info: 'info',
  }[variant];

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium', palette)}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <MaterialIcon name={icon} className="shrink-0 text-[20px]" />
        <div className="min-w-0">{children}</div>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="shrink-0 rounded p-0.5 opacity-80 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6]"
        >
          <MaterialIcon name="close" className="text-[18px]" />
        </button>
      ) : null}
    </div>
  );
}

export function PortalErrorState({
  title,
  message,
  onRetry,
  retryLabel = 'Retry Loading',
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col justify-between gap-4 rounded-xl border border-[#BA1A1A]/30 bg-[#FAF8FF] p-6 shadow-xs sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FFDAD6] text-[#BA1A1A]">
          <MaterialIcon name="cloud_off" className="text-[22px]" />
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="font-heading text-sm font-semibold text-[#131B2E]">{title}</h3>
          <p className="text-xs leading-relaxed text-[#434655]">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6] focus-visible:ring-offset-2"
        >
          <MaterialIcon name="refresh" className="text-[18px]" />
          <span>{retryLabel}</span>
        </button>
      ) : null}
    </div>
  );
}

export function PortalEmptyState({
  icon = 'inbox',
  title,
  description,
  actions,
}: {
  icon?: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-10 text-center shadow-xs">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EAEDFF] text-[#004AC6]">
        <MaterialIcon name={icon} className="text-[24px]" />
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <h3 className="font-heading text-sm font-bold text-[#131B2E]">{title}</h3>
        <p className="text-xs leading-relaxed text-[#434655]">{description}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center justify-center gap-3 pt-1">{actions}</div> : null}
    </div>
  );
}

export function PortalLoadingSkeleton({ label = 'Loading records', cards = 2 }: { label?: string; cards?: number }) {
  return (
    <div aria-busy="true" aria-label={label} className="flex flex-col gap-3">
      {Array.from({ length: cards }).map((_, index) => (
        <div
          key={index}
          className="flex flex-col gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex w-2/3 flex-col gap-2">
              <div className="h-4 w-32 animate-pulse rounded bg-[#EAEDFF]" />
              <div className="h-5 w-3/4 animate-pulse rounded bg-[#EAEDFF]" />
            </div>
            <div className="h-6 w-20 animate-pulse rounded-full bg-[#EAEDFF]" />
          </div>
          <div className="h-4 w-full animate-pulse rounded bg-[#EAEDFF]" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="h-10 animate-pulse rounded-lg bg-[#F2F3FF]" />
            <div className="h-10 animate-pulse rounded-lg bg-[#F2F3FF]" />
            <div className="h-10 animate-pulse rounded-lg bg-[#F2F3FF]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SectionTabs<T extends string>({
  label,
  tabs,
  activeTab,
  onChange,
}: {
  label: string;
  tabs: ReadonlyArray<{ id: T; label: string; count?: number }>;
  activeTab: T;
  onChange: (id: T) => void;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex items-center gap-1 overflow-x-auto border-b border-[#C3C6D7]">
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-4 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6]',
              active
                ? 'border-[#004AC6] text-[#004AC6]'
                : 'border-transparent text-[#434655] hover:text-[#131B2E]',
            )}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' ? (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                  active ? 'bg-[#EAEDFF] text-[#004AC6]' : 'bg-[#F2F3FF] text-[#434655]',
                )}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function PaginationBar({
  page,
  totalPages,
  totalElements,
  visibleCount,
  itemLabel = 'records',
  disabled = false,
  onPrev,
  onNext,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  visibleCount: number;
  itemLabel?: string;
  disabled?: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  const start = totalElements === 0 ? 0 : page * 50 + 1;
  const end = totalElements === 0 ? 0 : Math.min(totalElements, page * 50 + visibleCount);
  return (
    <nav
      aria-label={`Pagination for ${itemLabel}`}
      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] px-5 py-3.5 shadow-xs"
    >
      <span className="text-xs text-[#434655] tabular-nums">
        {totalElements > 0 ? (
          <>
            Showing <strong className="text-[#131B2E]">{start}–{end}</strong> of{' '}
            <strong className="text-[#131B2E]">{totalElements}</strong> {itemLabel}
          </>
        ) : (
          <>0 {itemLabel}</>
        )}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || page === 0}
          onClick={onPrev}
          className="inline-flex h-9 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3 text-xs font-medium text-[#131B2E] transition-colors hover:bg-[#F2F3FF] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Previous
        </button>
        <span className="px-2 text-xs font-medium text-[#131B2E] tabular-nums">
          Page {totalPages ? page + 1 : 0} of {totalPages}
        </span>
        <button
          type="button"
          disabled={disabled || page + 1 >= totalPages}
          onClick={onNext}
          className="inline-flex h-9 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3 text-xs font-medium text-[#131B2E] transition-colors hover:bg-[#F2F3FF] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </nav>
  );
}
