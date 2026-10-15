// Three WriteBuddy mascot concepts, each drawn in a 300x380 viewBox with the feet resting near y=350 so every
// concept and expression shares one anchor. Each draw function takes an expression key from MascotParts.EXPRESSIONS
// and returns a standalone SVG string. Works in the browser (window.MascotConcepts) and in Node (module.exports).
(function (root) {
  const P = root.MascotParts || require("./mascot-concept-parts.js");
  const { C, S, EXPRESSIONS: X } = P;
  const W = 300, H = 380;

  // Wraps a character body with the effects every concept shares: jump lift, sparkles, sweat and a question mark.
  function frame(e, body, fx) {
    const lift = e.jump ? -16 : 0;
    const out = [];
    if (e.jump) out.push(P.jumpLines(150, 352));
    out.push(`<g transform="translate(0 ${lift})">${body}</g>`);
    if (e.sparkles) out.push(P.star(...fx.stars[0], 15), P.star(...fx.stars[1], 11));
    if (e.sweat) out.push(P.sweat(...fx.sweat));
    if (e.question) out.push(P.question(...fx.question));
    return P.svg(W, H, out.join(""));
  }

  // A — "Mực": an indigo ink drop in a graduation cap. Pure brand color, simplest silhouette, best squash and stretch.
  const INK_HANDS = {
    wave: [[26, 318], [280, 168]], cheer: [[30, 140], [270, 140]],
    shock: [[18, 196], [282, 196]], think: [[26, 318], [178, 290]],
  };
  function inkDrop(key = "wave") {
    const e = X[key], [l, r] = INK_HANDS[key];
    const b = [];
    b.push(`<ellipse cx="112" cy="348" rx="24" ry="12" fill="${C.INK}"/><ellipse cx="188" cy="348" rx="24" ry="12" fill="${C.INK}"/>`);
    b.push(`<path d="M150 50 C178 100 258 160 258 236 A108 108 0 0 1 42 236 C42 160 122 100 150 50 Z" fill="${C.INDIGO}" ${S()}/>`);
    b.push(`<path d="M70 280 Q96 326 150 330" fill="none" stroke="${C.INDIGO_D}" stroke-width="8" stroke-linecap="round" opacity="0.6"/>`);
    b.push(`<ellipse cx="96" cy="190" rx="10" ry="26" transform="rotate(28 96 190)" fill="#fff" opacity="0.6"/><circle cx="84" cy="230" r="6" fill="#fff" opacity="0.6"/>`);
    b.push(`<g transform="rotate(-12 150 70)">` +
      `<path d="M120 70 L180 70 L177 94 Q150 102 123 94 Z" fill="${C.INDIGO_DEEP}" ${S()}/>` +
      `<path d="M150 38 L216 60 L150 82 L84 60 Z" fill="${C.INDIGO_DEEP}" ${S()}/>` +
      `<path d="M150 60 Q198 62 206 74 L206 104" fill="none" stroke="${C.INK}" stroke-width="11" stroke-linecap="round"/>` +
      `<path d="M150 60 Q198 62 206 74 L206 104" fill="none" stroke="${C.YELLOW}" stroke-width="5" stroke-linecap="round"/>` +
      `<rect x="199" y="100" width="14" height="20" rx="4" fill="${C.YELLOW}" ${S(4)}/><circle cx="150" cy="60" r="6" fill="${C.YELLOW}" ${S(3)}/></g>`);
    b.push(P.cheeks([100, 200], 262), P.brows([122, 178], 192, e.brows), P.eyes([122, 178], 226, 22, e), P.mouth(150, 262, 38, e.mouth));
    b.push(P.chunkyArm(52, 250, ...l, C.INDIGO_D), P.chunkyArm(248, 250, ...r, C.INDIGO_D));
    return frame(e, b.join(""), { stars: [[40, 64], [262, 46]], sweat: [240, 120], question: [252, 14] });
  }

  // B — "Bài": a talking essay sheet with a band-score sticker that changes with the mood. Most literal about the product.
  const SHEET_HANDS = {
    wave: [[38, 272], [272, 128]], cheer: [[36, 112], [264, 112]],
    shock: [[26, 168], [274, 168]], think: [[38, 272], [184, 212]],
  };
  const SHEET_BAND = { wave: ["6.5", C.INDIGO], cheer: ["8.0", C.INDIGO], shock: ["5.0", C.RED], think: ["7.0", C.INDIGO] };
  function essaySheet(key = "wave") {
    const e = X[key], [l, r] = SHEET_HANDS[key], [band, badge] = SHEET_BAND[key];
    const sheet = "M84 70 L194 70 L230 106 L230 296 Q230 310 216 310 L84 310 Q70 310 70 296 L70 84 Q70 70 84 70 Z";
    const b = [];
    b.push(`<path d="M122 306 L116 344 M178 306 L184 344" fill="none" stroke="${C.INK}" stroke-width="8" stroke-linecap="round"/>`);
    b.push(`<ellipse cx="108" cy="350" rx="20" ry="10" fill="${C.INDIGO}" ${S(5)}/><ellipse cx="192" cy="350" rx="20" ry="10" fill="${C.INDIGO}" ${S(5)}/>`);
    b.push(`<path d="${sheet}" fill="${C.PAPER}"/>`);
    b.push(`<path d="M94 74 V306" stroke="#fda4af" stroke-width="3"/>`);
    b.push([222, 246, 270, 294].map((y) => `<path d="M76 ${y} H224" stroke="#c7d2fe" stroke-width="3"/>`).join(""));
    b.push([[168, 216], [150, 240], [160, 264]].map(([x2, y]) => `<path d="M104 ${y} H${x2}" stroke="#94a3b8" stroke-width="5" stroke-linecap="round"/>`).join(""));
    if (key === "shock") b.push(`<path d="M102 248 q6 -6 12 0 t12 0 t12 0 t12 0" fill="none" stroke="${C.RED}" stroke-width="4" stroke-linecap="round"/>`);
    if (key === "cheer") b.push(`<path d="M150 210 l8 9 l16 -18" fill="none" stroke="${C.RED}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`);
    b.push(`<path d="${sheet}" fill="none" ${S()}/>`);
    b.push(`<path d="M194 70 L194 96 Q194 106 204 106 L230 106 Z" fill="#e2e8f0" ${S(6)}/>`);
    b.push(`<path d="M104 112 L104 52 Q104 40 116 40 Q128 40 128 52 L128 100 Q128 110 118 110 Q110 110 110 100 L110 62" fill="none" stroke="${C.INK}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M104 112 L104 52 Q104 40 116 40 Q128 40 128 52 L128 100 Q128 110 118 110 Q110 110 110 100 L110 62" fill="none" stroke="${C.INDIGO}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`);
    b.push(`<circle cx="190" cy="268" r="27" fill="${badge}" ${S(6)}/>` +
      `<text x="190" y="276" text-anchor="middle" font-family="Nunito, 'Arial Rounded MT Bold', Arial, sans-serif" font-weight="900" font-size="22" fill="#fff">${band}</text>`);
    b.push(P.cheeks([104, 198], 180), P.brows([126, 176], 122, e.brows), P.eyes([126, 176], 150, 17, e), P.mouth(151, 178, 32, e.mouth));
    b.push(P.stickArm(72, 206, ...l), P.stickArm(228, 206, ...r));
    return frame(e, b.join(""), { stars: [[44, 60], [262, 44]], sweat: [252, 64], question: [258, 14] });
  }

  // C — "Mèo Cam": a chubby orange-tabby examiner cat with indigo glasses and a red pen. Most personality for skits.
  const CAT = { FUR: "#fdba74", FUR_D: "#f97316", CREAM: "#fff7ed" };
  const CAT_HANDS = {
    wave: [[70, 320], [268, 190]], cheer: [[40, 200], [260, 200]],
    shock: [[82, 214], [218, 214]], think: [[70, 320], [178, 238]],
  };
  function examinerCat(key = "wave") {
    const e = X[key], [l, r] = CAT_HANDS[key];
    const b = [];
    const tail = "M204 318 Q264 316 260 258 Q258 236 242 232";
    b.push(`<path d="${tail}" fill="none" stroke="${C.INK}" stroke-width="26" stroke-linecap="round"/><path d="${tail}" fill="none" stroke="${CAT.FUR}" stroke-width="12" stroke-linecap="round"/>`);
    b.push(`<ellipse cx="150" cy="296" rx="70" ry="58" fill="${CAT.FUR}" ${S()}/><ellipse cx="150" cy="308" rx="42" ry="36" fill="${CAT.CREAM}"/>`);
    b.push(`<ellipse cx="124" cy="350" rx="20" ry="11" fill="${CAT.CREAM}" ${S(6)}/><ellipse cx="176" cy="350" rx="20" ry="11" fill="${CAT.CREAM}" ${S(6)}/>`);
    b.push(`<path d="M78 142 L82 60 L136 104 Z" fill="${CAT.FUR}" ${S()}/><path d="M92 124 L93 84 L120 106 Z" fill="${C.PINK}"/>`);
    b.push(`<path d="M222 142 L218 60 L164 104 Z" fill="${CAT.FUR}" ${S()}/><path d="M208 124 L207 84 L180 106 Z" fill="${C.PINK}"/>`);
    b.push(`<ellipse cx="150" cy="172" rx="100" ry="82" fill="${CAT.FUR}" ${S()}/>`);
    b.push(`<path d="M150 94 V114 M128 98 L133 114 M172 98 L167 114" fill="none" stroke="${CAT.FUR_D}" stroke-width="6" stroke-linecap="round"/>`);
    b.push(`<path d="M56 186 L86 190 M58 204 L86 201 M244 186 L214 190 M242 204 L214 201" fill="none" stroke="${C.INK}" stroke-width="4" stroke-linecap="round"/>`);
    b.push(P.cheeks([100, 200], 212, 10, 6), P.brows([118, 182], 132, e.brows), P.eyes([118, 182], 170, 19, e));
    const glasses = "M108 145 H128 Q146 145 146 163 V177 Q146 195 128 195 H108 Q90 195 90 177 V163 Q90 145 108 145 Z " +
      "M172 145 H192 Q210 145 210 163 V177 Q210 195 192 195 H172 Q154 195 154 177 V163 Q154 145 172 145 Z M146 166 Q150 161 154 166";
    b.push(`<path d="${glasses}" fill="none" stroke="${C.INK}" stroke-width="11" stroke-linejoin="round"/><path d="${glasses}" fill="none" stroke="${C.INDIGO}" stroke-width="5" stroke-linejoin="round"/>`);
    b.push(`<path d="M143 200 L157 200 L150 208 Z" fill="${C.PINK}" ${S(4)}/>`, P.mouth(150, 212, 26, e.mouth));
    b.push(P.chunkyArm(92, 266, ...l, CAT.FUR), P.chunkyArm(208, 266, ...r, CAT.FUR));
    if (key === "wave") b.push(P.redPen(r[0] + 8, r[1] - 10, 24));
    return frame(e, b.join(""), { stars: [[34, 56], [268, 40]], sweat: [256, 92], question: [262, 6] });
  }

  const api = {
    expressions: Object.keys(X),
    concepts: [
      { id: "a-ink-drop", name: "Mực", draw: inkDrop },
      { id: "b-essay-sheet", name: "Bài", draw: essaySheet },
      { id: "c-examiner-cat", name: "Mèo Cam", draw: examinerCat },
    ],
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MascotConcepts = api;
})(typeof window !== "undefined" ? window : globalThis);
