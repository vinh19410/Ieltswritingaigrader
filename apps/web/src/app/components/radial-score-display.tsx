interface RadialScoreDisplayProps {
  score: number;
  /** Read out in place of the drawing, e.g. "Overall band 6.5 out of 9". */
  label: string;
  maxScore?: number;
  size?: number;
}

export function RadialScoreDisplay({
  score,
  label,
  maxScore = 9,
  size = 84,
}: RadialScoreDisplayProps) {
  const fraction = Math.min(Math.max(score / maxScore, 0), 1);
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      role="img"
      aria-label={label}
      className="relative shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-border"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          strokeLinecap="round"
          className="stroke-primary"
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center text-2xl font-extrabold text-primary tabular-nums"
      >
        {score.toFixed(1)}
      </span>
    </div>
  );
}
