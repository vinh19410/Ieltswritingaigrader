// Hành trình cả khoá. Module 2 và 3 lấy từ đề cương khoá Writing 6.0+ (7 bài Task 1, 6 bài Task 2, 2 Practice Test).
// Module 4 là đề xuất thêm, dùng lại Full Test đang có trong app.
const KHOA = [
  { ten: 'Module 1: Nền tảng câu', viet: 'Một câu, rồi một đoạn', d: 'Sạch lỗi trước, dài sau.', bai: 6,
    moc: BAI.map((b, i) => ({ id: b.id, n: b.cham ? 'nộp' : b.id, t: ['4 tiêu chí chấm', 'Câu phức', 'Danh từ hoá', 'Paraphrase', 'Bài chấm 1', 'Nói chừng mực', 'Tổng hợp', 'Bài chấm 2'][i], h: b.t, hoc: b.d + '.', lam: { '1.1': 'Nhìn một câu và đoán đúng Band như giám khảo.', '1.2': 'Nối hai ý thành một câu mà không gãy ở dấu phẩy.', '1.3': 'Mở câu bằng cụm danh từ thay cho “many people…”.', '1.4': 'Viết lại đề bài mà không lệch nghĩa.', c1: 'Nộp bài đầu tiên, nhận nhận xét của AI rồi tự sửa.', '1.5': 'Lập luận khách quan, không nói quá.', '1.6': 'Tự tìm lỗi của mình trước khi nộp.', c2: 'Viết mở bài và một đoạn thân bài trong 22 phút.' }[b.id] })) },
  { ten: 'Module 2: Task 1', viet: 'Bài báo cáo 150 từ', d: 'Bảy dạng hình, mỗi bài một dạng.', bai: 7, mo: 'đủ bốn điều kiện ở “Cửa sang Module 2”.',
    moc: [
      ['2.1', 'Hiểu Task 1', 'Hiểu Task 1', 'Từ vựng và cấu trúc tả biểu đồ động, biểu đồ tĩnh.', 'Nhìn hình là biết thuộc nhóm nào, dùng cấu trúc nào.'],
      ['2.2', 'Line', 'Biểu đồ đường', 'Từ tả xu hướng: tăng, giảm, ổn định, cực trị. Giới từ from… to, by, of.', 'Viết mở bài, tổng quan và thân bài cho biểu đồ đường.'],
      ['2.3', 'Table', 'Bảng số liệu', 'Câu một chủ thể, ba mốc thời gian. Similarly, in contrast.', 'So sánh xu hướng và chuyển ý giữa các đoạn.'],
      ['2.4', 'Pie', 'Biểu đồ tròn', 'Phần trăm và phân số: a fifth, two-thirds. Chủ đề chi tiêu.', 'Nhóm số liệu của ba biểu đồ tròn cho gọn.'],
      ['2.5', 'Bar', 'Biểu đồ cột tĩnh', 'So sánh bằng, so sánh hơn, gấp mấy lần. Chủ đề giáo dục.', 'Viết tổng quan cho hình không có xu hướng thời gian.'],
      ['2.6', 'Process', 'Quy trình', 'Câu bị động và động từ dùng trong sản xuất.', 'Viết trọn một bài tả quy trình.'],
      ['2.7', 'Maps', 'Bản đồ', 'Câu bị động, cụm từ chỉ vị trí, các kiểu thay đổi.', 'Viết trọn một bài tả bản đồ.'],
      ['p1', 'Practice Test\u00a01', 'Practice Test 1', 'Một đề Task 1 trọn vẹn, AI chấm.', 'Biết dạng hình nào mình còn yếu.'],
    ] },
  { ten: 'Module 3: Task 2', viet: 'Bài luận 250 từ', d: 'Một cách mở bài, bốn dạng đề.', bai: 6, mo: 'nộp Practice Test 1.',
    moc: [
      ['3.1', 'Hiểu Task 2', 'Hiểu Task 2', 'Paraphrase đề và bốn cách phát triển luận điểm. Chủ đề quảng cáo, truyền thông.', 'Từ một ý viết ra được một đoạn.'],
      ['3.2', 'Mở bài, kết\u00a0bài', 'Mở bài và kết bài', 'Câu luận điểm cho từng dạng đề.', 'Viết mở bài và kết bài khớp nhau.'],
      ['3.3', 'Advantages', 'Advantages – Disadvantages', 'Từ nối cho lợi ích và bất lợi. Chủ đề giáo dục.', 'Viết trọn dạng lợi ích và bất lợi.'],
      ['3.4', 'Agree', 'Agree – Disagree', 'Mở rộng luận điểm: so sánh, kết quả, giải thích, ví dụ. Chủ đề việc làm.', 'Bảo vệ một phía từ đầu đến cuối bài.'],
      ['3.5', 'Discussion', 'Discussion', 'Phân tích hai quan điểm trái ngược. Chủ đề môi trường.', 'Chia nội dung cho hai phía và nêu ý kiến của mình.'],
      ['3.6', 'Cause – Solution', 'Cause – Problem – Solution', 'Cấu trúc chỉ nguyên nhân, kết quả, giải pháp. Chủ đề văn hoá.', 'Viết trọn dạng nguyên nhân và giải pháp.'],
      ['p2', 'Practice Test\u00a02', 'Practice Test 2', 'Một đề Task 2 trọn vẹn, AI chấm.', 'Biết dạng đề nào mình còn yếu.'],
    ] },
  { ten: 'Module 4: Full Test', viet: 'Hai bài trong 60 phút', d: 'Thi, sửa, rồi thi lại.', bai: 0, mo: 'nộp Practice Test 2.',
    moc: [
      ['f1', 'Full Test 1', 'Full Test lần 1', 'Task 1 và Task 2 trong 60 phút, trong mục Full Test của app.', 'Biết Band của mình khi thi thật.'],
      ['fs', 'Sửa bài', 'Sửa Full Test', 'Sửa cả hai bài theo nhận xét của AI.', 'Xoá những lỗi lặp lại nhiều nhất.'],
      ['f2', 'Full Test 2', 'Full Test lần 2', 'Đề mới, vẫn 60 phút.', 'So Band với lần 1 và với bài chấm đầu khoá.'],
    ] },
].map((c, k) => ({ ...c, k, moc: c.moc.map(m => Array.isArray(m) ? { id: m[0], n: /^\d/.test(m[0]) ? m[0] : m[0] === 'fs' ? 'sửa' : 'thi', t: m[1], h: m[2], hoc: m[3], lam: m[4] } : m) }));
const TONG_BAI = KHOA.reduce((s, c) => s + c.bai, 0);

/** Tờ giấy thu nhỏ: chặng càng xa, phần viết được càng dài. */
function toGiay(k) {
  const dong = (x, y, n, w = 44) => Array.from({ length: n }, (_, i) => `<path d="M${x} ${y + i * 7}h${i === n - 1 ? w * .55 : w - (i * 5) % 9}"/>`).join('');
  const giay = (x = 4) => `<rect x="${x}" y="4" width="60" height="80" rx="5" fill="var(--card)" stroke="var(--line2)" stroke-width="1.500"/>`;
  const trong = [`<g class="mu">${dong(12, 40, 1)}</g>`,
    `<g fill="var(--brb)" stroke="none"><rect x="13" y="26" width="8" height="14"/><rect x="25" y="18" width="8" height="22"/><rect x="37" y="22" width="8" height="18"/><rect x="49" y="13" width="8" height="27"/></g><g class="mu">${dong(12, 50, 5)}</g>`,
    `<g class="mu">${dong(12, 15, 2)}${dong(12, 33, 3)}${dong(12, 58, 3)}</g>`,
    `<g class="mu">${dong(28, 15, 9, 40)}</g><circle cx="20" cy="70" r="14" fill="var(--card)" stroke="var(--pen)" stroke-width="2.500"/><path d="M20 62v8l6 3" stroke="var(--pen)" stroke-width="2.500" fill="none" stroke-linecap="round"/>`][k];
  return `<svg class="giay" viewBox="0 0 84 90" width="84" height="90" aria-hidden="true">${k === 3 ? giay(4) + giay(20) : giay()}${trong}</svg>`;
}

/** Tuần dự kiến của từng chặng theo số bài mỗi tuần; Full Test chiếm một tuần cuối. */
function lichTuan(nhip) {
  let da = 0;
  return KHOA.map(c => {
    if (!c.bai) { const t = Math.ceil(TONG_BAI / nhip) + 1; return [t, t]; }
    const r = [Math.floor(da / nhip) + 1, Math.ceil((da + c.bai) / nhip)]; da += c.bai; return r;
  });
}
