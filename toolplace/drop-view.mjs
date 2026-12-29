/* The maker's part on its tool module, standing on the sheet of A4 as every electric tool in the shop: what drop.mjs gives to model-view.mjs.
   The module is the one of the home stage (stage/geo.mjs). Its height is drawn and never lettered. Nothing here asks the network for anything. */
import * as THREE from '../vendor/three/three.module.min.mjs';
import * as GEO from '../stage/geo.mjs';
import { materials } from '../stage/rig.mjs';

const MODULE = 0.0195, STANDS = 0.3;          /* metres. A tool that is longer than STANDS lies on the sheet, as on the covers */

/* The screwdriver of the shop as a binary STL in millimetres, so that the example goes the same way as a maker's file. */
export function example() {
  const M = materials(), g = GEO.buildDriver(M), out = [], v = new THREE.Vector3();
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh || o.name === 'mate' || o.name === 'index' || o.material === M.module) return;          /* the module is not the maker's part */
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); out.push(v.x * 1000, v.y * 1000, v.z * 1000); }
  });
  const T = out.length / 9, buf = new ArrayBuffer(84 + T * 50), d = new DataView(buf);
  d.setUint32(80, T, true);
  for (let t = 0; t < T; t++) for (let k = 0; k < 9; k++) d.setFloat32(84 + t * 50 + 12 + k * 4, out[t * 9 + k], true);
  return buf;
}

/* d: { positions, normals (9 numbers per triangle, metres, the tool's frame: z away from the arm), bounds, closed } from mesh-worker.mjs.
   Gives a THREE.Group in metres, y up, the paper in y = 0 */
export function stand(d) {
  const M = materials(), tool = new THREE.Group(), part = new THREE.BufferGeometry();
  part.setAttribute('position', new THREE.BufferAttribute(d.positions, 3)); part.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3));
  const mesh = new THREE.Mesh(part, new THREE.MeshPhysicalMaterial({ color: 0xdfe4ea, roughness: 0.36, clearcoat: 0.4, clearcoatRoughness: 0.3, side: d.closed ? THREE.FrontSide : THREE.DoubleSide }));
  mesh.position.z = MODULE; tool.add(GEO.buildModule(M), mesh);
  const long = d.bounds[1][2] + MODULE > STANDS;
  if (long) tool.rotation.set(0, Math.PI / 2, 0); else tool.rotation.set(-Math.PI / 2, 0, 0);
  const out = new THREE.Group(); out.add(tool); out.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(out, true), mid = box.getCenter(new THREE.Vector3());
  out.position.set(long ? -mid.x : 0, -box.min.y, long ? -mid.z : 0);          /* a standing tool has its module in the middle of the sheet */
  const table = new THREE.Group(); table.add(out); table.updateMatrixWorld(true);
  return table;
}
