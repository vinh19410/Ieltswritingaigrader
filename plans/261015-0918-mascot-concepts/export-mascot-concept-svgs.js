// Exports every concept x expression as a standalone SVG into assets/brand/mascot/concepts/.
// Usage: node plans/261015-0918-mascot-concepts/export-mascot-concept-svgs.js
const fs = require("fs");
const path = require("path");
const { concepts, expressions } = require("./mascot-concepts.js");

const outDir = path.resolve(__dirname, "../../assets/brand/mascot/concepts");
fs.mkdirSync(outDir, { recursive: true });
for (const c of concepts) {
  for (const key of expressions) {
    const file = path.join(outDir, `${c.id}-${key}.svg`);
    fs.writeFileSync(file, c.draw(key) + "\n");
    console.log(path.relative(process.cwd(), file));
  }
}
