import { useRef, useState, useLayoutEffect, useEffect, type ReactNode } from 'react';

export interface GlidingTabOption<T extends string> {
  value: T;
  label: ReactNode;
  sublabel?: ReactNode;
  ariaLabel?: string;
}

interface GlidingTabsProps<T extends string> {
  options: readonly GlidingTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  containerClassName?: string;
  pillClassName?: string;
  activeTextClassName?: string;
  inactiveTextClassName?: string;
}

export function GlidingTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  size = 'md',
  containerClassName = 'bg-neutral-100 rounded-lg p-1',
  pillClassName = 'bg-white shadow-sm rounded-md',
  activeTextClassName = 'text-neutral-900',
  inactiveTextClassName = 'text-neutral-600 hover:text-neutral-900',
}: GlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = () => {
    const activeBtn = tabRefs.current.get(value);
    const container = containerRef.current;
    if (!activeBtn || !container) return;
    setPillStyle({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      ready: true,
    });
  };

  useLayoutEffect(() => {
    measure();
  }, [value, options.length]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(container);
    return () => ro.disconnect();
  }, [value]);

  const gridColsClass =
    options.length === 2
      ? 'grid-cols-2'
      : options.length === 3
        ? 'grid-cols-3'
        : options.length === 4
          ? 'grid-cols-4'
          : 'grid-flow-col auto-cols-fr';

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative grid ${gridColsClass} gap-0.5 ${fullWidth ? 'w-full' : 'w-full sm:w-auto sm:inline-grid'} ${containerClassName}`}
    >
      {/* Spring-Gliding Active Pill */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-0 will-change-transform ${pillClassName} ${
          pillStyle.ready ? 'opacity-100 transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]' : 'opacity-0'
        }`}
        style={{
          width: `${pillStyle.width}px`,
          transform: `translate3d(${pillStyle.left}px, 0, 0)`,
        }}
      />

      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              if (el) tabRefs.current.set(opt.value, el);
              else tabRefs.current.delete(opt.value);
            }}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={opt.ariaLabel}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 flex flex-col items-center justify-center rounded-md text-center transition-colors duration-200 whitespace-nowrap cursor-pointer ${
              size === 'sm' ? 'px-2.5 py-1.5 text-[11px]' : 'px-2.5 sm:px-3.5 py-2 text-xs'
            } font-semibold ${active ? activeTextClassName : inactiveTextClassName}`}
          >
            <span>{opt.label}</span>
            {opt.sublabel && (
              <span className="text-[10px] sm:text-[11px] font-mono font-normal text-neutral-500 tabular-nums mt-0.5">
                {opt.sublabel}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
