/* The eight small pictures in the first screen of the design guide: images/toolplace/guide/step-N-t.webp, 320 x 213.
   Each is cut from the picture of its step (step-N.webp), a little closer to the tool, so that it still reads at 80 px.
     node scripts/scan/models/guide/thumbs.cjs
   Run it after scripts/scan/guide.cjs has drawn a step again. Needs sharp in NODE_PATH. */
const path = require('path'), sharp = require('sharp');
const dir = path.resolve(__dirname, '../../../../images/toolplace/guide');
/* step: [left, top, width] of the cut, as parts of the whole picture; the cut keeps 3:2 */
const CUT = { 1: [0.12, 0.12, 0.76], 2: [0.08, 0.13, 0.80], 3: [0.06, 0.11, 0.80], 4: [0.08, 0.04, 0.84], 5: [0.13, 0.12, 0.78], 6: [0.07, 0.12, 0.76], 7: [0.09, 0.17, 0.74], 8: [0.10, 0.08, 0.90] };
(async () => {
  for (const [n, [x, y, w]] of Object.entries(CUT)) {
    const from = path.join(dir, `step-${n}.webp`), { width, height } = await sharp(from).metadata();
    const cut = { left: Math.round(x * width), top: Math.round(y * height), width: Math.round(w * width), height: Math.round(w * width * 213 / 320) };
    cut.height = Math.min(cut.height, height - cut.top);
    const out = await sharp(from).extract(cut).resize(320, 213, { fit: 'cover' }).webp({ quality: 74 }).toFile(path.join(dir, `step-${n}-t.webp`));
    console.log(`step-${n}-t.webp`, out.size, 'bytes');
  }
})();
