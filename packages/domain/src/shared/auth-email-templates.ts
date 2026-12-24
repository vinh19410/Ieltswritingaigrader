export type AuthEmailKind = 'reset' | 'verify';

export interface AuthEmailData {
  kind: AuthEmailKind;
  url: string;
}

export interface AuthEmailContent {
  subject: string;
  html: string;
}

const COPY: Record<AuthEmailKind, { subject: string; heading: string; intro: string; action: string; ignore: string }> = {
  reset: {
    subject: 'WriteBuddy — Đặt lại mật khẩu',
    heading: 'Đặt lại mật khẩu',
    intro: 'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản WriteBuddy của bạn.',
    action: 'Đặt lại mật khẩu',
    ignore: 'Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu của bạn không thay đổi.',
  },
  verify: {
    subject: 'WriteBuddy — Xác minh email',
    heading: 'Xác minh email',
    intro: 'Cảm ơn bạn đã đăng ký WriteBuddy. Hãy xác minh email để bắt đầu sử dụng.',
    action: 'Xác minh email',
    ignore: 'Nếu bạn không đăng ký WriteBuddy, đừng bấm liên kết này và hãy bỏ qua email.',
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * There is no name in the greeting: whoever registered the address chose it, and
 * the mail may reach someone else.
 */
export function authEmailTemplate(data: AuthEmailData): AuthEmailContent {
  const copy = COPY[data.kind];
  const safeUrl = escapeHtml(data.url);

  return {
    subject: copy.subject,
    html: `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h2 style="color: #1a1a1a;">${copy.heading}</h2>
  <p>Chào bạn,</p>
  <p>${copy.intro}</p>
  <a href="${safeUrl}" style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; margin: 16px 0;">${copy.action}</a>
  <p style="color: #666; font-size: 14px;">Liên kết có hiệu lực trong 1 giờ và chỉ dùng được một lần.</p>
  <p style="color: #666; font-size: 14px;">${copy.ignore}</p>
  <p style="color: #666; font-size: 14px;">— Đội ngũ WriteBuddy</p>
</body>
</html>`,
  };
}
