/* Writes one video track into an MP4 file: what WebCodecs gives out, wrapped the way phones wrap it.
   mux({ codec: 'avc1' | 'hvc1', width, height, timescale, description, rotate, samples: [{ data, key, pts, duration }] })
   description: the avcC or hvcC bytes. pts and duration in ticks of the timescale, samples in decoding order.
   rotate: 0, 90, 180, 270, clockwise. Phones store an upright video lying down and only note here how to turn it. */
const te = new TextEncoder();
const u32 = (...v) => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((n, i) => d.setUint32(i * 4, n >>> 0)); return b; };
const u16 = (...v) => { const b = new Uint8Array(v.length * 2), d = new DataView(b.buffer); v.forEach((n, i) => d.setUint16(i * 2, n & 65535)); return b; };
const u8 = (...v) => new Uint8Array(v);
const str = (s) => te.encode(s);
function join(parts) {
  let n = 0; for (const p of parts) n += p.length;
  const out = new Uint8Array(n); n = 0;
  for (const p of parts) { out.set(p, n); n += p.length; }
  return out;
}
const box = (type, ...parts) => { const b = join(parts); return join([u32(b.length + 8), str(type), b]); };
const full = (type, version, flags, ...parts) => box(type, u8(version, flags >> 16 & 255, flags >> 8 & 255, flags & 255), ...parts);
/* runs of equal values: [[count, value], ...] */
const runs = (list) => { const r = []; for (const v of list) if (r.length && r[r.length - 1][1] === v) r[r.length - 1][0]++; else r.push([1, v]); return r; };

export function mux({ codec = 'avc1', width, height, timescale, description, rotate = 0, samples }) {
  const total = samples.reduce((n, s) => n + s.duration, 0);
  /* decoding times follow one another; where frames are reordered the difference to the display time goes into ctts */
  let dts = 0; const off = samples.map((s) => { const o = s.pts - dts; dts += s.duration; return o; }), shift = Math.max(0, -Math.min(...off)), cts = off.map((o) => o + shift);
  const f = 65536, W = 1 << 30, wide = width * f, high = height * f;
  const M = { 0: [f, 0, 0, 0, f, 0, 0, 0, W], 90: [0, f, 0, -f, 0, 0, high, 0, W], 180: [-f, 0, 0, 0, -f, 0, wide, high, W], 270: [0, -f, 0, f, 0, 0, 0, wide, W] }[rotate];
  const unity = [f, 0, 0, 0, f, 0, 0, 0, W];
  const entry = box(codec, u8(0, 0, 0, 0, 0, 0), u16(1), u16(0, 0), u32(0, 0, 0), u16(width, height), u32(72 * f, 72 * f, 0), u16(1), new Uint8Array(32), u16(24, 0xffff),
    box(codec === 'hvc1' ? 'hvcC' : 'avcC', description), box('colr', str('nclx'), u16(1, 1, 1), u8(0)));
  const keys = samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean);
  const tables = (at) => box('stbl',
    full('stsd', 0, 0, u32(1), entry),
    ((r) => full('stts', 0, 0, u32(r.length), ...r.map((x) => u32(...x))))(runs(samples.map((s) => s.duration))),
    ...(cts.some((c) => c !== cts[0]) || cts[0] ? [((r) => full('ctts', 0, 0, u32(r.length), ...r.map((x) => u32(...x))))(runs(cts))] : []),
    full('stss', 0, 0, u32(keys.length), u32(...keys)),
    full('stsc', 0, 0, u32(1), u32(1, samples.length, 1)),
    full('stsz', 0, 0, u32(0, samples.length), u32(...samples.map((s) => s.data.length))),
    full('stco', 0, 0, u32(1), u32(at)));
  const moov = (at) => box('moov',
    full('mvhd', 0, 0, u32(0, 0, timescale, total, f), u16(0x100, 0), u32(0, 0), u32(...unity), new Uint8Array(24), u32(2)),
    box('trak',
      full('tkhd', 0, 3, u32(0, 0, 1, 0, total, 0, 0), u16(0, 0, 0, 0), u32(...M), u32(wide, high)),
      ...(shift ? [box('edts', full('elst', 0, 0, u32(1, total, shift, f)))] : []),
      box('mdia',
        full('mdhd', 0, 0, u32(0, 0, timescale, total), u16(0x55c4, 0)),
        full('hdlr', 0, 0, u32(0), str('vide'), u32(0, 0, 0), str('VideoHandler\0')),
        box('minf', full('vmhd', 0, 1, u16(0, 0, 0, 0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), tables(at)))));
  const head = box('ftyp', str('mp42'), u32(0), str('mp42'), str('isom'), str(codec === 'hvc1' ? 'hvc1' : 'avc1'));
  const at = head.length + moov(0).length + 8, body = samples.reduce((n, s) => n + s.data.length, 0);
  return new Blob([head, moov(at), u32(body + 8), str('mdat'), ...samples.map((s) => s.data)], { type: 'video/mp4' });
}
