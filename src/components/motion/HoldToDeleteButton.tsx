import { useState, useRef, useEffect, useCallback, type ReactNode } from 'react';
import { Trash2, Loader2 } from 'lucide-react';
import { computeHoldProgress } from '../../utils/motionMath';

interface HoldToDeleteButtonProps {
  label?: string;
  holdingLabel?: string;
  durationMs?: number;
  disabled?: boolean;
  busy?: boolean;
  fullWidth?: boolean;
  ariaLabel: string;
  onConfirm: () => void | Promise<void>;
  icon?: ReactNode;
  className?: string;
}

export function HoldToDeleteButton({
  label = 'Hold to Remove',
  holdingLabel = 'Keep holding...',
  durationMs = 1100,
  disabled = false,
  busy = false,
  fullWidth = false,
  ariaLabel,
  onConfirm,
  icon,
  className = '',
}: HoldToDeleteButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const firedRef = useRef(false);

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const beginHold = useCallback(() => {
    if (disabled || busy) return;
    firedRef.current = false;
    startTimeRef.current = performance.now();
    setHolding(true);

    const tick = (now: number) => {
      const next = computeHoldProgress(now - startTimeRef.current, durationMs);
      setProgress(next);

      if (next >= 1) {
        rafRef.current = null;
        firedRef.current = true;
        setHolding(false);
        setProgress(0);
        void onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [disabled, busy, durationMs, onConfirm]);

  const pct = Math.round(progress * 100);
  const displayLabel = busy ? 'Removing...' : holding ? holdingLabel : label;
  const content = (
    <>
      {busy ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        icon ?? <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{displayLabel}</span>
    </>
  );

  return (
    <button
      type="button"
      disabled={disabled || busy}
      aria-label={`${ariaLabel} (press and hold to confirm)`}
      title="Press and hold to delete"
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        beginHold();
      }}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onBlur={cancelHold}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !holding) {
          e.preventDefault();
          beginHold();
        }
        if (e.key === 'Escape') {
          cancelHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (!firedRef.current) cancelHold();
        }
      }}
      className={`relative overflow-hidden select-none touch-none inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        fullWidth ? 'w-full h-10 px-3' : 'h-8 px-3'
      } ${
        holding
          ? 'border-red-700 bg-red-50 text-red-800 scale-[0.97]'
          : 'border-neutral-300 bg-white hover:border-red-300 hover:bg-red-50/70 hover:text-red-700 text-neutral-700'
      } ${className}`}
    >
      {/* Base readable label & icon */}
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {content}
      </span>

      {/* Dual-layer clipped liquid fill with crisp white text */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 inline-flex items-center justify-center gap-1.5 whitespace-nowrap bg-red-700 text-white transition-none"
        style={{
          clipPath: `inset(0 ${100 - pct}% 0 0)`,
          opacity: holding ? 1 : 0,
        }}
      >
        {content}
      </span>
    </button>
  );
}
