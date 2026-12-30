import type { LessonContent } from "./lesson-types";

const MEANING = ["Lệch nghĩa", "Giữ nghĩa"] as const;
const LAYERS = ["Tầng 1: đổi từ", "Tầng 2: đổi từ loại", "Tầng 3: đổi cấu trúc"] as const;

const LANGUAGE_SOURCE = "Many people believe that children should learn a foreign language at primary school.";
const CARS_SOURCE = "The number of private cars is increasing in many cities.";

export const LESSON_1_4: LessonContent = {
  id: "1.4",
  steps: [
    { kind: "review", fallbackItemIds: ["1.3/dangle-1", "1.3/dangle-3", "1.2/link-4"] },
    {
      kind: "choices",
      look: "sheet",
      heading: "Viết lại rồi, còn đúng nghĩa không?",
      lead: "So bản viết lại với câu gốc: ai, cái gì, bao nhiêu, chắc đến đâu.",
      tip: "Nghe hay chưa đủ. Bản viết lại phải nói đúng điều đề nói.",
      questions: [
        {
          itemId: "1.4/meaning-1",
          source: LANGUAGE_SOURCE,
          text: "It is widely believed that young learners ought to study a foreign language at primary level.",
          options: MEANING,
          answer: 1,
          why: "“Widely believed” khớp “many people believe”, “ought to” khớp “should”.",
        },
        {
          itemId: "1.4/meaning-2",
          source: LANGUAGE_SOURCE,
          text: "Everyone agrees that children must learn a foreign language at primary school.",
          options: MEANING,
          answer: 0,
          why: "“Many” thành “everyone”, “should” thành “must”: chắc hơn hẳn đề gốc.",
        },
        {
          itemId: "1.4/meaning-3",
          source: CARS_SOURCE,
          text: "Private car ownership is on the rise in many urban areas.",
          options: MEANING,
          answer: 1,
          why: "Vẫn là xe cá nhân, vẫn tăng, vẫn ở nhiều thành phố.",
        },
        {
          itemId: "1.4/meaning-4",
          source: CARS_SOURCE,
          text: "Cities are becoming more crowded because of private cars.",
          options: MEANING,
          answer: 0,
          why: "Đề chỉ nói số xe tăng. Chuyện đông đúc và nguyên nhân là bạn tự thêm vào.",
        },
        {
          itemId: "1.4/meaning-5",
          source: "Some people think that governments should spend more money on public libraries.",
          text: "Some argue that public libraries deserve greater government funding.",
          options: MEANING,
          answer: 1,
          why: "“Spend more money on” thành “deserve greater funding”: góc nhìn khác, ý không đổi.",
        },
      ],
    },
    {
      kind: "choices",
      look: "sheet",
      heading: "Câu này đổi ở tầng nào?",
      lead: "Tầng 1 thay từ đồng nghĩa. Tầng 2 đổi động từ, tính từ thành danh từ. Tầng 3 đổi cả khung câu.",
      tip: "Nhìn xem thứ gì đã đổi: một từ, dạng của từ, hay cả khung câu?",
      questions: [
        {
          itemId: "1.4/layer-1",
          source: "Education is important for every country.",
          text: "Education is crucial for every country.",
          options: LAYERS,
          answer: 0,
          why: "Chỉ “important” đổi thành “crucial”.",
        },
        {
          itemId: "1.4/layer-2",
          source: "Cars pollute the air.",
          text: "Cars cause air pollution.",
          options: LAYERS,
          answer: 1,
          why: "Động từ “pollute” thành danh từ “pollution”.",
        },
        {
          itemId: "1.4/layer-3",
          source: "The government should fund libraries.",
          text: "Libraries should be funded by the government.",
          options: LAYERS,
          answer: 2,
          why: "Chủ động thành bị động: khung câu đổi, từ vẫn thế.",
        },
        {
          itemId: "1.4/layer-4",
          source: "Young people prefer remote work.",
          text: "Young people favour remote work.",
          options: LAYERS,
          answer: 0,
          why: "“Prefer” và “favour” là hai động từ gần nghĩa.",
        },
        {
          itemId: "1.4/layer-5",
          source: "People say that exams cause stress.",
          text: "It is said that exams cause stress.",
          options: LAYERS,
          answer: 2,
          why: "“People say” thành “It is said”: đổi khung câu, bỏ được “people”.",
        },
        {
          itemId: "1.4/layer-6",
          source: "The city developed quickly.",
          text: "The city’s development was quick.",
          options: LAYERS,
          answer: 1,
          why: "“Developed” thành “development”, “quickly” thành “quick”.",
        },
      ],
    },
    {
      kind: "formula",
      heading: "Ba tầng trong một câu mở bài",
      lead: "Bấm vào từng phần để xem nó đổi ở tầng nào.",
      before: "Some people think that the government should spend more money on public libraries.",
      model: "It is sometimes argued that public libraries deserve greater government funding.",
      parts: [
        { quote: "It is sometimes argued that", note: "Tầng 3: đổi khung câu, không còn “some people think”." },
        { quote: "deserve", note: "Tầng 1: “deserve” giữ ý “should” mà không lặp lại." },
        { quote: "greater government funding", note: "Tầng 2: “spend more money” thành cụm danh từ “greater funding”." },
      ],
      formula: "Đổi khung câu → đổi từ loại → đổi từ → soát lại: ai, cái gì, bao nhiêu, chắc đến đâu",
    },
    {
      kind: "choices",
      look: "gap",
      heading: "Từ nào đi với từ nào?",
      lead: "Chọn từ mà người bản ngữ thật sự dùng ở chỗ này.",
      tip: "Học cả cụm, đừng học từng từ.",
      questions: [
        {
          itemId: "1.4/phrase-1",
          text: "Heavy traffic tends to ___ air pollution.",
          options: ["grow", "exacerbate", "make bad", "badly increase"],
          answer: 1,
          why: "“Exacerbate” là làm một việc xấu trở nên xấu hơn, rất hợp với “pollution”.",
        },
        {
          itemId: "1.4/phrase-2",
          text: "Free tuition would give poor students equal ___ to higher education.",
          options: ["enter", "way", "chance", "access"],
          answer: 3,
          why: "“Access to” đi thẳng với danh từ. “Chance” thì cần “chance of” hoặc “chance to do”.",
        },
        {
          itemId: "1.4/phrase-3",
          text: "Governments must ___ measures to cut emissions.",
          options: ["take", "do", "make", "give"],
          answer: 0,
          why: "“Take measures” là cụm cố định.",
        },
        {
          itemId: "1.4/phrase-4",
          text: "Smoking ___ serious risks to public health.",
          options: ["does", "makes", "poses", "gives"],
          answer: 2,
          why: "“Pose a risk to”. Rủi ro, đe doạ đều đi với “pose”.",
        },
        {
          itemId: "1.4/phrase-5",
          text: "Many graduates struggle to ___ a stable job.",
          options: ["catch", "secure", "earn", "reach"],
          answer: 1,
          why: "“Secure a job” là kiếm được việc. “Earn” đi với tiền, “catch” đi với xe buýt.",
        },
      ],
    },
    {
      kind: "sentence",
      focus: "colloc",
      heading: "Thay từ chung chung trong câu của bạn",
      lead: "Đổi “very bad”, “good”, “a lot of” thành một cụm nói rõ chuyện gì.",
      hint: "Ví dụ: “exacerbate air pollution”, “pose health risks”.",
    },
    {
      kind: "finish",
      cheatSheet: [
        "Ba tầng: đổi từ, đổi từ loại, đổi cấu trúc.",
        "Viết lại xong thì soát: ai, cái gì, bao nhiêu, chắc đến đâu.",
        "Cụm nên thuộc: take measures, pose a risk, secure a job, access to.",
        "“Very bad” không nói rõ điều gì. Hãy gọi tên vấn đề.",
      ],
      teaser: "Tiếp theo là Bài chấm 1: paraphrase 5 đề và viết một đoạn 100–120 từ, AI chấm rồi bạn tự sửa.",
    },
  ],
};
