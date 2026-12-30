import type { LessonContent } from "./lesson-types";

const DANGLING = ["Treo chủ ngữ", "Câu đúng"] as const;

export const LESSON_1_3: LessonContent = {
  id: "1.3",
  steps: [
    { kind: "review", fallbackItemIds: ["1.2/join-1", "1.2/join-5", "1.2/link-3"] },
    {
      kind: "order",
      heading: "Ép cả câu thành một cụm danh từ",
      lead: "Bấm các mảnh theo đúng thứ tự. Có một mảnh thừa.",
      questions: [
        {
          itemId: "1.3/build-1",
          source: "Many people use private cars every day.",
          answer: ["Heavy", "reliance", "on", "private cars"],
          decoys: ["people rely"],
          why: "“Use … every day” thành “heavy reliance on”. Cả câu giờ là một chủ ngữ, bạn còn chỗ để nói tiếp.",
        },
        {
          itemId: "1.3/build-2",
          source: "The number of tourists increased quickly.",
          answer: ["The rapid", "growth", "in", "tourist numbers"],
          decoys: ["increased"],
          why: "Động từ “increased” thành danh từ “growth”, trạng từ “quickly” thành tính từ “rapid”.",
        },
        {
          itemId: "1.3/build-3",
          source: "The government decided to cut tuition fees.",
          answer: ["The government’s", "decision", "to cut", "tuition fees"],
          decoys: ["decided"],
          why: "“Decide” thành “decision”, và vẫn giữ “to cut” ở phía sau.",
        },
      ],
    },
    {
      kind: "formula",
      heading: "Một câu gọn mà vẫn đủ hệ quả",
      lead: "Bấm vào từng phần để xem nó làm việc gì.",
      before: "Many people use private cars every day, so air pollution is worse and people get sick.",
      model: "Heavy reliance on private cars worsens air pollution, posing serious health risks.",
      parts: [
        { quote: "Heavy reliance on private cars", note: "Cụm danh từ làm chủ ngữ, thay cho “many people use…”." },
        {
          quote: "posing serious health risks",
          note: "Rút gọn của “which poses serious health risks”. Hệ quả nằm gọn sau dấu phẩy.",
        },
      ],
      formula: "Cụm danh từ + động từ + tân ngữ, V-ing + hệ quả",
    },
    {
      kind: "choices",
      look: "sheet",
      heading: "Ai đang làm việc đó?",
      lead: "Phần rút gọn ở đầu câu phải có cùng chủ ngữ với vế chính. Nếu không, nó bị treo.",
      tip: "Hỏi: ai đi bộ, ai làm bài? Rồi nhìn chủ ngữ ngay sau dấu phẩy.",
      questions: [
        {
          itemId: "1.3/dangle-1",
          text: "Walking down the street, the trees look beautiful.",
          options: DANGLING,
          answer: 0,
          why: "Cây không đi bộ. Sửa: “Walking down the street, I notice how beautiful the trees are.”",
        },
        {
          itemId: "1.3/dangle-2",
          text: "Living far from campus, many students rent rooms nearby.",
          options: DANGLING,
          answer: 1,
          why: "Sinh viên sống xa trường, và cũng chính họ thuê phòng.",
        },
        {
          itemId: "1.3/dangle-3",
          text: "Having finished the exam, the results were announced online.",
          options: DANGLING,
          answer: 0,
          why: "Kết quả không làm bài thi. Vế chính cần một chủ ngữ là người.",
        },
        {
          itemId: "1.3/dangle-4",
          text: "Built in the 1960s, the bridge no longer meets safety standards.",
          options: DANGLING,
          answer: 1,
          why: "Cây cầu được xây, nên dùng “Built” và chủ ngữ “the bridge” là khớp.",
        },
        {
          itemId: "1.3/dangle-5",
          text: "Many graduates move abroad, leaving rural hospitals short of staff.",
          options: DANGLING,
          answer: 1,
          why: "“Leaving…” ở cuối câu nói hệ quả của cả vế trước. Đây là cách dùng đúng.",
        },
      ],
    },
    {
      kind: "order",
      heading: "Cắt bớt chữ, giữ nguyên ý",
      lead: "Ghép câu ngắn hơn từ các mảnh. Có một mảnh thừa.",
      questions: [
        {
          itemId: "1.3/cut-1",
          source: "Students who come from poor families often need grants.",
          answer: ["Students", "from poor families", "often need", "grants."],
          decoys: ["who coming"],
          why: "“Who come from” chỉ cần “from”.",
        },
        {
          itemId: "1.3/cut-2",
          source: "Cars that were made before 2000 emit more pollutants.",
          answer: ["Cars", "made before 2000", "emit", "more pollutants."],
          decoys: ["making before 2000"],
          why: "Xe được sản xuất, nên rút gọn bằng “made”, không phải “making”.",
        },
        {
          itemId: "1.3/cut-3",
          source: "Cities ban old cars, so this reduces air pollution.",
          answer: ["Cities", "ban old cars,", "reducing", "air pollution."],
          decoys: ["reduce"],
          why: "“So this reduces” thành “, reducing”: một câu, một mạch.",
        },
        {
          itemId: "1.3/cut-4",
          source: "Because they lack money, many students leave university early.",
          answer: ["Lacking money,", "many students", "leave university early."],
          decoys: ["Lacked money,"],
          why: "“Because they lack” thành “Lacking”, vì hai vế cùng một chủ ngữ.",
        },
      ],
    },
    {
      kind: "sentence",
      focus: "nominal",
      heading: "Thay “many people…” trong câu của bạn",
      lead: "Mở câu bằng một cụm danh từ, rồi viết tiếp.",
      hint: "Thử bắt đầu bằng “Heavy reliance on…” hoặc “The growing use of…”.",
    },
    {
      kind: "finish",
      cheatSheet: [
        "Đổi động từ thành danh từ để cả câu thành một chủ ngữ.",
        "Chủ động dùng V-ing, bị động dùng V3: “reducing”, “made”.",
        "Phần rút gọn đầu câu phải cùng chủ ngữ với vế chính.",
        "“, V-ing” ở cuối câu nói thêm một hệ quả.",
      ],
      teaser: "Bài 1.4: hai câu nghe giống nhau, nhưng một câu đã lệch nghĩa. Bạn có nhận ra không?",
    },
  ],
};
