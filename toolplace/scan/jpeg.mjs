/* A picture as a .jpg, written here so that it also works in a worker without a canvas.
   Baseline JPEG, colour at half the resolution (4:2:0), the standard tables.

   encodeJPEG({ data (RGBA or RGB), width, height }, quality 1..100, step 4 or 3) -> Uint8Array */

const ZIG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const QY = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const QC = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99];
const DC_Y = { bits: [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const DC_C = { bits: [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const AC_Y = { bits: [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d], values: [
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0,
  0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49,
  0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
  0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5,
  0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa] };
const AC_C = { bits: [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77], values: [
  0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71, 0x13, 0x22, 0x32, 0x81, 0x08, 0x14, 0x42, 0x91, 0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0,
  0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34, 0xe1, 0x25, 0xf1, 0x17, 0x18, 0x19, 0x1a, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48,
  0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87,
  0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3,
  0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa] };

/* the code and its length for every symbol of a table */
function codes(table) {
  const code = new Uint16Array(256), size = new Uint8Array(256); let c = 0, k = 0;
  for (let len = 1; len <= 16; len++) { for (let i = 0; i < table.bits[len - 1]; i++) { code[table.values[k]] = c++; size[table.values[k]] = len; k++; } c <<= 1; }
  return { code, size };
}
const COS = new Float64Array(64);
for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) COS[u * 8 + x] = Math.cos((2 * x + 1) * u * Math.PI / 16) * (u === 0 ? Math.SQRT1_2 : 1) / 2;

export function encodeJPEG(image, quality = 85, step = 4) {
  const { data, width: W, height: H } = image, q = Math.max(1, Math.min(100, Math.round(quality))), scale = q < 50 ? 5000 / q : 200 - 2 * q;
  const table = (base) => base.map((v) => Math.max(1, Math.min(255, Math.floor((v * scale + 50) / 100)))), qy = table(QY), qc = table(QC);
  const hDCY = codes(DC_Y), hDCC = codes(DC_C), hACY = codes(AC_Y), hACC = codes(AC_C);
  let out = new Uint8Array(Math.max(4096, (W * H) >> 1)), at = 0, acc = 0, held = 0;
  const room = (n) => { if (at + n > out.length) { const bigger = new Uint8Array(out.length * 2 + n); bigger.set(out); out = bigger; } };
  const byte = (b) => { room(1); out[at++] = b; }, word = (w) => { byte(w >> 8); byte(w & 255); };
  const bits = (value, n) => {
    acc = (acc << n) | (value & ((1 << n) - 1)); held += n;
    while (held >= 8) { const b = (acc >> (held - 8)) & 255; room(2); out[at++] = b; if (b === 255) out[at++] = 0; held -= 8; }
    acc &= (1 << held) - 1;
  };
  /* the headers */
  word(0xFFD8); word(0xFFE0); word(16); for (const b of [0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]) byte(b);
  for (const [id, t] of [[0, qy], [1, qc]]) { word(0xFFDB); word(67); byte(id); for (let i = 0; i < 64; i++) byte(t[ZIG[i]]); }
  word(0xFFC0); word(17); byte(8); word(H); word(W); byte(3); byte(1); byte(0x22); byte(0); byte(2); byte(0x11); byte(1); byte(3); byte(0x11); byte(1);
  for (const [id, t] of [[0x00, DC_Y], [0x10, AC_Y], [0x01, DC_C], [0x11, AC_C]]) { word(0xFFC4); word(19 + t.values.length); byte(id); for (const b of t.bits) byte(b); for (const v of t.values) byte(v); }
  word(0xFFDA); word(12); byte(3); byte(1); byte(0x00); byte(2); byte(0x11); byte(3); byte(0x11); byte(0); byte(63); byte(0);
  /* one block of 8 x 8: transform, divide, write */
  const blockIn = new Float64Array(64), tmp = new Float64Array(64), coef = new Int32Array(64);
  const block = (quant, dcTable, acTable, last) => {
    for (let u = 0; u < 8; u++) for (let y = 0; y < 8; y++) { let s = 0; for (let x = 0; x < 8; x++) s += COS[u * 8 + x] * blockIn[y * 8 + x]; tmp[y * 8 + u] = s; }
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { let s = 0; for (let y = 0; y < 8; y++) s += COS[v * 8 + y] * tmp[y * 8 + u]; coef[v * 8 + u] = Math.round(s / quant[v * 8 + u]); }
    const diff = coef[0] - last; let mag = diff < 0 ? -diff : diff, cat = 0; while (mag) { cat++; mag >>= 1; }
    bits(dcTable.code[cat], dcTable.size[cat]); if (cat) bits(diff < 0 ? diff + (1 << cat) - 1 : diff, cat);
    let end = 63; while (end > 0 && coef[ZIG[end]] === 0) end--;
    let run = 0;
    for (let i = 1; i <= end; i++) {
      const c = coef[ZIG[i]];
      if (c === 0) { run++; continue; }
      while (run > 15) { bits(acTable.code[0xF0], acTable.size[0xF0]); run -= 16; }
      let m = c < 0 ? -c : c, k = 0; while (m) { k++; m >>= 1; }
      const sym = (run << 4) | k; bits(acTable.code[sym], acTable.size[sym]); bits(c < 0 ? c + (1 << k) - 1 : c, k); run = 0;
    }
    if (end < 63) bits(acTable.code[0], acTable.size[0]);
    return coef[0];
  };
  const Yb = new Float64Array(256), Cb = new Float64Array(256), Cr = new Float64Array(256);
  let dy = 0, db = 0, dr = 0;
  for (let my = 0; my < H; my += 16) for (let mx = 0; mx < W; mx += 16) {
    for (let j = 0; j < 16; j++) { const y = Math.min(H - 1, my + j) * W; for (let i = 0; i < 16; i++) { const p = (y + Math.min(W - 1, mx + i)) * step, r = data[p], g = data[p + 1], b = data[p + 2], o = j * 16 + i; Yb[o] = 0.299 * r + 0.587 * g + 0.114 * b - 128; Cb[o] = -0.168736 * r - 0.331264 * g + 0.5 * b; Cr[o] = 0.5 * r - 0.418688 * g - 0.081312 * b; } }
    for (let part = 0; part < 4; part++) { const ox = (part & 1) * 8, oy = (part >> 1) * 8; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) blockIn[j * 8 + i] = Yb[(oy + j) * 16 + ox + i]; dy = block(qy, hDCY, hACY, dy); }
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const o = j * 32 + i * 2; blockIn[j * 8 + i] = (Cb[o] + Cb[o + 1] + Cb[o + 16] + Cb[o + 17]) / 4; } db = block(qc, hDCC, hACC, db);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const o = j * 32 + i * 2; blockIn[j * 8 + i] = (Cr[o] + Cr[o + 1] + Cr[o + 16] + Cr[o + 17]) / 4; } dr = block(qc, hDCC, hACC, dr);
  }
  if (held) bits((1 << (8 - held)) - 1, 8 - held);
  word(0xFFD9);
  return out.slice(0, at);
}
