import { useState, useRef, type ReactNode } from 'react';
import { ArrowDown, Loader2 } from 'lucide-react';
import { computeElasticOffset } from '../../utils/motionMath';
import { LiquidCheckmark } from './LiquidCheckmark';

interface ElasticPullRefreshProps {
  onRefresh: () => Promise<void>;
  children: ReactNode;
  disabled?: boolean;
}

const PULL_THRESHOLD = 62;
const MAX_PULL_OFFSET = 92;

export function ElasticPullRefresh({
  onRefresh,
  children,
  disabled = false,
}: ElasticPullRefreshProps) {
  const [pullOffset, setPullOffset] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'pulling' | 'refreshing' | 'done'>('idle');
  const startYRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  function canStartPull(target: EventTarget | null): boolean {
    if (disabled || phase === 'refreshing') return false;
    if (typeof window === 'undefined' || window.scrollY > 2) return false;
    if (target instanceof HTMLElement) {
      if (target.closest('input, textarea, select, [role="dialog"], [data-no-pull]')) {
        return false;
      }
    }
    return true;
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (!canStartPull(e.target)) {
      startYRef.current = null;
      return;
    }
    startYRef.current = e.touches[0]?.clientY ?? null;
    activeRef.current = false;
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (startYRef.current === null) return;
    if (window.scrollY > 2) {
      startYRef.current = null;
      setPullOffset(0);
      setPhase('idle');
      return;
    }
    const currentY = e.touches[0]?.clientY ?? startYRef.current;
    const rawDelta = currentY - startYRef.current;
    if (rawDelta <= 4) {
      if (activeRef.current) {
        setPullOffset(0);
        setPhase('idle');
      }
      return;
    }
    activeRef.current = true;
    const damped = computeElasticOffset(rawDelta, MAX_PULL_OFFSET);
    setPullOffset(damped);
    setPhase('pulling');
  }

  async function handleTouchEnd() {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (!activeRef.current) return;
    activeRef.current = false;

    if (pullOffset >= PULL_THRESHOLD) {
      setPhase('refreshing');
      setPullOffset(52);
      try {
        await onRefresh();
      } finally {
        setPhase('done');
        setTimeout(() => {
          setPullOffset(0);
          setPhase('idle');
        }, 550);
      }
    } else {
      setPullOffset(0);
      setPhase('idle');
    }
  }

  const readyToRelease = pullOffset >= PULL_THRESHOLD;
  const indicatorVisible = pullOffset > 8 || phase === 'refreshing' || phase === 'done';
  const progressRatio = Math.min(1, pullOffset / PULL_THRESHOLD);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      onTouchCancel={() => {
        startYRef.current = null;
        activeRef.current = false;
        setPullOffset(0);
        setPhase('idle');
      }}
      className="relative"
    >
      {/* Elastic Pull Indicator */}
      <div
        aria-live="polite"
        className={`pointer-events-none flex items-center justify-center overflow-hidden transition-opacity duration-200 ${
          indicatorVisible ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          height: `${pullOffset}px`,
          transition:
            phase === 'pulling'
              ? 'none'
              : 'height 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
        }}
      >
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-neutral-200 shadow-sm text-xs font-medium text-neutral-700 ${
            phase === 'done' ? 'animate-spring-pop border-emerald-200 text-emerald-800' : ''
          }`}
          style={{
            transform: `scale(${0.82 + 0.18 * progressRatio})`,
          }}
        >
          {phase === 'refreshing' ? (
            <>
              <Loader2 className="w-3.5 h-3.5 text-brand animate-spin" aria-hidden="true" />
              <span>Refreshing...</span>
            </>
          ) : phase === 'done' ? (
            <>
              <LiquidCheckmark className="w-3.5 h-3.5 text-emerald-700" />
              <span>Up to date</span>
            </>
          ) : (
            <>
              <ArrowDown
                className="w-3.5 h-3.5 text-brand transition-transform duration-200"
                style={{ transform: readyToRelease ? 'rotate(180deg)' : 'rotate(0deg)' }}
                aria-hidden="true"
              />
              <span>{readyToRelease ? 'Release to refresh' : 'Pull to refresh'}</span>
            </>
          )}
        </div>
      </div>

      {/* Elastically Translated Content */}
      <div
        style={{
          transform: pullOffset > 0 ? `translate3d(0, ${Math.round(pullOffset * 0.12)}px, 0)` : undefined,
          transition:
            phase === 'pulling' ? 'none' : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
}
