import type { Page, Route } from '@playwright/test';
import {
  installFullTestMocks,
  MOCK_TASK1_QUESTION,
  MOCK_TASK2_QUESTION,
  SAMPLE_TASK1_ESSAY,
} from './full-test-mock-routes';

const API_ORIGIN = 'http://localhost:9201';
const DAY_MS = 86_400_000;

/** The clock every screen is drawn at, so two runs give the same picture. */
export const FIXED_NOW = new Date('2026-12-24T02:00:00.000Z');

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  // A wildcard does not cover Authorization.
  'access-control-allow-headers': '*, Authorization',
};

function isoDaysFromNow(days: number): string {
  return new Date(FIXED_NOW.getTime() + days * DAY_MS).toISOString();
}

/** What one endpoint answers. `body` is sent as JSON unless `contentType` says otherwise. */
export interface MockReply {
  status?: number;
  body?: unknown;
  contentType?: string;
  /** Never answers, for screens that show a request in progress. */
  hang?: boolean;
}

/** Keys are `METHOD /path`; `*` stands for one path segment. */
export type MockOverrides = Record<string, MockReply>;

export const TASK1_ESSAY = SAMPLE_TASK1_ESSAY;

export const TASK2_SECTIONS = [
  'Technology have changed the way people live and work. Some people think it makes life more complicated, while others believe it brings convenience. This essay will discuss both views and explain why I believe the benefits are bigger.',
  'On the one hand, modern devices can make daily life harder. Many workers receive a lot of messages after office hours, so they cannot relax. For example, my cousin have to answer emails at midnight, and this make him feel tired. As a result, people lose the border between work and rest.',
  'On the other hand, technology saves time and connects people. Online banking and shopping apps allow users to finish tasks in a few minutes. In addition, video calls help families who live far away to keep in touch, therefore everyone are happier.',
  'In conclusion, although technology can create pressure, I believe that it makes life easier when people use it in a right way.',
];

export const TASK2_ESSAY = TASK2_SECTIONS.join('\n\n');

export const TASK1_SECTIONS = [
  'The bar chart illustrates the proportion of households that owned or rented their accommodation in England and Wales from 1918 to 2011.',
  'Overall, home ownership rose dramatically over the period, whereas rented accommodation experienced a steady decline before recovering slightly in the final decade.',
  'In 1918, roughly 77% of households lived in rented properties, while only 23% owned their homes. By 1971, the two figures had reached parity at 50% each.',
  'After that, the proportion of owners continue to grow and hit a peak of 69% in 2001. In 2011 it fell slightly to 64%, and renting went up to 36%.',
];

function criterion(
  band: number,
  description: string,
  strength: string,
  weakness: string,
  fix: string,
  subCriteria: Record<string, number>,
) {
  return {
    band,
    description,
    strengths: [{ text: strength, canUpgradeFurther: true, upgradeHint: 'Thêm một dẫn chứng cụ thể để ý này thuyết phục hơn.' }],
    weaknesses: [weakness],
    suggestions: [{ problem: weakness, fix, explanation: 'Người chấm sẽ thấy rõ ý chính ngay từ câu đầu của đoạn.' }],
    subCriteria,
  };
}

function errorExample(
  text: string,
  correction: string,
  explanation: string,
  criterionKey: string,
  severity: 'critical' | 'major' | 'minor' | 'low',
) {
  return { text, correction, explanation, criterion: criterionKey, severity };
}

const REWRITE_COLLOCATIONS = [
  ['information overload', '/ˌɪnfəˈmeɪʃn ˈəʊvələʊd/', 'quá tải thông tin'],
  ['blur the boundary', '/blɜː ðə ˈbaʊndri/', 'làm mờ ranh giới'],
  ['constant connectivity', '/ˈkɒnstənt ˌkɒnekˈtɪvəti/', 'luôn trong trạng thái kết nối'],
  ['streamline daily tasks', '/ˈstriːmlaɪn ˈdeɪli tɑːsks/', 'đơn giản hóa việc hằng ngày'],
  ['maintain close ties', '/meɪnˈteɪn kləʊs taɪz/', 'giữ quan hệ gắn bó'],
  ['at the touch of a button', '/æt ðə tʌtʃ əv ə ˈbʌtn/', 'chỉ bằng một nút bấm'],
  ['take a toll on', '/teɪk ə təʊl ɒn/', 'gây ảnh hưởng xấu đến'],
  ['work-life balance', '/ˌwɜːk laɪf ˈbæləns/', 'cân bằng công việc và cuộc sống'],
  ['outweigh the drawbacks', '/ˌaʊtˈweɪ ðə ˈdrɔːbæks/', 'vượt trội hơn mặt hạn chế'],
  ['use in moderation', '/juːz ɪn ˌmɒdəˈreɪʃn/', 'dùng có chừng mực'],
].map(([phrase, phonetic, meaningVi]) => ({ phrase, phonetic, meaningVi }));

const TASK2_REWRITE = [
  'Technology has transformed the way people live and work. While some argue that constant connectivity complicates daily life, others maintain that it brings unprecedented convenience. This essay will examine both views before explaining why I believe the benefits outweigh the drawbacks.',
  'On the one hand, modern devices can take a toll on well-being. Because messages arrive around the clock, information overload is common and employees struggle to switch off. My cousin, for instance, often answers emails at midnight, which shows how easily technology can blur the boundary between work and rest and damage work-life balance.',
  'On the other hand, digital tools streamline daily tasks and help people maintain close ties. Bills can be paid at the touch of a button, and video calls allow relatives who live far apart to share important moments.',
  'In conclusion, although technology can create pressure, I believe it makes life easier for those who use it in moderation.',
].join('\n\n');

const REWRITE_RESPONSE = {
  fullEssayRewrite: TASK2_REWRITE,
  topicCollocations: REWRITE_COLLOCATIONS,
  upgradedBands: { taskResponse: 7.5, coherenceCohesion: 7.5, lexicalResource: 7.5, grammaticalRange: 7 },
  upgradedOverallBand: 7.5,
  wordCount: TASK2_REWRITE.split(/\s+/).length,
};

export const TASK2_GRADING = {
  submissionId: '671000000000000000000022',
  overallBand: 6,
  taskResponse: criterion(6.5, 'Bài trả lời cả hai quan điểm và nêu rõ ý kiến riêng, nhưng ý thứ hai chưa được phát triển đủ.', 'Nêu quan điểm ngay từ mở bài và giữ nhất quán đến kết bài.', 'Đoạn thân bài 2 liệt kê lợi ích mà chưa giải thích vì sao chúng quan trọng.', 'Chọn một lợi ích, giải thích và đưa ví dụ cụ thể.', { relevanceToPrompt: 7, depthOfIdeas: 6, positionClarity: 7, ideaDevelopment: 5.5 }),
  coherenceCohesion: criterion(6, 'Bố cục bốn đoạn rõ ràng. Từ nối còn lặp và đôi chỗ dùng sai dấu câu.', 'Mỗi đoạn có một ý chính dễ nhận ra.', 'Dùng "therefore" để nối hai mệnh đề độc lập bằng dấu phẩy.', 'Tách thành hai câu hoặc dùng dấu chấm phẩy trước "therefore".', { logicalOrganization: 6.5, cohesiveDevices: 5.5, paragraphing: 7 }),
  lexicalResource: criterion(6, 'Vốn từ đủ để truyền đạt ý, nhưng còn nhiều từ chung chung.', 'Dùng đúng cụm "keep in touch".', 'Lặp các từ đơn giản như "bigger", "a lot of".', 'Thay bằng collocation học thuật theo chủ đề công nghệ.', { vocabularyRange: 6, lexicalAccuracy: 6 }),
  grammaticalRange: criterion(5.5, 'Có câu phức, nhưng lỗi hòa hợp chủ ngữ và động từ lặp lại nhiều lần.', 'Dùng mệnh đề nhượng bộ với "although" đúng.', 'Sai chia động từ với chủ ngữ số ít.', 'Gạch chân chủ ngữ rồi kiểm tra động từ đi kèm trước khi nộp.', { sentenceStructureVariety: 6, grammarAccuracy: 5, punctuationUsage: 5.5 }),
  essay: { content: TASK2_ESSAY, question: MOCK_TASK2_QUESTION.prompt, task: 'task2', type: 'discussion', questionId: MOCK_TASK2_QUESTION.id },
  errors: [
    {
      category: 'Subject-Verb Agreement',
      count: 4,
      examples: [
        errorExample('Technology have changed', 'Technology has changed', '"Technology" là danh từ không đếm được nên đi với "has".', 'grammaticalRange', 'major'),
        errorExample('my cousin have to answer', 'my cousin has to answer', 'Chủ ngữ số ít cần "has".', 'grammaticalRange', 'major'),
        errorExample('this make him feel tired', 'this makes him feel tired', '"This" là chủ ngữ số ít nên động từ thêm "s".', 'grammaticalRange', 'minor'),
        errorExample('everyone are happier', 'everyone is happier', '"Everyone" luôn đi với động từ số ít.', 'grammaticalRange', 'critical'),
      ],
    },
    {
      category: 'Word Choice',
      count: 3,
      examples: [
        errorExample('the benefits are bigger', 'the benefits outweigh the drawbacks', 'Dùng collocation này để so sánh hai mặt của vấn đề.', 'lexicalResource', 'minor'),
        errorExample('a lot of messages', 'a constant stream of messages', 'Cụm này cụ thể và trang trọng hơn.', 'lexicalResource', 'low'),
        errorExample('the border between work and rest', 'the boundary between work and rest', '"Border" chỉ biên giới địa lý.', 'lexicalResource', 'minor'),
      ],
    },
    {
      category: 'Linking',
      count: 1,
      examples: [errorExample('to keep in touch, therefore', 'to keep in touch; therefore,', 'Không nối hai mệnh đề độc lập chỉ bằng dấu phẩy.', 'coherenceCohesion', 'major')],
    },
    {
      category: 'Idea Development',
      count: 1,
      examples: [errorExample('finish tasks in a few minutes', 'pay bills or order groceries within minutes, which frees time for family', 'Nêu rõ việc gì được làm nhanh và điều đó mang lại lợi ích nào.', 'taskResponse', 'minor')],
    },
  ],
  logicAnalysis: [
    {
      currentLogic: 'Người đi làm nhận nhiều tin nhắn, nên họ không thể nghỉ ngơi.',
      problem: 'Bước từ "nhiều tin nhắn" sang "không thể nghỉ" bị bỏ qua: chưa nói vì sao họ phải trả lời.',
      recommendedLogic: 'Tin nhắn đến liên tục → công ty kỳ vọng trả lời ngay → người đi làm không dứt khỏi công việc.',
      flawType: 'Missing Consequence',
      essayQuote: 'Many workers receive a lot of messages after office hours, so they cannot relax.',
      whatChanged: 'Thêm bước trung gian về kỳ vọng của công ty.',
      whyClearer: 'Người đọc hiểu nguyên nhân thật sự thay vì phải tự đoán.',
    },
  ],
  sentenceCorrections: [],
  vocabularyEnhancements: [
    { word: 'overwhelming', meaningVi: 'quá sức chịu đựng', exampleSentenceWithBlank: 'The number of notifications can be ______ for office workers.' },
    { word: 'indispensable', meaningVi: 'không thể thiếu', exampleSentenceWithBlank: 'Smartphones have become ______ in modern life.' },
  ],
  strengthsSummary: [
    'Trả lời đủ cả hai quan điểm mà đề yêu cầu.',
    'Quan điểm cá nhân rõ ràng từ mở bài đến kết bài.',
    'Bố cục bốn đoạn cân đối, dễ theo dõi.',
    'Ví dụ về người anh họ gần gũi và đúng chủ đề.',
    'Dùng đúng cặp "On the one hand" và "On the other hand".',
  ],
  wordCount: TASK2_ESSAY.split(/\s+/).length,
  wordCountWarning: { status: 'under', min: 250, count: TASK2_ESSAY.split(/\s+/).length, messageVi: 'Bài Task 2 cần ít nhất 250 từ. Bài ngắn hơn có thể bị trừ điểm Task Response.' },
};

export const TASK1_GRADING = {
  submissionId: '671000000000000000000011',
  overallBand: 6.5,
  taskResponse: criterion(6.5, 'Có Overview rõ và chọn được các mốc số liệu chính.', 'Overview nêu đúng xu hướng đảo chiều.', 'Thiếu so sánh trực tiếp ở mốc 2011.', 'So sánh hai cột trong cùng một câu.', { relevanceToPrompt: 7, keyDataSelection: 6.5 }),
  coherenceCohesion: criterion(7, 'Trình tự thời gian mạch lạc, chia đoạn hợp lý.', 'Từ nối "Overall", "By 1971" dùng tự nhiên.', 'Hai câu cuối nối bằng "and" hơi rời.', 'Dùng mệnh đề "while" để gắn hai số liệu.', { logicalOrganization: 7, cohesiveDevices: 6.5, paragraphing: 7 }),
  lexicalResource: criterion(6.5, 'Từ vựng mô tả xu hướng chính xác.', 'Dùng tốt cụm "reached parity".', 'Cụm "went up" còn đơn giản.', 'Thay bằng "climbed" hoặc "rose".', { vocabularyRange: 6.5, lexicalAccuracy: 7 }),
  grammaticalRange: criterion(6, 'Kết hợp câu đơn và câu phức, còn lỗi chia thì.', 'Dùng đúng quá khứ hoàn thành với "By 1971".', 'Quên chia quá khứ cho "continue".', 'Kiểm tra lại thì của mọi động từ khi biểu đồ nói về quá khứ.', { sentenceStructureVariety: 6.5, grammarAccuracy: 5.5, punctuationUsage: 7 }),
  essay: { content: TASK1_SECTIONS.join('\n\n'), question: MOCK_TASK1_QUESTION.prompt, task: 'task1', type: 'bar chart', questionId: MOCK_TASK1_QUESTION.id },
  errors: [
    { category: 'Verb Tense', count: 1, examples: [errorExample('owners continue to grow', 'owners continued to grow', 'Số liệu thuộc quá khứ nên cần thì quá khứ đơn.', 'grammaticalRange', 'major')] },
    { category: 'Word Choice', count: 1, examples: [errorExample('renting went up to 36%', 'the rented sector climbed to 36%', 'Cụm này chính xác và trang trọng hơn.', 'lexicalResource', 'minor')] },
  ],
  sentenceCorrections: [
    { original: 'In 2011 it fell slightly to 64%, and renting went up to 36%.', problem: 'Hai số liệu trái chiều chỉ được nối bằng "and".', criterion: 'coherenceCohesion', rewrite: 'By 2011, ownership had slipped to 64%, while the rented sector had climbed to 36%.' },
  ],
  paragraphFeedback: [
    { paragraph: 'introduction', quote: 'The bar chart illustrates the proportion of households', comment: 'Diễn đạt lại đề tốt, có đủ đối tượng, nơi chốn và thời gian.', rewrite: 'The bar chart compares the percentage of households that owned or rented their homes in England and Wales between 1918 and 2011.' },
    { paragraph: 'overview', quote: 'Overall, home ownership rose dramatically over the period', comment: 'Overview nêu đúng xu hướng, không lẫn số liệu.', rewrite: 'Overall, home ownership overtook renting during the period, although this pattern began to reverse in the final decade.' },
    { paragraph: 'body2', quote: 'the proportion of owners continue to grow', comment: 'Sai thì ở động từ chính của câu.', rewrite: 'Thereafter, the proportion of owners continued to grow, peaking at 69% in 2001.' },
  ],
  logicAnalysis: [],
  vocabularyEnhancements: [
    { word: 'parity', meaningVi: 'sự ngang bằng', exampleSentenceWithBlank: 'The two figures reached ______ in 1971.' },
  ],
  strengthsSummary: [
    'Overview tách riêng và nêu đúng xu hướng chính.',
    'Chọn các mốc năm quan trọng thay vì liệt kê hết.',
    'Có so sánh giữa hai nhóm trong cùng câu.',
    'Dùng đúng quá khứ hoàn thành với "By 1971".',
    'Chia đoạn theo thời gian hợp lý.',
  ],
  wordCount: TASK1_SECTIONS.join(' ').split(/\s+/).length,
};

const QUESTIONS = [
  { ...MOCK_TASK1_QUESTION, tags: ['housing'] },
  { ...MOCK_TASK1_QUESTION, id: 'q-task1-visitors', type: 'line graph', title: 'International visitors to three countries', tags: ['tourism'], prompt: 'The line graph below shows the number of international visitors to three countries between 1995 and 2020. Summarise the information by selecting and reporting the main features.' },
  { ...MOCK_TASK1_QUESTION, id: 'q-task1-broken-image', type: 'map', title: 'Changes to a coastal village', tags: ['maps'], imageUrl: `${API_ORIGIN}/missing-image.png`, prompt: 'The maps below show how a coastal village has changed since 1990. Summarise the information by selecting and reporting the main features.' },
  { ...MOCK_TASK2_QUESTION, tags: ['technology'] },
  { ...MOCK_TASK2_QUESTION, id: 'q-task2-university', type: 'opinion', title: 'Free university education', tags: ['education'], prompt: 'University education should be free for all students, regardless of their financial background. To what extent do you agree or disagree?' },
  { ...MOCK_TASK2_QUESTION, id: 'q-task2-remote-work', type: 'advantages and disadvantages', title: 'Working from home', tags: ['work'], prompt: 'More and more people are working from home instead of in an office. Do the advantages of this trend outweigh the disadvantages?' },
];

const WRITING_GUIDES = {
  task1: [
    { kind: 't1-introduction', paraphraseHint: 'The bar chart compares the percentage of households that owned or rented their homes.' },
    { kind: 't1-overview', visualType: 'changes-over-time', overviewHint: 'Nêu xu hướng tăng của sở hữu nhà và xu hướng giảm của thuê nhà. Không viết số liệu.' },
    { kind: 't1-body', title: 'Body 1', dataGrouping: 'Giai đoạn 1918–1971', comparisonFocus: 'Khoảng cách giữa hai nhóm thu hẹp dần và bằng nhau.' },
    { kind: 't1-body', title: 'Body 2', dataGrouping: 'Giai đoạn 1971–2011', comparisonFocus: 'Sở hữu nhà đạt đỉnh rồi giảm nhẹ.' },
  ],
  task2: [
    { kind: 'intro', paraphraseHint: 'It is often argued that modern technology has complicated everyday life.', thesisHint: 'This essay will discuss both views and explain why I side with the latter.' },
    {
      kind: 'body',
      title: 'Body 1',
      topicSentence: 'On the one hand, constant connectivity can make life more stressful.',
      ideas: [{ idea: 'Quá tải thông tin', explain: 'Tin nhắn đến cả ngày lẫn đêm.', example: 'Nhân viên trả lời email lúc nửa đêm.', effect: 'Khó cân bằng công việc và cuộc sống.' }],
      connector: 'As a result',
      collocations: ['information overload', 'work-life balance'],
    },
    { kind: 'conclusion', summary: 'Tóm tắt hai quan điểm.', restate: 'Khẳng định công nghệ giúp cuộc sống dễ hơn nếu dùng đúng cách.' },
    { kind: 'paraphrasing', chains: [['technology', 'digital tools', 'modern devices'], ['complex', 'complicated', 'overwhelming']] },
  ],
};

const COLLOCATION_GROUPS = [
  { category: 'Tác động tiêu cực', items: [{ phrase: 'information overload', meaning: 'quá tải thông tin' }, { phrase: 'blur the boundary', meaning: 'làm mờ ranh giới' }] },
  { category: 'Lợi ích', items: [{ phrase: 'streamline daily tasks', meaning: 'đơn giản hóa việc hằng ngày' }, { phrase: 'maintain close ties', meaning: 'giữ quan hệ gắn bó' }] },
];

const SAMPLE_SECTIONS = {
  task1: ['introduction', 'overview', 'body1', 'body2'].map((id, index) => ({ id, content: TASK1_SECTIONS[index] })),
  task2: ['introduction', 'body1', 'body2', 'conclusion'].map((id, index) => ({ id, content: TASK2_REWRITE.split('\n\n')[index] })),
};

function submissionItem(index: number) {
  const isTask1 = index % 2 === 1;
  const grading = isTask1 ? TASK1_GRADING : TASK2_GRADING;
  const question = isTask1 ? MOCK_TASK1_QUESTION : MOCK_TASK2_QUESTION;
  return {
    id: isTask1 ? TASK1_GRADING.submissionId : TASK2_GRADING.submissionId,
    questionId: question.id,
    questionSnippet: question.prompt,
    task: question.task,
    type: question.type,
    overallBand: grading.overallBand - Math.floor(index / 3) * 0.5,
    taskResponse: grading.taskResponse.band,
    coherenceCohesion: grading.coherenceCohesion.band,
    lexicalResource: grading.lexicalResource.band,
    grammaticalRange: grading.grammaticalRange.band,
    wordCount: grading.wordCount,
    submittedAt: isoDaysFromNow(-index * 3 - 1),
  };
}

function submissionDetail(grading: typeof TASK1_GRADING | typeof TASK2_GRADING) {
  const { essay, ...gradingResult } = grading;
  return {
    id: grading.submissionId,
    essay,
    wordCount: grading.wordCount,
    submittedAt: isoDaysFromNow(-1),
    gradedAt: isoDaysFromNow(-1),
    gradingResult,
  };
}

const PROGRESS_DATES = [-42, -35, -28, -21, -14, -7, -1].map(isoDaysFromNow);

const PROGRESS = {
  overallBand: 6,
  bandImprovement: 1,
  totalSubmissions: 14,
  totalErrors: 96,
  errorReduction: 32,
  targetBand: 7,
  targetProgress: 50,
  errorBreakdown: [
    { category: 'Subject-Verb Agreement', count: 34, percentage: 35, trend: 'down' },
    { category: 'Word Choice', count: 28, percentage: 29, trend: 'down' },
    { category: 'Linking', count: 20, percentage: 21, trend: 'stable' },
    { category: 'Idea Development', count: 14, percentage: 15, trend: 'up' },
  ],
  criterionErrorBreakdown: [
    { criterion: 'taskResponse', count: 14, percentage: 15, trend: 'up', topCategories: [{ category: 'Idea Development', count: 14 }] },
    { criterion: 'coherenceCohesion', count: 20, percentage: 21, trend: 'stable', topCategories: [{ category: 'Linking', count: 20 }] },
    { criterion: 'lexicalResource', count: 28, percentage: 29, trend: 'down', topCategories: [{ category: 'Word Choice', count: 28 }] },
    { criterion: 'grammaticalRange', count: 34, percentage: 35, trend: 'down', topCategories: [{ category: 'Subject-Verb Agreement', count: 34 }] },
  ],
  bandHistory: PROGRESS_DATES.map((date, index) => ({ date, band: [5, 5, 5.5, 5.5, 5.5, 6, 6][index] })),
  criteriaProgress: ['Task Response', 'Coherence & Cohesion', 'Lexical Resource', 'Grammatical Range'].map((name, offset) => ({
    name,
    submissions: PROGRESS_DATES.map((date, index) => ({ date, band: [5, 5, 5.5, 5.5, 6, 6, 6.5][Math.max(0, index - (offset % 2))] })),
  })),
};

/** The eight weeks up to the one of FIXED_NOW, which began on Monday 21 December. */
function streakReply(currentWeeks: number, longestWeeks: number, weeks: string, extra: object = {}) {
  return {
    currentWeeks,
    longestWeeks,
    previousWeeks: 0,
    isRecord: false,
    isThisWeekDone: false,
    thisWeekSubmissionId: null,
    weekEndsAt: '2026-12-27T17:00:00.000Z',
    minWords: { task1: 150, task2: 250 },
    recentWeeks: [...weeks].map((week, index) => ({
      startDate: new Date(Date.UTC(2026, 11, 21 - 7 * (7 - index))).toISOString().slice(0, 10),
      isDone: week === 'x',
    })),
    ...extra,
  };
}

const EMPTY_PROGRESS = {
  overallBand: null,
  bandImprovement: 0,
  totalSubmissions: 0,
  totalErrors: 0,
  errorReduction: 0,
  targetBand: 7,
  targetProgress: 0,
  errorBreakdown: [],
  criterionErrorBreakdown: [],
  bandHistory: [],
  criteriaProgress: [],
};

const LEADERBOARD_NAMES = ['Trần Thị Ngọc Ánh', 'Lê Hoàng Phúc', 'Phạm Quỳnh Như', 'Nguyễn Minh', 'Đặng Hữu Nghĩa', 'Võ Thùy Dương', 'Bùi Đức Thịnh', 'Huỳnh Mỹ Duyên'];
const LEADERBOARD_ENTRIES = LEADERBOARD_NAMES.map((displayName, index) => ({
  rank: index + 1,
  userId: index === 3 ? 'user_test123' : `user_${index}`,
  displayName,
  avatarUrl: null,
  value: 8 - index * 0.5,
  totalSubmissions: 30 - index * 3,
}));

function paginated(items: unknown[]) {
  return { items, total: items.length, page: 1, limit: 20, totalPages: items.length > 0 ? 1 : 0 };
}

const QR_CODE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21" shape-rendering="crispEdges"><rect width="21" height="21" fill="#fff"/><path d="${Array.from(
    { length: 441 },
    (_, cell) => ({ x: cell % 21, y: Math.floor(cell / 21) }),
  )
    .filter(({ x, y }) => {
      const finder = (left: number, top: number) => {
        const ring = Math.max(Math.abs(x - left - 3), Math.abs(y - top - 3));
        return ring > 3 ? null : ring !== 2;
      };
      return finder(0, 0) ?? finder(14, 0) ?? finder(0, 14) ?? (x * 7 + y * 13 + x * y) % 3 === 0;
    })
    .map(({ x, y }) => `M${x} ${y}h1v1h-1z`)
    .join('')}"/></svg>`,
)}`;

export const PREMIUM_SUBSCRIPTION = {
  tier: 'premium',
  period: 'monthly',
  startDate: isoDaysFromNow(-10),
  endDate: isoDaysFromNow(20),
  autoRenew: false,
  status: 'active',
};

const CHART_URL = `${API_ORIGIN}/question-chart.svg`;

const ADMIN_QUESTIONS = QUESTIONS.map((question, index) => ({
  ...question,
  status: index === 4 ? 'draft' : 'published',
  createdAt: isoDaysFromNow(-60),
  updatedAt: isoDaysFromNow(-index - 1),
  hasWritingGuide: index !== 2,
  hasCollocations: index !== 2,
  hasSampleEssay: index % 2 === 0,
  submissionCount: 12 * (index + 1),
  // The admin preview only takes web addresses, not the inline picture the learner pages use.
  ...('imageUrl' in question && { imageUrl: question.imageUrl.startsWith('data:') ? CHART_URL : question.imageUrl }),
}));

const ADMIN_USERS = LEADERBOARD_NAMES.map((displayName, index) => ({
  userId: `user_${index}`,
  displayName,
  email: `hoc.vien.${index + 1}@writebuddy.test`,
  imageUrl: null,
  plan: index % 3 === 0 ? { tier: 'premium', status: 'active', endDate: isoDaysFromNow(20) } : { tier: 'free', status: 'active', endDate: null },
  overallBand: index === 7 ? null : 7.5 - index * 0.5,
  lastGradedAt: index === 7 ? null : isoDaysFromNow(-index),
  createdAt: isoDaysFromNow(-90 + index),
}));

const ADMIN_FEEDBACK = [
  ['bug', 'Trên iPad, bàn phím che mất nút nộp bài khi viết đoạn cuối.', 'new'],
  ['feature', 'Mong có thêm đề Task 1 dạng quy trình và bản đồ.', 'new'],
  ['other', 'Phần giải thích lỗi rất dễ hiểu, cảm ơn đội ngũ.', 'processed'],
].map(([type, message, status], index) => ({
  id: `feedback-${index}`,
  userId: `user_${index}`,
  type,
  message,
  allowContact: index !== 2,
  context: { path: '/questions', viewport: '1024x768', language: 'vi' },
  createdAt: isoDaysFromNow(-index - 1),
  status,
  processedAt: status === 'processed' ? isoDaysFromNow(0) : null,
}));

const USAGE_STATS = [0, 1, 2, 3].map((index) => ({
  date: isoDaysFromNow(-index).slice(0, 10),
  model: 'grading-model',
  callCount: 120 - index * 10,
  promptTokens: 240_000,
  completionTokens: 90_000,
  totalTokens: 330_000,
  estimatedCostUsd: 1.42,
}));

const COMMENTS = [
  { id: 'comment-1', content: 'Đoạn thân bài 1 có ví dụ rất gần gũi. Bạn thử thêm một câu nêu hệ quả nhé.', identityMode: 'named', displayName: 'Lê Hoàng Phúc', avatarUrl: null, createdAt: isoDaysFromNow(-1), updatedAt: isoDaysFromNow(-1), isMine: false },
  { id: 'comment-2', content: 'Cảm ơn bạn, mình sẽ sửa lại.', identityMode: 'anonymous', createdAt: isoDaysFromNow(-0.5), updatedAt: isoDaysFromNow(-0.5), isMine: true },
];

export const SHARE_TOKEN = 'shareTokenForVisualChecks00000001';

function questionById(id: string) {
  return QUESTIONS.find((question) => question.id === id) ?? QUESTIONS[0];
}

const TASK2_DETAIL = submissionDetail(TASK2_GRADING);

const DEFAULT_REPLIES: MockOverrides = {
  'GET /quota': { body: { remaining: 2, total: 3, resetAt: isoDaysFromNow(0.625) } },
  'GET /user-settings': { body: { targetBand: 7, currentBand: 6, onboardingCompleted: true, emailGradingPdf: true } },
  'GET /onboarding/status': { body: { completed: true, currentBand: 6, targetBand: 7 } },
  'POST /onboarding/entry-test': { body: { estimatedBand: 5.5, feedback: 'Bạn trả lời đúng đề và có ví dụ. Hãy chú ý chia động từ và nối ý giữa các câu.' } },
  'GET /subscription': { status: 404, body: { message: 'No subscription' } },
  'GET /subscription/transactions': { body: [{ id: 'txn-1', amount: 199_000, orderCode: 'WB7K2M9Q', transactionDate: isoDaysFromNow(-10), bankGateway: 'Vietcombank' }] },
  'POST /payment/orders': { body: { orderId: 'order-1', orderCode: 'WB7K2M9Q', qrUrl: QR_CODE, amount: 199_000, expiresAt: isoDaysFromNow(14 / 1440) } },
  'GET /payment/orders/*/stream': { contentType: 'text/event-stream', body: ': waiting\n\n' },
  'GET /payment/orders/*': { body: { status: 'pending' } },
  'POST /grading/*/rewrite': { body: REWRITE_RESPONSE },
  'GET /submissions': { body: { items: Array.from({ length: 7 }, (_, index) => submissionItem(index)), total: 7, page: 1, limit: 10, totalPages: 1 } },
  [`GET /submissions/${TASK1_GRADING.submissionId}`]: { body: { ...submissionDetail(TASK1_GRADING), questionImageUrl: MOCK_TASK1_QUESTION.imageUrl } },
  [`GET /submissions/${TASK2_GRADING.submissionId}`]: { body: TASK2_DETAIL },
  'GET /submissions/*/share': { body: { enabled: false } },
  'GET /submissions/question/*': { body: paginated([]) },
  [`GET /shared-submissions/${SHARE_TOKEN}`]: {
    body: {
      shareToken: SHARE_TOKEN,
      canComment: true,
      essay: TASK2_DETAIL.essay,
      wordCount: TASK2_DETAIL.wordCount,
      submittedAt: TASK2_DETAIL.submittedAt,
      gradingResult: { ...TASK2_DETAIL.gradingResult, submissionId: undefined, fullEssayRewrite: TASK2_REWRITE, improvedEssayCollocations: REWRITE_COLLOCATIONS },
    },
  },
  'GET /shared-submissions/*/comments': { body: paginated(COMMENTS) },
  'GET /tracking/progress': { body: PROGRESS },
  'GET /tracking/streak': { body: streakReply(4, 6, 'xx.xxxx.') },
  'GET /leaderboard': { body: { entries: LEADERBOARD_ENTRIES, currentUser: LEADERBOARD_ENTRIES[3], total: LEADERBOARD_ENTRIES.length } },
  'GET /admin/me': { body: { ok: true, role: 'admin' } },
  'GET /admin/usage-stats': { body: { stats: USAGE_STATS, totals: { callCount: 420, totalTokens: 1_320_000, estimatedCostUsd: 5.68 } } },
  'GET /admin/feedback': { body: paginated(ADMIN_FEEDBACK) },
  'GET /admin/users': { body: { ...paginated(ADMIN_USERS), universe: 'registered' } },
  'GET /question-chart.svg': { contentType: 'image/svg+xml', body: decodeURIComponent(MOCK_TASK1_QUESTION.imageUrl.split(',')[1]) },
  'GET /admin/questions': { body: { items: ADMIN_QUESTIONS, total: ADMIN_QUESTIONS.length } },
  'GET /admin/questions/*': { body: ADMIN_QUESTIONS[0] },
  'GET /admin/questions/*/writing-guide': { body: { questionId: MOCK_TASK1_QUESTION.id, sections: WRITING_GUIDES.task1, generatedAt: isoDaysFromNow(-5) } },
  'GET /admin/questions/*/collocations': { body: { questionId: MOCK_TASK1_QUESTION.id, groups: COLLOCATION_GROUPS, generatedAt: isoDaysFromNow(-5), validity: 'stale' } },
  'GET /admin/questions/*/sample-essay': { body: { questionId: MOCK_TASK1_QUESTION.id, sections: SAMPLE_SECTIONS.task1, generatedAt: isoDaysFromNow(-5), validity: 'current', source: 'generated' } },
};

/** Named states a screen can ask for on top of the default ones. */
export const STATES = {
  signedOut: { 'GET /api/auth/get-session': { body: null } },
  newLearner: { 'GET /onboarding/status': { body: { completed: false } } },
  noSubmissions: {
    'GET /submissions': { body: { ...paginated([]), limit: 10 } },
    'GET /tracking/progress': { body: EMPTY_PROGRESS },
  },
  streakKept: {
    'GET /tracking/streak': {
      body: streakReply(5, 6, 'xx.xxxxx', { isThisWeekDone: true, thisWeekSubmissionId: TASK2_GRADING.submissionId }),
    },
  },
  streakLost: { 'GET /tracking/streak': { body: streakReply(0, 6, 'x.xxxx..', { previousWeeks: 4 }) } },
  streakNeverStarted: { 'GET /tracking/streak': { body: streakReply(0, 0, '........') } },
  streakLastDay: {
    'GET /tracking/streak': { body: streakReply(4, 6, 'xx.xxxx.', { weekEndsAt: isoDaysFromNow(0.5) }) },
  },
  streakUnavailable: { 'GET /tracking/streak': { status: 500, body: { message: 'Streak unavailable' } } },
  quotaUsedUp: { 'GET /quota': { body: { remaining: 0, total: 3, resetAt: isoDaysFromNow(0.625) } } },
  gradingInProgress: { 'POST /grading': { hang: true } },
  premium: { 'GET /subscription': { body: PREMIUM_SUBSCRIPTION } },
  cancelledPremium: { 'GET /subscription': { body: { ...PREMIUM_SUBSCRIPTION, status: 'cancelled' } } },
  orderCreating: { 'POST /payment/orders': { hang: true } },
  orderPaid: { 'GET /payment/orders/*/stream': { contentType: 'text/event-stream', body: 'data: {"event":"payment_confirmed"}\n\n' } },
  orderExpired: { 'GET /payment/orders/*/stream': { contentType: 'text/event-stream', body: 'data: {"event":"expired"}\n\n' } },
  orderFailed: { 'POST /payment/orders': { status: 500, body: { message: 'Order service unavailable' } } },
  googleExchangePending: { 'POST /api/auth/one-time-token/verify': { hang: true } },
  // A shape the page cannot draw, to reach the full-page error screen.
  brokenHistory: { 'GET /submissions': { body: { items: [null], total: 1, page: 1, limit: 10, totalPages: 1 } } },
} satisfies Record<string, MockOverrides>;

function findReply(replies: MockOverrides, method: string, pathname: string): MockReply | undefined {
  const exact = replies[`${method} ${pathname}`];
  if (exact) return exact;
  const segments = pathname.split('/');
  const pattern = Object.keys(replies).find((key) => {
    const [keyMethod, keyPath] = key.split(' ');
    const keySegments = keyPath.split('/');
    return (
      keyMethod === method &&
      keySegments.includes('*') &&
      keySegments.length === segments.length &&
      keySegments.every((segment, index) => segment === '*' || segment === segments[index])
    );
  });
  return pattern ? replies[pattern] : undefined;
}

/** Questions and learning aids depend on the id or the filters in the request. */
function answerQuestionBank(url: URL): MockReply | undefined {
  const [, root, id, surface] = url.pathname.split('/');
  if (root !== 'writing-questions') return undefined;
  if (!id) {
    const task = url.searchParams.get('task');
    const type = url.searchParams.get('type');
    const items = QUESTIONS.filter((question) => (!task || question.task === task) && (!type || question.type === type));
    return { body: { items, total: items.length } };
  }
  const question = questionById(id);
  const generatedAt = isoDaysFromNow(-5);
  if (!surface) return { body: question };
  if (surface === 'writing-guide') return { body: { questionId: id, sections: WRITING_GUIDES[question.task], generatedAt } };
  if (surface === 'collocations') return { body: { questionId: id, groups: COLLOCATION_GROUPS, generatedAt } };
  if (surface === 'sample-essay') return { body: { questionId: id, sections: SAMPLE_SECTIONS[question.task], generatedAt } };
  return undefined;
}

function answerGrading(route: Route): MockReply {
  const payload = route.request().postDataJSON() as { task?: string; essay?: { task?: string } } | null;
  const task = payload?.task ?? payload?.essay?.task;
  return { body: { status: 'completed', result: task === 'task1' ? TASK1_GRADING : TASK2_GRADING } };
}

/**
 * Puts realistic data behind every screen, on top of the signed-in session the
 * Full Test mocks provide. Nothing leaves the machine: other hosts are blocked.
 */
export async function installUiMocks(page: Page, overrides: MockOverrides = {}) {
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort());
  await installFullTestMocks(page);
  const replies = { ...DEFAULT_REPLIES, ...overrides };

  await page.route(`${API_ORIGIN}/**`, async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    if (url.pathname === '/missing-image.png') return route.fulfill({ status: 404, headers: CORS_HEADERS });

    const reply =
      findReply(replies, method, url.pathname) ??
      (method === 'GET' ? answerQuestionBank(url) : undefined) ??
      (method === 'POST' && url.pathname === '/grading' ? answerGrading(route) : undefined);
    if (!reply) return route.fallback();
    if (reply.hang) return;

    const contentType = reply.contentType ?? 'application/json';
    await route.fulfill({
      status: reply.status ?? 200,
      contentType,
      headers: CORS_HEADERS,
      body: reply.contentType ? String(reply.body) : JSON.stringify(reply.body === undefined ? {} : reply.body),
    });
  });
}
