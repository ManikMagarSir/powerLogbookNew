import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { LiquidCheckmark } from './LiquidCheckmark';

export type ProgressButtonStatus = 'idle' | 'loading' | 'success';

interface ProgressButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  status: ProgressButtonStatus;
  idleLabel: ReactNode;
  loadingLabel?: ReactNode;
  successLabel?: ReactNode;
  idleIcon?: ReactNode;
  variant?: 'brand' | 'secondary';
}

export function ProgressButton({
  status,
  idleLabel,
  loadingLabel = 'Working...',
  successLabel = 'Done',
  idleIcon,
  variant = 'brand',
  disabled,
  className = '',
  ...rest
}: ProgressButtonProps) {
  const isBusy = status === 'loading';
  const isSuccess = status === 'success';

  const variantClasses = isSuccess
    ? 'bg-emerald-700 border border-emerald-700 text-white'
    : variant === 'brand'
      ? isBusy
        ? 'bg-brand border border-transparent text-white cursor-wait'
        : disabled
          ? 'bg-neutral-400 border border-transparent text-white cursor-not-allowed'
          : 'bg-brand hover:bg-brand-hover border border-transparent text-white cursor-pointer'
      : isBusy
        ? 'bg-white border border-neutral-300 text-neutral-800 cursor-wait'
        : disabled
          ? 'bg-white border border-neutral-300 text-neutral-800 opacity-50 cursor-not-allowed'
          : 'bg-white hover:bg-neutral-50 border border-neutral-300 text-neutral-800 cursor-pointer';

  return (
    <button
      {...rest}
      disabled={disabled || isBusy}
      data-state={status}
      className={`relative overflow-hidden inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all duration-300 active:scale-[0.98] ${variantClasses} ${
        isSuccess ? 'animate-spring-pop' : ''
      } ${className}`}
    >
      {/* Animated shimmer progress bar while loading */}
      {isBusy && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <span
            className={`absolute inset-y-0 left-0 w-1/2 ${
              variant === 'brand' ? 'bg-white/25' : 'bg-brand/15'
            } animate-progress-sweep`}
          />
          <span
            className={`absolute bottom-0 inset-x-0 h-[3px] ${
              variant === 'brand' ? 'bg-white/40' : 'bg-brand/30'
            }`}
          />
        </span>
      )}

      <span className="relative z-10 inline-flex items-center gap-1.5">
        {isBusy ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
            <span>{loadingLabel}</span>
          </>
        ) : isSuccess ? (
          <>
            <LiquidCheckmark className="w-4 h-4 text-white" ringColorClass="bg-white/40" />
            <span>{successLabel}</span>
          </>
        ) : (
          <>
            {idleIcon}
            <span>{idleLabel}</span>
          </>
        )}
      </span>
    </button>
  );
}
