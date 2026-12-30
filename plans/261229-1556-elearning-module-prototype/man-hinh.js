// Toàn bộ màn hình của bản xem thử. S là trạng thái duy nhất; mỗi thao tác sửa S rồi vẽ lại.
{
const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'wb-elearning-proto-1';
const moi = () => ({ v: 'home', moc: 1, day: 1, done: [], ans: {}, miss: [], goc: '', nay: '', mark: '', dich: false, les: '', i: 0, st: {}, nhac: '',
  luot: 3, drafts: [], text: '', edit: true, time: 22 * 60, run: false, nam: false, het: false, moiNgay: 1, chon: '', nhip: 3, mora: -1 });
let S = moi(), fresh = false, tick = 0, toastT = 0;
const b1 = x => x.toFixed(1);
const luu = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* trình duyệt chặn lưu: vẫn chạy bình thường */ } };
const toast = t => { $('#toast').textContent = t; clearTimeout(toastT); toastT = setTimeout(() => { $('#toast').textContent = ''; }, 3600); };
const ghi = (k, ok, lai) => { if (!(k in S.ans)) { S.ans[k] = !!ok; if (!ok && lai != null) S.miss.push(lai); } };
const khop = () => { const v = Object.values(S.ans); return { ok: v.filter(Boolean).length, n: v.length, pc: v.length ? Math.round(v.filter(Boolean).length / v.length * 100) : 0 }; };
const st = (k, d) => (S.st[k] ??= d);
const btn = (a, t, c = '', v = '', x = '') => `<button class="btn ${c}" data-a="${a}" data-v="${v}" ${x}>${t}</button>`;
const meo = p => `<img src="meo/${p}.svg" alt="">`;
const coach = (p, t, b = '', c = '') => `<div class="coach ${c}"><div>${meo(p)}<p aria-live="polite">${t}</p>${b}</div></div>`;

/** Tô nét đỏ lên câu; mỗi nét ghi số bài học sẽ xoá nó. */
function toLoi(t, so = true) {
  let o = '', p = 0;
  for (const m of timLoi(t, true)) {
    o += esc(t.slice(p, m.s)) + `<button class="mk" data-a="mark" data-v="${m.k}" aria-pressed="${S.mark === m.k}" aria-label="${esc(t.slice(m.s, m.e))}: ${LOI[m.k].ten}, Bài ${LOI[m.k].bai}"><u>${esc(t.slice(m.s, m.e))}</u>${so ? `<sup>${LOI[m.k].bai}</sup>` : ''}</button>`;
    p = m.e;
  }
  return o + esc(t.slice(p));
}
function toChu(t, ds, a, cls = '') {
  let o = '', p = 0;
  ds.map((d, i) => ({ i, s: t.indexOf(d[0]), e: t.indexOf(d[0]) + d[0].length })).sort((x, y) => x.s - y.s).forEach(d => {
    o += esc(t.slice(p, d.s)) + `<button class="mk ${cls}" data-a="${a}" data-v="${d.i}" aria-pressed="${S.mark === a + d.i}"><u>${esc(t.slice(d.s, d.e))}</u></button>`; p = d.e;
  });
  return o + esc(t.slice(p));
}

/* ---------- khung app ---------- */
const IC = { hoc: 'M3 6l9-3 9 3-9 3zM7 8v6c3 2.500 7 2.500 10 0V8M21 6v7', kho: 'M4 6h2M4 12h2M4 18h2M10 6h10M10 12h10M10 18h10', full: 'M8 4h8v3H8zM6 5H5v16h14V5h-1M9 12h6M9 16h6', tien: 'M3 17l6-6 4 4 8-9M15 6h6v6', ls: 'M12 7v5l3 2M4 12a8 8 0 1 0 3-6M4 4v4h4' };
const ic = k => `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[k]}"/></svg>`;
const logo = `<div class="logo"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#6366F1"/><path d="M5.500 9L9.500 23L14 15L18.500 23L22.500 9" fill="none" stroke="#fff" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/></svg><span>WriteBuddy<small>Giáo viên IELTS</small></span></div>`;
function khung(x) {
  const nav = [['kho', 'Kho đề'], ['full', 'Full Test'], ['tien', 'Tiến bộ'], ['ls', 'Lịch sử bài nộp']];
  return `<div class="mtop"><button data-a="home" aria-label="Về trang module">${logo}</button><span class="tag b">Còn ${S.luot}/3 lượt chấm</span></div><div class="app"><aside class="side">${logo}
  <button class="nav" aria-current="page" data-a="home">${ic('hoc')}Học viết</button>${nav.map(n => `<button class="nav" data-a="ngoai">${ic(n[0])}${n[1]}</button>`).join('')}
  <dl><div><dt>Lượt chấm hôm nay</dt><dd>${S.luot}/3</dd></div><div><dt>Khớp giám khảo</dt><dd>${khop().n ? khop().pc + '%' : 'Chưa có'}</dd></div></dl></aside><main>${x}</main></div>`;
}

const the2 = v => `<div class="tabs"><button data-a="hanhtrinh" ${v === 'ht' ? 'aria-current="page"' : ''}>Cả khoá</button><button data-a="home" ${v === 'home' ? 'aria-current="page"' : ''}>Module 1</button></div>`;

/* ---------- trang module ---------- */
const cauNay = () => S.nay || CAU_GOC;
function ghiChu() {
  const m = timLoi(cauNay(), true).find(x => x.k === S.mark);
  return m ? `${LOI[m.k].ten}. ${LOI[m.k].vi}` : '';
}
/** Nút vào bước học kế tiếp, dùng chung cho trang module và trang cả khoá. */
const nutHoc = ke => !ke ? btn('mo2', 'Sang Module 2', 'p') : ke.id === '1.1' ? btn('vao', 'Vào Bài 1.1: cầm bút giám khảo', 'p', '1.1')
    : ke.id === '1.2' ? btn('vao', S.day > 1 ? 'Gặp lại lỗi hôm qua, rồi vào Bài 1.2' : 'Học tiếp Bài 1.2', 'p', '1.2') : ke.id === 'c2' ? btn('thi', 'Vào Bài chấm 2', 'p') : btn('chua', 'Vào ' + (ke.cham ? ke.t : 'Bài ' + ke.id), 'p');
function home() {
  const c = cauNay(), n = new Set(timLoi(c, true).map(x => x.k)).size, cua = S.nay && S.nay !== CAU_GOC && S.nay !== CAU_DICH;
  const ke = BAI.find(b => !S.done.includes(b.id));
  const nut = nutHoc(ke);
  const to = S.dich
    ? `<span class="tag g">Band 7.5</span><p class="cau">${toChu(CAU_DICH, DICH, 'dich', 'g')}</p><p class="note g">${S.mark.startsWith('dich') ? DICH[+S.mark.slice(4)][1] : 'Vẫn là ý đó, không có từ nào hiếm. Bấm vào từng cụm để xem nó đến từ bài nào.'}</p>`
    : `<span class="tag ${n ? '' : 'g'}">${cua ? 'Câu của bạn' : 'Câu mẫu'}${n ? ` · còn ${n} nét đỏ` : ' · sạch nét đỏ'}</span><p class="cau ${fresh ? 'fresh' : ''}">${toLoi(c)}</p><p class="note ${n ? '' : 'g'}">${ghiChu() || (n ? 'Mỗi nét đỏ là một lỗi. Mỗi bài học xoá một nét. Bấm vào nét đỏ để xem.' : 'Mèo tìm mãi không ra chỗ nào để gạch!')}</p>`;
  const k = khop(), d = S.drafts, cuoi = d[d.length - 1], cham = S.done.filter(x => x[0] === 'c').length;
  const cong = [['Điểm bài tập', k.n ? k.pc + '%' : '0%', '80%', k.pc / 80], ['Bài chấm đã nộp', cham, '2 bài', cham / 2], ['Sửa bài sau khi chấm', d.length > 1 ? 'Đã sửa' : 'Chưa', 'Draft 2', d.length > 1 ? 1 : 0], ['Band ngữ pháp', cuoi ? b1(cuoi.gra) : '–', '6.0', cuoi ? cuoi.gra / 6 : 0]];
  return khung(`${the2('home')}<header class="head"><div><h1>Module 1: Nền tảng câu học thuật</h1><p class="m">6 bài học và 2 bài chấm, trong hai tuần. Hôm nay là ngày ${S.day}.</p></div></header>
  <section class="vo" aria-label="Câu theo suốt module">${to}<div class="row" style="margin-top:18px">${nut}${n ? btn('lat', S.dich ? 'Quay về câu còn lỗi' : 'Xem câu mẫu ở Band 7.5') : ''}</div></section>
  <div class="two"><section><h2 style="margin-bottom:12px">Đường đi của câu này</h2><ol class="path">${BAI.map(b => {
    const ok = S.done.includes(b.id), now = ke && ke.id === b.id;
    return `<li class="${ok ? 'ok' : now ? 'now' : ''}"><span class="num">${ok ? '✓' : b.cham ? 'nộp' : b.id}</span><div><p class="t">${b.t}</p><p class="m s">${b.d}</p></div>${ok ? '<span class="tag g">Xong</span>' : b.xoa ? `<span class="tag">Xoá nét ${b.id}</span>` : b.cham ? '<span class="tag b">AI chấm, bạn sửa</span>' : '<span class="tag b">Tìm ra nét đỏ</span>'}</li>`;
  }).join('')}</ol></section>
  <section class="gate"><h2>Cửa sang Module 2</h2><p class="m s">Đủ cả bốn điều kiện thì cửa mở.</p><ul>${cong.map(g => `<li><div class="l"><span>${g[0]}</span><b>${g[1]} / ${g[2]}</b></div><div class="bar"><i class="${g[3] >= 1 ? 'g' : ''}" style="width:${Math.min(100, g[3] * 100)}%"></i></div></li>`).join('')}</ul>
  ${S.nhac ? `<p class="s" style="margin-top:18px;border-top:1px solid var(--line);padding-top:14px">Nhắc học qua email: <b>${S.nhac}</b></p>` : ''}</section></div>`);
}

/* ---------- hành trình cả khoá ---------- */
function hanhTrinh() {
  const het = KHOA.flatMap(c => c.moc.map(m => ({ ...m, k: c.k }))), ke = het.find(m => !S.done.includes(m.id)), xong = m => S.done.includes(m.id);
  const chon = het.find(m => m.id === S.chon) || ke, lich = lichTuan(S.nhip), soBai = het.filter(m => /^\d/.test(m.id) && xong(m)).length;
  const ngay = new Date(); ngay.setDate(ngay.getDate() + (Math.ceil((TONG_BAI - soBai) / S.nhip) + 1) * 7);
  const d = S.drafts, ct = m => `<li class="ct" aria-live="polite"><div><h3>${m.h}</h3><p><b>Học:</b> ${m.hoc}</p><p><b>Làm được:</b> ${m.lam}</p></div>${xong(m) ? '<span class="tag g">Đã xong</span>' : m.id === ke.id ? (m.k ? btn('chua2', 'Vào Bài ' + m.id, 'p') : nutHoc(BAI.find(b => b.id === m.id))) : `<span class="m s">${m.k > ke.k ? `Mở khi: ${KHOA[m.k].mo}` : 'Mở sau bài trước đó.'}</span>`}</li>`;
  return khung(`${the2('ht')}<header class="head"><div><h1>Từ một câu đến một bài thi</h1><p class="m">4 module, ${TONG_BAI} bài học. Bạn đã xong ${soBai} bài, đang ở Module ${ke.k + 1}.</p></div></header>
  <section class="nhip"><div><p id="lb-nhip" class="m s">Mỗi tuần học mấy bài?</p><div class="row" role="group" aria-labelledby="lb-nhip" style="gap:8px;margin-top:6px">${[2, 3, 5].map(n => `<button class="opt" data-a="nhip" data-v="${n}" aria-pressed="${S.nhip === n}">${n} bài</button>`).join('')}</div></div>
  <div><p class="m s">Dự kiến về đích</p><p class="so">${ngay.getDate()}/${ngay.getMonth() + 1}/${ngay.getFullYear()}</p></div><div><p class="m s">Band đo được</p><p class="so">${d.length ? (d.length > 1 ? `${b1(d[0].band)} → ` : '') + b1(d[d.length - 1].band) : 'Chưa có'}</p>${d.length ? '' : '<p class="m s">Bài chấm sẽ đo.</p>'}</div></section>
  <section class="vo ban-do" aria-label="Bản đồ khoá học">${KHOA.map((c, k) => {
    const o = k < ke.k ? 'ok' : k === ke.k ? 'now' : 'khoa', n = c.moc.filter(xong).length, t = lich[k];
    return `${k ? `<div class="xuong ${o === 'khoa' ? '' : 'ok'}" aria-hidden="true"></div>` : ''}<article class="chang ${o} ${S.mora === k ? 'mora' : ''}"><header>${toGiay(k)}<div><h2>${c.ten}</h2><p class="viet">${c.viet}</p><p class="m s">${c.d}</p></div><div class="tt"><span class="tag ${o === 'ok' ? 'g' : o === 'now' ? 'b' : 'mo'}">${o === 'ok' ? 'Đã qua' : o === 'now' ? `Đang học, ${n}/${c.moc.length}` : 'Chưa mở'}</span><span class="m s">Tuần ${t[0] === t[1] ? t[0] : t[0] + '–' + t[1]}</span></div></header>${o === 'now' ? '' : `<button class="btn xem" data-a="mora" data-v="${k}" aria-expanded="${S.mora === k}">${S.mora === k ? 'Thu gọn' : `Xem ${c.moc.length} mốc`}</button>`}
    <ol class="duong">${c.moc.map((m, i) => `<li class="${xong(m) ? 'ok' : m.id === ke.id ? 'now' : ''} ${i === c.moc.length - 1 ? 'cuoi' : ''}" style="--i:${i + 1}"><button data-a="chon" data-v="${m.id}" aria-expanded="${chon.id === m.id}">${m.id === ke.id ? '<img src="meo/point.svg" alt="Bạn đang ở đây">' : ''}<span class="num ${/^\d/.test(m.id) ? '' : 'v'}">${xong(m) ? '✓' : m.n}</span><span class="nh">${m.t}</span></button></li>${chon.id === m.id ? ct({ ...m, k }) : ''}`).join('')}</ol></article>`;
  }).join('')}</section>`);
}

/* ---------- các bước trong bài học: mỗi bước trả về [nội dung, thanh Mèo] ---------- */
const TIEP = btn('tiep', 'Tiếp tục', 'p');
const B = {
  cuoc() {
    const d = st('cuoc', { b: 7, ok: false }), lech = d.b - 5.5;
    return [`<h1>Bạn chấm câu này Band mấy?</h1><p class="m">Kéo thanh điểm rồi chốt. Mèo chấm sau.</p>
    <div class="vo"><p class="cau ${fresh ? 'fresh' : ''}" style="margin:0">${d.ok ? toChu(CUOC.cau, CUOC.loi, 'cuocn') : esc(CUOC.cau)}</p>${d.ok ? `<p class="note">${S.mark.startsWith('cuocn') ? CUOC.loi[+S.mark.slice(5)][1] : 'Hai chỗ này kéo điểm xuống. Bấm vào từng chỗ để xem.'}</p>` : ''}</div>
    <div class="bet"><div><span class="m s">${d.ok ? 'Band thật' : 'Bạn chấm'}</span><div class="big ${fresh && d.ok ? 'pop' : ''}" id="bet" style="${d.ok ? 'color:var(--pen)' : ''}">${d.ok ? '5.5' : b1(d.b)}</div></div>
    <div><input type="range" id="r-cuoc" aria-label="Band bạn chấm" min="4" max="9" step="0.5" value="${d.b}" ${d.ok ? 'disabled' : ''}><div class="ends"><span>4.0</span><span>${d.ok ? `Bạn chấm ${b1(d.b)}` : ''}</span><span>9.0</span></div></div></div>`,
    d.ok ? (Math.abs(lech) <= .5 ? coach('cheer', `<b>${lech ? 'Sát rồi.' : 'Trúng phóc!'}</b> Bạn không để từ khó che mắt.`, TIEP, 'ok') : lech > 0 ? coach('shock', '<b>Từ khó đánh lừa bạn rồi.</b> Giám khảo nhìn câu có đúng không trước, rồi mới nhìn từ có hay không.', TIEP, 'no') : coach('think', '<b>Hơi khắt khe.</b> Ý vẫn hiểu được, và cấu trúc câu đúng.', TIEP, 'no'))
      : coach('think', 'Để Mèo xem mắt giám khảo của bạn thế nào.', btn('chotcuoc', 'Chốt điểm', 'p'))];
  },
  quiz() {
    const d = st('quiz', { p: '' });
    return [`<h1>Bốn cột này cộng lại được Band mấy?</h1><p class="m">Bốn tiêu chí nặng ngang nhau. Bài này rất mạnh phần trả lời đề.</p>${cot([7, 6, 6, 6])}
    <div class="opts">${['6.0', '6.5', '7.0'].map(o => `<button class="opt ${d.p ? (o === '6.0' ? 'ok' : o === d.p ? 'no' : '') : ''}" data-a="quiz" data-v="${o}" ${d.p ? 'disabled' : ''}>Band ${o}</button>`).join('')}</div>`,
    d.p ? (d.p === '6.0' ? coach('cheer', '<b>Đúng.</b> Trung bình là 6.25, làm tròn xuống 6.0.', TIEP, 'ok') : coach('shock', '<b>Là 6.0.</b> Trung bình chỉ có 6.25, làm tròn xuống. Một cột cao không kéo nổi ba cột còn lại.', TIEP, 'no')) : coach('think', 'Tính nhẩm trung bình trước đã.')];
  },
  cot() {
    const d = st('cot', { v: 6, ok: false }), a = d.ok === 2 ? [6.5, 6.5, 6.5, 6] : [6, 6, d.v, 5], tb = a.reduce((x, y) => x + y) / 4;
    return [`<h1>Chỉ học từ vựng thì kéo bài này lên 6.5 được không?</h1><p class="m">Bạn chỉ được kéo cột Từ vựng. Kéo đến khi cả bài lên Band 6.5.</p><div id="cots">${cot(a)}</div>
    <div class="sum"><div><span class="m s">Trung bình</span><div id="tb" style="font-size:24px;font-weight:600">${tb.toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0')}</div></div><div><span class="m s">Band cả bài</span><div class="big" id="bb">${b1(lamTron(tb))}</div></div>
    <div style="flex:1"><label class="s" for="r-cot" style="margin:0">Từ vựng</label><input type="range" id="r-cot" min="6" max="9" step="0.5" value="${d.v}" ${d.ok ? 'disabled' : ''}></div></div>`,
    d.ok === 2 ? coach('proud', '<b>Cũng Band 6.5, mà không cột nào vượt 6.5.</b> Nâng đều những cột yếu dễ hơn nhiều so với đẩy một cột lên 8.5.', TIEP, 'ok')
      : d.ok ? coach('shock', '<b>Từ vựng phải lên tận 8.5</b> mới gánh nổi Ngữ pháp 5.0. Có đường nhẹ hơn.', btn('nhe', 'Xem đường nhẹ hơn', 'p')) : coach('point', 'Kéo thử đi. Mèo cược là bạn sẽ phải kéo rất cao.')];
  },
  hai() {
    const d = st('hai', { p: '', r: [], ok: false }), x = [['hay', 'Đoạn thứ nhất'], ['kem', 'Đoạn thứ hai']];
    const o = x.map(([k, t]) => d.ok ? `<div class="para ${k === 'hay' ? 'win' : ''}"><header><span>${t}</span><span class="tag ${k === 'hay' ? 'g' : ''}">Band ${DOAN[k].b}</span></header>${toChu(DOAN[k].t, DOAN[k].n, k, k === 'hay' ? 'g' : '')}</div>`
      : `<button class="para" data-a="hai" data-v="${k}" ${d.p ? 'disabled' : ''} style="${d.p === k ? 'border-color:var(--pri)' : ''}"><header>${t}</header>${esc(DOAN[k].t)}</button>`).join('');
    const g = S.mark.match(/^(hay|kem)(\d)$/), dung = d.r.filter(i => LYDO[i][1]).length;
    return [`<h1>${d.p ? (d.ok ? 'Vì sao hơn nhau hai band?' : 'Điều gì làm đoạn thứ nhất thắng?') : 'Đoạn nào điểm cao hơn?'}</h1><p class="m">${d.ok ? 'Bấm vào chỗ gạch chân để xem Mèo ghi gì.' : d.p ? 'Chọn đúng ba lý do.' : 'Đề: University education should be free for all students. Cùng đề, cùng quan điểm.'}</p>
    ${d.p && !d.ok ? `<div class="opts" style="margin:0 0 20px">${LYDO.map((l, i) => `<button class="opt" data-a="lydo" data-v="${i}" aria-pressed="${d.r.includes(i)}">${l[0]}</button>`).join('')}</div>` : ''}<div class="duel">${o}</div>`,
    d.ok ? coach(dung === 3 ? 'cheer' : 'point', g ? DOAN[g[1]].n[+g[2]][1] : `<b>Đúng ${dung}/3 lý do.</b> Đoạn Band 7.5 không thắng nhờ từ hiếm hay câu dài.`, TIEP, dung === 3 ? 'ok' : '')
      : d.p ? coach(d.p === 'hay' ? 'cheer' : 'shock', d.p === 'hay' ? '<b>Chuẩn, đoạn thứ nhất.</b> Giờ chỉ ra ba lý do.' : '<b>Đoạn thứ nhất mới cao hơn.</b> Tìm ba lý do xem sao.', btn('chotly', `Chốt ${d.r.length}/3 lý do`, 'p', '', d.r.length === 3 ? '' : 'disabled')) : coach('strict', 'Đọc cả hai rồi bấm vào đoạn bạn chọn.')];
  },
  the() { return the('the', THE.map((_, i) => i), 'Ngộ nhận hay sự thật?', 'Vuốt trái nếu là ngộ nhận, vuốt phải nếu là sự thật. Thẻ nào sai, ngày mai gặp lại.'); },
  on() {
    const co = st('onmiss', S.miss.length), c = [...new Set([...S.miss, 0, 3, 5])].slice(0, 3);
    return the('on', st('onds', c), co ? 'Lỗi hôm qua quay lại' : 'Ba thẻ khó để khởi động', co ? 'Bạn trả lời sai những thẻ này ở Bài 1.1. Đúng lần này thì lỗi cũ được xoá khỏi điểm.' : 'Hôm qua bạn không sai thẻ nào, nên Mèo chọn ba thẻ khó nhất.');
  },
  but() {
    const d = st('but', { h: [], ok: false }), loi = BUT.map((b, i) => b[1] ? i : -1).filter(i => i >= 0), tr = d.h.filter(i => loi.includes(i)).length, muc = 6 - d.h.length;
    return [`<h1>Cầm bút đỏ: tìm 4 chỗ hỏng</h1><p class="m">Đoạn này sai ở cách lập luận và nối ý, không sai ngữ pháp. Bút chỉ còn 6 nét mực, gạch nhầm là mất một nét.</p>
    <div class="row" style="justify-content:space-between;margin-bottom:14px"><span class="tag b">Tìm được ${tr}/4</span><span class="row s">Mực còn ${muc}<span class="ink" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < muc ? '' : 'u'}"></i>`).join('')}</span></span></div>
    <div class="vo red">${BUT.map((b, i) => { const h = d.h.includes(i), sai = loi.includes(i);
      return `<button data-a="but" data-v="${i}" ${h || d.ok ? 'disabled' : ''} class="${h ? (sai ? 'hit' : 'fine') : d.ok && sai ? 'miss' : ''}">${esc(b[0])}</button> ${sai && (h || d.ok) ? `<span class="why ${h ? '' : 'late'}">${b[1]}</span>` : ''}`; }).join('')}</div>`,
    d.ok ? (tr === 4 ? coach('cheer', `<b>Đủ bốn chỗ, còn thừa ${muc} nét mực.</b> Mắt giám khảo đây rồi.`, TIEP, 'ok') : coach('shock', `<b>Bút hết mực, bạn tìm được ${tr}/4.</b> Mèo gạch vàng những chỗ còn sót.`, TIEP, 'no')) : d.h.length && !loi.includes(d.h[d.h.length - 1]) ? coach('think', 'Câu đó ổn, giữ lại. Tìm câu nào không giúp gì cho đề bài.') : coach('strict', d.h.length ? 'Lỗi này Mèo gạch nhé! Tìm tiếp đi.' : 'Bấm vào câu bạn muốn gạch.')];
  },
  cau() {
    const d = st('cau', { t: S.goc, ok: false, e: '' }), l = d.ok ? [...new Set(timLoi(S.nay, true).map(x => x.k))] : [];
    if (d.ok) return [`<h1>${l.length ? `Câu của bạn có ${l.length} nét đỏ` : 'Câu của bạn không có nét đỏ nào'}</h1><p class="m">Câu này sẽ theo bạn đến hết module.</p><div class="vo"><p class="cau fresh" style="margin-top:0">${toLoi(S.nay)}</p><p class="note">${ghiChu() || (l.length ? 'Số nhỏ là bài học sẽ xoá nét đó.' : 'Hiếm lắm đấy.')}</p></div>`,
      coach(l.length ? 'strict' : 'cheer', l.length ? `<b>${LOI[l.includes('splice') ? 'splice' : l[0]].ten}.</b> Để đấy, Bài ${LOI[l.includes('splice') ? 'splice' : l[0]].bai} xử lý.` : '<b>Lên band rồi, meo!</b>', btn('ket', 'Xem kết quả', 'p'))];
    return [`<h1>Đến lượt bạn viết một câu</h1><p class="m">Xe hơi cá nhân ảnh hưởng thế nào đến không khí thành phố? Viết như bạn vẫn viết, đừng cố dùng từ khó.</p><label for="ta-cau">Câu tiếng Anh của bạn</label><textarea id="ta-cau" rows="3" spellcheck="false" lang="en">${esc(d.t)}</textarea>${d.e ? `<p class="err">${d.e}</p>` : ''}<div class="row" style="margin-top:14px">${btn('caumau', 'Dùng câu mẫu')}<span class="m s">Bài tập ngắn không trừ lượt chấm.</span></div>`,
      coach('point', 'Viết xấu cũng được. Mèo cần thấy lỗi thật thì mới giúp được.', btn('chamcau', 'Đưa Mèo gạch', 'p'))];
  },
  noi() {
    const d = st('noi', { i: 0, p: null, dung: 0 }), n = NOI[d.i], ok = d.p === n[1];
    return [`<h1>Dấu phẩy này đủ sức nối không?</h1><p class="m">Câu ${d.i + 1} trong ${NOI.length}. Hai câu trọn vẹn không thể chỉ dính nhau bằng một dấu phẩy.</p><div class="vo"><p class="cau" style="margin:0">${esc(n[0])}</p>${d.p !== null ? `<p class="note ${n[1] ? 'g' : ''}">${n[2]}</p>` : ''}</div>
    <div class="opts">${[['Sai chỗ nối', 0], ['Câu sạch', 1]].map(o => `<button class="opt ${d.p !== null ? (o[1] === n[1] ? 'ok' : o[1] === d.p ? 'no' : '') : ''}" data-a="noi" data-v="${o[1]}" ${d.p !== null ? 'disabled' : ''}>${o[0]}</button>`).join('')}</div>`,
    d.p === null ? coach('strict', 'Che nửa đầu lại. Nửa sau tự đứng thành một câu được không?') : coach(ok ? 'cheer' : 'shock', ok ? '<b>Đúng rồi.</b>' : `<b>Chưa đúng.</b> Câu này ${n[1] ? 'sạch' : 'sai chỗ nối'}.`, btn('noitiep', d.i < NOI.length - 1 ? 'Câu tiếp' : 'Tiếp tục', 'p'), ok ? 'ok' : 'no')];
  },
  ghep() {
    const d = st('ghep', { p: -1 }), g = GHEP[d.p], ok = g && g[1];
    return [`<h1>Tìm mảnh nối vừa khít</h1><p class="m">Lắp một mảnh vào chỗ trống để hai câu thành một câu đúng.</p><div class="vo"><p class="cau" style="margin:0">Many people use cars every day<span class="gap" style="${ok ? 'color:var(--okf);border-color:var(--okf)' : g ? 'color:var(--pen);border-color:var(--pen)' : ''}">${g ? g[0] : '&nbsp;'}</span> makes air pollution very bad.</p></div>
    <div class="tiles">${GHEP.map((x, i) => `<button class="opt serif ${d.p === i ? (x[1] ? 'ok' : 'no') : ''}" style="font-size:20px" data-a="ghep" data-v="${i}" ${ok ? 'disabled' : ''}>${x[0].replace(/^ /, '␣ ')}</button>`).join('')}</div>`,
    !g ? coach('think', 'Để ý cả dấu phẩy, không chỉ chữ.') : coach(ok ? 'cheer' : 'shock', g[2], ok ? TIEP : '', ok ? 'ok' : 'no')];
  },
  sua() {
    const d = st('sua', { t: S.nay || CAU_GOC, ok: false, e: '', cu: S.nay || CAU_GOC }), truoc = timLoi(d.cu, true).some(x => x.k === 'splice'), l = d.ok ? new Set(timLoi(S.nay, true).map(x => x.k)).size : 0;
    if (d.ok) return [`<h1>${truoc ? 'Nét đỏ 1.2 đã biến mất' : 'Câu mới của bạn'}</h1><p class="m">${l ? `Còn ${l} nét. Chúng chờ bạn ở các bài sau.` : 'Không còn nét nào.'}</p><div class="vo"><p class="m s serif" style="text-decoration:line-through">${esc(d.cu)}</p><p class="cau">${toLoi(S.nay)}</p><p class="note">${ghiChu()}</p></div>`, coach('cheer', '<b>Câu đã khá hơn hôm qua.</b> Và là do bạn tự sửa.', btn('ket', 'Xem kết quả', 'p'), 'ok')];
    return [`<h1>Quay lại câu ${S.goc && S.goc !== CAU_GOC ? 'của bạn' : 'hôm trước'}</h1><p class="m">${truoc ? 'Xoá nét đỏ 1.2 bằng cách vừa học.' : 'Câu này không mắc lỗi dấu phẩy. Thử nối thêm một ý bằng “, which…”.'}</p><div class="vo" style="margin-bottom:20px"><p class="cau" style="margin:0">${toLoi(d.cu)}</p></div><label for="ta-sua">Viết lại câu</label><textarea id="ta-sua" rows="3" spellcheck="false" lang="en">${esc(d.t)}</textarea>${d.e ? `<p class="err">${d.e}</p>` : ''}`, coach('point', truoc ? 'Gợi ý: “, which makes…” là đường ngắn nhất.' : 'Nhớ dấu phẩy đứng trước “which”.', btn('chamsua', 'Xoá nét đỏ', 'p'))];
  },
  het11() {
    const k = khop(), l = [...new Set(timLoi(cauNay(), true).map(x => x.k))];
    return [`<div class="endg"><div class="big pop">${k.pc}%</div><div><h1>Bạn khớp giám khảo ${k.ok} trên ${k.n} lần</h1><p class="m">Cần 80% để mở Module 2. Các bài sau vẫn cộng thêm vào điểm này.</p></div></div>
    <div class="vo"><p class="cau" style="margin-top:0">${toLoi(cauNay())}</p><p class="note">${ghiChu() || (l.includes('splice') ? 'Dấu phẩy số 1.2 là nét dễ xoá nhất. Bài sau chỉ làm đúng việc đó.' : 'Bài sau: nối hai ý thành một câu mà không gãy.')}</p></div>
    <h2 style="margin-top:28px">Khi nào bạn học Bài 1.2?</h2><p class="m s">Chọn giờ, WriteBuddy gửi một email nhắc.</p><div class="opts" style="margin-top:12px">${['7:00 sáng mai', '12:00 trưa mai', '20:00 tối mai'].map(h => `<button class="opt" data-a="nhac" data-v="${h}" aria-pressed="${S.nhac === h}">${h}</button>`).join('')}</div>`,
    coach('proud', S.miss.length ? `Mai gặp lại ${Math.min(3, S.miss.length)} thẻ bạn trả lời sai, rồi mình xoá nét đầu tiên.` : 'Không sai thẻ nào. Mai Mèo tìm thẻ khó hơn.', btn('xong', S.nhac ? 'Hẹn mai' : 'Về trang module', 'p', '1.1'))];
  },
  het12() {
    const k = khop();
    return [`<div class="endg"><div class="big pop">${k.pc}%</div><div><h1>Khớp giám khảo ${k.ok} trên ${k.n} lần</h1><p class="m">Tính cả hai bài. Mốc mở Module 2 là 80%.</p></div></div><h2>Bài 1.3 chờ sẵn một câu đố</h2><p class="m" style="margin:4px 0 14px">Bảy chữ này gom lại còn năm, nghe học thuật hơn hẳn. Bạn đoán được chủ ngữ mới không?</p><div class="vo"><p class="cau" style="margin:0"><s style="color:var(--mute)">Many people use private cars every day</s><br>H<span class="gap" style="min-width:4em"></span> r<span class="gap" style="min-width:4em"></span> on private cars</p></div>`,
    coach('think', 'Đáp án nằm ngay bước đầu của Bài 1.3.', btn('xong', 'Về trang module', 'p', '1.2'))];
  },
};
const LES = { '1.1': ['cuoc', 'quiz', 'cot', 'hai', 'the', 'but', 'cau', 'het11'], '1.2': ['on', 'noi', 'ghep', 'sua', 'het12'] };
const cot = a => { const T = [['tr', 'Trả lời đề'], ['cc', 'Mạch ý'], ['lr', 'Từ vựng'], ['gra', 'Ngữ pháp']]; return `<div class="cols" role="img" aria-label="${T.map((t, i) => t[1] + ' ' + b1(a[i])).join(', ')}">${T.map((t, i) => `<div style="height:${a[i] / 9 * 100}%;background:var(--${t[0]})">${b1(a[i])}</div>`).join('')}</div><div class="cl" aria-hidden="true">${T.map(t => `<span>${t[1]}</span>`).join('')}</div>`; };
function the(k, ds, h, p) {
  const d = st(k, { i: 0, p: null, c: 0 }), t = THE[ds[d.i]], ok = d.p === t[1], cuoi = d.i === ds.length - 1;
  return [`<h1>${h}</h1><p class="m">${p}</p><div class="deck">${cuoi ? '' : '<div class="u" aria-hidden="true"></div>'}<div id="card" class="${fresh ? 'pop' : ''}">${t[0]}${d.p !== null ? `<span class="stamp ${t[1] ? 'g' : ''}">${t[1] ? 'Sự thật' : 'Ngộ nhận'}</span>` : ''}</div></div>
  <div class="lr"><button class="btn" data-a="the" data-v="0" ${d.p !== null ? 'disabled' : ''}>← Ngộ nhận</button><button class="btn" data-a="the" data-v="1" ${d.p !== null ? 'disabled' : ''}>Sự thật →</button></div><p class="m s dem" style="text-align:center">Thẻ ${d.i + 1}/${ds.length}${d.c > 1 ? ` · đúng ${d.c} thẻ liền` : ''}</p>`,
  d.p === null ? coach('think', d.c > 2 ? `${d.c} thẻ liền rồi, đừng để đứt.` : 'Tin vào giám khảo, đừng tin tin đồn.') : coach(ok ? 'cheer' : 'shock', `<b>${ok ? 'Đúng.' : 'Nhầm rồi.'}</b> ${t[2]}`, btn('thetiep', cuoi ? 'Tiếp tục' : 'Thẻ tiếp', 'p'), ok ? 'ok' : 'no')];
}
function lesson() {
  const L = LES[S.les], [x, c] = B[L[S.i]](), k = khop();
  return `<div class="les"><div class="ltop"><button class="x" data-a="home" aria-label="Thoát bài học">×</button><div class="seg" role="img" aria-label="Bước ${S.i + 1} trên ${L.length}">${L.map((_, i) => `<i class="${i <= S.i ? 'd' : ''}"></i>`).join('')}</div><span class="s m">Khớp ${k.ok}/${k.n}</span></div><section class="stage">${x}</section>${c}</div>`;
}

/* ---------- bài chấm ---------- */
const TC = [['tr', 'Trả lời đề'], ['cc', 'Mạch ý'], ['lr', 'Từ vựng'], ['gra', 'Ngữ pháp']];
const gio = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const dsLoi = r => r.loi.length ? `<ul class="iss">${r.loi.map(l => { const tr = r.t.slice(Math.max(0, l.s - 28), l.s).replace(/^\S*\s/, ''), sau = r.t.slice(l.e, l.e + 28).replace(/\s\S*$/, '').replace(/[.,]+$/, ''); return `<li><b>${LOI[l.k].ten}</b> (Bài ${LOI[l.k].bai})<br><q>…${esc(tr)}<mark>${esc(r.t.slice(l.s, l.e))}</mark>${esc(sau)}…</q></li>`; }).join('')}</ul>` : '<p class="s">Không còn lỗi nền nào trong danh sách của Module 1.</p>';
function thi() {
  const n = S.drafts.length, r = S.drafts[n - 1], cu = S.drafts[n - 2], tu = demTu(S.text);
  const dau = `<div class="ltop"><button class="x" data-a="home" aria-label="Thoát bài chấm">×</button><b style="flex:1">Bài chấm 2</b>${n ? '' : `<span class="tag" id="clock">${gio(S.time)}</span>`}<span class="tag b">Còn ${S.luot}/3 lượt chấm</span></div>`;
  let trai, phai;
  if (S.edit) {
    trai = `<h1 style="margin-bottom:12px">${n ? `Draft ${n + 1}: tự sửa lấy` : 'Viết mở bài và một đoạn thân bài'}</h1><p class="de">${DE}</p><label for="ta-bai">Bài viết của bạn</label><textarea id="ta-bai" spellcheck="false" lang="en" autocomplete="off" autocorrect="off">${esc(S.text)}</textarea>
    <div class="row" style="justify-content:space-between;margin-top:12px"><span class="m s" id="tu">${tu} từ, cần khoảng 120–140</span>${btn('cham', `Chấm Draft ${n + 1}`, 'p')}</div>`;
    phai = n ? `<section class="gate"><h2>Mèo đã gạch ở Draft ${n}</h2><p class="m s" style="margin-bottom:10px">Mèo chỉ ra chỗ sai, bạn tự viết lại.</p>${dsLoi(r)}</section>`
      : `<section class="gate"><h2>Luật của bài này</h2><ul class="s"><li>2 câu mở bài, rồi một đoạn thân bài.</li><li>22 phút. Đồng hồ chạy khi bạn gõ chữ đầu tiên.</li><li>Không có kiểm tra chính tả, giống phòng thi máy.</li><li>Nộp xong AI gạch tối đa 5 lỗi. Bạn tự sửa rồi nộp Draft 2.</li></ul></section>`;
  } else {
    const len = cu ? r.band - cu.band : 0;
    trai = `<h1>${!cu ? `Draft 1 được Band ${b1(r.band)}` : len > 0 ? `Lên ${b1(len)} band sau một lần sửa` : `Draft ${n} vẫn ở Band ${b1(r.band)}`}</h1><p class="m">Điểm mô phỏng cho bản xem thử, chưa gọi AI chấm thật.</p>
    <div class="steps" style="max-width:${n * 130 + 40}px" role="img" aria-label="Band qua các bản nháp: ${S.drafts.map(d => b1(d.band)).join(', ')}">${S.drafts.map(d => `<div style="height:${(d.band - 3.5) / 4 * 100}%">${b1(d.band)}</div>`).join('')}</div><div style="display:flex;gap:10px;max-width:${n * 130 + 40}px;text-align:center" class="m s">${S.drafts.map((_, i) => `<span style="flex:1">Draft ${i + 1}</span>`).join('')}</div>
    <div class="crit">${TC.map(([k, t]) => `<div><div class="l"><span>${t}</span><b>${cu && cu[k] !== r[k] ? `<span class="m">${b1(cu[k])} → </span>` : ''}${b1(r[k])}</b></div><div class="bar"><i style="width:${r[k] / 9 * 100}%;background:var(--${k})"></i></div></div>`).join('')}</div>
    <div class="row">${btn('suabai', r.loi.length || n < 2 ? `Sửa thành Draft ${n + 1}` : `Thử thêm Draft ${n + 1}`, n > 1 && r.gra >= 6 ? '' : 'p')}${n > 1 && r.gra >= 6 ? btn('nop', 'Nộp bài, mở Module 2', 'p') : ''}</div>`;
    phai = `<section class="gate"><h2>${r.loi.length ? `${r.loi.length} chỗ Mèo gạch` : 'Hết chỗ để gạch'}</h2>${cu && cu.loi.length > r.loi.length ? `<p class="s" style="color:var(--okf);margin-bottom:8px">Bạn đã xoá ${cu.loi.length - r.loi.length} lỗi so với Draft ${n - 1}.</p>` : ''}${dsLoi(r)}</section>`;
  }
  return `<div class="les">${dau}<div class="work"><section>${trai}</section><aside>${phai}</aside></div></div>${S.het ? hetLuot() : ''}`;
}
function hetLuot() {
  const d = S.drafts, a = d[0], z = d[d.length - 1];
  return `<div class="shade"><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="hl" tabindex="-1" id="dlg"><h1 id="hl">Hôm nay bạn đã dùng hết 3 lượt chấm</h1><p class="m" style="margin-top:6px">${z.band > a.band ? `Bài này đi từ ${b1(a.band)} lên ${b1(z.band)} vì bạn sửa rồi chấm lại ngay.` : 'Bản nháp của bạn vẫn còn nguyên.'} ${z.loi.length ? `Còn ${z.loi.length} chỗ Mèo gạch chưa sửa. ` : ''}Bản đang viết đã được lưu.</p>
  <div class="plans"><div class="plan"><h2>Mai viết tiếp</h2><p class="price">0đ</p><ul><li>Có lại 3 lượt chấm vào ngày mai</li><li>Bản nháp giữ nguyên</li><li>Các bài lý thuyết vẫn học được ngay</li></ul>${btn('mai', 'Để mai')}</div>
  <div class="plan hi"><div class="row" style="justify-content:space-between"><h2>Premium</h2><div class="row" style="gap:6px"><button class="opt s" style="min-height:44px;padding:6px 12px" data-a="ky" data-v="" aria-pressed="${!S.nam}">Tháng</button><button class="opt s" style="min-height:44px;padding:6px 12px" data-a="ky" data-v="1" aria-pressed="${S.nam}">Năm</button></div></div>
  <p class="price">${S.nam ? '499.000đ<span class="m s"> / năm, khoảng 41.600đ mỗi tháng</span>' : '59.000đ<span class="m s"> / tháng</span>'}</p><ul><li>Chấm không giới hạn, sửa đến khi ưng</li><li>Nhận xét chi tiết</li><li>Hướng dẫn viết theo từng đề</li><li>Lịch sử bài viết</li></ul>${btn('mua', 'Chấm tiếp với Premium', 'p')}</div></div></div></div>`;
}

/* ---------- mở Module 2 ---------- */
function mo2() {
  const m = S.moiNgay, can = m * 3, a = S.drafts[0], z = S.drafts[S.drafts.length - 1];
  return khung(`<header class="head"><div><h1>Module 2 đã mở</h1><p class="m">Bạn qua đủ bốn điều kiện. Đây là quãng đường của một câu, và của một bài.</p></div></header>
  <section class="vo"><p class="m serif" style="font-size:18px;text-decoration:line-through">${esc(S.goc || CAU_GOC)}</p><p class="cau">${toChu(CAU_DICH, DICH, 'dich', 'g')}</p><p class="note g">${S.mark.startsWith('dich') ? DICH[+S.mark.slice(4)][1] : 'Năm nét đỏ, xoá hết.'}</p></section>
  <div class="two"><section><h2>Mỗi ngày bạn muốn viết mấy bài?</h2><p class="m" style="margin-top:4px">${a && z && z !== a ? `Bài chấm 2 lên từ ${b1(a.band)} đến ${b1(z.band)} sau ${S.drafts.length} bản nháp. ` : ''}Giữ cách học đó thì mỗi bài cần khoảng 3 lượt chấm.</p>
  <div class="opts">${[1, 2, 3].map(x => `<button class="opt" data-a="moi" data-v="${x}" aria-pressed="${m === x}">${x} bài</button>`).join('')}</div>
  <div class="row" style="margin:22px 0;gap:28px"><div><span class="m s">Lượt chấm mỗi ngày</span><div class="big">${can}</div></div><div><p style="font-weight:600">${m === 1 ? 'Gói Miễn phí vừa đủ.' : 'Vượt 3 lượt miễn phí mỗi ngày.'}</p><p class="m s">${m === 1 ? 'Khi nào cần viết dày hơn, bạn đổi sau.' : 'Premium 59.000đ mỗi tháng, chấm không giới hạn.'}</p></div></div>
  <div class="row">${m === 1 ? btn('chua2', 'Vào Module 2', 'p') : btn('mua', 'Mở Premium', 'p') + btn('chua2', 'Vào Module 2 trước')}${btn('hanhtrinh', 'Xem cả hành trình')}</div></section>
  <section class="gate"><h2>Thử thách mở màn Module 2</h2><p style="margin:10px 0" class="m">Mèo đưa một biểu đồ và một câu mô tả. Câu đó có một con số sai. Bạn có 60 giây.</p><div style="display:flex;gap:10px;align-items:end;height:120px" aria-hidden="true">${[45, 70, 38, 88, 60].map(h => `<div style="flex:1;height:${h}%;background:var(--brb);border-radius:6px 6px 0 0"></div>`).join('')}</div><p class="serif" style="margin-top:12px">“The figure almost <span class="gap"></span> in the final year.”</p></section></div>`);
}

/* ---------- vẽ ---------- */
const MOC = [[1, 'Ngày đầu'], [2, 'Hôm sau quay lại'], [3, 'Bài chấm cuối'], [4, 'Hết lượt chấm'], [5, 'Mở Module 2']];
function strip() {
  const aid = S.v === 'thi' && S.edit && !S.het ? `<button class="aid" data-a="dien">Điền sẵn Draft ${Math.min(3, S.drafts.length + 1)}</button>` : '';
  $('#strip').innerHTML = `<b>Xem thử:</b><button data-a="hanhtrinh" aria-pressed="${S.v === 'ht'}">Cả khoá</button>${MOC.map(m => `<button data-a="moc" data-v="${m[0]}" aria-pressed="${S.v !== 'ht' && S.moc === m[0]}">${m[1]}</button>`).join('')}${aid}<button data-a="lai" style="${aid ? '' : 'margin-left:auto'}">Làm lại từ đầu</button>`;
}
function ve(len) {
  const a = document.activeElement, id = a && a.id, da = a && a.dataset?.a, dv = a && a.dataset?.v;
  strip();
  $('#root').innerHTML = S.v === 'home' ? home() : S.v === 'ht' ? hanhTrinh() : S.v === 'les' ? lesson() : S.v === 'thi' ? thi() : mo2();
  fresh = false;
  if (len) scrollTo(0, 0);
  const f = S.het ? $('#dlg') : id && document.getElementById(id) || (da && [...document.querySelectorAll('[data-a]')].find(b => b.dataset.a === da && b.dataset.v === dv && !b.disabled)) || (da && $('.coach .btn:not(:disabled)'));
  if (f) f.focus({ preventScroll: true });
  luu();
}
const di = v => { S.v = v; S.mark = ''; ve(true); };
const mau = () => { S.ans = Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['m' + i, i % 8 !== 3])); };
function moc(m) {
  const giu = { goc: S.goc, nay: S.nay, ans: S.ans, miss: S.miss, nhac: S.nhac, da: S.done.includes('1.1') };
  S = moi(); S.moc = m;
  if (m === 1) return;
  S.done = ['1.1']; S.day = 2; S.nhac = giu.nhac || '20:00 tối mai';
  if (giu.da) Object.assign(S, { goc: giu.goc, nay: giu.nay, ans: giu.ans, miss: giu.miss });
  else { S.goc = S.nay = CAU_GOC; S.miss = [1, 3]; S.ans = Object.fromEntries(Array.from({ length: 14 }, (_, i) => ['m' + i, i % 7 !== 2])); S.ans.the1 = S.ans.the3 = false; }
  if (m === 2) return;
  mau(); S.goc = CAU_GOC; S.nay = CAU_DICH; S.day = 14; S.nhac = ''; S.done = BAI.map(b => b.id).filter(x => x !== 'c2');
  if (m === 3) { S.v = 'thi'; return; }
  S.drafts = NHAP.map(t => ({ ...chamBai(t), t })); S.text = NHAP[2]; S.luot = 0;
  if (m === 4) { S.v = 'thi'; S.edit = true; S.het = true; return; }
  S.done.push('c2'); S.v = 'mo2'; S.moiNgay = 2;
}
const kiem = t => demTu(t) < 5 ? 'Viết đủ một câu, ít nhất 5 từ nhé.' : /[À-ỹ]/.test(t) ? 'Mèo cần một câu tiếng Anh.' : '';

const A = {
  home: () => di('home'), hanhtrinh: () => { S.chon = ''; di('ht'); }, chon: v => { S.chon = v; ve(); }, mora: v => { S.mora = S.mora === +v ? -1 : +v; ve(); }, nhip: v => { S.nhip = +v; ve(); }, moc: v => { $('#toast').textContent = ''; moc(+v); fresh = true; ve(true); }, lai: () => { S = moi(); ve(true); },
  ngoai: () => toast('Màn này giữ nguyên như app hiện tại.'), chua: () => toast('Bài này chưa dựng trong bản xem thử. Bấm “Bài chấm cuối” ở thanh trên để đi tiếp.'), chua2: () => toast('Module 2 chưa có nội dung trong bản xem thử.'), mua: () => toast('Bản thật sẽ mở trang thanh toán hiện có của app.'),
  mark: v => { S.mark = S.mark === v ? '' : v; ve(); }, dich: v => { S.mark = 'dich' + v; ve(); }, cuocn: v => { S.mark = 'cuocn' + v; ve(); }, hay: v => { S.mark = 'hay' + v; ve(); }, kem: v => { S.mark = 'kem' + v; ve(); },
  lat: () => { S.dich = !S.dich; S.mark = ''; fresh = true; ve(); },
  vao: v => { S.les = v; S.i = 0; S.st = {}; S.dich = false; di('les'); }, thi: () => di('thi'), mo2: () => di('mo2'),
  tiep: () => { S.i++; S.mark = ''; fresh = true; ve(true); }, ket: () => A.tiep(),
  chotcuoc: () => { const d = S.st.cuoc; d.ok = true; ghi('cuoc', Math.abs(d.b - 5.5) <= .5); fresh = true; ve(); },
  quiz: v => { S.st.quiz.p = v; ghi('quiz', v === '6.0'); ve(); }, nhe: () => { S.st.cot.ok = 2; ve(); },
  hai: v => { S.st.hai.p = v; ghi('hai', v === 'hay'); ve(true); }, lydo: v => { const r = S.st.hai.r, i = r.indexOf(+v); i >= 0 ? r.splice(i, 1) : r.length < 3 && r.push(+v); ve(); },
  chotly: () => { const d = S.st.hai; d.ok = true; ghi('lydo', d.r.every(i => LYDO[i][1])); ve(true); },
  the: v => { const k = LES[S.les][S.i], d = S.st[k], ds = k === 'on' ? S.st.onds : THE.map((_, i) => i), c = ds[d.i]; if (d.p !== null) return; d.p = +v; const ok = d.p === THE[c][1]; d.c = ok ? d.c + 1 : 0; k === 'the' ? ghi('the' + c, ok, c) : ok && S.miss.includes(c) && (S.ans['the' + c] = true, S.miss = S.miss.filter(x => x !== c)); ve(); },
  thetiep: () => { const k = LES[S.les][S.i], d = S.st[k], n = k === 'on' ? S.st.onds.length : THE.length; if (d.i >= n - 1) return A.tiep(); d.i++; d.p = null; fresh = true; ve(); },
  but: v => { const d = S.st.but, i = +v; d.h.push(i); if (BUT[i][1]) ghi('but' + i, true); const tr = d.h.filter(x => BUT[x][1]).length; if (tr === 4 || d.h.length === 6) { d.ok = true; BUT.forEach((b, x) => b[1] && ghi('but' + x, false)); } ve(); },
  caumau: () => { S.st.cau.t = CAU_GOC; S.st.cau.e = ''; ve(); }, chamcau: () => { const d = S.st.cau, t = d.t.trim(); d.e = kiem(t); if (!d.e) { d.ok = true; S.goc = S.nay = t; } ve(true); },
  noi: v => { const d = S.st.noi; d.p = +v; ghi('noi' + d.i, d.p === NOI[d.i][1]); ve(); }, noitiep: () => { const d = S.st.noi; if (d.i >= NOI.length - 1) return A.tiep(); d.i++; d.p = null; ve(); },
  ghep: v => { S.st.ghep.p = +v; ghi('ghep', GHEP[+v][1]); ve(); },
  chamsua: () => { const d = S.st.sua, t = d.t.trim(); d.e = kiem(t) || (timLoi(t, true).some(x => x.k === 'splice') ? 'Dấu phẩy vẫn đang nối hai câu trọn vẹn. Thử “, which…” xem.' : t === d.cu ? 'Câu chưa đổi gì cả.' : ''); if (!d.e) { d.ok = true; S.nay = t; ghi('sua', true); } ve(!d.e); },
  nhac: v => { S.nhac = S.nhac === v ? '' : v; ve(); }, xong: v => { if (!S.done.includes(v)) S.done.push(v); if (v === '1.2') S.day = Math.max(2, S.day); fresh = true; di('home'); },
  dien: () => { S.text = NHAP[Math.min(2, S.drafts.length)]; ve(); },
  cham: () => { if (demTu(S.text) < 20) return toast('Viết ít nhất 20 từ rồi hãy chấm.'); if (/[ạ-ỹ]/i.test(S.text)) return toast('Bài chấm cần viết bằng tiếng Anh.'); if (!S.luot) { S.het = true; return ve(); } S.luot--; S.run = false; S.drafts.push({ ...chamBai(S.text), t: S.text }); S.edit = false; ve(true); },
  suabai: () => { S.edit = true; if (!S.luot) S.het = true; ve(true); }, nop: () => { if (!S.done.includes('c2')) S.done.push('c2'); S.goc ||= CAU_GOC; di('mo2'); },
  ky: v => { S.nam = !!v; ve(); }, mai: () => { S.het = false; S.edit = S.drafts.length < 1; ve(true); toast('Đã lưu bản nháp. Mai bạn có 3 lượt mới.'); }, moi: v => { S.moiNgay = +v; ve(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a]?.(b.dataset.v); });
document.addEventListener('keydown', e => {
  if (!S.het) return;
  if (e.key === 'Escape') A.mai();
  if (e.key === 'Tab') { const f = [...$('#dlg').querySelectorAll('button')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'r-cuoc') { S.st.cuoc.b = +t.value; $('#bet').textContent = b1(+t.value); }
  if (t.id === 'r-cot') { const d = S.st.cot; d.v = +t.value; const a = [6, 6, d.v, 5], tb = a.reduce((x, y) => x + y) / 4; $('#cots').innerHTML = cot(a); $('#tb').textContent = String(tb).includes('.') ? tb : tb + '.0'; $('#bb').textContent = b1(lamTron(tb)); if (lamTron(tb) >= 6.5) { d.ok = 1; ve(); } }
  if (t.id === 'ta-cau') S.st.cau.t = t.value;
  if (t.id === 'ta-sua') S.st.sua.t = t.value;
  if (t.id === 'ta-bai') { S.text = t.value; $('#tu').textContent = `${demTu(t.value)} từ, cần khoảng 120–140`; if (!S.drafts.length) S.run = true; }
  luu();
});
// Vuốt thẻ bằng chuột hoặc ngón tay.
let keo = null;
document.addEventListener('pointerdown', e => { const c = e.target.closest('#card'); if (c && S.st[LES[S.les][S.i]].p === null) { keo = { c, x: e.clientX, d: 0 }; c.style.transition = 'none'; } });
document.addEventListener('pointermove', e => { if (keo) { keo.d = e.clientX - keo.x; keo.c.style.transform = `translateX(${keo.d}px) rotate(${keo.d / 22}deg)`; } });
const tha = () => { if (!keo) return; const { c, d } = keo; keo = null; c.style.transition = ''; c.style.transform = ''; if (Math.abs(d) > 80) A.the(d > 0 ? 1 : 0); };
document.addEventListener('pointerup', tha); document.addEventListener('pointercancel', () => { if (keo) { keo.d = 0; tha(); } });
setInterval(() => { if (S.run && S.v === 'thi' && !S.drafts.length && S.time > 0) { S.time--; const c = $('#clock'); if (c) c.textContent = S.time ? gio(S.time) : 'Hết giờ, nộp thôi'; if (++tick % 10 === 0) luu(); } }, 1000);

const bat = d => { try { const x = d && d.v ? d : JSON.parse(localStorage.getItem(KEY)); if (x && x.v) S = { ...moi(), ...x }; } catch { /* không có dữ liệu cũ */ } ve(); };
window.claude?.hot?.snapshot?.(() => S);
window.claude?.hot?.ready ? window.claude.hot.ready(bat) : bat(window.claude?.hot?.data);
}
