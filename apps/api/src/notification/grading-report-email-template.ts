/**
 * Email clients strip <style> blocks, external fonts, flexbox, and grid, so this template stays on
 * nested tables with inline styles and a VML fallback for the Outlook desktop button.
 */

/** One tile under the overall score: per-criterion bands for a single essay, per-task bands for a Full Test. */
export interface GradingReportBreakdownItem {
  label: string;
  band: number;
}

export interface GradingReportEmailData {
  mode: 'single' | 'full-test';
  overallBand?: number;
  exportedAtIso: string;
  breakdown?: GradingReportBreakdownItem[];
  /** When set, the email links to the public PDF instead of attaching bytes. */
  pdfUrl?: string;
}

const FONT_STACK = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const PAGE_BACKGROUND = '#f4f4f5';
const CARD_BORDER = '#e4e4e7';
const BRAND_INK = '#030213';
const ACCENT = '#2563eb';
const TEXT_STRONG = '#18181b';
const TEXT_MUTED = '#71717a';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function bandScoreBlock(overallBand: number | undefined): string {
  if (typeof overallBand !== 'number') return '';

  return `
          <tr>
            <td style="padding:0 28px 24px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#fafafa;border:1px solid ${CARD_BORDER};border-radius:10px;">
                <tr>
                  <td align="center" style="padding:28px 20px;font-family:${FONT_STACK};">
                    <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${TEXT_MUTED};">Overall Band Score</p>
                    <p style="margin:0;font-size:56px;line-height:1;font-weight:700;letter-spacing:-0.03em;color:${ACCENT};">${overallBand.toFixed(1)}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
}

function breakdownCell(item: GradingReportBreakdownItem | undefined): string {
  if (!item) {
    return '<td width="49%" style="width:49%;">&nbsp;</td>';
  }

  return `<td width="49%" style="width:49%;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid ${CARD_BORDER};border-radius:8px;">
                      <tr>
                        <td style="padding:12px 14px;font-family:${FONT_STACK};">
                          <p style="margin:0 0 4px 0;font-size:11px;font-weight:600;letter-spacing:0.04em;color:${TEXT_MUTED};">${escapeHtml(item.label)}</p>
                          <p style="margin:0;font-size:20px;line-height:1.2;font-weight:600;color:${TEXT_STRONG};">${item.band.toFixed(1)}</p>
                        </td>
                      </tr>
                    </table>
                  </td>`;
}

function breakdownBlock(items: GradingReportBreakdownItem[] | undefined): string {
  if (!items?.length) return '';

  const rows: string[] = [];
  for (let index = 0; index < items.length; index += 2) {
    if (rows.length) {
      rows.push('<tr><td colspan="3" style="height:12px;font-size:0;line-height:0;">&nbsp;</td></tr>');
    }
    rows.push(`<tr>
                  ${breakdownCell(items[index])}
                  <td width="2%" style="width:2%;">&nbsp;</td>
                  ${breakdownCell(items[index + 1])}
                </tr>`);
  }

  return `
          <tr>
            <td style="padding:0 28px 24px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                ${rows.join('\n                ')}
              </table>
            </td>
          </tr>`;
}

function callToActionBlock(pdfUrl: string | undefined): string {
  if (!pdfUrl) {
    return `
          <tr>
            <td align="center" style="padding:0 28px 24px 28px;font-family:${FONT_STACK};font-size:15px;line-height:1.55;color:#52525b;">
              File PDF đầy đủ được đính kèm trong email này.
            </td>
          </tr>`;
  }

  const safeUrl = escapeHtml(pdfUrl);

  return `
          <tr>
            <td align="center" style="padding:0 28px 12px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" bgcolor="${ACCENT}" style="border-radius:8px;">
                    <!--[if mso]>
                    <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${safeUrl}" style="height:48px;v-text-anchor:middle;width:240px;" arcsize="16%" stroke="f" fillcolor="${ACCENT}">
                      <w:anchorlock/>
                      <center style="color:#ffffff;font-family:Segoe UI,sans-serif;font-size:16px;font-weight:600;">Tải báo cáo PDF</center>
                    </v:roundrect>
                    <![endif]-->
                    <!--[if !mso]><!-- -->
                    <a href="${safeUrl}" target="_blank" style="display:inline-block;padding:15px 40px;font-family:${FONT_STACK};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;background-color:${ACCENT};mso-hide:all;">Tải báo cáo PDF</a>
                    <!--<![endif]-->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:0 28px 24px 28px;font-family:${FONT_STACK};font-size:12px;line-height:1.6;color:#a1a1aa;word-break:break-all;">
              Nếu nút không hoạt động, dùng liên kết này:<br>
              <a href="${safeUrl}" style="color:${ACCENT};text-decoration:underline;">${safeUrl}</a>
            </td>
          </tr>`;
}

export function gradingReportEmailTemplate(data: GradingReportEmailData): string {
  const dateFormatted = new Date(data.exportedAtIso).toLocaleDateString('vi-VN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const modeLabel = data.mode === 'full-test' ? 'Full Test' : 'bài viết';
  const preheader = typeof data.overallBand === 'number'
    ? `Overall Band ${data.overallBand.toFixed(1)} — báo cáo chấm điểm của bạn đã sẵn sàng`
    : 'Báo cáo chấm điểm IELTS Writing của bạn đã sẵn sàng';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Báo cáo chấm điểm IELTS Writing</title>
</head>
<body style="margin:0;padding:0;background-color:${PAGE_BACKGROUND};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${PAGE_BACKGROUND};opacity:0;">${preheader}</div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${PAGE_BACKGROUND};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background-color:#ffffff;border:1px solid ${CARD_BORDER};border-radius:12px;overflow:hidden;">

          <tr>
            <td style="background-color:${BRAND_INK};padding:18px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="font-family:${FONT_STACK};font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;">WriteBuddy</td>
                  <td align="right" style="font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#dbe1ff;white-space:nowrap;">IELTS Writing</td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:32px 28px 8px 28px;font-family:${FONT_STACK};">
              <h1 style="margin:0;font-size:24px;line-height:1.3;font-weight:700;letter-spacing:-0.02em;color:#09090b;">Báo cáo chấm điểm IELTS Writing</h1>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:12px 28px 24px 28px;font-family:${FONT_STACK};font-size:15px;line-height:1.6;color:#52525b;">
              Chào bạn, đây là kết quả chấm điểm <strong style="color:${TEXT_STRONG};">${modeLabel}</strong> của bạn, xuất ngày <strong style="color:${TEXT_STRONG};">${dateFormatted}</strong>.
            </td>
          </tr>
${bandScoreBlock(data.overallBand)}
${breakdownBlock(data.breakdown)}
${callToActionBlock(data.pdfUrl)}

          <tr>
            <td style="padding:4px 28px 0 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr><td style="border-top:1px solid ${CARD_BORDER};font-size:0;line-height:0;">&nbsp;</td></tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 28px 8px 28px;font-family:${FONT_STACK};font-size:13px;line-height:1.6;font-style:italic;color:${TEXT_MUTED};">
              Lưu ý: điểm số và nhận xét chỉ mang tính tham khảo. Kết quả IELTS chính thức có thể khác.
            </td>
          </tr>

          <tr>
            <td style="padding:12px 28px 32px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="40" style="width:40px;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="40" style="width:40px;height:40px;background-color:${BRAND_INK};border-radius:20px;">
                      <tr>
                        <td align="center" style="font-family:${FONT_STACK};font-size:13px;font-weight:700;color:#ffffff;height:40px;line-height:40px;">WB</td>
                      </tr>
                    </table>
                  </td>
                  <td style="padding-left:12px;font-family:${FONT_STACK};">
                    <p style="margin:0;font-size:14px;font-weight:600;color:${TEXT_STRONG};">— Đội ngũ WriteBuddy</p>
                    <p style="margin:2px 0 0 0;font-size:12px;color:${TEXT_MUTED};">Chấm điểm IELTS Writing bằng AI</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td align="center" style="background-color:#fafafa;border-top:1px solid ${CARD_BORDER};padding:18px 28px;font-family:${FONT_STACK};font-size:11px;line-height:1.6;color:#a1a1aa;">
              <strong style="color:${TEXT_MUTED};">WriteBuddy</strong> · Expert IELTS Writing feedback, instantly.<br>
              Bạn nhận email này vì đã yêu cầu gửi báo cáo chấm điểm.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
