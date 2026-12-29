/* The studio in which every product is photographed: a sheet of A4 on a light ground, one camera, one light (SCENE and SKY in toolplace/model-view.mjs).
     const s = new Studio();  s.model(tool);                      a THREE.Object3D in metres, y up, standing on y = 0
     await s.picture({ size: 1000, turn: 0, samples: 1024 });     draws on s.canvas; turn: degrees the tool and its sheet are turned
   Used by cover.mjs for the shop and by room.mjs for people who draw models, so both see the same light. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { SCENE, SKY, DAY, CURVE, before, eye, farther, leaf } from '/toolplace/model-view.mjs';
import { Tracer } from './trace.mjs';
export { farther };

/* the paper; `white` is how much light it gives back */
export function sheet(white = SCENE.paper, lift) {
  const m = new THREE.Mesh(leaf(lift), new THREE.MeshStandardMaterial({ color: new THREE.Color(white, white, white), roughness: 1, side: THREE.DoubleSide })); m.name = 'sheet'; m.position.y = -0.00002; return m;
}

const SHOW = `precision highp float; uniform sampler2D map; uniform float gain; out vec4 px; ${CURVE} float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main(){ vec4 s = texelFetch(map, ivec2(gl_FragCoord.xy), 0); px = vec4(curve(s.rgb / s.a * gain) + (h(gl_FragCoord.xy) - .5) / 255., 1.); }`;
const pause = () => new Promise((k) => setTimeout(k, 0));

export class Studio {
  constructor() {
    const r = this.r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); r.setPixelRatio(1); this.canvas = r.domElement; this.tracer = new Tracer(r, SKY);
    this.show = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, uniforms: { map: { value: null }, gain: { value: 1 } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: SHOW });
    this.flat = new THREE.Scene(); this.flat.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.show)); this.flat.children[0].frustumCulled = false; this.none = new THREE.Camera();
    /* paper and ground come out exactly as light as they should be, whatever the lamp gives: worked out first, then measured on an empty sheet */
    const e = this.tracer.daylight(), want = [16, 8, 0].map((s) => before((SCENE.ground >> s) & 255)), S = 64, px = new Float32Array(S * S * 4); this.gain = before(SCENE.paperShown) / (SCENE.paper * e[1] / Math.PI); this.ground = want.map((w, i) => w / this.gain / (e[i] / Math.PI));
    if (e.some((v, i) => Math.abs((DAY.room[i] + DAY.key[i] * DAY.up) / v - 1) > 0.01)) console.error('DAY in toolplace/model-view.mjs no longer fits SKY: the room gives ' + e.map((v) => v.toFixed(4)));
    this.model(new THREE.Group());
    for (let k = 0; k < 2; k++) {
      const t = this.tracer.picture({ size: S, camera: eye(), turn: SCENE.turn, ground: this.ground, samples: 512 }); r.readRenderTargetPixels(t, 0, 0, S, S, px); t.dispose(); const mean = (x0, x1, y0, y1) => { const m = [0, 0, 0, 0]; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let c = 0; c < 4; c++) m[c] += px[(y * S + x) * 4 + c]; return m.slice(0, 3).map((v) => v / m[3]); };
      this.gain = before(SCENE.paperShown) / mean(28, 36, 22, 28)[1]; const sky = mean(4, 60, 50, 62); this.ground = this.ground.map((g, i) => g * want[i] / (sky[i] * this.gain));
    }
  }
  model(tool) { const g = new THREE.Group(); g.add(tool, sheet()); this.tracer.model(g); g.remove(tool); }
  async picture({ size = 1000, turn = 0, view = {}, samples = 1024 } = {}) {
    let t = null; const step = 32; for (let from = 0; from < samples; from += step) { t = this.tracer.picture({ size, camera: eye(view), turn: SCENE.turn + turn, ground: this.ground, samples: Math.min(step, samples - from), from, target: t }); this.r.getContext().flush(); await pause(); }
    if (this.canvas.width !== size) this.r.setSize(size, size, false);
    this.show.uniforms.map.value = t.texture; this.show.uniforms.gain.value = this.gain; this.r.setRenderTarget(null); this.r.render(this.flat, this.none); t.dispose(); return this.canvas;
  }
}
