import { registerAs } from '@nestjs/config';

export const paymentConfig = registerAs('payment', () => ({
  sepay: {
    bankCode: process.env.SEPAY_BANK_CODE,
    accountNumber: process.env.SEPAY_ACCOUNT_NUMBER,
    apiToken: process.env.SEPAY_API_TOKEN,
    webhookKey: process.env.SEPAY_WEBHOOK_KEY,
  },
  resend: {
    apiKey: process.env.RESEND_API_KEY,
    fromEmail: process.env.RESEND_FROM_EMAIL || 'noreply@writebuddy.vn',
  },
}));

export type PaymentConfig = ReturnType<typeof paymentConfig>;
