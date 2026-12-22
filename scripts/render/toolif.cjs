/* The pictures of the ToolIF page, part of the list in pictures.cjs. finish: what is done to a picture before it is saved. The scenes are in toolif.mjs */
const jobs = [], shot = (name, quality, fn, spec, extra) => jobs.push(Object.assign({ name, quality, fn, spec }, extra));
const K = 3.2, T = { iron: [58, 124, 130], torch: [20, 152, 44], glue: [-28, 200, 44], driver: [20, 235, 44], knife: [76, 440, 44] }, paint = { all: 'shell', hole: 'rubber' };
const pixels = (image) => image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const picture = (sharp, data, width, height) => sharp(data, { raw: { width, height, channels: 4 } });

/* the first of the four steps: three layers from one camera, a little below the base. The page lifts the tool by 20 mm, then the band of the base goes in front of its lugs */
const lift = 0.020, near = { mode: 'night', W: 1296, H: 1560, n: 240, ring: false, front: 1.8, lamp: 0.6, look: [0, 0.008, 0], az: 0, el: -12, high: 0.196, fov: 14, reach: 0.16 };
const band = async (image, sharp) => {
  const { data, info: { width, height } } = await pixels(image), [left, top, right, bottom] = [144, 292, 504, 396], soft = 14;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4, e = Math.min(y - top, bottom - 1 - y);
    if (e < 0 || x < left || x >= right || !data[i + 3]) data.fill(0, i, i + 4); else if (e < soft) data[i + 3] = Math.round(data[i + 3] * e / soft);
  }
  return picture(sharp, data, width, height);
};
shot('attach-arm-night', 88, 'shot', { ...near, items: [{ key: 'basalt', turn: 110, at: [0, 0.0315 + lift, 0] }, { make: 'forearm', paint, at: [0, 0.0315 + lift, 0] }] }, { width: 648 });
for (const [key, [turn]] of Object.entries(T)) shot(`attach-${key}-night`, 88, 'shot', { ...near, items: [{ key, turn }] }, { width: 648 });
shot('attach-seated-night', 88, 'seated', { ...near, key: 'driver', turn: T.driver[0], paint, lift }, { width: 648, finish: band });

/* the last link of the arm. The page needs more of it than the model has: its upper end is repeated */
const longer = async (image, sharp) => {
  const { data, info: { width, height } } = await pixels(image), tall = 1482, out = Buffer.alloc(width * tall * 4);
  const row = await picture(sharp, data, width, height).extract({ left: 0, top: 6, width, height: 8 }).resize(width, 1, { fit: 'fill' }).raw().toBuffer();
  for (let y = 0; y < tall - height; y++) row.copy(out, y * width * 4);
  data.copy(out, (tall - height) * width * 4);
  return picture(sharp, out, width, tall);
};
shot('forearm-night', 88, 'scale', { make: 'forearm', paint, mode: 'night', n: 240, side: 44, above: 220, below: 3, k: K, front: 1.6 }, { finish: longer });

/* the tools at work. 24 mm wider on each side and longer than the still pictures, so that the light has room */
const WORK = {
  iron: { more: 46, light: 1.05, led: 3, bloom: 1.05 },
  knife: { more: 30, light: 0.4, move: 0.003, bloom: 0.8, tone: 0xd8b27a, front: 5 },
  driver: { more: 40, light: 0.7, bloom: 1.2, tone: 0xb98a48 },
  torch: { more: 158, lamp: 8, bloom: 0.8 },
  glue: { more: 40, light: 0.5, led: 2, bloom: 1.2 },
};
/* the light of the lamp: brightest at the lens, gone after 150 mm */
const beam = (w, h, y) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs>
  <linearGradient id="a" x1="0" y1="${y}" x2="0" y2="${h - 44}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e9f1ff" stop-opacity=".62"/><stop offset=".18" stop-color="#dfeaff" stop-opacity=".36"/><stop offset=".5" stop-color="#cfe0ff" stop-opacity=".14"/><stop offset=".8" stop-color="#c4d8ff" stop-opacity=".035"/><stop offset="1" stop-color="#c4d8ff" stop-opacity="0"/></linearGradient>
  <linearGradient id="b" x1="0" y1="${y}" x2="0" y2="${h - 90}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".3" stop-color="#f2f6ff" stop-opacity=".16"/><stop offset="1" stop-color="#e2ecff" stop-opacity="0"/></linearGradient>
  <filter id="f" x="-20%" y="-10%" width="140%" height="120%"><feGaussianBlur stdDeviation="7 2"/></filter><filter id="g" x="-20%" y="-10%" width="140%" height="120%"><feGaussianBlur stdDeviation="26 4"/></filter></defs>
  <path d="M${w / 2 - 78} ${y}H${w / 2 + 78}L${w / 2 + 190} ${h}H${w / 2 - 190}Z" fill="url(#a)" filter="url(#f)"/><path d="M${w / 2 - 44} ${y}H${w / 2 + 44}L${w / 2 + 96} ${h}H${w / 2 - 96}Z" fill="url(#b)" filter="url(#g)"/></svg>`;
/* a beam goes behind the tool; every glow ends softly before the picture does */
const glow = (wide, lens) => async (image, sharp) => {
  if (lens) {
    const { width, height } = await image.metadata(), tool = await image.png().toBuffer();
    image = sharp(await sharp(Buffer.from(beam(width, height, lens))).ensureAlpha().composite([{ input: tool }]).png().toBuffer());
  }
  const { data, info: { width, height } } = await pixels(image), soft = 34;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4 + 3, e = Math.min(x, width - 1 - x, height - 1 - y, Math.abs(x - width / 2) > 112 ? y : soft), u = e / soft;
    if (u < 1) data[i] *= u * u * (3 - 2 * u);
    if (data[i] < 3) data[i] = 0;
  }
  return sharp(await picture(sharp, data, width, height).png().toBuffer()).resize({ width: wide, kernel: 'lanczos3' });
};
for (const [key, [turn, len, side]] of Object.entries(T)) {
  const { more, ...how } = WORK[key], above = 8, half = side + 24, lens = key === 'torch' ? Math.round((above + len - 3) * K) : 0;
  shot(`${key}-work-night`, 84, 'work', { key, turn, k: K, n: 240, ring: false, lamp: 1.5, glow: 0xffa92e, side: half, above, below: len + more, ...how }, { alpha: 78, finish: glow(Math.round(half * 4.8), lens) });
}
module.exports = jobs;
