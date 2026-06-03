interface RadialScoreDisplayProps {
  score: number;
  maxScore?: number;
  size?: number;
  label?: string;
}

export function RadialScoreDisplay({
  score,
  maxScore = 9,
  size = 160,
  label,
}: RadialScoreDisplayProps) {
  const percentage = (score / maxScore) * 100;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  const getScoreColor = (band: number) => {
    if (band >= 8) return { stroke: "#22c55e", text: "text-green-500" };
    if (band >= 7) return { stroke: "#3b82f6", text: "text-blue-500" };
    if (band >= 6) return { stroke: "#eab308", text: "text-yellow-500" };
    if (band >= 5) return { stroke: "#f97316", text: "text-orange-500" };
    return { stroke: "#ef4444", text: "text-red-500" };
  };

  const color = getScoreColor(score);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          className="rotate-[-90deg]"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-muted/30"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color.stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`text-4xl font-bold ${color.text}`}>
            {score.toFixed(1)}
          </span>
          <span className="text-xs text-muted-foreground">/ {maxScore}</span>
        </div>
      </div>
      {label && (
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
      )}
    </div>
  );
}
