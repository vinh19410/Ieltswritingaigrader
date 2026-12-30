/** The mail a learner asked for when they picked a time for the next lesson. */
export function learnReminderEmailTemplate({ learnUrl }: { learnUrl: string }): { subject: string; html: string } {
  return {
    subject: 'WriteBuddy — Đến giờ học viết rồi',
    html: `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h2 style="color: #1a1a1a;">Đến giờ học viết rồi</h2>
  <p>Chào bạn,</p>
  <p>Bạn đã hẹn WriteBuddy nhắc học vào giờ này. Bài tiếp theo mất khoảng 15 phút.</p>
  <a href="${learnUrl}" style="display: inline-block; background: #4f46e5; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; margin: 16px 0;">Học tiếp</a>
  <p style="color: #666; font-size: 14px;">Đây là email một lần. WriteBuddy chỉ nhắc lại khi bạn chọn giờ mới.</p>
  <p style="color: #666; font-size: 14px;">— Đội ngũ WriteBuddy</p>
</body>
</html>`,
  };
}
