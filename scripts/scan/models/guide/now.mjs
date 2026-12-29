/* Three pictures for the Company page: one screwdriver, held by a hand, by one robot arm and by another arm.
   The tool, the wood, the camera and the light are the same in all three, to the pixel. Only what holds the tool changes.
   Orange is what somebody has to make for this one pair of tool and arm: bracket, adapter, cable, plug. In the picture with the hand nothing is orange.
   Frame: millimetres, x to the right, y up, z towards the viewer. The bit stands upright on the second screw of the wood. */
import { THREE, group, basis, PI, RAD, V3 } from './kit.mjs';
import * as P from './parts.mjs';
import * as B from './bench.mjs';

export const SIZE = [1280, 1600];          /* portrait 4:5. Phones show the lower square of it */
export const RAYS = 1024;          /* for every pixel: with fewer there is grain on the cloth and on the paint in the shade */
export const VIEW = { at: [-6, 168, 0], away: 1.12, above: 13, aside: 10, lens: 22 };
const SWING = 24 * RAD;          /* the grip points to the left and this much towards the viewer */

/* adds wood and screwdriver to a scene and gives back the tool. tool.userData.to(p): a point of the tool, [x, y, z] in its own frame, in the frame of the scene.
   In the tool's own frame z runs along the axis from the rear end (0) to the tip of the bit, the grip points to -y, the label is on the side -x */
export function tool(s) {
  const w = B.work(); w.rotation.y = -8 * RAD; w.position.set(16, 0, 0); s.put(w); w.updateMatrixWorld(true);
  const tip = V3(...w.userData.at[1]).applyMatrix4(w.matrix), t = P.handTool(), box = new THREE.Box3().setFromObject(t, true), c = Math.cos(SWING), n = Math.sin(SWING);
  basis(t, [-n, 0, -c], [c, 0, -n], [0, -1, 0]); t.position.set(tip.x, tip.y + box.max.z, tip.z); s.put(t); t.updateMatrix();
  t.userData.to = (p) => V3(...p).applyMatrix4(t.matrix).toArray(); t.userData.long = box.max.z;
  return t;
}
