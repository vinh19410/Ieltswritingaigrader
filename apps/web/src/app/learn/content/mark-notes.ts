import type { SentenceMarkKind } from "../sentence-marks";
import type { QuotedNote } from "./lesson-types";

export const SAMPLE_SENTENCE = "Many people use cars every day, air pollution is very bad.";
export const TARGET_SENTENCE =
  "Heavy reliance on private cars tends to exacerbate air pollution, posing health risks.";

export const TARGET_NOTES: readonly QuotedNote[] = [
  {
    quote: "Heavy reliance on private cars",
    note: "Danh từ hoá (Bài 1.3): “Many people use cars every day” gom lại thành một cụm danh từ.",
  },
  { quote: "tends to", note: "Nói chừng mực (Bài 1.5): “tends to” thay cho “is” tuyệt đối." },
  { quote: "exacerbate air pollution", note: "Cụm từ đúng ngữ cảnh (Bài 1.4): thay cho “is very bad”." },
  { quote: "posing health risks", note: "Mệnh đề rút gọn (Bài 1.3): mở rộng hệ quả mà không cần “so”." },
];

export const MARK_NOTES: Record<SentenceMarkKind, { name: string; explain: string }> = {
  splice: {
    name: "Dấu phẩy đang nối hai câu",
    explain: "Hai câu độc lập mà chỉ có dấu phẩy ở giữa. Bài 1.2 dạy cách nối cho đúng.",
  },
  nominal: {
    name: "Mở câu bằng “many people…”",
    explain: "Gom cả cụm này thành một cụm danh từ thì câu gọn hẳn. Bài 1.3 làm việc đó.",
  },
  colloc: {
    name: "Từ chung chung",
    explain: "Từ này dùng cho chuyện gì cũng được, nên không nói rõ điều gì. Bài 1.4 thay bằng cụm từ đúng ngữ cảnh.",
  },
  hedge: {
    name: "Khẳng định quá chắc",
    explain: "Nói như thể lúc nào cũng đúng. Bài 1.5 dạy cách nói chừng mực: tends to, may, often.",
  },
  extend: {
    name: "Ý dừng quá sớm",
    explain: "Rồi sao nữa? Bài 1.6 ghép cả bốn kỹ thuật để câu nói được cả hệ quả.",
  },
};
