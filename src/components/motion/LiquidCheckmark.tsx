interface LiquidCheckmarkProps {
  className?: string;
  strokeWidth?: number;
  ringColorClass?: string;
  animate?: boolean;
}

export function LiquidCheckmark({
  className = 'w-4 h-4',
  strokeWidth = 2.6,
  ringColorClass = 'bg-emerald-400/50',
  animate = true,
}: LiquidCheckmarkProps) {
  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      {animate && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full ${ringColorClass} animate-liquid-ring`}
        />
      )}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="w-full h-full relative z-10 overflow-visible"
        aria-hidden="true"
      >
        <path
          d="M5 12.5L9.5 17L19 7.5"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={animate ? { strokeDasharray: 24, strokeDashoffset: 0 } : undefined}
          className={animate ? 'animate-liquid-check' : undefined}
        />
      </svg>
    </span>
  );
}
