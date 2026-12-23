/** When new gradings arrive, in Vietnam time, as shown to the learner. */
export function formatQuotaReset(resetAt: string, lang: string): { time: string; date: string } {
  return { time: formatResetTime(resetAt, lang), date: formatResetDate(resetAt, lang) };
}

function formatResetTime(resetAt: string, lang: string): string {
  if (!resetAt) return "00:00";
  const date = new Date(resetAt);
  if (isNaN(date.getTime())) return "00:00";
  return date.toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

function formatResetDate(resetAt: string, lang: string): string {
  if (!resetAt) return "";
  const date = new Date(resetAt);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}
