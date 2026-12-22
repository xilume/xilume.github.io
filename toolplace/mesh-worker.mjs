/* The maker's file, read off the main thread. A thin wrapper round mesh.mjs: it keeps one file at a time and answers with typed arrays.

   START     const worker = new Worker('/toolplace/mesh-worker.mjs', { type: 'module' });
   STOP      worker.terminate(). There is no cancel message: reading runs in one go. The browser takes the memory back some time after the end of the worker.
   NOTHING IS SENT ANYWHERE. This file and mesh.mjs make no network request.

   Every message to the worker carries `type` and an `id` of the page's choosing; every answer repeats that `id`. Messages are answered in the order
   in which they came.

   ---- MESSAGES IN ----
   { type: 'load', id, file, name, limits, points, flatAbove, unit, mount, quarter, working }
       file       a File or Blob (best: its size is checked before a byte is read), an ArrayBuffer or a typed array
       name       the file name; its extension names the formats that cannot be read and decides where the bytes leave a doubt
       limits     { bytes, triangles } set by the page for the device. The bytes are checked before anything is read, the triangles of a binary STL
                  before any is unpacked, those of the other formats while they are read. Default 80,000,000 and 1,500,000, also for a value that
                  is no number above zero.
       points     how many points to aim for, up to 200,000. Default 5000.
       flatAbove  above this many triangles the display normals are flat. Default 400000.
       unit, mount, quarter, working   as in 'place'. Leave them out and the engine proposes each one.
       Answers: 'file', 'mesh', 'points', with 'progress' many times before, between and after them. Or 'error', which can come after 'file'.
   { type: 'place', id, unit, mount, quarter, working }
       Any of the four; one that is left out keeps its value, null gives the choice back to the engine. After an 'error' all four are as before.
       unit       'mm' | 'cm' | 'm' | 'in' ('ft' and 'micron' also exist, for 3MF files that say so)
       mount      { face: i }       flat face i of the list in 'mesh'
                  { triangle: t }   the triangle that was clicked; its flat face, or the plane of that triangle on a curved place
                  { axis: '-z' }    that end of the file's box: '+x' '-x' '+y' '-y' '+z' '-z'
       quarter    0 to 3, turns of 90 degrees about the tool's z
       working    as in 'work', but in the frame that this message makes
       Answers: 'mesh', then 'points'. If a newer 'place' is already waiting, this one only answers 'superseded', and what it asked for is done together
       with the newer one. If a newer one arrives after 'mesh', the 'points' of this one do not come.
   { type: 'work', id, working }
       working    null              the far end of the tool, as the engine sees it
                  { face: i }       a flat face
                  { triangle: t, at: [x, y, z] }   what was clicked: its flat face, or a point at `at` (default: the middle of the triangle)
                  { kind: 'point', at: [x, y, z] }
                  { kind: 'edge', from: [x, y, z], to: [x, y, z] }
                  Places are in metres in the frame of the last 'mesh'. They stay on the part when it is turned, mounted on another face or given another unit.
       Answers: 'points' (the same points, with new flags).
   { type: 'ply', id, comment }
       Answers: 'ply' with the bytes of shape.ply in the site's layout. comment: the text after the word `comment` in the header.

   ---- MESSAGES OUT ----
   { type: 'progress', id, fraction, stage }      fraction 0 to 1 over the whole of 'load'; stage: read, weld, edges, shells, voxels, winding, faces, mesh, points
   { type: 'file', id, file }                      once per load. file: { format: 'stl' | 'obj' | '3mf', variant: 'binary' | 'ascii' | undefined, bytes,
                                                   triangles, skipped (no area, not finite, bad indices, or in the file twice), shells, closed, openEdges,
                                                   unit: { unit, sure, from: 'file' | 'size', longest: { mm, cm, m, in } }   longest side in mm under each reading;
                                                         sure is true only where no other unit gives a tool of 30 to 600 mm
                                                   winding: { changed, inverted, mixed } }
   { type: 'mesh', id, positions, normals, faceOf, triangles, flat, placement, unit, faces, mounts, numbers, working, ms }
       positions  Float32Array, 9 per triangle, tool frame, metres          (transferred)
       normals    Float32Array, 9 per triangle; creased at 34 degrees, or flat when `flat` is true
       faceOf     Int16Array, 1 per triangle: index of its flat face or -1. Triangle t is vertices 3t to 3t + 2, so a three.js
                  raycast's faceIndex is t and can be sent back as { triangle: t }.
       placement  { unit, metres (per file unit), mount, face (index or -1), quarter, matrix (16 numbers, file to tool, column by column),
                    size [x, y, z], bounds [[x, y, z], [x, y, z]], behind (share of the surface more than 0.5 mm behind the mount plane),
                    chosen: { unit, mount, working }   true where the page chose, false where the engine proposed }
       faces      the flat faces, at most 64, largest first: { index, area (m2), centre, normal (tool frame), size [long, short] (m),
                    facing ('+X' ... '-Z' of the file, or null), round, holes, circle: { holes, diameter, hole } | null }
       mounts     those that can be seen from outside, ranked as mount faces, best first: { mount, score, behind }. A first entry with { axis } means no
                  flat face will do.
       numbers    { format, triangles, skipped, shells, area (m2), size, bounds, closed, openEdges, volume (m3) | null, centre (of volume, tool frame) | null,
                    overlap, winding, behind }. overlap is true where bodies run into each other, false where none do, null where that is not known: the
                    surface is open or far too large to tell. volume and centre are null unless it is false.
       working    { kind: 'plane' | 'edge' | 'point', at [x, y, z], size [a, b] (plane and edge), normal, along (edge), face, auto }
   { type: 'points', id, n, positions, normals, flags, spacing, marked, working, ms }
       positions, normals   Float32Array, 3 per point, tool frame, from the mount outward; the mount face has points too       (transferred)
       flags      Uint8Array, 1 where the point is on the working part; marked is how many       (transferred)
       spacing    the least distance between two points, metres
   { type: 'ply', id, bytes }                      ArrayBuffer (transferred)
   { type: 'superseded', id }
   { type: 'error', id, error }                    error: { code, ...data }. After an error in 'load' no file is held.

   ---- ERROR CODES ----
   too-large            { bytes, limit, unpacked, format }       the file is larger than limits.bytes; with unpacked: true a 3MF that grows to more than
                                                                 8 times that, or to more than 200 times its own size
   unsupported          { format }                               not STL, OBJ or 3MF. format names what it is: step, iges, sldprt, f3d, glb, gltf, ply, fbx,
                                                                 dae, amf, 3ds, parasolid, acis, inventor, catia, prt, solidedge, jt, 3dm, skp, dwg, dxf,
                                                                 fcstd, scad, brep, off, vrml, x3d, usd, blend, max, c4d, maya, gcode, svg, pdf, zip, xml,
                                                                 jpg, png, gif, webp, bmp, tif, heic, avif, gz, 7z, rar, or the bare extension, or unknown
   truncated            { format, triangles, read }              the file ends before its triangles do. triangles: how many a binary STL promises, else null.
                                                                 In a 3MF a part of the ZIP is cut short, and there are no numbers
   broken               { format: '3mf', detail }                detail: zip, zip64, encrypted, method, inflate, checksum, inflate-missing, no-model, xml,
                                                                 transform, recursion
   numbers              { format, detail }                       the coordinates are of no use. detail: range (most triangles have corners that are not finite
                                                                 or beyond 1e12), comma (decimal points and decimal commas in one file)
   empty                { format, skipped }                      no triangle with an area
   too-many-triangles   { format, triangles, limit, atLeast }    triangles is exact for binary STL, else an estimate with atLeast read so far
   out-of-memory        {}                                       the browser refused the memory
   no-file              {}                                       'place', 'work' or 'ply' before a file is loaded
   bad-request          { detail }                               detail: file, unit, mount, working, type
   internal             { detail }                               anything else; a fault in this code, or a file that changed while it was read

   Units of everything that goes out: metres, in the tool frame (right-handed, origin at the centre of the mount face, +z away
   from the arm, x along the longer side before any quarter turn). */
import * as mesh from './mesh.mjs';

const TYPES = ['load', 'place', 'work', 'ply'], CHOICES = ['unit', 'mount', 'quarter', 'working'];
let model = null, placed = null, work = null, count = 5000;
let chosen = {};          /* what the page asked for. Picked places are kept in file numbers: in the tool frame they would stay behind when the tool is turned */
let newest = null, passed = {}, queue = Promise.resolve();          /* the last 'place' that came, and what those it overtook had asked for */
const pause = () => new Promise((r) => setTimeout(r, 0));          /* lets a waiting message in */
const now = () => performance.now();
const asks = (m) => { const o = {}; for (const k of CHOICES) if (m[k] !== undefined) o[k] = m[k]; return o; };
const moved = (pick, to) => { if (!pick) return null; const o = Object.assign({}, pick); for (const k of ['at', 'from', 'to']) if (o[k]) o[k] = to(o[k]); return o; };

function report(id, err) {
  const full = err instanceof RangeError && !/call stack/i.test(err.message);          /* an array that could not be made */
  postMessage({ type: 'error', id, error: err instanceof mesh.MeshError ? err.data : full ? { code: 'out-of-memory' } : { code: 'internal', detail: String((err && err.message) || err) } });
}
/* Nothing is kept before all of it has worked, so that a request that cannot be met does not spoil the next one. */
function sendMesh(id, m) {
  const t = now(), next = Object.assign({}, chosen, m), unit = mesh.proposeUnit(model), u = next.unit || unit.unit;
  const P = mesh.place(model, { unit: u, mount: next.mount, quarter: next.quarter });
  const W = mesh.working(model, P, m.working !== undefined ? m.working : moved(chosen.working, (p) => mesh.toTool(P, p)));
  if (m.working !== undefined) next.working = moved(m.working, (p) => mesh.toFile(P, p));
  const d = mesh.display(model, P), faces = mesh.faces(model, P), mounts = mesh.proposeMount(model, u).map((x) => ({ mount: x.mount, score: x.score, behind: x.behind }));
  chosen = next; placed = P; work = W;
  postMessage({ type: 'mesh', id, positions: d.positions, normals: d.normals, faceOf: d.faceOf, triangles: d.triangles, flat: d.flat,
    placement: { unit: P.unit, metres: P.metres, mount: P.mount, face: P.face, quarter: P.quarter, matrix: P.matrix, size: P.size, bounds: P.bounds, behind: P.behind,
      chosen: { unit: !!next.unit, mount: !!next.mount, working: !!next.working } },
    unit, faces, mounts, numbers: mesh.numbers(model, P), working: W, ms: now() - t }, [d.positions.buffer, d.normals.buffer, d.faceOf.buffer]);
}
function sendPoints(id) {
  const t = now(), p = mesh.points(model, placed, work, { count });
  postMessage({ type: 'points', id, n: p.n, positions: p.positions, normals: p.normals, flags: p.flags, spacing: p.spacing, marked: p.marked, working: work, ms: now() - t }, [p.positions.buffer, p.normals.buffer, p.flags.buffer]);
}

async function load(id, m) {
  model = placed = work = null; chosen = {}; passed = {}; count = m.points;
  let last = -Infinity;
  const tick = (fraction, stage) => { const t = now(); if (t - last > 40 || fraction >= 1) { last = t; postMessage({ type: 'progress', id, fraction, stage }); } };
  tick(0, 'read');
  const limits = mesh.limitsFrom(m.limits);
  let bytes = m.file;
  if (bytes && typeof bytes.arrayBuffer === 'function') {
    if (bytes.size > limits.bytes) throw new mesh.MeshError('too-large', { bytes: bytes.size, limit: limits.bytes });
    bytes = await bytes.arrayBuffer();
  }
  if (!(bytes instanceof ArrayBuffer) && !ArrayBuffer.isView(bytes)) throw new mesh.MeshError('bad-request', { detail: 'file' });
  const data = new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength);
  model = await mesh.load(data, { name: m.name || '', limits, flatAbove: m.flatAbove, onProgress: (f, stage) => tick(f * 0.86, stage) });
  postMessage({ type: 'file', id, file: { format: model.format, variant: model.variant, bytes: model.bytes, triangles: model.T, skipped: model.skipped, shells: model.shells, closed: model.closed, openEdges: model.openEdges, unit: mesh.proposeUnit(model), winding: model.winding } });
  tick(0.88, 'mesh'); sendMesh(id, asks(m));
  tick(0.93, 'points'); await pause(); sendPoints(id);
  tick(1, 'points');
}

async function handle(m) {
  const { id, type } = m;
  try {
    if (!TYPES.includes(type)) throw new mesh.MeshError('bad-request', { detail: 'type' });
    if (type === 'load') { await load(id, m); return; }
    if (!model) throw new mesh.MeshError('no-file');
    if (type === 'place') {
      await pause();
      const all = Object.assign(passed, asks(m));
      if (newest !== m) { postMessage({ type: 'superseded', id }); return; }
      passed = {};
      sendMesh(id, all);
      await pause();
      if (newest === m) sendPoints(id);          /* else the points of the newer placement will follow */
    } else if (type === 'work') {
      const pick = m.working || null, W = mesh.working(model, placed, pick);
      chosen.working = moved(pick, (p) => mesh.toFile(placed, p)); work = W;
      sendPoints(id);
    } else {
      const out = mesh.ply(mesh.points(model, placed, work, { count }), m.comment || undefined);
      postMessage({ type: 'ply', id, bytes: out.buffer }, [out.buffer]);
    }
  } catch (err) {
    if (type === 'load') model = placed = work = null;
    report(id, err);
  }
}
self.onmessage = (e) => {
  const m = e.data || {};
  if (m.type === 'place') newest = m;
  queue = queue.then(() => handle(m));
};
