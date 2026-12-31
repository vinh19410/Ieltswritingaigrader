import type { LessonContent } from "./lesson-types";

const JOINED = ["Nối sai", "Nối đúng"] as const;

export const LESSON_1_2: LessonContent = {
  id: "1.2",
  steps: [
    { kind: "review", fallbackItemIds: ["1.1/card-1", "1.1/card-4", "1.1/card-6"] },
    {
      kind: "choices",
      look: "sheet",
      heading: "Câu này nối đúng hay sai?",
      lead: "Câu trọn vẹn có chủ ngữ và động từ, đứng riêng vẫn hiểu. Hai câu như vậy không thể nối với nhau chỉ bằng một dấu phẩy.",
      tip: "Tách câu ở dấu phẩy rồi đọc từng nửa. Nửa nào cũng đứng riêng được thì chỉ dấu phẩy là chưa đủ.",
      questions: [
        {
          itemId: "1.2/join-1",
          text: "Online courses are flexible, students can learn at any time.",
          options: JOINED,
          answer: 0,
          why: "“Online courses are flexible” đứng riêng vẫn hiểu. “Students can learn at any time” cũng vậy. Đó là hai câu trọn vẹn, nên cần thêm từ nối, ví dụ “so”.",
          fix: "Online courses are flexible, so students can learn at any time.",
        },
        {
          itemId: "1.2/join-2",
          text: "Although online courses are cheap, many students never finish them.",
          options: JOINED,
          answer: 1,
          why: "“Although online courses are cheap” đứng riêng thì còn dở dang, phải chờ ý sau. Chỉ nửa sau là câu trọn vẹn, nên dấu phẩy là đủ.",
        },
        {
          itemId: "1.2/join-3",
          text: "Some parents cannot pay tuition fees, this makes society unfair.",
          options: JOINED,
          answer: 0,
          why: "“This makes society unfair” đứng riêng vẫn hiểu, nên đây là hai câu trọn vẹn. Đổi “this” thành “which” thì nửa sau phải dựa vào nửa trước, cả dòng thành một câu.",
          fix: "Some parents cannot pay tuition fees, which makes society unfair.",
        },
        {
          itemId: "1.2/join-4",
          text: "Students who work part-time often struggle to finish their essays.",
          options: JOINED,
          answer: 1,
          why: "Cả dòng chỉ là một câu: “Students … often struggle”. Phần “who work part-time” cho biết đó là sinh viên nào, nên không cần dấu phẩy.",
        },
        {
          itemId: "1.2/join-5",
          text: "Public transport is cheap, however, many people still drive.",
          options: JOINED,
          answer: 0,
          why: "Hai bên “however” đều là câu trọn vẹn. Khác với “but”, “however” không nối được hai câu, nên trước nó cần dấu chấm hoặc chấm phẩy.",
          fix: "Public transport is cheap. However, many people still drive.",
        },
        {
          itemId: "1.2/join-6",
          text: "Cities keep building new roads, which encourages even more people to drive.",
          options: JOINED,
          answer: 1,
          why: "“Which encourages even more people to drive” không đứng riêng được. “Which” chỉ việc xây thêm đường ở nửa trước, nên cả dòng là một câu.",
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
          why: "“Which” chỉ việc nhiều người đi xe mỗi ngày ở nửa trước, nên cả dòng là một câu.",
          wrong: {
            0: "“This makes air pollution very bad” đứng riêng được, nên đây vẫn là hai câu trọn vẹn nối bằng mỗi dấu phẩy.",
            2: "Thiếu dấu phẩy, “which” sẽ bám vào “day” chứ không bám vào cả vế trước.",
            3: "“It makes air pollution very bad” cũng là một câu trọn vẹn, nên mỗi dấu phẩy là chưa đủ.",
          },
        },
        {
          itemId: "1.2/link-2",
          text: "___ public transport is cheap, many people still drive to work.",
          options: ["However,", "Although", "But", "Despite"],
          answer: 1,
          why: "“Although” đi với một vế có chủ ngữ và động từ, rồi dấu phẩy, rồi vế chính.",
          wrong: {
            0: "Sau “However” vẫn là hai câu trọn vẹn nối bằng mỗi dấu phẩy. “However” không thay được “Although”.",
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
            0: "“Therefore” không nối được hai câu, nên đây vẫn là hai câu trọn vẹn nối bằng mỗi dấu phẩy.",
            2: "“As a result” giống “therefore”: cần dấu chấm hoặc chấm phẩy đứng trước.",
            3: "Hai câu trọn vẹn đứng liền nhau mà không có dấu gì ở giữa.",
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
        "Hai câu trọn vẹn không nối chỉ bằng một dấu phẩy: thêm từ nối, hoặc dùng dấu chấm.",
        "“, which” nói tiếp về cả vế trước.",
        "“who/which” không dấu phẩy: xác định là ai, là cái nào.",
        "Trước “however”, “therefore” là dấu chấm hoặc chấm phẩy.",
      ],
      teaser:
        "Bài 1.3 chờ sẵn một câu đố: “Many people use private cars every day” gom lại thành một chủ ngữ 5 chữ, bắt đầu bằng “Heavy r…”.",
    },
  ],
};
