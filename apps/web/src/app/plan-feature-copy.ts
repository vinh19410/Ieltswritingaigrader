import { PRICING_TIERS } from "@writebuddy/contracts";
import type { TFunction } from "i18next";

type SoldPlan = "free" | "premium";
type SoldFeature = (typeof PRICING_TIERS)[SoldPlan]["features"][number];

/** The shared price list names its features in Vietnamese; the copy files say them in the reader's language. */
const FEATURE_KEYS: Record<SoldFeature, string> = {
  "Band score 4 tiêu chí": "criteria",
  "3 lần chấm/ngày": "dailyGradings",
  "Bài tập luyện viết cơ bản": "basicPractice",
  "Chấm bài không giới hạn": "unlimitedGradings",
  "Feedback chi tiết": "detailedFeedback",
  "Bài tập luyện viết đầy đủ": "fullPractice",
  "Writing guides": "guides",
  "Lịch sử bài viết": "history",
};

export function getPlanFeatures(plan: SoldPlan, t: TFunction): string[] {
  const { features, dailyGradingLimit } = PRICING_TIERS[plan];
  return features.map((feature) =>
    t(`billing:plans.features.${FEATURE_KEYS[feature]}`, { limit: dailyGradingLimit }),
  );
}
