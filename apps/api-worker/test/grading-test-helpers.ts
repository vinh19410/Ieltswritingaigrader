import {
  aiUsageLogs,
  createD1Client,
  essays,
  fullTestSessions,
  gradingEmailDailyCounters,
  gradingEmailSends,
  gradingJobs,
  gradingResults,
  gradingRewrites,
  userDailyQuotas,
  userProgressStats,
  userSettings,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import type { WorkflowStepLike } from '../src/workflows/grading-types';

export const SAMPLE_ESSAY_TEXT =
  'Many people believes that online education is beneficial for university students in modern cities. '
  + 'However, students need discipline to succeed when studying remotely without classroom guidance.';

export function buildValidTask2AiJson(essayQuote = 'Many people believes'): string {
  const criterion = (band: number) => ({
    band,
    description: 'Bài viết đáp ứng tốt yêu cầu đề bài theo tiêu chuẩn IELTS.',
    strengths: [
      { text: `Có lập luận rõ ràng với "${essayQuote}" trong bài.`, canUpgradeFurther: true, upgradeHint: 'Mở rộng thêm dẫn chứng cụ thể.' },
      { text: `Trình bày mạch lạc khi nêu "online education is beneficial".`, canUpgradeFurther: false, upgradeHint: '' },
    ],
    weaknesses: [
      `Cần sửa lỗi hòa hợp chủ ngữ ở "${essayQuote}".`,
      `Cần bổ sung phân tích sâu hơn cho "students need discipline".`,
    ],
    suggestions: [
      { problem: essayQuote, fix: 'Many people believe', explanation: 'Chủ ngữ số nhiều đi với động từ nguyên mẫu.' },
      { problem: 'students need discipline', fix: 'learners require strong self-discipline', explanation: 'Nâng cấp từ vựng học thuật.' },
    ],
  });

  return JSON.stringify({
    taskResponse: criterion(7),
    coherenceCohesion: criterion(6),
    lexicalResource: criterion(7),
    grammaticalRange: criterion(6),
    errors: [
      {
        category: 'Subject-Verb Agreement',
        count: 1,
        examples: [
          {
            text: essayQuote,
            correction: 'Many people believe that online education is beneficial.',
            explanation: 'Danh từ số nhiều "people" đi với động từ "believe".',
            criterion: 'grammaticalRange',
            severity: 'major',
          },
        ],
      },
    ],
    logicAnalysis: [
      {
        essayQuote: 'students need discipline to succeed',
        currentLogic: 'Students need discipline -> Succeed remotely',
        problem: 'Đề bài hỏi lợi ích và thách thức, nhưng lập luận dừng ở khẳng định chung chưa giải thích cơ chế.',
        recommendedLogic: 'Remote study -> Lack of supervision -> Missed deadlines -> Lower performance',
        flawType: 'Missing Consequence',
      },
    ],
    sentenceCorrections: [
      {
        original: 'Many people believes that online education is beneficial for university students in modern cities.',
        problem: 'GRA: sai hòa hợp chủ ngữ–động từ.',
        criterion: 'grammaticalRange',
        rewrite: 'Many people believe that online education offers significant advantages for university students.',
      },
    ],
    strengthsSummary: [
      'Quan điểm của bài viết rõ ràng và nhất quán.',
      'Bố cục đoạn văn dễ theo dõi với ý chính mạch lạc.',
      'Từ vựng phù hợp chủ đề giáo dục trực tuyến.',
      'Cấu trúc câu đa dạng ở mức khá tốt.',
      'Có liên hệ thực tế giữa học trực tuyến và tính kỷ luật.',
    ],
  });
}

export function buildValidTask2RewriteJson(): string {
  const p1 =
    'Online learning has steadily transformed higher education worldwide in recent decades across both developing and industrialized nations. '
    + 'Although flexible study schedules attract many learners, sustained academic success still depends heavily on personal discipline and structured support.';
  const p2 =
    'Firstly, digital classrooms dramatically expand access to quality instruction across geographical barriers for students from diverse backgrounds. '
    + 'Learners living in remote regions can attend specialized lectures delivered by leading university professors without relocating to expensive major cities. '
    + 'This wider accessibility significantly lowers living costs and encourages lifelong learning among busy working adults seeking career advancement. '
    + 'For instance, university students in Finland often combine part-time jobs with accredited online degrees to gain valuable practical experience alongside academic qualifications. '
    + 'Consequently, remote study creates more inclusive educational pathways that traditional campuses alone cannot deliver.';
  const p3 =
    'Nevertheless, virtual courses present notable challenges regarding sustained motivation, time management, and consistent intellectual engagement. '
    + 'Without regular face-to-face supervision, some learners struggle to maintain disciplined study routines and frequently miss important assignment deadlines. '
    + 'Furthermore, limited peer interaction can weaken critical discussion skills and collaborative problem-solving habits that naturally thrive inside seminar rooms. '
    + 'Educational institutions should therefore integrate scheduled tutor check-ins, structured accountability milestones, and interactive group workshops into their digital curricula. '
    + 'Such blended guidance helps learners remain focused while preserving the undeniable flexibility of online platforms.';
  const p4 =
    'In conclusion, online education delivers substantial benefits when paired with strong self-discipline and responsive institutional mentoring. '
    + 'Balancing digital convenience with structured accountability ensures reliable academic outcomes for modern university students everywhere.';

  const fullText = [p1, p2, p3, p4].join('\n\n');
  const wordCount = fullText.trim().split(/\s+/).length;

  return JSON.stringify({
    paragraphs: [
      { role: 'introduction', content: p1 },
      { role: 'body1', content: p2 },
      { role: 'body2', content: p3 },
      { role: 'conclusion', content: p4 },
    ],
    topicCollocations: [
      { phrase: 'higher education', phonetic: '/ˌhaɪ.ər ˌedʒ.ʊˈkeɪ.ʃən/', meaningVi: 'giáo dục đại học' },
      { phrase: 'academic success', phonetic: '/ˌæk.əˈdem.ɪk səkˈses/', meaningVi: 'thành công học thuật' },
      { phrase: 'personal discipline', phonetic: '/ˈpɜː.sən.əl ˈdɪs.ə.plɪn/', meaningVi: 'kỷ luật cá nhân' },
      { phrase: 'digital classrooms', phonetic: '/ˈdɪdʒ.ɪ.təl ˈklɑːs.ruːmz/', meaningVi: 'lớp học số' },
      { phrase: 'geographical barriers', phonetic: '/ˌdʒi.əˈɡræf.ɪ.kəl ˈbær.i.əz/', meaningVi: 'rào cản địa lý' },
      { phrase: 'living costs', phonetic: '/ˈlɪv.ɪŋ kɒsts/', meaningVi: 'chi phí sinh hoạt' },
      { phrase: 'lifelong learning', phonetic: '/ˌlaɪf.lɒŋ ˈlɜː.nɪŋ/', meaningVi: 'học tập suốt đời' },
      { phrase: 'practical experience', phonetic: '/ˈpræk.tɪ.kəl ɪkˈspɪə.ri.əns/', meaningVi: 'kinh nghiệm thực tế' },
      { phrase: 'study routines', phonetic: '/ˈstʌd.i ruːˈtiːnz/', meaningVi: 'thói quen học tập' },
      { phrase: 'peer interaction', phonetic: '/pɪər ˌɪn.təˈræk.ʃən/', meaningVi: 'tương tác bạn học' },
    ],
    upgradedBands: { taskResponse: 8, coherenceCohesion: 7, lexicalResource: 8, grammaticalRange: 7 },
    wordCount,
  });
}

export function createMockStepRunner() {
  const steps: Array<{ name: string; retries?: number }> = [];
  let currentStep = '';
  const step: WorkflowStepLike = {
    async do<T>(name: string, arg2: unknown, arg3?: () => Promise<T>): Promise<T> {
      const fn = typeof arg2 === 'function' ? (arg2 as () => Promise<T>) : arg3!;
      const cfg = typeof arg2 === 'object' && arg2 !== null ? (arg2 as { retries?: { limit: number } }) : undefined;
      steps.push({ name, retries: cfg?.retries?.limit });
      currentStep = name;
      try {
        return await fn();
      } finally {
        currentStep = '';
      }
    },
  };
  return { step, steps, getCurrentStep: () => currentStep };
}

export function createD1StepSpy(baseEnv: WorkerEnv, getCurrentStep: () => string) {
  const callsByStep: Record<string, { prepare: number; batch: number }> = {};
  const record = (kind: 'prepare' | 'batch') => {
    const step = getCurrentStep() || 'outside';
    callsByStep[step] ??= { prepare: 0, batch: 0 };
    callsByStep[step]![kind] += 1;
  };
  const wrapTarget = (target: D1Database): D1Database =>
    new Proxy(target, {
      get(obj, prop, receiver) {
        if (prop === 'withSession') {
          const orig = obj.withSession?.bind(obj);
          return (mode?: string) => wrapTarget((orig ? orig(mode) : obj) as unknown as D1Database);
        }
        if (prop === 'prepare') {
          return (sql: string) => {
            record('prepare');
            return obj.prepare(sql);
          };
        }
        if (prop === 'batch') {
          return (stmts: D1PreparedStatement[]) => {
            record('batch');
            return obj.batch(stmts);
          };
        }
        const val = Reflect.get(obj, prop, receiver);
        return typeof val === 'function' ? val.bind(obj) : val;
      },
    });
  return { callsByStep, env: { ...baseEnv, DB: wrapTarget(baseEnv.DB) } as WorkerEnv };
}

export async function clearGradingTables(dbBinding: D1Database) {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.delete(gradingRewrites);
  await db.delete(gradingResults);
  await db.delete(fullTestSessions);
  await db.delete(gradingJobs);
  await db.delete(essays);
  await db.delete(aiUsageLogs);
  await db.delete(userDailyQuotas);
  await db.delete(userProgressStats);
  await db.delete(userSettings);
  await db.delete(gradingEmailSends);
  await db.delete(gradingEmailDailyCounters);
}
