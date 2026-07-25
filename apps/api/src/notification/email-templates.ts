interface ReceiptData {
  amount: number;
  orderCode: string;
  tier: string;
  period: string;
}

export function paymentReceiptTemplate(data: ReceiptData): string {
  const periodLabel = data.period === 'yearly' ? '1 năm' : '1 tháng';
  const amountFormatted = data.amount.toLocaleString('vi-VN');

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h2 style="color: #1a1a1a;">Xác nhận thanh toán</h2>
  <p>Cảm ơn bạn đã nâng cấp lên gói <strong>Premium</strong>!</p>
  <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
    <tr><td style="padding: 8px 0; color: #666;">Mã đơn hàng</td><td style="padding: 8px 0; text-align: right;"><strong>${data.orderCode}</strong></td></tr>
    <tr><td style="padding: 8px 0; color: #666;">Gói</td><td style="padding: 8px 0; text-align: right;">Premium (${periodLabel})</td></tr>
    <tr><td style="padding: 8px 0; color: #666;">Số tiền</td><td style="padding: 8px 0; text-align: right;"><strong>${amountFormatted}đ</strong></td></tr>
  </table>
  <p>Bạn đã có thể sử dụng đầy đủ tính năng của WriteBuddy.</p>
  <p style="color: #666; font-size: 14px;">— Đội ngũ WriteBuddy</p>
</body>
</html>`;
}

interface GradingReportEmailData {
  mode: 'single' | 'full-test';
  overallBand?: number;
  exportedAtIso: string;
  /** When set, the email links to the public PDF instead of attaching bytes. */
  pdfUrl?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function gradingReportEmailTemplate(data: GradingReportEmailData): string {
  const dateFormatted = new Date(data.exportedAtIso).toLocaleDateString('vi-VN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const modeLabel = data.mode === 'full-test' ? 'Full Test' : 'bài viết';
  const bandRow = typeof data.overallBand === 'number'
    ? `<tr><td style="padding: 8px 0; color: #666;">Overall Band</td><td style="padding: 8px 0; text-align: right;"><strong>${data.overallBand}</strong></td></tr>`
    : '';
  const pdfCta = data.pdfUrl
    ? `<p style="margin: 28px 0;"><a href="${escapeHtml(data.pdfUrl)}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600;">Tải báo cáo PDF</a></p>
  <p style="color: #666; font-size: 13px;">Nếu nút không mở được, dùng liên kết này: <a href="${escapeHtml(data.pdfUrl)}">${escapeHtml(data.pdfUrl)}</a></p>`
    : '<p>File PDF đầy đủ được đính kèm trong email này.</p>';

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h2 style="color: #1a1a1a;">Báo cáo chấm điểm IELTS Writing</h2>
  <p>Đây là báo cáo chấm điểm ${modeLabel} của bạn, xuất ngày <strong>${dateFormatted}</strong>.</p>
  <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
    ${bandRow}
  </table>
  ${pdfCta}
  <p style="color: #666; font-size: 14px;">Điểm số và nhận xét chỉ mang tính tham khảo. Kết quả IELTS chính thức có thể khác.</p>
  <p style="color: #666; font-size: 14px;">— Đội ngũ WriteBuddy</p>
</body>
</html>`;
}

export function renewalReminderTemplate(endDate: Date): string {
  const dateFormatted = endDate.toLocaleDateString('vi-VN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h2 style="color: #1a1a1a;">Gói Premium sắp hết hạn</h2>
  <p>Gói Premium của bạn sẽ hết hạn vào <strong>${dateFormatted}</strong>.</p>
  <p>Để tiếp tục sử dụng đầy đủ tính năng, vui lòng gia hạn trước ngày hết hạn.</p>
  <a href="https://writebuddy.vn/plans" style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; margin: 16px 0;">Gia hạn ngay</a>
  <p style="color: #666; font-size: 14px;">Nếu bạn không gia hạn, tài khoản sẽ tự động chuyển về gói Miễn phí.</p>
  <p style="color: #666; font-size: 14px;">— Đội ngũ WriteBuddy</p>
</body>
</html>`;
}
