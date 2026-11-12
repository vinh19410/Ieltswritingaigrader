// Shared drawing parts for the WriteBuddy mascot concepts: palette, the four expressions every concept must support,
// and face/limb/effect builders that return SVG fragment strings. All concepts share the sticky-note doodle look
// (navy marker outline, flat fills) so they can be compared fairly and animated the same way in HyperFrames/GSAP.
// Works in the browser (window.MascotParts) and in Node (module.exports).
(function (root) {
  const C = {
    INK: "#1d3557", INDIGO: "#6366f1", INDIGO_L: "#818cf8", INDIGO_D: "#4f46e5", INDIGO_DEEP: "#312e81",
    INDIGO_PALE: "#e0e7ff", PINK: "#f9a8d4", YELLOW: "#ffd93d", CHEEK: "#fb7185", RED: "#ef4444",
    RED_D: "#b91c1c", MOUTH: "#9f1239", WHITE: "#ffffff", PAPER: "#fffdf5", WOOD: "#f6dfb3", SKY: "#7dd3fc",
  };
  const S = (w = 7) => `stroke="${C.INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

  // The four states a video needs most: greet the viewer, celebrate a band jump, react to a mistake, ponder a prompt.
  const EXPRESSIONS = {
    wave: { label: "Chào / dẫn chuyện", eyes: "open", look: [0, -1], mouth: "open", brows: "up" },
    cheer: { label: "Lên band!", eyes: "happy", look: [0, 0], mouth: "big", brows: "none", sparkles: true, jump: true },
    shock: { label: "Sai lỗi rồi!", eyes: "wide", look: [0, 0], mouth: "o", brows: "high", sweat: true },
    think: { label: "Suy nghĩ", eyes: "open", look: [-4, -6], mouth: "flat", brows: "tilt", question: true },
  };

  // Eyes: open (oval + pupil), wide (round, tiny pupil), happy (closed ^ arcs).
  function eyes(xs, cy, r, e) {
    const [lx, ly] = e.look;
    return xs.map((cx) => {
      if (e.eyes === "happy") return `<path d="M${cx - r * 0.85} ${cy + 4} Q${cx} ${cy - r * 0.95} ${cx + r * 0.85} ${cy + 4}" fill="none" ${S()}/>`;
      if (e.eyes === "wide") {
        return `<circle cx="${cx}" cy="${cy}" r="${r * 1.12}" fill="${C.WHITE}" ${S()}/>` +
          `<circle cx="${cx}" cy="${cy + 1}" r="${r * 0.3}" fill="${C.INK}"/>`;
      }
      return `<ellipse cx="${cx}" cy="${cy}" rx="${r * 0.85}" ry="${r}" fill="${C.WHITE}" ${S()}/>` +
        `<circle cx="${cx + lx}" cy="${cy + 2 + ly}" r="${r * 0.48}" fill="${C.INK}"/>` +
        `<circle cx="${cx + lx + r * 0.18}" cy="${cy - r * 0.2 + ly}" r="${r * 0.17}" fill="${C.WHITE}"/>`;
    }).join("");
  }

  function brows(xs, y, kind) {
    const [l, r] = xs, w = 12;
    const shapes = {
      up: [`M${l - w} ${y + 2} Q${l} ${y - 6} ${l + w} ${y}`, `M${r - w} ${y} Q${r} ${y - 6} ${r + w} ${y + 2}`],
      high: [`M${l - w} ${y - 4} Q${l} ${y - 14} ${l + w} ${y - 6}`, `M${r - w} ${y - 6} Q${r} ${y - 14} ${r + w} ${y - 4}`],
      tilt: [`M${l - w} ${y} Q${l} ${y - 2} ${l + w} ${y + 3}`, `M${r - w} ${y - 4} Q${r} ${y - 12} ${r + w} ${y - 6}`],
    }[kind];
    return shapes ? shapes.map((d) => `<path d="${d}" fill="none" ${S(6)}/>`).join("") : "";
  }

  function mouth(cx, cy, w, kind) {
    const h = w / 2;
    if (kind === "open" || kind === "big") {
      const k = kind === "big" ? 1.35 : 1;
      const hw = h * k, depth = w * 0.85 * k;
      return `<path d="M${cx - hw} ${cy} Q${cx} ${cy + depth} ${cx + hw} ${cy} Z" fill="${C.MOUTH}" ${S()}/>` +
        `<path d="M${cx - hw * 0.45} ${cy + depth * 0.42} Q${cx} ${cy + depth * 0.62} ${cx + hw * 0.45} ${cy + depth * 0.42}" fill="none" stroke="${C.CHEEK}" stroke-width="5" stroke-linecap="round"/>`;
    }
    if (kind === "o") return `<ellipse cx="${cx}" cy="${cy + 6}" rx="${w * 0.22}" ry="${w * 0.3}" fill="${C.MOUTH}" ${S()}/>`;
    if (kind === "flat") return `<path d="M${cx - h * 0.6} ${cy + 4} Q${cx} ${cy} ${cx + h * 0.6} ${cy + 6}" fill="none" ${S()}/>`;
    return `<path d="M${cx - h} ${cy} Q${cx} ${cy + w * 0.6} ${cx + h} ${cy}" fill="none" ${S()}/>`;
  }

  const cheeks = (xs, y, rx = 11, ry = 7) =>
    xs.map((x) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C.CHEEK}" opacity="0.7"/>`).join("");

  // Chunky arm: navy outline stroke with a colored core and a white mitten hand.
  function chunkyArm(sx, sy, hx, hy, color) {
    const mx = (sx + hx) / 2 + (hx < sx ? -8 : 8), my = (sy + hy) / 2 + 8;
    const d = `M${sx} ${sy} Q${mx} ${my} ${hx} ${hy}`;
    return `<path d="${d}" fill="none" stroke="${C.INK}" stroke-width="22" stroke-linecap="round"/>` +
      `<path d="${d}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round"/>` +
      `<circle cx="${hx}" cy="${hy}" r="15" fill="${C.WHITE}" ${S()}/>`;
  }

  // Stick arm: one marker line with a white mitten hand, for flat characters like a paper sheet.
  function stickArm(sx, sy, hx, hy) {
    const mx = (sx + hx) / 2 + (hx < sx ? -6 : 6), my = (sy + hy) / 2 + 6;
    return `<path d="M${sx} ${sy} Q${mx} ${my} ${hx} ${hy}" fill="none" stroke="${C.INK}" stroke-width="8" stroke-linecap="round"/>` +
      `<circle cx="${hx}" cy="${hy}" r="13" fill="${C.WHITE}" ${S(6)}/>`;
  }

  const star = (x, y, r, fill = C.YELLOW) =>
    `<path d="M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r} Z" fill="${fill}" ${S(5)}/>`;

  const sweat = (x, y) => `<path d="M${x} ${y} Q${x + 15} ${y + 25} ${x} ${y + 37} Q${x - 15} ${y + 25} ${x} ${y} Z" fill="${C.SKY}" ${S(5)}/>`;

  // Question mark drawn as a path so it never depends on a font.
  const question = (x, y) =>
    `<path d="M${x - 20} ${y + 20} Q${x - 18} ${y - 2} ${x} ${y - 2} Q${x + 20} ${y} ${x + 18} ${y + 20} Q${x + 16} ${y + 34} ${x} ${y + 40} L${x} ${y + 52}" fill="none" stroke="${C.INK}" stroke-width="9" stroke-linecap="round"/>` +
    `<circle cx="${x}" cy="${y + 70}" r="6" fill="${C.INK}"/>`;

  const jumpLines = (cx, y) =>
    `<g fill="none" stroke="${C.INK}" stroke-width="5" stroke-linecap="round"><path d="M${cx - 40} ${y} l-7 12"/><path d="M${cx} ${y + 4} v12"/><path d="M${cx + 40} ${y} l7 12"/></g>`;

  // Red marking pen prop: the examiner's tool, rotated around its grip.
  const redPen = (x, y, angle) =>
    `<g transform="translate(${x} ${y}) rotate(${angle})">` +
    `<path d="M-7 18 L7 18 L0 34 Z" fill="${C.WOOD}" ${S(5)}/><path d="M-2.5 28 L2.5 28 L0 34 Z" fill="${C.RED_D}"/>` +
    `<rect x="-9" y="-46" width="18" height="66" rx="5" fill="${C.RED}" ${S(5)}/>` +
    `<rect x="-9" y="-46" width="18" height="16" rx="5" fill="${C.RED_D}" ${S(5)}/></g>`;

  const svg = (w, h, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${inner}</svg>`;

  const api = { C, S, EXPRESSIONS, eyes, brows, mouth, cheeks, chunkyArm, stickArm, star, sweat, question, jumpLines, redPen, svg };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MascotParts = api;
})(typeof window !== "undefined" ? window : globalThis);
