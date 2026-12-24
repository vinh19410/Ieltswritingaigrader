import { useId } from "react";
import { useTranslation } from "react-i18next";

export type MeoCamPose = "neutral" | "point" | "cheer" | "strict";
export type MeoCamSize = 40 | 44 | 56 | 64;

const OUTLINE = "#1D3557";
const GLASSES = "#6366F1";
const FUR = "#FDBA74";
const PINK = "#F9A8D4";

/**
 * The orange cat mascot. Its colours are fixed brand colours in both themes.
 * Use at most one per screen, and none in the writing room, checkout or admin.
 */
export function MeoCam({
  pose = "neutral",
  size = 56,
  decorative = true,
  title,
  className,
}: {
  pose?: MeoCamPose;
  size?: MeoCamSize;
  /** False when the picture says something the text around it does not. */
  decorative?: boolean;
  /** Read out when not decorative. Defaults to the mascot's name. */
  title?: string;
  className?: string;
}) {
  const { t } = useTranslation("shell");
  const titleId = useId();
  const accessibility = decorative
    ? { "aria-hidden": true as const }
    : { role: "img", "aria-labelledby": titleId };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      data-pose={pose}
      className={className}
      {...accessibility}
    >
      {decorative ? null : <title id={titleId}>{title ?? t("mascotName")}</title>}

      <g stroke={OUTLINE} strokeWidth="2.6" strokeLinejoin="round" fill={FUR}>
        <path d="M18 28 L14 10 L31 19 Z" />
        <path d="M62 28 L66 10 L49 19 Z" />
      </g>
      <path d="M19 23 L17 14 L26 19 Z" fill={PINK} />
      <path d="M61 23 L63 14 L54 19 Z" fill={PINK} />

      <ellipse cx="40" cy="38" rx="25" ry="21" fill={FUR} stroke={OUTLINE} strokeWidth="2.6" />
      <path
        d="M35 18 L37 25 M40 17 L40 25 M45 18 L43 25"
        stroke="#F97316"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <ellipse cx="40" cy="45" rx="11" ry="7.5" fill="#FFF7ED" />

      <g stroke={GLASSES} strokeWidth="2.8" fill="rgba(255,255,255,0.55)">
        <rect x="21" y="28" width="17" height="14" rx="5" />
        <rect x="42" y="28" width="17" height="14" rx="5" />
        <line x1="38" y1="35" x2="42" y2="35" />
      </g>
      <Eyes pose={pose} />

      <polygon
        points="37.5,42 42.5,42 40,45"
        fill={PINK}
        stroke={OUTLINE}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M35 48 Q40 52 45 48" stroke={OUTLINE} strokeWidth="2" strokeLinecap="round" />

      <path d="M22 57 Q40 64 58 57" stroke={GLASSES} strokeWidth="6" strokeLinecap="round" />
      <circle cx="40" cy="65" r="8" fill="#FFD93D" stroke={OUTLINE} strokeWidth="2.2" />
      <path
        d="M36 62 L38 68 L40 64 L42 68 L44 62"
        stroke={OUTLINE}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {pose === "point" || pose === "strict" ? (
        <g transform="translate(59,46) rotate(-25)">
          <rect width="5" height="22" rx="2.5" fill="#EF4444" stroke={OUTLINE} strokeWidth="1.8" />
          <polygon points="0,22 5,22 2.5,27" fill={OUTLINE} />
        </g>
      ) : null}
      {pose === "cheer" ? (
        <path
          d="M71 7 L72.8 12.2 L78 14 L72.8 15.8 L71 21 L69.2 15.8 L64 14 L69.2 12.2 Z"
          fill="#FFD93D"
          stroke={OUTLINE}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  );
}

function Eyes({ pose }: { pose: MeoCamPose }) {
  if (pose === "cheer") {
    return (
      <path
        d="M26 35 Q30 30 34 35 M46 35 Q50 30 54 35"
        stroke={OUTLINE}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    );
  }

  if (pose === "strict") {
    return (
      <>
        <path
          d="M25 31 L34 33 M55 31 L46 33"
          stroke={OUTLINE}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="30" cy="36" r="2.6" fill={OUTLINE} />
        <circle cx="50" cy="36" r="2.6" fill={OUTLINE} />
      </>
    );
  }

  return (
    <>
      <circle cx="30" cy="35" r="2.8" fill={OUTLINE} />
      <circle cx="50" cy="35" r="2.8" fill={OUTLINE} />
      <circle cx="31" cy="34" r="0.9" fill="#FFF" />
      <circle cx="51" cy="34" r="0.9" fill="#FFF" />
    </>
  );
}
