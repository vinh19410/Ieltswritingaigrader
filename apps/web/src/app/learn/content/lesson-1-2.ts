import type { LessonContent } from "./lesson-types";

const JOINED = ["Sai chỗ nối", "Câu sạch"] as const;

export const LESSON_1_2: LessonContent = {
  id: "1.2",
  steps: [
    { kind: "review", fallbackItemIds: ["1.1/card-1", "1.1/card-4", "1.1/card-6"] },
    {
      kind: "choices",
      look: "sheet",
      heading: "Dấu phẩy này đủ sức nối không?",
      lead: "Hai câu trọn vẹn không thể chỉ dính nhau bằng một dấu phẩy.",
      tip: "Che lần lượt từng nửa. Cả hai nửa đều tự đứng thành câu được thì một dấu phẩy là không đủ.",
      questions: [
        {
          itemId: "1.2/join-1",
          text: "Online courses are flexible, students can learn at any time.",
          options: JOINED,
          answer: 0,
          why: "Hai câu trọn vẹn, chỉ có dấu phẩy ở giữa.",
        },
        {
          itemId: "1.2/join-2",
          text: "Although online courses are cheap, many students never finish them.",
          options: JOINED,
          answer: 1,
          why: "“Although” đã làm vế đầu thành vế phụ, nên dấu phẩy là đúng.",
        },
        {
          itemId: "1.2/join-3",
          text: "Some parents cannot pay tuition fees, this makes society unfair.",
          options: JOINED,
          answer: 0,
          why: "Đổi “this” thành “which” là câu đúng ngay.",
        },
        {
          itemId: "1.2/join-4",
          text: "Students who work part-time often struggle to finish their essays.",
          options: JOINED,
          answer: 1,
          why: "Mệnh đề “who work part-time” xác định rõ là nhóm nào, nên không cần dấu phẩy.",
        },
        {
          itemId: "1.2/join-5",
          text: "Public transport is cheap, however, many people still drive.",
          options: JOINED,
          answer: 0,
          why: "“However” không nối được hai câu. Cần dấu chấm hoặc chấm phẩy trước nó.",
        },
        {
          itemId: "1.2/join-6",
          text: "Cities keep building new roads, which encourages even more people to drive.",
          options: JOINED,
          answer: 1,
          why: "“, which” nhận cả vế trước làm chủ ngữ, nên đây vẫn là một câu.",
        },
      ],
    },
    {
      kind: "formula",
      heading: "Một câu Band 7.5 được nối ra sao?",
      lead: "Bấm vào từng phần để xem nó làm việc gì.",
      before: "Some students live in rural areas. They cannot afford tuition. This limits their choices.",
      model: "Students who live in rural areas often struggle to afford tuition, which limits their choices.",
      parts: [
        {
          quote: "who live in rural areas",
          note: "Nói rõ là nhóm sinh viên nào. Bỏ đi thì không biết đang nói ai, nên không có dấu phẩy.",
        },
        {
          quote: ", which limits their choices",
          note: "Bình luận về cả vế trước. Bỏ đi câu vẫn đứng được, nên phải có dấu phẩy.",
        },
      ],
      formula: "Danh từ + who/which + động từ … , which + động từ (nói về cả vế trước)",
    },
    {
      kind: "choices",
      look: "gap",
      heading: "Tìm mảnh nối vừa khít",
      lead: "Lắp một mảnh vào chỗ trống để thành một câu đúng.",
      tip: "Để ý cả dấu phẩy, không chỉ chữ.",
      questions: [
        {
          itemId: "1.2/link-1",
          text: "Many people use cars every day___ makes air pollution very bad.",
          options: [", this", ", which", " which", ", it"],
          answer: 1,
          why: "“Which” gom cả vế trước rồi nói tiếp. Đúng một câu, một dấu phẩy.",
          wrong: {
            0: "Vẫn là lỗi cũ: hai câu trọn vẹn, một dấu phẩy.",
            2: "Thiếu dấu phẩy, “which” sẽ bám vào “day” chứ không bám vào cả vế trước.",
            3: "“It” mở ra một câu mới, nên dấu phẩy lại không đủ sức nối.",
          },
        },
        {
          itemId: "1.2/link-2",
          text: "___ public transport is cheap, many people still drive to work.",
          options: ["However,", "Although", "But", "Despite"],
          answer: 1,
          why: "“Although” đi với một vế có chủ ngữ và động từ, rồi dấu phẩy, rồi vế chính.",
          wrong: {
            0: "“However” không biến vế đầu thành vế phụ, nên dấu phẩy phía sau lại nối hai câu.",
            2: "“But” đứng giữa hai vế, không mở đầu vế phụ.",
            3: "“Despite” đi với cụm danh từ: “Despite cheap public transport, …”.",
          },
        },
        {
          itemId: "1.2/link-3",
          text: "People___ live near busy roads are more likely to develop asthma.",
          options: [", who", " which", " who", " whose"],
          answer: 2,
          why: "“Who” cho người, và không có dấu phẩy vì mệnh đề này xác định là nhóm nào.",
          wrong: {
            0: "Dấu phẩy ở đây biến câu thành “mọi người đều sống gần đường lớn”.",
            1: "“Which” dùng cho vật hoặc cho cả vế trước, không dùng cho người.",
            3: "“Whose” phải đi với một danh từ: “people whose homes are near busy roads”.",
          },
        },
        {
          itemId: "1.2/link-4",
          text: "Tuition fees are rising quickly___ many students take part-time jobs.",
          options: [", therefore", "; therefore,", ", as a result", " therefore"],
          answer: 1,
          why: "“Therefore” không nối được hai câu, dấu chấm phẩy mới làm việc đó.",
          wrong: {
            0: "Vẫn là hai câu trọn vẹn với một dấu phẩy.",
            2: "“As a result” giống “therefore”: cần dấu chấm hoặc chấm phẩy đứng trước.",
            3: "Không có dấu gì giữa hai câu thì càng gãy.",
          },
        },
        {
          itemId: "1.2/link-5",
          text: "Online courses, ___ are often cheaper than campus degrees, appeal to working adults.",
          options: ["that", "who", "they", "which"],
          answer: 3,
          why: "Phần giữa hai dấu phẩy là thông tin thêm về vật, nên dùng “which”.",
          wrong: {
            0: "“That” không đứng sau dấu phẩy kiểu này.",
            1: "“Who” dùng cho người.",
            2: "“They” mở ra một câu mới ngay giữa câu cũ.",
          },
        },
      ],
    },
    {
      kind: "sentence",
      focus: "splice",
      heading: "Quay lại câu của bạn",
      lead: "Dùng cách nối vừa học để viết lại câu này.",
      hint: "“, which makes…” là đường ngắn nhất.",
    },
    {
      kind: "finish",
      cheatSheet: [
        "Hai câu trọn vẹn không nối bằng một dấu phẩy.",
        "“, which” nói tiếp về cả vế trước.",
        "“who/which” không dấu phẩy: xác định là ai, là cái nào.",
        "Trước “however”, “therefore” là dấu chấm hoặc chấm phẩy.",
      ],
      teaser:
        "Bài 1.3 chờ sẵn một câu đố: “Many people use private cars every day” gom lại thành một chủ ngữ 5 chữ, bắt đầu bằng “Heavy r…”.",
    },
  ],
};
