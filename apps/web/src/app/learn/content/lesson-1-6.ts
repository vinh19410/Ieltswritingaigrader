import type { LessonContent } from "./lesson-types";

export const LESSON_1_6: LessonContent = {
  id: "1.6",
  steps: [
    { kind: "review", fallbackItemIds: ["1.5/force-3", "1.5/tone-3", "1.3/dangle-3"] },
    {
      kind: "redPen",
      reviewText: "Câu nào đang có lỗi?",
      heading: "120 giây, 5 lỗi, 5 bài đã học",
      lead: "Mỗi lỗi thuộc một kiểu khác nhau: dấu phẩy, chủ ngữ treo, từ chung chung, nói quá, ngữ pháp.",
      strokes: 7,
      secondsLimit: 120,
      sentences: [
        { text: "Heavy traffic is now a daily problem in large cities." },
        {
          text: "Many people drive to work, this creates long queues every morning.",
          fault: { itemId: "1.6/pen-1", why: "Dấu phẩy nối hai câu. Đổi “this” thành “which”." },
        },
        { text: "Drivers who travel alone take up the most space on the road." },
        {
          text: "Waiting in traffic, the air becomes hard to breathe.",
          fault: { itemId: "1.6/pen-2", why: "Chủ ngữ treo: không khí không ngồi chờ trong dòng xe." },
        },
        {
          text: "Traffic always destroys everybody’s health.",
          fault: { itemId: "1.6/pen-3", why: "Nói quá: “always”, “destroys”, “everybody”." },
        },
        { text: "Residents who live near main roads may develop breathing problems." },
        {
          text: "This is a very bad thing.",
          fault: { itemId: "1.6/pen-4", why: "Từ chung chung. “This” là gì, và “bad” ra sao?" },
        },
        { text: "Cheaper buses could ease this pressure, giving families a practical alternative." },
        {
          text: "There are many solution for this problem.",
          fault: { itemId: "1.6/pen-5", why: "Ngữ pháp: “many solutions to this problem”." },
        },
      ],
    },
    {
      kind: "duel",
      itemId: "1.6/duel",
      reasonsItemId: "1.6/reasons",
      heading: "Đoạn nào điểm cao hơn?",
      lead: "Đề: What problems do private cars cause? Hai đoạn dài gần bằng nhau.",
      better: {
        band: 7.5,
        text: "Heavy reliance on private cars tends to exacerbate air pollution in large cities. Exhaust fumes build up on congested roads, exposing residents to harmful particles every day. Children, whose lungs are still developing, are particularly vulnerable, which places additional pressure on public hospitals.",
        notes: [
          { quote: "tends to", note: "Nói chừng mực, đúng một lớp rào." },
          { quote: "exposing residents to harmful particles", note: "Ý được kéo đi thêm một bước: khói ở đâu, ai hít phải." },
          { quote: "whose lungs are still developing", note: "Giải thích ngay vì sao trẻ em chịu nặng hơn." },
          { quote: "which places additional pressure on public hospitals", note: "Hệ quả cuối cùng, nối bằng “, which”." },
        ],
      },
      worse: {
        band: 6,
        text: "Private cars cause air pollution in big cities. Many people drive to work every day, so the roads are crowded and the air is dirty. This is bad for people, especially children. The government should solve this problem soon because it is important.",
        notes: [
          { quote: "bad for people", note: "Đúng ngữ pháp nhưng chung chung: hại gì, vì sao?" },
          { quote: "especially children", note: "Nêu ra rồi bỏ đó, không giải thích." },
          { quote: "because it is important", note: "Lý do vòng tròn: quan trọng vì quan trọng." },
        ],
      },
      reasons: [
        { text: "Mỗi câu kéo ý trước đi thêm một bước", isTrue: true },
        { text: "Dài hơn hẳn đoạn kia", isTrue: false },
        { text: "Nói rõ ai bị ảnh hưởng và ảnh hưởng ra sao", isTrue: true },
        { text: "Có câu hỏi tu từ", isTrue: false },
        { text: "Chủ ngữ gọn, động từ chừng mực", isTrue: true },
      ],
      conclusion: "Đoạn 6.0 không sai ngữ pháp. Nó chỉ dừng lại trước khi ý kịp đi xa.",
    },
    {
      kind: "selfCheck",
      heading: "Tự rà đoạn văn bạn đã nộp",
      lead: "Năm lượt, mỗi lượt chỉ tìm một thứ. Đây cũng là việc nên làm trong 5 phút cuối của bài thi.",
      passes: [
        {
          mark: "splice",
          title: "Lượt 1: dấu phẩy",
          how: "Dừng ở từng dấu phẩy. Hai bên đều là câu trọn vẹn thì phải nối lại.",
        },
        {
          mark: "nominal",
          title: "Lượt 2: đầu câu",
          how: "Nhìn chữ đầu của từng câu. Nhiều câu mở bằng “people”, “they” thì gom một câu thành cụm danh từ.",
        },
        {
          mark: "colloc",
          title: "Lượt 3: từ chung chung",
          how: "Tìm good, bad, big, very, things. Gọi đúng tên vấn đề thay cho chúng.",
        },
        {
          mark: "hedge",
          title: "Lượt 4: độ chắc",
          how: "Tìm always, never, everybody, proves. Một ngoại lệ là đủ làm câu sai.",
        },
        {
          mark: "extend",
          title: "Lượt 5: câu cuối",
          how: "Đọc câu cuối rồi hỏi “rồi sao nữa?”. Trả lời được thì viết thêm câu trả lời vào.",
        },
      ],
    },
    {
      kind: "sentence",
      focus: "extend",
      heading: "Lần sửa cuối cho câu của bạn",
      lead: "Kéo ý đi thêm một bước: thêm hệ quả vào cuối câu.",
      hint: "Thêm “, posing…”, “, leading to…” hoặc “, making it harder to…” ở cuối.",
    },
    {
      kind: "finish",
      cheatSheet: [
        "Năm lượt rà: dấu phẩy, đầu câu, từ chung chung, độ chắc, câu cuối.",
        "Mỗi lượt chỉ tìm một thứ.",
        "Câu nào cũng nên trả lời được “rồi sao nữa?”.",
        "Để dành 5 phút cuối bài thi cho việc này.",
      ],
      teaser: "Tiếp theo là Bài chấm 2: mở bài và một đoạn thân bài trong 22 phút.",
    },
  ],
};
