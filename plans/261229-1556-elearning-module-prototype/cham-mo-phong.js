// Bộ chấm mô phỏng: tìm lỗi bằng luật đơn giản ngay trong trang. Bản thật sẽ gọi API chấm của app.
const DONG_TU = /\b(is|are|was|were|has|have|had|do|does|did|can|could|will|would|should|may|might|must|cannot|makes?|causes?|leads?|needs?|helps?|gives?|gets?|goes|go|uses?|think|believe|becomes?|tends?|drives?|wants?|pollutes?|damages?|harms?|creates?|increases?|affects?)\b/i;
const VE_PHU = /^(although|though|because|if|when|while|since|as|after|before|unless|until|whereas|even|despite)\b/i;
const NOI_DUNG = /^(because|which|who|whom|whose|where|when|while|whereas|although|though|if|since|as|especially|such|including|\w+ing)\b/i;
const NOI_NGANG = /^(and|but|so|or|yet|nor)\b/i;
const CHUNG_MUC = /\b(tends? to|may|might|could|can|likely|arguably|often|generally|usually|appears? to|seems? to|would)\b/i;

function tachCau(text) { return [...text.matchAll(/[^.!?\n]+[.!?]*/g)].filter(m => m[0].trim()).map(m => ({ s: m.index, t: m[0] })); }

/** Vị trí các dấu phẩy đang nối hai câu độc lập. */
function dauPhayNoiCau(t) {
  const ra = []; let chinh = false, vt = 0;
  t.split(',').forEach((v, i) => {
    const x = v.trim(), dt = DONG_TU.test(x);
    if (i === 0) chinh = dt && !VE_PHU.test(x);
    else if (NOI_NGANG.test(x)) chinh = chinh || dt;
    else if (!NOI_DUNG.test(x) && dt) { if (chinh) ra.push(vt - 1); chinh = true; }
    vt += v.length + 1;
  });
  return ra;
}

/** Tìm lỗi, trả về các đoạn {s,e,k} không chồng nhau, theo thứ tự trong bài. */
function timLoi(text, motCau) {
  const ra = [], them = (s, e, k) => { if (!ra.some(m => s < m.e && e > m.s)) ra.push({ s, e, k }); };
  for (const { s, t } of tachCau(text)) {
    dauPhayNoiCau(t).forEach(p => them(s + p, s + p + 1, 'splice'));
    for (const m of t.matchAll(/\b(?:(?:very|really|so) )?(?:good|bad|big|nice)\b|\bvery \w+|\ba lot of\b|\bthings?\b/gi)) them(s + m.index, s + m.index + m[0].length, 'colloc');
    const td = t.match(/\b(always|never|everybody|everyone|definitely|proves?)\b/i);
    if (td) them(s + td.index, s + td.index + td[0].length, 'hedge');
    else if (motCau && !CHUNG_MUC.test(t)) { const m = [...t.matchAll(/\b(is|are|makes?|causes?|leads? to|will|pollutes?|damages?|harms?|creates?|increases?|affects?|exacerbates?)\b/gi)].pop(); if (m) them(s + m.index, s + m.index + m[0].length, 'hedge'); }
    const nm = t.match(/^\s*((?:many|some|most|a lot of)?\s*(?:people|students|we|they)\s+\w+)/i);
    if (nm && motCau) { const b = s + t.indexOf(nm[1]); them(b, b + nm[1].length, 'nominal'); }
  }
  if (motCau && !/,\s*\w+ing\b/i.test(text)) { const e = text.trimEnd().length; them(e - 1, e, 'extend'); }
  return ra.sort((a, b) => a.s - b.s);
}

const demTu = t => (t.match(/[A-Za-z0-9'’-]+/g) || []).length;
// Quy tắc của Bài 1.1: lấy mốc 0.5 gần nhất, đứng đúng giữa hai mốc thì xuống.
const lamTron = tb => Math.ceil(tb * 2 - 0.5) / 2;

function chamBai(text) {
  const l = timLoi(text), n = k => l.filter(x => x.k === k).length, tu = demTu(text);
  const mayMoc = (text.match(/\b(firstly|secondly|moreover|besides|furthermore|in addition|as a result|nowadays)\b/gi) || []).length;
  const kep = v => Math.max(4, Math.min(7, v));
  const mem = CHUNG_MUC.test(text), phuc = /,\s*(which|who|\w+ing)\b/i.test(text);
  const d = tu < 60 ? { tr: 4, cc: 4.5, lr: 4.5, gra: 4.5 } : {
    tr: kep(6 + (/\b(but|although|however|while)\b/i.test(text) ? .5 : 0) - (tu < 110 ? .5 : 0)),
    cc: kep(mayMoc > 3 ? 5.5 : mayMoc > 1 ? 6 : 6.5),
    lr: kep(6.5 - .5 * Math.min(3, n('colloc') + (n('hedge') ? 1 : 0)) + (mem && !n('colloc') ? .5 : 0)),
    gra: kep(6 - .5 * Math.min(3, n('splice')) + (phuc && !n('splice') ? .5 : 0)),
  };
  return { ...d, band: lamTron((d.tr + d.cc + d.lr + d.gra) / 4), loi: l.slice(0, 5), tu };
}
if (typeof module !== 'undefined') module.exports = { timLoi, chamBai, lamTron, demTu, dauPhayNoiCau };
