import type { LessonContent } from "./lesson-types";

const MYTH_OR_FACT = ["Ngộ nhận", "Sự thật"] as const;

export const LESSON_1_1: LessonContent = {
  id: "1.1",
  steps: [
    {
      kind: "bet",
      itemId: "1.1/bet",
      heading: "Bạn chấm câu này Band mấy?",
      lead: "Kéo thanh điểm rồi chốt. Mèo chấm sau.",
      sentence: "Nowadays, plethora of automobiles is obliterating the atmosphere in every metropolis.",
      band: 5.5,
      notes: [
        { quote: "plethora", note: "Thiếu mạo từ. Phải là “a plethora of”." },
        {
          quote: "obliterating",
          note: "“Obliterate” là xoá sổ hoàn toàn. Xe hơi làm ô nhiễm không khí, không xoá sổ nó.",
        },
      ],
    },
    {
      kind: "choices",
      look: "sheet",
      heading: "Bốn cột này cộng lại được Band mấy?",
      lead: "Bốn tiêu chí nặng ngang nhau. Bài này rất mạnh phần trả lời đề.",
      tip: "Tính nhẩm trung bình trước đã.",
      bands: [7, 6, 6, 5.5],
      questions: [
        {
          itemId: "1.1/average",
          text: "Trả lời đề 7.0, Mạch ý 6.0, Từ vựng 6.0, Ngữ pháp 5.5. Cả bài được Band mấy?",
          options: ["6.0", "6.5", "7.0"],
          answer: 0,
          why: "Trung bình là 6.125, gần mốc 6.0 hơn mốc 6.5. Một cột cao không kéo nổi ba cột còn lại.",
        },
      ],
    },
    {
      kind: "columns",
      heading: "Chỉ học từ vựng thì kéo bài này lên 6.5 được không?",
      lead: "Bạn chỉ được kéo cột Từ vựng. Kéo đến khi cả bài lên Band 6.5.",
      bands: [6, 6, 6, 5],
      targetBand: 6.5,
      easierBands: [6.5, 6.5, 6, 6],
    },
    {
      kind: "duel",
      itemId: "1.1/duel",
      reasonsItemId: "1.1/reasons",
      heading: "Đoạn nào điểm cao hơn?",
      lead: "Đề: University education should be free for all students. Cùng đề, cùng quan điểm.",
      better: {
        band: 7.5,
        text: "A primary argument for abolishing tuition fees is that it promotes equal access to higher education. Students from low-income households, who are often deterred by prohibitive costs, would be able to pursue degrees based on academic merit rather than financial status. Consequently, this policy tends to narrow the socioeconomic gap, enabling talented individuals to contribute more effectively to the workforce.",
        notes: [
          {
            quote: "who are often deterred by prohibitive costs",
            note: "Ngữ pháp: mệnh đề quan hệ đặt đúng chỗ, đủ hai dấu phẩy.",
          },
          { quote: "this policy", note: "Mạch ý: “this policy” chỉ ngược về ý trước, không cần từ nối sáo." },
          { quote: "tends to", note: "Từ vựng: nói chừng mực, nên lập luận nghe khách quan." },
          { quote: "enabling talented individuals", note: "Ngữ pháp: mệnh đề rút gọn mở rộng hệ quả." },
        ],
      },
      worse: {
        band: 5.5,
        text: "Firstly, free university is very good for poor students. Because many families do not have enough money, their children cannot go to university, this makes society unfair. Moreover, if education is free, everybody will study harder and get good jobs easily in the future.",
        notes: [
          { quote: "very good", note: "Từ vựng: tính từ chung chung." },
          { quote: "university, this makes", note: "Ngữ pháp: dấu phẩy nối hai câu độc lập." },
          { quote: "everybody will study harder", note: "Từ vựng: khẳng định tuyệt đối, không có căn cứ." },
          {
            quote: "get good jobs easily",
            note: "Lập luận: nhảy quá nhanh từ “miễn học phí” sang “dễ có việc”.",
          },
        ],
      },
      reasons: [
        { text: "Mỗi câu đều sạch lỗi ngữ pháp", isTrue: true },
        { text: "Câu nào cũng mở đầu bằng từ nối", isTrue: false },
        { text: "Nối ý bằng “this policy”, không cần từ nối sáo", isTrue: true },
        { text: "Có câu dài trên 40 chữ", isTrue: false },
        { text: "Nói chừng mực: “tends to”", isTrue: true },
      ],
      conclusion: "Đoạn Band 7.5 không thắng nhờ câu dài. Từ ít gặp như “prohibitive costs” chỉ có điểm vì dùng đúng chỗ.",
    },
    {
      kind: "choices",
      look: "cards",
      heading: "Ngộ nhận hay sự thật?",
      lead: "Vuốt trái nếu là ngộ nhận, vuốt phải nếu là sự thật. Thẻ nào sai sẽ quay lại ở bài sau.",
      tip: "Tin vào giám khảo, đừng tin tin đồn.",
      questions: [
        {
          itemId: "1.1/card-1",
          text: "Viết trên 350 từ sẽ được điểm cao hơn.",
          options: MYTH_OR_FACT,
          answer: 0,
          why: "Bài dài không được cộng điểm. Viết càng dài, càng nhiều chỗ để sai.",
        },
        {
          itemId: "1.1/card-2",
          text: "Phải dùng thành ngữ mới lên được 7.0.",
          options: MYTH_OR_FACT,
          answer: 0,
          why: "Thành ngữ thường lạc giọng trong bài học thuật. Dùng đúng từ quan trọng hơn dùng từ lạ.",
        },
        {
          itemId: "1.1/card-3",
          text: "Bốn tiêu chí nặng ngang nhau, mỗi tiêu chí 25%.",
          options: MYTH_OR_FACT,
          answer: 1,
          why: "Vì vậy học lệch một tiêu chí rất khó kéo cả bài.",
        },
        {
          itemId: "1.1/card-4",
          text: "Câu nào cũng nên mở đầu bằng một từ nối.",
          options: MYTH_OR_FACT,
          answer: 0,
          why: "Từ nối máy móc làm mạch ý cứng lại. “This policy”, “such costs” nối mượt hơn.",
        },
        {
          itemId: "1.1/card-5",
          text: "Bỏ sót một vế của đề sẽ kéo Task Response xuống.",
          options: MYTH_OR_FACT,
          answer: 1,
          why: "Giám khảo tìm câu trả lời cho từng vế, thiếu vế nào mất điểm vế đó.",
        },
        {
          itemId: "1.1/card-6",
          text: "Ý kiến phải giống giám khảo thì mới được điểm cao.",
          options: MYTH_OR_FACT,
          answer: 0,
          why: "Đồng ý hay phản đối đều được. Điểm nằm ở chỗ bạn bảo vệ ý kiến ra sao.",
        },
        {
          itemId: "1.1/card-7",
          text: "Task 2 nặng gấp đôi Task 1.",
          options: MYTH_OR_FACT,
          answer: 1,
          why: "Vì thế nên dành khoảng 40 trong 60 phút cho Task 2.",
        },
        {
          itemId: "1.1/card-8",
          text: "Một câu ngắn sạch lỗi tốt hơn một câu dài sai ngữ pháp.",
          options: MYTH_OR_FACT,
          answer: 1,
          why: "Viết đúng câu 12 chữ trước, rồi hãy viết câu 25 chữ.",
        },
      ],
    },
    {
      kind: "redPen",
      reviewText: "Đề hỏi: đại học có nên miễn phí không? Câu nào phải gạch?",
      heading: "Cầm bút đỏ: tìm 4 chỗ hỏng",
      lead: "Đoạn này sai ở cách lập luận và nối ý, không sai ngữ pháp. Đề hỏi: đại học có nên miễn phí không?",
      strokes: 6,
      sentences: [
        { text: "Free university education gives students from poor families a fair chance." },
        {
          text: "According to a survey, 99.7% of free graduates become rich within a year.",
          fault: { itemId: "1.1/pen-1", why: "Số liệu bịa. Không ai tin 99,7%." },
        },
        { text: "Students can also learn without borrowing money." },
        {
          text: "Besides, they have more time to study. Besides, they feel less worried. Besides, they are happier.",
          fault: { itemId: "1.1/pen-2", why: "Ba lần “Besides” liền nhau: liệt kê, chưa phải lập luận." },
        },
        {
          text: "I also like my university library because it is quiet.",
          fault: { itemId: "1.1/pen-3", why: "Lạc đề. Đề hỏi về học phí, không hỏi về thư viện." },
        },
        { text: "A more educated workforce can support the whole economy." },
        {
          text: "That is why it should do this soon.",
          fault: { itemId: "1.1/pen-4", why: "“It” là ai? “This” là việc gì? Người đọc không lần ra được." },
        },
      ],
    },
    {
      kind: "sentence",
      focus: null,
      heading: "Đến lượt bạn viết một câu",
      lead: "Xe hơi cá nhân ảnh hưởng thế nào đến không khí thành phố? Viết như bạn vẫn viết, đừng cố dùng từ khó.",
      hint: "Viết xấu cũng được. Mèo cần thấy lỗi thật thì mới giúp được.",
    },
    {
      kind: "finish",
      cheatSheet: [
        "Bốn tiêu chí, mỗi tiêu chí 25%: trả lời đề, mạch ý, từ vựng, ngữ pháp.",
        "Nâng đều các cột yếu dễ hơn đẩy một cột lên thật cao.",
        "Đúng trước, hay sau: từ khó dùng sai vẫn bị trừ điểm.",
        "Bốn thứ nên gạch ngay: số liệu bịa, liệt kê, lạc đề, “it” và “this” không rõ chỉ gì.",
      ],
      teaser: "Bài sau: nối hai ý thành một câu mà không gãy ở dấu phẩy.",
    },
  ],
};
