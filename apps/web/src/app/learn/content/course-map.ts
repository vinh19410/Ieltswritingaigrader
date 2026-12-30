import { LEARN_STEPS, type LearnStepId } from "@writebuddy/contracts";

interface CourseStop {
  id: string;
  /** What the round marker shows. */
  marker: string;
  title: string;
  learn: string;
  canDo: string;
}

export interface CourseStage {
  title: string;
  /** What a learner can write at the end of the stage. */
  writes: string;
  stops: readonly CourseStop[];
}

export interface ModuleStepText {
  title: string;
  description: string;
  canDo: string;
}

export const MODULE_STEP_TEXT: Record<LearnStepId, ModuleStepText> = {
  "1.1": {
    title: "Giải mã 4 tiêu chí chấm",
    description: "Cược band, kéo cột điểm, cầm bút đỏ gạch lỗi",
    canDo: "Nhìn một câu và đoán đúng band như giám khảo.",
  },
  "1.2": {
    title: "Câu phức và mệnh đề quan hệ",
    description: "Tìm chỗ nối sai, ghép hai câu thành một",
    canDo: "Nối hai ý thành một câu mà không gãy ở dấu phẩy.",
  },
  "1.3": {
    title: "Câu rút gọn và danh từ hoá",
    description: "Ép một câu dài thành cụm danh từ",
    canDo: "Mở câu bằng cụm danh từ thay cho “many people…”.",
  },
  "1.4": {
    title: "Paraphrase ba tầng",
    description: "Phân biệt bản viết lại đúng nghĩa và lệch nghĩa",
    canDo: "Viết lại đề bài mà không lệch nghĩa.",
  },
  c1: {
    title: "Bài chấm 1",
    description: "Paraphrase 5 đề và viết một đoạn 100–120 từ",
    canDo: "Nộp bài đầu tiên, nhận nhận xét của AI rồi tự sửa.",
  },
  "1.5": {
    title: "Văn phong học thuật và cách nói chừng mực",
    description: "Đổi always, prove sang cách nói khách quan",
    canDo: "Lập luận khách quan, không nói quá.",
  },
  "1.6": {
    title: "Tổng hợp dưới áp lực thời gian",
    description: "Tự rà lỗi 5 bước trên bài của mình",
    canDo: "Tự tìm lỗi của mình trước khi nộp.",
  },
  c2: {
    title: "Bài chấm 2",
    description: "Mở bài và một đoạn thân bài trong 22 phút",
    canDo: "Viết mở bài và một đoạn thân bài đúng giờ.",
  },
};

const stop = (id: string, title: string, learn: string, canDo: string, marker = id): CourseStop => ({
  id,
  marker,
  title,
  learn,
  canDo,
});

export const COURSE_STAGES: readonly CourseStage[] = [
  {
    title: "Module 1: Nền tảng câu học thuật",
    writes: "Một câu, rồi một đoạn",
    stops: LEARN_STEPS.map((id) => {
      const { title, description, canDo } = MODULE_STEP_TEXT[id];
      return stop(id, title, `${description}.`, canDo, id.startsWith("c") ? "nộp" : id);
    }),
  },
  {
    title: "Module 2: Task 1",
    writes: "Bài báo cáo 150 từ",
    stops: [
      stop("2.1", "Hiểu Task 1", "Từ vựng và cấu trúc tả biểu đồ động, biểu đồ tĩnh.", "Nhìn hình là biết thuộc nhóm nào, dùng cấu trúc nào."),
      stop("2.2", "Biểu đồ đường", "Từ tả xu hướng: tăng, giảm, ổn định, cực trị.", "Viết mở bài, tổng quan và thân bài cho biểu đồ đường."),
      stop("2.3", "Bảng số liệu", "Câu một chủ thể, ba mốc thời gian.", "So sánh xu hướng và chuyển ý giữa các đoạn."),
      stop("2.4", "Biểu đồ tròn", "Phần trăm và phân số: a fifth, two-thirds.", "Nhóm số liệu của ba biểu đồ tròn cho gọn."),
      stop("2.5", "Biểu đồ cột tĩnh", "So sánh bằng, so sánh hơn, gấp mấy lần.", "Viết tổng quan cho hình không có xu hướng thời gian."),
      stop("2.6", "Quy trình", "Câu bị động và động từ dùng trong sản xuất.", "Viết trọn một bài tả quy trình."),
      stop("2.7", "Bản đồ", "Câu bị động, cụm từ chỉ vị trí, các kiểu thay đổi.", "Viết trọn một bài tả bản đồ."),
      stop("p1", "Practice Test 1", "Một đề Task 1 trọn vẹn, AI chấm.", "Biết dạng hình nào mình còn yếu.", "thi"),
    ],
  },
  {
    title: "Module 3: Task 2",
    writes: "Bài luận 250 từ",
    stops: [
      stop("3.1", "Hiểu Task 2", "Paraphrase đề và bốn cách phát triển luận điểm.", "Từ một ý viết ra được một đoạn."),
      stop("3.2", "Mở bài và kết bài", "Câu luận điểm cho từng dạng đề.", "Viết mở bài và kết bài khớp nhau."),
      stop("3.3", "Advantages – Disadvantages", "Từ nối cho lợi ích và bất lợi.", "Viết trọn dạng lợi ích và bất lợi."),
      stop("3.4", "Agree – Disagree", "Mở rộng luận điểm: so sánh, kết quả, giải thích, ví dụ.", "Bảo vệ một phía từ đầu đến cuối bài."),
      stop("3.5", "Discussion", "Phân tích hai quan điểm trái ngược.", "Chia nội dung cho hai phía và nêu ý kiến của mình."),
      stop("3.6", "Cause – Problem – Solution", "Cấu trúc chỉ nguyên nhân, kết quả, giải pháp.", "Viết trọn dạng nguyên nhân và giải pháp."),
      stop("p2", "Practice Test 2", "Một đề Task 2 trọn vẹn, AI chấm.", "Biết dạng đề nào mình còn yếu.", "thi"),
    ],
  },
  {
    title: "Module 4: Full Test",
    writes: "Hai bài trong 60 phút",
    stops: [
      stop("f1", "Full Test lần 1", "Task 1 và Task 2 trong 60 phút.", "Biết band của mình khi thi thật.", "thi"),
      stop("fs", "Sửa Full Test", "Sửa cả hai bài theo nhận xét của AI.", "Xoá những lỗi lặp lại nhiều nhất.", "sửa"),
      stop("f2", "Full Test lần 2", "Đề mới, vẫn 60 phút.", "So band với lần 1 và với bài chấm đầu khoá.", "thi"),
    ],
  },
];
