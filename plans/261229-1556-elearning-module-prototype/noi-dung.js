// Nội dung Module 1. Câu nào ghi "soạn thêm" là phần bản xem thử viết bổ sung, chưa có trong bản soạn gốc.
const CAU_GOC = 'Many people use cars every day, air pollution is very bad.';
const CAU_DICH = 'Heavy reliance on private cars tends to exacerbate air pollution, posing health risks.';

// Mỗi loại lỗi gắn với đúng một bài học: bài đó dạy cách xoá nét đỏ này.
const LOI = {
  splice: { bai: '1.2', ten: 'Dấu phẩy đang nối hai câu', vi: 'Hai câu độc lập mà chỉ có dấu phẩy ở giữa. Bài 1.2 dạy cách nối cho đúng.' },
  nominal: { bai: '1.3', ten: 'Mở câu bằng “many people…”', vi: 'Gom cả cụm này thành một cụm danh từ thì câu gọn hẳn. Bài 1.3 làm việc đó.' },
  colloc: { bai: '1.4', ten: 'Từ chung chung', vi: 'Từ này dùng cho chuyện gì cũng được, nên không nói rõ điều gì. Bài 1.4 thay bằng cụm từ đúng ngữ cảnh.' },
  hedge: { bai: '1.5', ten: 'Khẳng định quá chắc', vi: 'Nói như thể lúc nào cũng đúng. Bài 1.5 dạy cách nói chừng mực: tends to, may, often.' },
  extend: { bai: '1.6', ten: 'Ý dừng quá sớm', vi: 'Rồi sao nữa? Bài 1.6 ghép cả bốn kỹ thuật để câu nói được cả hệ quả.' },
};

const DICH = [
  ['Heavy reliance on private cars', 'Danh từ hoá (Bài 1.3): “Many people use cars every day” gom lại thành một cụm danh từ.'],
  ['tends to', 'Nói chừng mực (Bài 1.5): “tends to” thay cho “is” tuyệt đối.'],
  ['exacerbate air pollution', 'Cụm từ đúng ngữ cảnh (Bài 1.4): thay cho “is very bad”.'],
  ['posing health risks', 'Mệnh đề rút gọn (Bài 1.3): mở rộng hệ quả mà không cần “so”.'],
];

const BAI = [
  { id: '1.1', t: 'Giải mã 4 tiêu chí chấm', d: 'Cược band, kéo cột điểm, cầm bút đỏ gạch lỗi' },
  { id: '1.2', t: 'Câu phức và mệnh đề quan hệ', d: 'Tìm chỗ nối sai, ghép hai câu thành một', xoa: 'splice' },
  { id: '1.3', t: 'Câu rút gọn và danh từ hoá', d: 'Ép một câu dài thành cụm danh từ', xoa: 'nominal' },
  { id: '1.4', t: 'Paraphrase ba tầng', d: 'Phân biệt bản viết lại đúng nghĩa và lệch nghĩa', xoa: 'colloc' },
  { id: 'c1', t: 'Bài chấm 1', d: 'Paraphrase 5 đề và viết một đoạn 100–120 từ', cham: 1 },
  { id: '1.5', t: 'Văn phong học thuật và cách nói chừng mực', d: 'Đổi always, prove sang cách nói khách quan', xoa: 'hedge' },
  { id: '1.6', t: 'Tổng hợp dưới áp lực thời gian', d: 'Tự rà lỗi 5 bước trên bài của mình', xoa: 'extend' },
  { id: 'c2', t: 'Bài chấm 2', d: 'Mở bài và một đoạn thân bài trong 22 phút', cham: 1 },
];

// Soạn thêm: bản gốc chỉ mô tả câu này, chưa viết ra.
const CUOC = {
  cau: 'Nowadays, plethora of automobiles is obliterating the atmosphere in every metropolis.',
  loi: [
    ['plethora', 'Thiếu mạo từ. Phải là “a plethora of”.'],
    ['obliterating', '“Obliterate” là xoá sổ hoàn toàn. Xe hơi làm ô nhiễm không khí, không xoá sổ nó.'],
  ],
};

const DOAN = {
  hay: { b: '7.5', t: 'A primary argument for abolishing tuition fees is that it promotes equal access to higher education. Students from low-income households, who are often deterred by prohibitive costs, would be able to pursue degrees based on academic merit rather than financial status. Consequently, this policy tends to narrow the socioeconomic gap, enabling talented individuals to contribute more effectively to the workforce.',
    n: [['who are often deterred by prohibitive costs', 'Ngữ pháp: mệnh đề quan hệ đặt đúng chỗ, đủ hai dấu phẩy.'], ['this policy', 'Mạch ý: “this policy” chỉ ngược về ý trước, không cần từ nối sáo.'], ['tends to', 'Từ vựng: nói chừng mực, nên lập luận nghe khách quan.'], ['enabling talented individuals', 'Ngữ pháp: mệnh đề rút gọn mở rộng hệ quả.']] },
  kem: { b: '5.5', t: 'Firstly, free university is very good for poor students. Because many families do not have enough money, their children cannot go to university, this makes society unfair. Moreover, if education is free, everybody will study harder and get good jobs easily in the future.',
    n: [['very good', 'Từ vựng: tính từ chung chung.'], ['university, this makes', 'Ngữ pháp: dấu phẩy nối hai câu độc lập.'], ['everybody will study harder', 'Từ vựng: khẳng định tuyệt đối, không có căn cứ.'], ['get good jobs easily', 'Lập luận: nhảy quá nhanh từ “miễn học phí” sang “dễ có việc”.']] },
};
const LYDO = [
  ['Mỗi câu đều sạch lỗi ngữ pháp', 1], ['Dùng nhiều từ hiếm hơn', 0], ['Nối ý bằng “this policy”, không cần từ nối', 1],
  ['Có câu dài trên 40 chữ', 0], ['Nói chừng mực: “tends to”', 1],
];

// Hai câu đầu lấy từ bản gốc, sáu câu sau soạn thêm.
const THE = [
  ['Viết trên 350 từ sẽ được điểm cao hơn.', 0, 'Bài dài không được cộng điểm. Viết càng dài, càng nhiều chỗ để sai.'],
  ['Phải dùng thành ngữ mới lên được 7.0.', 0, 'Thành ngữ thường lạc giọng trong bài học thuật. Dùng đúng từ quan trọng hơn dùng từ lạ.'],
  ['Bốn tiêu chí nặng ngang nhau, mỗi tiêu chí 25%.', 1, 'Vì vậy học lệch một tiêu chí rất khó kéo cả bài.'],
  ['Câu nào cũng nên mở đầu bằng một từ nối.', 0, 'Từ nối máy móc làm mạch ý cứng lại. “This policy”, “such costs” nối mượt hơn.'],
  ['Bỏ sót một vế của đề sẽ kéo Task Response xuống.', 1, 'Giám khảo tìm câu trả lời cho từng vế, thiếu vế nào mất điểm vế đó.'],
  ['Ý kiến phải giống giám khảo thì mới được điểm cao.', 0, 'Đồng ý hay phản đối đều được. Điểm nằm ở chỗ bạn bảo vệ ý kiến ra sao.'],
  ['Task 2 nặng gấp đôi Task 1.', 1, 'Vì thế nên dành khoảng 40 trong 60 phút cho Task 2.'],
  ['Một câu ngắn sạch lỗi tốt hơn một câu dài sai ngữ pháp.', 1, 'Viết đúng câu 12 chữ trước, rồi hãy viết câu 25 chữ.'],
];

// Soạn thêm theo mô tả của bài tập H5P 03: 4 lỗi Task Response và Coherence.
const BUT = [
  ['Free university education gives students from poor families a fair chance.'],
  ['According to a survey, 99.7% of free graduates become rich within a year.', 'Số liệu bịa. Không ai tin 99,7%.'],
  ['Students can also learn without borrowing money.'],
  ['Besides, they have more time to study. Besides, they feel less worried. Besides, they are happier.', 'Ba lần “Besides” liền nhau: liệt kê, chưa phải lập luận.'],
  ['I also like my university library because it is quiet.', 'Lạc đề. Đề hỏi về học phí, không hỏi về thư viện.'],
  ['A more educated workforce can support the whole economy.'],
  ['That is why it should do this soon.', '“It” là ai? “This” là việc gì? Người đọc không lần ra được.'],
];

// Bài 1.2. Soạn thêm theo mô tả “bấm tìm lỗi trong câu thực tế”.
const NOI = [
  ['Online courses are flexible, students can learn at any time.', 0, 'Hai câu trọn vẹn, chỉ có dấu phẩy ở giữa.'],
  ['Although online courses are cheap, many students never finish them.', 1, '“Although” đã làm vế đầu thành vế phụ, nên dấu phẩy là đúng.'],
  ['Some parents cannot pay tuition fees, this makes society unfair.', 0, 'Đổi “this” thành “which” là câu đúng ngay.'],
  ['Students who work part-time often struggle to finish their essays.', 1, 'Mệnh đề “who work part-time” xác định rõ là nhóm nào, nên không cần dấu phẩy.'],
  ['Public transport is cheap, however, many people still drive.', 0, '“However” không nối được hai câu. Cần dấu chấm hoặc chấm phẩy trước nó.'],
];
const GHEP = [
  [', this', 0, 'Vẫn là lỗi cũ: hai câu trọn vẹn, một dấu phẩy.'], [', which', 1, '“Which” gom cả vế trước rồi nói tiếp. Đúng một câu, một dấu phẩy.'],
  [' which', 0, 'Thiếu dấu phẩy, “which” sẽ bám vào “day” chứ không bám vào cả vế trước.'], [', it', 0, '“It” mở ra một câu mới, nên dấu phẩy lại không đủ sức nối.'],
];

const DE = 'Some people believe that university education should be free for all students. To what extent do you agree or disagree?';
const NHAP = [
`Nowadays, many people think that university should be free for all students. I completely agree with this opinion.

Firstly, free university is very good for poor students. Because many families do not have enough money, their children cannot go to university, this makes society unfair. Moreover, if education is free, everybody will study harder and get good jobs easily in the future. Besides, the country will have many skilled workers. For example, a nurse or an engineer from a poor village can help their community after they graduate. The government should pay the tuition fees, students only need to focus on their studies. As a result, the economy will be developed and people will have a better life. This is a big advantage for the whole society.`,
`Many people think that university should be free for all students. I largely agree with this opinion because it gives young people a fairer start.

Free university can help students from poor families. Because many families do not have enough money, their children often cannot go to university, which makes society unfair. If education were free, more students would be able to finish their degrees and find suitable jobs. For example, a nurse or an engineer from a poor village can help their community after they graduate. When the government pays the tuition fees, students only need to focus on their studies. As a result, the economy may grow and many families may have a better life. This is a very good reason to support the policy, and it is also a big advantage for the whole society.`,
`Many people think that university should be free for all students. I largely agree with this opinion because it gives young people a fairer start.

Free university can help students from poor families. Because many families do not have enough money, their children often cannot go to university, which makes society unfair. If education were free, more students would be able to finish their degrees and find suitable jobs. For example, a nurse or an engineer from a poor village can help their community after they graduate. When the government pays the tuition fees, students only need to focus on their studies. This policy may therefore strengthen the economy, giving many families a more secure life. The cost is high, but a skilled workforce is a big advantage over time.`];
