// Builds compare.html: a self-contained page (SVGs inlined) to choose one of the three mascot concepts.
// Each card shows the 4 expressions, a small-avatar test, a silhouette test and a 9:16 TikTok frame mock.
// Usage: node plans/261015-0918-mascot-concepts/build-mascot-compare-page.js
const fs = require("fs");
const path = require("path");
const { concepts, expressions } = require("./mascot-concepts.js");
const { EXPRESSIONS } = require("./mascot-concept-parts.js");

const NOTES = {
  "a-ink-drop": {
    tag: "Concept A · Trừu tượng, thuần brand",
    title: "Mực — giọt mực đội mũ tốt nghiệp",
    persona: "Năng lượng cao, lạc quan, hơi lóc chóc. \"Giọt mực\" là thứ mọi bài viết đều cần, mũ tốt nghiệp nói luôn mục tiêu: đạt band.",
    names: "Mực · Inky · Buddy",
    tiktok: "Hợp nhất với motion graphic: thân hình giọt nước co giãn (squash & stretch) rất \"juicy\", bắn tung toé khi sốc, tan ra rồi nhập lại khi chuyển cảnh.",
    pros: ["Màu indigo trùng favicon #6366F1, nhìn là nhận ra brand", "Silhouette đơn giản nhất, rõ ở avatar 48px", "Dễ animate nhất, ít bộ phận"],
    cons: ["Không tự nói lên \"chấm bài viết\" nếu thiếu caption", "Giọt nước xanh là hình quen thuộc (ngành nước, vệ sinh), cần mũ để khác biệt"],
    bg: "linear-gradient(160deg,#eef2ff,#c7d2fe)",
    hook: "Viết 250 chữ mà vẫn band 5.5?",
    pose: "shock",
  },
  "b-essay-sheet": {
    tag: "Concept B · Sát sản phẩm nhất",
    title: "Bài — tờ bài luận biết nói",
    persona: "Chính là bài viết của bạn, biết vui buồn theo band. Hơi lo âu nhưng chăm chỉ, đồng cảm với người học.",
    names: "Bài · Bé Bài · Essy",
    tiktok: "Sticker band trên ngực đổi theo cảm xúc (5.0 đỏ → 8.0), gạch đỏ / dấu tick hiện ngay trên thân: kể được câu chuyện \"trước / sau khi sửa\" mà không cần chữ.",
    pros: ["Ai nhìn cũng hiểu ngay đây là app chấm bài", "Thân là \"màn hình\" để hiển thị band, lỗi, tick", "Phẳng, dễ animate kiểu lật trang, gấp giấy"],
    cons: ["Ít màu brand (chủ yếu trắng), dễ chìm trên nền sáng", "Nhân vật tờ giấy biết nói khá phổ biến, khó thành biểu tượng riêng"],
    bg: "linear-gradient(160deg,#fff7ed,#fde68a)",
    hook: "Bài này band mấy? Đoán thử 👇",
    pose: "think",
  },
  "c-examiner-cat": {
    tag: "Concept C · Nhiều cá tính nhất",
    title: "Mèo Cam — giám khảo đeo kính",
    persona: "Giám khảo \"khó tính nhưng tốt bụng\": cầm bút đỏ soi từng lỗi, nhưng khen to khi bạn lên band. Hợp skit POV hài.",
    names: "Mèo Cam · Sếp Mèo · Professor Meow",
    tiktok: "Mèo là chủ đề viral trên TikTok/Facebook Việt. Dễ làm series POV (\"giám khảo đọc bài của bạn\"), meme reaction, sticker bình luận.",
    pros: ["Thu hút và dễ thương nhất, dễ được share", "Kính + bút đỏ nói rõ vai \"người chấm\"", "Nhiều chất liệu diễn: tai, đuôi, ria cùng biểu cảm"],
    cons: ["Màu cam lệch brand indigo (chỉ còn kính)", "Nhiều chi tiết nhất, animate tốn công hơn", "Cần tránh màu xanh để không bị liên tưởng Doraemon"],
    bg: "linear-gradient(160deg,#ffedd5,#fdba74)",
    hook: "POV: giám khảo đọc bài của bạn",
    pose: "wave",
  },
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const card = (c) => {
  const n = NOTES[c.id];
  const row = expressions.map((k) => `<figure>${c.draw(k)}<figcaption>${EXPRESSIONS[k].label}</figcaption></figure>`).join("");
  return `<section class="card">
  <div class="tag">${n.tag}</div><h2>${esc(n.title)}</h2>
  <div class="row">${row}</div>
  <div class="tests">
    <div class="phone" style="background:${n.bg}"><div class="hook">${esc(n.hook)}</div><div class="mini">${c.draw(n.pose)}</div><div class="handle">@write_buddy</div></div>
    <div class="side">
      <div class="label">Avatar 96 / 48px</div>
      <div class="avatars"><span class="av" style="width:96px;height:96px">${c.draw("wave")}</span><span class="av" style="width:48px;height:48px">${c.draw("wave")}</span></div>
      <div class="label">Silhouette</div>
      <div class="sil">${c.draw("wave")}</div>
      <div class="label">Nền tối</div>
      <div class="dark">${c.draw("cheer")}</div>
    </div>
  </div>
  <p><b>Tính cách:</b> ${esc(n.persona)}</p>
  <p><b>Tên gợi ý:</b> ${esc(n.names)}</p>
  <p><b>Trên TikTok/Facebook:</b> ${esc(n.tiktok)}</p>
  <ul>${n.pros.map((t) => `<li class="pro">${esc(t)}</li>`).join("")}${n.cons.map((t) => `<li class="con">${esc(t)}</li>`).join("")}</ul>
</section>`;
};

const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WriteBuddy Mascot Concepts</title>
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@600;800;900&display=swap" rel="stylesheet">
<style>
  :root { --bg:#f6f6f8; --card:#fff; --ink:#111827; --muted:#6b7280; --line:#e5e7eb; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:Nunito,system-ui,sans-serif; }
  main { max-width:1180px; margin:0 auto; padding:32px 16px 64px; }
  h1 { font-size:28px; margin:0 0 4px; letter-spacing:-.02em; }
  .sub { color:var(--muted); margin:0 0 28px; line-height:1.5; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr)); gap:20px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:18px; padding:18px 20px 20px; }
  .tag { font-size:12px; font-weight:800; letter-spacing:.08em; text-transform:uppercase; color:var(--muted); }
  h2 { margin:4px 0 10px; font-size:20px; }
  .row { display:grid; grid-template-columns:repeat(4,1fr); gap:4px; background:#fff8e7; border-radius:12px; padding:8px 4px; }
  figure { margin:0; text-align:center; }
  figure svg { width:100%; height:auto; display:block; }
  figcaption { font-size:11px; color:var(--muted); font-weight:700; }
  .tests { display:grid; grid-template-columns:150px 1fr; gap:14px; margin:14px 0; }
  .phone { position:relative; aspect-ratio:9/16; border-radius:14px; overflow:hidden; border:3px solid #111827; }
  .hook { position:absolute; top:22%; left:8px; right:8px; text-align:center; font-weight:900; font-size:14px; line-height:1.2; background:#fff; border:2px solid #1d3557; border-radius:10px; padding:6px; }
  .mini { position:absolute; bottom:12%; left:50%; width:62%; transform:translateX(-50%); }
  .mini svg, .sil svg, .dark svg, .av svg { width:100%; height:auto; display:block; }
  .handle { position:absolute; bottom:4%; left:8px; font-size:10px; font-weight:800; color:#1d3557; }
  .label { font-size:11px; font-weight:800; color:var(--muted); text-transform:uppercase; letter-spacing:.06em; margin:4px 0; }
  .avatars { display:flex; align-items:flex-end; gap:12px; }
  .av { display:block; border-radius:50%; overflow:hidden; background:#fff8e7; border:1px solid var(--line); padding:4px 8px 0; }
  .sil { width:70px; filter:brightness(0); }
  .dark { width:90px; background:#0b0b12; border-radius:10px; padding:4px; }
  p { margin:0 0 8px; font-size:14px; line-height:1.55; color:#374151; }
  ul { margin:8px 0 0; padding-left:18px; font-size:13px; line-height:1.6; color:#374151; }
  li.pro::marker { content:"+  "; color:#059669; font-weight:800; }
  li.con::marker { content:"–  "; color:#dc2626; font-weight:800; }
  .note { margin-top:24px; font-size:13px; color:var(--muted); line-height:1.6; }
  @media (max-width:420px){ .tests{grid-template-columns:120px 1fr} }
</style>
</head>
<body>
<main>
  <h1>WriteBuddy — 3 concept mascot</h1>
  <p class="sub">Cùng một phong cách: nét marker navy, mảng màu phẳng, vector SVG để animate trong video. Mỗi concept có 4 biểu cảm cốt lõi, thử ở khung TikTok 9:16, avatar nhỏ, silhouette và nền tối.</p>
  <div class="grid">
${concepts.map(card).join("\n")}
  </div>
  <p class="note">Đã loại: cú mèo (quá gần Duolingo trong mảng học ngoại ngữ), mèo xanh (dễ bị liên tưởng Doraemon). Bản nháp bút chì "Buddy" trong assets/brand/mascot/ vẫn giữ để đối chiếu.</p>
</main>
</body>
</html>
`;

fs.writeFileSync(path.join(__dirname, "compare.html"), html);
console.log("wrote compare.html");
