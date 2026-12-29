import { registerAs } from '@nestjs/config';

export const paymentConfig = registerAs('payment', () => ({
  sepay: {
    bankCode: process.env.SEPAY_BANK_CODE,
    accountNumber: process.env.SEPAY_ACCOUNT_NUMBER,
    apiToken: process.env.SEPAY_API_TOKEN,
    webhookKey: process.env.SEPAY_WEBHOOK_KEY,
  },
  email: {
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    apiToken: process.env.CLOUDFLARE_EMAIL_API_TOKEN,
    from: process.env.EMAIL_FROM?.trim() || 'noreply@writebuddy.io.vn',
  },
}));

export type PaymentConfig = ReturnType<typeof paymentConfig>;
