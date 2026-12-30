import type { LessonContent } from "./lesson-types";

const FORCE = ["Quá chắc", "Vừa phải", "Rào quá tay"] as const;

export const LESSON_1_5: LessonContent = {
  id: "1.5",
  steps: [
    { kind: "review", fallbackItemIds: ["1.4/meaning-2", "1.4/phrase-2", "1.4/layer-6"] },
    {
      kind: "choices",
      look: "sheet",
      heading: "Câu này chắc đến mức nào?",
      lead: "Nói quá chắc thì dễ bị bắt bẻ. Rào quá nhiều thì không ai biết bạn nghĩ gì.",
      tip: "Thử tìm một ngoại lệ. Tìm ra ngay thì câu đang quá chắc.",
      questions: [
        {
          itemId: "1.5/force-1",
          text: "Free education always makes people successful.",
          options: FORCE,
          answer: 0,
          why: "“Always” chỉ cần một người thất bại là sai.",
        },
        {
          itemId: "1.5/force-2",
          text: "Free education tends to widen access to skilled jobs.",
          options: FORCE,
          answer: 1,
          why: "“Tends to” nói về xu hướng, có ngoại lệ vẫn đúng.",
        },
        {
          itemId: "1.5/force-3",
          text: "It may possibly seem that education could perhaps help some people.",
          options: FORCE,
          answer: 2,
          why: "Năm lớp rào trong một câu: may, possibly, seem, could, perhaps. Giữ một là đủ.",
        },
        {
          itemId: "1.5/force-4",
          text: "This proves that all teenagers are addicted to their phones.",
          options: FORCE,
          answer: 0,
          why: "“Proves” và “all” cùng lúc. Đổi thành “This suggests that many teenagers…”.",
        },
        {
          itemId: "1.5/force-5",
          text: "Regular exercise can reduce the risk of heart disease.",
          options: FORCE,
          answer: 1,
          why: "“Can reduce the risk” đúng với những gì người ta biết, không hứa chắc với từng người.",
        },
        {
          itemId: "1.5/force-6",
          text: "Everybody knows that cars are the only cause of pollution.",
          options: FORCE,
          answer: 0,
          why: "“Everybody” và “the only” đều sai ngay khi có một ngoại lệ.",
        },
      ],
    },
    {
      kind: "formula",
      heading: "Nói chừng mực mà vẫn có lập trường",
      lead: "Bấm vào từng phần để xem nó làm việc gì.",
      before: "Stricter rules will stop all accidents.",
      model: "Stricter rules are likely to reduce accidents, although some drivers may ignore them.",
      parts: [
        { quote: "are likely to", note: "Chắc vừa phải. Thang độ chắc: will, is likely to, may, might." },
        { quote: "reduce", note: "“Stop all” thành “reduce”: đổi động từ cũng là một cách nói chừng mực." },
        { quote: "although some drivers may ignore them", note: "Tự nêu ngoại lệ trước khi giám khảo nghĩ tới nó." },
      ],
      formula: "Chủ ngữ + tends to / is likely to / may + động từ. Mỗi ý chỉ rào một lần.",
    },
    {
      kind: "redPen",
      reviewText: "Câu nào lạc giọng học thuật?",
      heading: "Gạch 4 câu lạc giọng học thuật",
      lead: "Đoạn này nói về làm việc ở nhà. Tìm câu nói quá, câu văn nói, câu gọi người đọc là “you”.",
      strokes: 6,
      sentences: [
        { text: "Working from home has become common in many industries." },
        {
          text: "Everybody loves it because nobody has to commute.",
          fault: { itemId: "1.5/pen-1", why: "“Everybody”, “nobody”: khẳng định tuyệt đối." },
        },
        { text: "Employees often save one or two hours a day." },
        {
          text: "I think it’s super good for families.",
          fault: { itemId: "1.5/pen-2", why: "Văn nói: “super good” và viết tắt “it’s”." },
        },
        { text: "However, some workers may feel isolated from their teams." },
        {
          text: "This proves that offices are useless now.",
          fault: { itemId: "1.5/pen-3", why: "“Proves” và “useless” đi quá xa so với lý lẽ phía trước." },
        },
        {
          text: "You can’t learn anything through a screen.",
          fault: { itemId: "1.5/pen-4", why: "Gọi người đọc là “you”, viết tắt, và “anything” là tuyệt đối." },
        },
      ],
    },
    {
      kind: "choices",
      look: "gap",
      heading: "Chọn từ đúng giọng",
      lead: "Chọn cách nói khách quan, vừa đủ chắc.",
      tip: "Đọc to lên. Nghe như đang cãi nhau thì chưa phải.",
      questions: [
        {
          itemId: "1.5/tone-1",
          text: "Long working hours ___ affect family life.",
          options: ["definitely", "always", "can", "gonna"],
          answer: 2,
          why: "“Can” nói điều có thể xảy ra, không nói lúc nào cũng vậy.",
        },
        {
          itemId: "1.5/tone-2",
          text: "The evidence ___ that smaller classes improve results.",
          options: ["suggests", "proves 100%", "screams", "always shows"],
          answer: 0,
          why: "“Suggests” là động từ quen thuộc khi dẫn chứng cứ chưa phải tuyệt đối.",
        },
        {
          itemId: "1.5/tone-3",
          text: "___ young people now prefer streaming to television.",
          options: ["All", "Many", "Every", "Loads of"],
          answer: 1,
          why: "“Many” vừa đủ. “All” quá chắc, “every” sai ngữ pháp, “loads of” là văn nói.",
        },
        {
          itemId: "1.5/tone-4",
          text: "Rising rents are ___ one reason why graduates live with their parents.",
          options: ["for sure", "100%", "like", "arguably"],
          answer: 3,
          why: "“Arguably” báo rằng đây là nhận định của bạn, và bạn có lý do.",
        },
        {
          itemId: "1.5/tone-5",
          text: "Higher taxes ___ discourage smoking.",
          options: ["will totally", "are likely to", "never fail to", "gotta"],
          answer: 1,
          why: "“Are likely to” chắc vừa đủ để bảo vệ được.",
        },
      ],
    },
    {
      kind: "sentence",
      focus: "hedge",
      heading: "Nói chừng mực hơn trong câu của bạn",
      lead: "Tìm động từ đang khẳng định quá chắc và thêm một lớp rào.",
      hint: "“Tends to”, “may” hoặc “is likely to” đặt ngay trước động từ.",
    },
    {
      kind: "finish",
      cheatSheet: [
        "Thang độ chắc: will, is likely to, may, might.",
        "“Suggests” thay “proves”, “many” thay “everybody”.",
        "Mỗi ý chỉ rào một lần.",
        "Không viết tắt, không “you”, không “super”.",
      ],
      teaser: "Bài 1.6: 120 giây để tìm 5 lỗi, rồi tự rà chính đoạn văn bạn đã nộp.",
    },
  ],
};
