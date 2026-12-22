/* The maker's file, read off the main thread. A thin wrapper round mesh.mjs: it keeps one file at a time and answers with typed arrays.

   START     const worker = new Worker('/toolplace/mesh-worker.mjs', { type: 'module' });
   STOP      worker.terminate(). There is no cancel message: reading runs in one go, and ending the worker frees its memory at once.
   NOTHING IS SENT ANYWHERE. This file and mesh.mjs make no network request.

   Every message to the worker carries `type` and an `id` of the page's choosing; every answer repeats that `id`.

   ---- MESSAGES IN ----
   { type: 'load', id, file, name, limits, points, flatAbove, unit, mount, quarter, working }
       file       a File or Blob (best: its size is checked before a byte is read), an ArrayBuffer or a Uint8Array
       name       the file name; only its extension is used, to name formats that cannot be read
       limits     { bytes, triangles } set by the page for the device. Checked before memory is taken: bytes on the file size,
                  triangles on the count in a binary STL header and while reading the other formats. Default 80,000,000 and 1,500,000.
       points     how many points to aim for. Default 5000.
       flatAbove  above this many triangles the display normals are flat. Default 400000.
       unit, mount, quarter, working   as in 'place'. Leave them out and the engine proposes each one.
       Answers: 'progress' many times, then 'file', 'mesh', 'points'. Or 'error'.
   { type: 'place', id, unit, mount, quarter, working }
       Any of the four; one that is left out keeps its value, null gives the choice back to the engine.
       unit       'mm' | 'cm' | 'm' | 'in' ('ft' and 'micron' also exist, for 3MF files that say so)
       mount      { face: i }       flat face i of the list in 'mesh'
                  { triangle: t }   the triangle that was clicked; its flat face, or the plane of that triangle on a curved place
                  { axis: '-z' }    that end of the file's box: '+x' '-x' '+y' '-y' '+z' '-z'
       quarter    0 to 3, turns of 90 degrees about the tool's z
       working    as in 'work'
       Answers: 'mesh', then 'points'. If a newer 'place' is already waiting, this one answers 'superseded' and does no work.
   { type: 'work', id, working }
       working    null              the far end of the tool, as the engine sees it
                  { face: i }       a flat face
                  { triangle: t, at: [x, y, z] }   what was clicked: its flat face, or a point at `at` (default: the middle of the triangle)
                  { kind: 'point', at: [x, y, z] }
                  { kind: 'edge', from: [x, y, z], to: [x, y, z] }
       Answers: 'points' (the same points, with new flags).
   { type: 'ply', id, comment }
       Answers: 'ply' with the bytes of shape.ply in the site's layout. comment: the text after the word `comment` in the header.

   ---- MESSAGES OUT ----
   { type: 'progress', id, fraction, stage }      fraction 0 to 1 over the whole of 'load'; stage: read, weld, edges, shells, voxels, winding, faces, mesh, points
   { type: 'file', id, file }                      once per load. file: { format: 'stl' | 'obj' | '3mf', variant: 'binary' | 'ascii' | undefined, bytes,
                                                   triangles, skipped (zero area, not finite, or bad indices), shells, closed, openEdges,
                                                   unit: { unit, sure, from: 'file' | 'size', longest: { mm, cm, m, in } }   longest side in mm under each reading
                                                   winding: { changed, inverted, mixed } }
   { type: 'mesh', id, positions, normals, faceOf, triangles, flat, placement, unit, faces, mounts, numbers, working, ms }
       positions  Float32Array, 9 per triangle, tool frame, metres          (transferred)
       normals    Float32Array, 9 per triangle; creased at 34 degrees, or flat when `flat` is true
       faceOf     Int16Array, 1 per triangle: index of its flat face or -1. Triangle t is vertices 3t to 3t + 2, so a three.js
                  raycast's faceIndex is t and can be sent back as { triangle: t }.
       placement  { unit, metres (per file unit), mount, face (index or -1), quarter, matrix (16 numbers, file to tool, column by column),
                    size [x, y, z], bounds [[x, y, z], [x, y, z]], behind (share of the surface more than 0.5 mm behind the mount plane),
                    chosen: { unit, mount, working }   true where the page chose, false where the engine proposed }
       faces      up to 12 flat faces, largest first: { index, area (m2), centre, normal (tool frame), size [long, short] (m),
                    facing ('+X' ... '-Z' of the file, or null), round, holes, circle: { holes, diameter, hole } | null }
       mounts     the faces ranked as mount faces, best first: { mount, score, behind }. A first entry with { axis } means no flat face will do.
       numbers    { format, triangles, skipped, shells, area (m2), size, bounds, closed, openEdges, volume (m3) | null,
                    centre (of volume, tool frame) | null, overlap (true: solids run into each other and the volume counts the shared
                    part twice; null: not known), winding, behind }
       working    { kind: 'plane' | 'edge' | 'point', at [x, y, z], size [a, b] (plane and edge), normal, along (edge), face, auto }
   { type: 'points', id, n, positions, normals, flags, spacing, marked, working, ms }
       positions, normals   Float32Array, 3 per point, tool frame, from the mount outward       (transferred)
       flags      Uint8Array, 1 where the point is on the working part; marked is how many
       spacing    the least distance between two points, metres
   { type: 'ply', id, bytes }                      ArrayBuffer (transferred)
   { type: 'superseded', id }
   { type: 'error', id, error }                    error: { code, ...data }. After an error in 'load' no file is held.

   ---- ERROR CODES ----
   too-large            { bytes, limit }                         the file is larger than limits.bytes (also a 3MF that unpacks to more than 8 times that)
   unsupported          { format }                               not STL, OBJ or 3MF. format names what it is: step, iges, sldprt, f3d, glb, gltf, ply, fbx,
                                                                 dae, amf, 3ds, parasolid, acis, inventor, catia, prt, solidedge, jt, 3dm, skp, dwg, dxf,
                                                                 fcstd, scad, brep, off, vrml, x3d, usd, blend, max, c4d, maya, gcode, svg, pdf, zip, xml,
                                                                 or the bare extension, or unknown
   truncated            { format, triangles, read }              the file ends before its triangles do
   broken               { format, detail }                       detail: zip, zip64, encrypted, method, inflate, checksum, inflate-missing, no-model, recursion
   empty                { format, skipped }                      no triangle with an area
   too-many-triangles   { format, triangles, limit, atLeast }    triangles is exact for binary STL, else an estimate with atLeast read so far
   out-of-memory        {}                                       the browser refused the memory
   no-file              {}                                       'place', 'work' or 'ply' before a file is loaded
   bad-request          { detail }                               detail: unit, mount, working, type
   internal             { detail }                               anything else; a fault in this code

   Units of everything that goes out: metres, in the tool frame (right-handed, origin at the centre of the mount face, +z away
   from the arm, x along the longer side before any quarter turn). */
import * as mesh from './mesh.mjs';

let model = null, placed = null, work = null, target = 5000;
const chosen = { unit: null, mount: null, quarter: 0, working: null };
let newest = 0, queue = Promise.resolve();
const pause = () => new Promise((r) => setTimeout(r, 0));          /* lets a waiting message in */
const now = () => performance.now();

function report(id, err) {
  const error = err instanceof mesh.MeshError ? err.data : err instanceof RangeError ? { code: 'out-of-memory' } : { code: 'internal', detail: String((err && err.message) || err) };
  postMessage({ type: 'error', id, error });
}
function take(m) {
  for (const k of ['unit', 'mount', 'quarter', 'working']) if (k in m && m[k] !== undefined) chosen[k] = k === 'quarter' ? (m[k] | 0) : m[k];
}
function sendMesh(id) {
  const t = now(), unit = mesh.proposeUnit(model), u = chosen.unit || unit.unit;
  placed = mesh.place(model, { unit: u, mount: chosen.mount || undefined, quarter: chosen.quarter });
  work = mesh.working(model, placed, chosen.working);
  const d = mesh.display(model, placed);
  postMessage({ type: 'mesh', id, positions: d.positions, normals: d.normals, faceOf: d.faceOf, triangles: d.triangles, flat: d.flat,
    placement: { unit: placed.unit, metres: placed.metres, mount: placed.mount, face: placed.face, quarter: placed.quarter, matrix: placed.matrix, size: placed.size, bounds: placed.bounds, behind: placed.behind,
      chosen: { unit: !!chosen.unit, mount: !!chosen.mount, working: !!chosen.working } },
    unit, faces: mesh.faces(model, placed), mounts: mesh.proposeMount(model, u).map((m) => ({ mount: m.mount, score: m.score, behind: m.behind })),
    numbers: mesh.numbers(model, placed), working: work, ms: now() - t }, [d.positions.buffer, d.normals.buffer, d.faceOf.buffer]);
}
function sendPoints(id) {
  const t = now(), p = mesh.points(model, placed, work, { count: target });
  model.last = p;
  postMessage({ type: 'points', id, n: p.n, positions: p.positions.slice(), normals: p.normals.slice(), flags: p.flags.slice(), spacing: p.spacing, marked: p.marked, working: work, ms: now() - t });
}

async function handle(m) {
  const id = m.id;
  try {
    if (m.type === 'load') {
      model = placed = work = null;
      Object.assign(chosen, { unit: null, mount: null, quarter: 0, working: null });
      take(m); target = m.points || 5000;
      const limits = Object.assign({}, mesh.LIMITS, m.limits);
      let last = 0;
      const tick = (fraction, stage) => { const t = now(); if (t - last > 40 || fraction >= 1) { last = t; postMessage({ type: 'progress', id, fraction, stage }); } };
      let bytes = m.file;
      if (bytes && typeof bytes.arrayBuffer === 'function') {
        if (bytes.size > limits.bytes) throw new mesh.MeshError('too-large', { bytes: bytes.size, limit: limits.bytes });
        bytes = await bytes.arrayBuffer();
      }
      if (!(bytes instanceof ArrayBuffer) && !ArrayBuffer.isView(bytes)) throw new mesh.MeshError('bad-request', { detail: 'file' });
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength);
      tick(0, 'read');
      model = await mesh.load(data, { name: m.name || '', limits, flatAbove: m.flatAbove, onProgress: (f, stage) => tick(f * 0.86, stage) });
      bytes = null;
      postMessage({ type: 'file', id, file: { format: model.format, variant: model.variant, bytes: model.bytes, triangles: model.T, skipped: model.skipped, shells: model.shells, closed: model.closed, openEdges: model.openEdges, unit: mesh.proposeUnit(model), winding: model.winding } });
      tick(0.88, 'mesh'); sendMesh(id);
      tick(0.93, 'points'); await pause(); sendPoints(id);
      postMessage({ type: 'progress', id, fraction: 1, stage: 'points' });
      return;
    }
    if (!model) throw new mesh.MeshError('no-file');
    if (m.type === 'place') {
      await pause();
      if (newest !== id) { postMessage({ type: 'superseded', id }); return; }
      take(m);
      sendMesh(id);
      await pause();
      if (newest !== id) return;          /* the points of the newer placement will follow */
      sendPoints(id);
    } else if (m.type === 'work') {
      chosen.working = m.working || null;
      work = mesh.working(model, placed, chosen.working);
      sendPoints(id);
    } else if (m.type === 'ply') {
      const p = model.last || mesh.points(model, placed, work, { count: target }), out = mesh.ply(p, m.comment || undefined);
      postMessage({ type: 'ply', id, bytes: out.buffer }, [out.buffer]);
    } else throw new mesh.MeshError('bad-request', { detail: 'type' });
  } catch (err) {
    if (m.type === 'load') model = placed = work = null;
    report(id, err);
  }
}
self.onmessage = (e) => {
  const m = e.data || {};
  if (m.type === 'place') newest = m.id;
  queue = queue.then(() => handle(m));
};
