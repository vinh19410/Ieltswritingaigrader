import { cn } from "./ui/utils";

interface WriteBuddyLogoProps {
  /** Total height in px (icon + wordmark scale proportionally) */
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

/** Standalone icon mark — indigo rounded square with W stroke */
export function WriteBuddyIcon({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" fill="#6366F1" />
      <path
        d="M5.5 9L9.5 23L14 15L18.5 23L22.5 9"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Full WriteBuddy logo — icon mark + optional wordmark.
 * Use showWordmark={false} for collapsed sidebar / favicon contexts.
 */
export function WriteBuddyLogo({ size = 32, showWordmark = true, className }: WriteBuddyLogoProps) {
  const labelSize = Math.round(size * 0.44);
  const taglineSize = Math.round(size * 0.31);

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <WriteBuddyIcon size={size} />
      {showWordmark && (
        <div className="min-w-0 leading-tight">
          <span
            className="block truncate font-semibold tracking-tight text-foreground"
            style={{ fontSize: labelSize }}
          >
            WriteBuddy
          </span>
          <span
            className="block truncate text-muted-foreground"
            style={{ fontSize: taglineSize }}
          >
            IELTS Writing AI
          </span>
        </div>
      )}
    </div>
  );
}
