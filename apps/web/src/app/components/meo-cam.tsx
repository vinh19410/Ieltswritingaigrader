import { useTranslation } from "react-i18next";
import { cn } from "./ui/utils";

export type MeoCamPose = "neutral" | "point" | "cheer" | "strict";
/** The poses of the weekly streak, drawn full length only. */
export type MeoCamStreakPose = "sleep" | "fire";
type SmallSize = 44 | 56 | 64;
type FullBodySize = 112 | 240 | 420;
export type MeoCamSize = SmallSize | FullBodySize;

/** Below this the whole body is too small to read, so only the head and shoulders are shown. */
const FULL_BODY_FROM = 96;

/**
 * Mèo Cam, the orange cat mascot, rendered from the 3D model in `scripts/mascot`.
 * It moves for about four seconds when it appears, then rests; only the fire keeps burning. With
 * reduced motion it never moves.
 * Use at most one per screen, and none in the writing room, checkout or admin.
 */
export function MeoCam({
  pose = "neutral",
  size = 56,
  decorative = true,
  title,
  className,
}: {
  /** False when the picture says something the text around it does not. */
  decorative?: boolean;
  /** Read out when not decorative. Defaults to the mascot's name. */
  title?: string;
  className?: string;
} & (
  | { pose?: MeoCamPose; size?: MeoCamSize }
  | { pose: MeoCamStreakPose; size: FullBodySize }
)) {
  const { t } = useTranslation("shell");
  const picture = `/mascot/meo-cam-${pose}${size < FULL_BODY_FROM ? "-bust" : ""}`;

  return (
    <picture className={cn("block shrink-0", className)}>
      <source media="(prefers-reduced-motion: reduce)" srcSet={`${picture}-still.webp`} />
      <img
        src={`${picture}.webp`}
        alt={decorative ? "" : (title ?? t("mascotName"))}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        draggable={false}
        data-pose={pose}
      />
    </picture>
  );
}
