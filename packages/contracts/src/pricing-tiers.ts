export const PRICING_TIERS = {
  free: {
    id: 'free',
    name: 'Miễn phí',
    price: 0,
    currency: 'VND',
    period: null,
    dailyGradingLimit: 3,
    features: [
      'Band score 4 tiêu chí',
      '3 lần chấm/ngày',
      'Bài tập luyện viết cơ bản',
    ],
  },
  student: {
    id: 'student',
    name: 'Student',
    price: 59000,
    currency: 'VND',
    period: 'month',
    annualPrice: 499000,
    dailyGradingLimit: null,
    features: [
      'Chấm bài không giới hạn',
      'Feedback chi tiết',
      'Bài tập luyện viết đầy đủ',
      'Writing guides',
      'Lịch sử bài viết (sắp ra mắt)',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    price: 119000,
    currency: 'VND',
    period: 'month',
    dailyGradingLimit: null,
    available: false,
    features: [
      'Tất cả tính năng Student',
      'Giải thích lỗi bằng tiếng Việt',
      'Phân tích chi tiết nâng cao',
      'Theo dõi tiến độ',
    ],
  },
} as const;

export type TierId = keyof typeof PRICING_TIERS;
