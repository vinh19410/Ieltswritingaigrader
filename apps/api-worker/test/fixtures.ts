export const FIXED_NOW = '2026-12-20T00:00:00.000Z';

export const VALID_TASK2_GUIDE = {
  sections: [
    {
      kind: 'intro' as const,
      paraphraseHint: 'Diễn đạt lại vấn đề học trực tuyến bằng ngôn ngữ học thuật trang trọng.',
      thesisHint: 'Nêu rõ quan điểm cân bằng về lợi ích và hạn chế của mô hình học số.',
    },
    {
      kind: 'body' as const,
      title: 'Body 1',
      topicSentence: 'Trước hết, học trực tuyến mở rộng cơ hội tiếp cận tri thức cho nhiều người.',
      ideas: [
        {
          idea: 'Người học tiết kiệm thời gian di chuyển hằng ngày đáng kể.',
          explain: 'Họ có thể học mọi lúc mà không bị ràng buộc bởi khoảng cách địa lý.',
          example: 'Sinh viên ở vùng xa vẫn tham gia khóa học của giảng viên quốc tế.',
          effect: 'Nhờ đó, chất lượng giáo dục được phân bổ đồng đều hơn.',
        },
      ],
      collocations: [],
    },
    {
      kind: 'body' as const,
      title: 'Body 2',
      topicSentence: 'Tuy nhiên, việc thiếu tương tác trực tiếp vẫn tạo ra trở ngại rõ rệt.',
      ideas: [
        {
          idea: 'Học viên dễ mất tập trung khi theo dõi bài giảng qua màn hình.',
          explain: 'Môi trường gia đình chứa nhiều yếu tố gây xao nhãng hơn lớp học truyền thống.',
          example: 'Nhiều học sinh thường xuyên kiểm tra điện thoại trong giờ học trực tuyến.',
          effect: 'Kết quả là mức độ tiếp thu kiến thức giảm sút về lâu dài.',
        },
      ],
      collocations: [],
    },
    {
      kind: 'conclusion' as const,
      summary: 'Tóm lại, giáo dục trực tuyến mang lại sự linh hoạt nhưng khó thay thế hoàn toàn lớp học.',
      restate: 'Kết hợp cả hai phương pháp vẫn là giải pháp tối ưu nhất.',
    },
    {
      kind: 'paraphrasing' as const,
      chains: [
        ['Online learning expands access', 'Digital classrooms broaden educational reach'],
        ['Students lose concentration', 'Learners struggle to sustain focus'],
      ],
    },
  ],
};

export const VALID_COLLOCATIONS = {
  groups: [
    {
      category: 'Lợi ích học trực tuyến',
      items: [
        { phrase: 'broaden educational access', meaning: 'mở rộng tiếp cận giáo dục' },
        { phrase: 'flexible learning schedule', meaning: 'lịch học linh hoạt' },
      ],
    },
    {
      category: 'Thách thức học trực tuyến',
      items: [
        { phrase: 'face-to-face interaction', meaning: 'tương tác trực tiếp' },
        { phrase: 'sustain academic focus', meaning: 'duy trì tập trung học tập' },
      ],
    },
  ],
};

export const VALID_TASK2_SAMPLE_ESSAY = {
  sections: [
    {
      id: 'introduction',
      content:
        'Digital platforms have fundamentally transformed modern education by allowing students to attend structured lessons from almost anywhere in the world. Although virtual classrooms offer remarkable convenience and flexibility, I firmly believe they work most effectively when thoughtfully combined with traditional face-to-face teaching.',
    },
    {
      id: 'body1',
      content:
        'Online courses significantly broaden educational access for ambitious learners who live far from major urban universities and academic centers. Students can easily follow a flexible learning schedule that fits comfortably around family obligations or part-time employment without sacrificing their academic progress. Because recorded lectures can be replayed whenever necessary, learners with different study speeds can review complex theoretical explanations carefully. Furthermore, digital study tools substantially reduce daily commuting expenses and travel fatigue for working adults. Consequently, higher education becomes far more inclusive, affordable, and practical across diverse geographic communities.',
    },
    {
      id: 'body2',
      content:
        'Despite these clear advantages, studying exclusively behind a computer screen still introduces serious pedagogical limitations for developing minds. Many young learners struggle to sustain academic focus when domestic distractions and social media notifications compete constantly for their attention. In addition, the absence of regular face-to-face interaction gradually weakens spontaneous classroom debate, mentorship, and meaningful peer collaboration. Experienced teachers also find it considerably harder to notice subtle signs of student confusion and provide timely personal encouragement. Over time, such reduced engagement can noticeably limit both critical thinking skills and spoken communication confidence.',
    },
    {
      id: 'conclusion',
      content:
        'In conclusion, online study delivers undeniable convenience and wider reach, yet physical classrooms remain indispensable for deep social and intellectual engagement. Adopting a balanced blended model therefore represents the most effective approach to contemporary education.',
    },
  ],
};

export const VALID_VOCAB_RESULT = {
  word: 'ubiquitous',
  direction: 'en-vi' as const,
  definition: 'Có mặt ở khắp mọi nơi, rất phổ biến.',
  phonetic: '/juːˈbɪk.wɪ.təs/',
  partOfSpeech: 'adjective',
  examples: ['Smartphones have become ubiquitous in modern classrooms.'],
  collocations: ['ubiquitous presence', 'become ubiquitous'],
  bandLevel: '8.0',
  writingTips: 'Use in Task 2 introductions when discussing widespread technology.',
  commonMistakes: 'Avoid writing "very ubiquitous" because the meaning is already absolute.',
  synonyms: ['omnipresent', 'pervasive'],
};
