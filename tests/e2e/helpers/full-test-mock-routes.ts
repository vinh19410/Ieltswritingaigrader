import type { Page } from '@playwright/test';

const TASK1_CHART_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 240" width="560" height="240">
    <rect width="560" height="240" rx="8" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="280" y="28" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="#0f172a">Households in Owned vs Rented Accommodation (1918–2011)</text>
    <line x1="60" y1="195" x2="520" y2="195" stroke="#94a3b8" stroke-width="1.5"/>
    <line x1="60" y1="45" x2="60" y2="195" stroke="#94a3b8" stroke-width="1.5"/>
    <rect x="95" y="160" width="28" height="35" rx="3" fill="#2563eb"/>
    <rect x="127" y="80" width="28" height="115" rx="3" fill="#94a3b8"/>
    <text x="125" y="214" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#475569">1918</text>
    <rect x="215" y="120" width="28" height="75" rx="3" fill="#2563eb"/>
    <rect x="247" y="120" width="28" height="75" rx="3" fill="#94a3b8"/>
    <text x="245" y="214" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#475569">1971</text>
    <rect x="335" y="92" width="28" height="103" rx="3" fill="#2563eb"/>
    <rect x="367" y="148" width="28" height="47" rx="3" fill="#94a3b8"/>
    <text x="365" y="214" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#475569">2001</text>
    <rect x="445" y="98" width="28" height="97" rx="3" fill="#2563eb"/>
    <rect x="477" y="142" width="28" height="53" rx="3" fill="#94a3b8"/>
    <text x="475" y="214" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#475569">2011</text>
  </svg>`,
)}`;

export const MOCK_TASK1_QUESTION = {
  id: 'q-task1-housing-1918-2011',
  task: 'task1' as const,
  type: 'bar chart',
  title: 'Housing tenure in England and Wales (1918–2011)',
  prompt:
    'The chart below shows the percentage of households in owned and rented accommodation in England and Wales between 1918 and 2011. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
  imageUrl: TASK1_CHART_DATA_URI,
};

export const MOCK_TASK2_QUESTION = {
  id: 'q-task2-technology-complexity',
  task: 'task2' as const,
  type: 'discussion',
  title: 'Technology and daily life complexity',
  prompt:
    'Some people believe that technology has made our lives more complex. Others think it has made life easier. Discuss both views and give your opinion.',
};

export const SAMPLE_TASK1_ESSAY =
  'The bar chart illustrates the proportion of households that owned or rented their accommodation in England and Wales from 1918 to 2011. Overall, home ownership rose dramatically over the period, whereas rented accommodation experienced a steady decline before recovering slightly in the final decade. In 1918, roughly 77% of households lived in rented properties, while only 23% owned their homes. By 1971, the two figures had reached parity at 50% each.';

export const SAMPLE_TASK2_ESSAY =
  'Modern digital tools have transformed every aspect of human society. While some argue that constant connectivity makes daily routines overwhelming, others contend that technological innovation has simplified work and communication. In my view, technology predominantly makes life easier when managed with healthy boundaries. On the one hand, information overload can create stress. On the other hand, automation and instant communication save hours of manual effort every day.';

function delayMs(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
}

function buildNoResponse(task: 'task1' | 'task2') {
  const zeroCriterion = { band: 0 as const, description: 'Không có bài làm.', strengths: [], weaknesses: [], suggestions: [] };
  const q = task === 'task1' ? MOCK_TASK1_QUESTION : MOCK_TASK2_QUESTION;
  return {
    status: 'no_response' as const,
    overallBand: 0 as const,
    taskResponse: zeroCriterion,
    coherenceCohesion: zeroCriterion,
    lexicalResource: zeroCriterion,
    grammaticalRange: zeroCriterion,
    essay: { content: '', question: q.prompt, task, type: q.type, questionId: q.id },
    errors: [],
    wordCount: 0 as const,
  };
}

function buildCriterionScore(band: number, description: string, strength: string, weakness: string) {
  return {
    band,
    description,
    strengths: [{ text: strength, canUpgradeFurther: true, upgradeHint: 'Mở rộng thêm dẫn chứng cụ thể.' }],
    weaknesses: [weakness],
    suggestions: [{ problem: weakness, fix: 'Sử dụng cấu trúc mệnh đề quan hệ và từ nối học thuật.', explanation: 'Giúp tăng độ mạch lạc và điểm tiêu chí.' }],
  };
}

export function buildCompletedFullTestResponse(task1Content: string, task2Content: string) {
  const task1Graded = {
      overallBand: 6.5,
      taskResponse: buildCriterionScore(6.5, 'Nêu được xu hướng tổng quan rõ ràng và so sánh mốc 1918–2011.', 'Có câu Overview rõ ràng.', 'Thiếu số liệu giai đoạn 2001–2011.'),
      coherenceCohesion: buildCriterionScore(6.5, 'Bố cục mạch lạc theo trình tự thời gian.', 'Sử dụng từ nối Overall, By 1971 hợp lý.', 'Cần tách rõ 2 đoạn thân bài.'),
      lexicalResource: buildCriterionScore(6.5, 'Từ vựng mô tả xu hướng chính xác (rose dramatically, parity).', 'Dùng tốt cụm reached parity.', 'Lặp từ households nhiều lần.'),
      grammaticalRange: buildCriterionScore(6.5, 'Kết hợp câu đơn và câu phức có mệnh đề phụ.', 'Sử dụng thì quá khứ hoàn thành chính xác.', 'Cần thêm cấu trúc bị động và phân từ.'),
      essay: { content: task1Content, question: MOCK_TASK1_QUESTION.prompt, task: 'task1', type: 'bar chart', questionId: MOCK_TASK1_QUESTION.id },
      errors: [{
        category: 'Lexical Choice',
        count: 1,
        examples: [{
          text: 'roughly 77%',
          correction: 'approximately 77%',
          explanation: 'Dùng "approximately" mang sắc thái trang trọng hơn trong Academic Writing Task 1.',
          criterion: 'lexicalResource',
          severity: 'minor',
        }],
      }],
      strengthsSummary: [
        'Overview tóm tắt chính xác xu hướng đảo chiều giữa thuê nhà và sở hữu nhà.',
        'Sử dụng từ vựng học thuật tốt: "reached parity", "rose dramatically".',
        'Số liệu năm 1918 và 1971 được đối chiếu trực tiếp, rõ ràng.',
        'Ngữ pháp chia thì quá khứ và quá khứ hoàn thành chuẩn xác.',
        'Cấu trúc câu tương phản với "whereas" và "while" tự nhiên.',
      ],
  };
  const task2Graded = {
      overallBand: 7.5,
      taskResponse: buildCriterionScore(7.5, 'Bàn luận cân bằng cả hai quan điểm và nêu rõ lập trường cá nhân.', 'Luận điểm rõ ràng, trả lời trực tiếp câu hỏi.', 'Có thể mở rộng thêm ví dụ thực tế ở đoạn phản biện.'),
      coherenceCohesion: buildCriterionScore(7.5, 'Liên kết ý mượt mà giữa các câu bằng On the one hand / On the other hand.', 'Mạch lập luận chặt chẽ.', 'Kết bài có thể tóm lược sâu hơn.'),
      lexicalResource: buildCriterionScore(7.5, 'Sử dụng nhiều collocation tự nhiên (constant connectivity, healthy boundaries).', 'Collocation học thuật chính xác.', 'Một vài tính từ có thể nâng cấp thêm.'),
      grammaticalRange: buildCriterionScore(7.5, 'Đa dạng cấu trúc câu phức và mệnh đề nhượng bộ.', 'Không có lỗi ngữ pháp gây hiểu nhầm.', 'Có thể bổ sung cấu trúc đảo ngữ.'),
      essay: { content: task2Content, question: MOCK_TASK2_QUESTION.prompt, task: 'task2', type: 'discussion', questionId: MOCK_TASK2_QUESTION.id },
      errors: [{
        category: 'Collocation Refinement',
        count: 1,
        examples: [{
          text: 'create stress',
          correction: 'induce chronic stress',
          explanation: 'Cụm "induce chronic stress" học thuật và giàu sức biểu đạt hơn trong Task 2.',
          criterion: 'lexicalResource',
          severity: 'low',
        }],
      }],
      strengthsSummary: [
        'Trả lời trọn vẹn cả hai vế thảo luận và thể hiện quan điểm cá nhân rõ ràng.',
        'Sử dụng collocation chủ đề công nghệ tự nhiên: "constant connectivity", "information overload".',
        'Liên kết đoạn mạch lạc với "While some argue...", "On the one hand...".',
        'Độ chính xác ngữ pháp cao, câu phức đa dạng.',
        'Giọng văn học thuật, khách quan và thuyết phục.',
      ],
  };
  return {
    status: 'completed' as const,
    fullTestSessionId: '671000000000000000000001',
    task1Result: task1Content.trim() ? task1Graded : buildNoResponse('task1'),
    task2Result: task2Content.trim() ? task2Graded : buildNoResponse('task2'),
  };
}

export async function installFullTestMocks(page: Page, options?: { submitDelayMs?: number }) {
  const now = Date.now();
  const exp = Math.floor(now / 1000) + 3600;
  const fakeJwtPayload = Buffer.from(
    JSON.stringify({ exp, iat: Math.floor(now / 1000) - 60, sub: 'user_test123', sid: 'sess_test123' }),
  ).toString('base64url');
  const fakeJwt = `eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.${fakeJwtPayload}.fakesig`;

  const corsHeaders = {
    'access-control-allow-origin': 'http://localhost:9000',
    'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': '*',
  };

  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = async () => {};
  });

  await page.route('**/v1/client**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders });
    if (route.request().url().includes('/tokens')) {
      return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ object: 'token', jwt: fakeJwt }) });
    }
    const mockUser = {
      id: 'user_test123', object: 'user', first_name: 'Minh', last_name: 'Nguyễn', image_url: '', has_image: false,
      primary_email_address_id: 'idn_1', email_addresses: [{ id: 'idn_1', object: 'email_address', email_address: 'minh.nguyen@writebuddy.test', verification: { status: 'verified', strategy: 'email_code' }, linked_to: [] }],
      phone_numbers: [], web3_wallets: [], passkeys: [], external_accounts: [], enterprise_accounts: [], organization_memberships: [],
      public_metadata: {}, unsafe_metadata: {}, last_sign_in_at: now, created_at: now - 86400000, updated_at: now,
    };
    const mockClient = {
      object: 'client', id: 'client_test123', last_active_session_id: 'sess_test123', created_at: now - 86400000, updated_at: now,
      sessions: [{ id: 'sess_test123', object: 'session', status: 'active', expire_at: now + 86400000, abandon_at: now + 86400000 * 7, last_active_at: now, user: mockUser, public_user_data: { first_name: 'Minh', last_name: 'Nguyễn', identifier: 'minh.nguyen@writebuddy.test', user_id: 'user_test123' }, last_active_token: { object: 'token', jwt: fakeJwt } }],
    };
    await route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ response: mockClient, client: mockClient }) });
  });

  await page.route('http://localhost:9001/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders });
    const url = new URL(route.request().url());
    const json = (body: unknown, extraHeaders?: Record<string, string>) =>
      route.fulfill({ status: 200, contentType: 'application/json', headers: { ...corsHeaders, ...extraHeaders }, body: JSON.stringify(body) });

    if (url.pathname === '/onboarding/status') return json({ completed: true, targetBand: 7.0 });
    if (url.pathname === '/quota') return json({ remaining: 5, total: 5, resetAt: new Date(now + 86400000).toISOString() });
    if (url.pathname === '/user-settings') return json({ targetBand: 7.0, emailNotifications: true });
    if (url.pathname === '/subscriptions/current') return json({ tier: 'free', status: 'active' });
    if (url.pathname === '/admin/me') return json({ isAdmin: false, role: null });
    if (url.pathname === '/writing-questions') {
      const task = url.searchParams.get('task');
      const items = task === 'task1' ? [MOCK_TASK1_QUESTION] : task === 'task2' ? [MOCK_TASK2_QUESTION] : [MOCK_TASK1_QUESTION, MOCK_TASK2_QUESTION];
      return json({ items, total: items.length });
    }
    if (url.pathname === '/grading/full-test' && route.request().method() === 'POST') {
      const payload = route.request().postDataJSON() as { essays: { task1: { content: string }; task2: { content: string } } };
      if (options?.submitDelayMs) await delayMs(options.submitDelayMs);
      return json(buildCompletedFullTestResponse(payload.essays.task1.content, payload.essays.task2.content));
    }
    return json({ items: [], total: 0 });
  });
}
