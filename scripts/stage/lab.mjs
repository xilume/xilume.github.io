/* Room 2, "lab": four vials in a block get their dose of a pink liquid from a pipette. Around them stand a beaker, a bottle, a wash bottle, a tray with caps and a balance.

     import { build } from './lab.mjs';
     const lab = build(THREE, M, F); scene.add(lab.root);        M: materials() of materials.mjs, F: the module film.mjs
     lab.set(F.world(t).lab);                                    the state at second t, for example { beaker: 0.5, tip: 1, vials: [0, 0, 0, 0], drop: null }

   build() gives { root, set, still, tip, colour, rays }:
     set(state)    beaker: 1 is full; at 0 it has given away what the four vials get, the same volume
                   tip: how much of that the tip of the pipette still carries, 0..1
                   vials: one share for each vial. 0: clear liquid up to F.VIALS.fill[0], 1: evenly pink up to F.VIALS.fill[1]. Between them the liquid rises,
                   and each of four drops sends a ring over the surface
                   even: one share for each vial: how far the colour in it has sunk and spread. Without it: the same as vials
                   drop: null, or { i, y }: a drop over vial i, its upper end at the height y. Between two drops the next one grows at the end of the tip
     still         a state for a still picture
     colour        the pink, for the pipette of tools.mjs: T.set('pipette', { liquid: 0.5, colour: lab.colour })
     tip           the liquid in the tip as a mesh, for a pipette that shows none of its own: pipette.add(lab.tip). It has the frame of a tool: origin on the mount face, +z to the working end
     rays          { value: 1 }: how many rays a pixel of the glass gets. 0: one to three, enough for small pixels, and light for a slow machine. 1: up to 16, the more the wider a pixel is
                   on the glass. 8: up to 16 on small pixels as well, for a still picture. player.mjs sets one of these three

   Metres, in the frame of the room: origin on the worktop in the middle of the work place, +x to the viewer's right, +y up, +z towards the viewer. F.VIALS gives place and size.
   The shaders and the lists of corners count in millimetres.

   The glass is one mesh. Its shader follows every ray through wall, lip, foot and liquid. What goes straight through shows what the picture already holds there, so the glass must be
   drawn after all solid things: renderOrder 6. What is bent sees the light of the room, the lamps, the block and the worktop, as the scene and `room` in materials.mjs describe them. */

const DYE = [0.0040, 0.230, 0.046], COLOUR = 0xe6128c;          /* DYE: how much red, green and blue the pink liquid takes away per millimetre; COLOUR: the same pink for drop, tip and pipette */
const N = 6, STEPS = 10;          /* N bodies of glass: 0 to 3 the vials, 4 the beaker, 5 the bottle. STEPS across one body in lens() */

/* ======== the shaders. Millimetres, from the middle of the foot of each body. gT: place of the room in the scene, in metres; gP: place on the case of a glass; gA: place of the body
   in the room; gN: its number. A way of 1e5 along a ray means that the ray meets nothing */
const HEAD = /* glsl */`
flat varying vec3 gT; varying vec3 gP; uniform vec4 bA[${N}], bB[${N}], bC[${N}], bD[${N}], nest; uniform vec3 dye;
float R, H, W, B, K, P, pit, L, conc, dose, spout, neck, tall, I; vec3 lampP, lampN, lampC, keyN, keyC, work; int mine;
/* the numbers of body i, see BODY below. R: outer radius, H: height, W: thickness of the wall, B: height of the inner bottom, K: radius of the round foot, P: radius of the lip,
   pit: how deep it stands in the block, L: level of the liquid, conc: how strong its colour is, dose: 0..1 of its dose, spout: how far the lip is drawn out, neck: radius of the neck,
   tall: height of the shoulder, I: inner radius */
void body(int i) { vec4 a = bB[i], b = bC[i], c = bD[i]; R = bA[i].w; H = a.x; W = a.y; B = a.z; K = a.w; P = b.x; pit = b.y; L = b.z; conc = b.w; dose = c.x; spout = c.y; neck = c.z; tall = c.w; I = R - W; }
float low(float a, float b, float x) { return 1. - smoothstep(a, b, x); }
/* work light: the spot light nearest to the block; key light: the strongest directional light */
void lamps() {
  mat3 v = transpose(mat3(viewMatrix)); lampC = keyC = work = vec3(0.); lampP = keyN = vec3(0., 1e4, 0.); lampN = vec3(0., -1., 0.);
  #if NUM_SPOT_LIGHTS > 0
    float best = 1e9; for (int i = 0; i < NUM_SPOT_LIGHTS; i++) { vec3 q = (v*spotLights[i].position + cameraPosition - gT)*1e3; float d = distance(q.xz, nest.xy) + q.y; if (d < best) { best = d; mine = i; lampP = q; lampN = -normalize(v*spotLights[i].direction); lampC = spotLights[i].color; } }
  #endif
  #if NUM_DIR_LIGHTS > 0
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) if (directionalLights[i].color.g > keyC.g) { keyC = directionalLights[i].color; keyN = v*directionalLights[i].direction; }
  #endif
}
/* what all lamps give a level place at q; work: the share of the work light */
vec3 lit(vec3 q) {
  vec3 c = keyC*keyN.y, u = viewMatrix[1].xyz;
  #if NUM_SPOT_LIGHTS > 0
    q = (viewMatrix*vec4(q*.001 + gT, 1.)).xyz; IncidentLight l; for (int i = 0; i < NUM_SPOT_LIGHTS; i++) { getSpotLightInfo(spotLights[i], q, l); vec3 k = l.color*max(dot(l.direction, u), 0.); c += k; if (i == mine) work = k; }
  #endif
  return c; }
#ifdef ENVMAP_TYPE_PMREM
  vec3 env(vec3 D, float r) { return textureLod(envMap, envMapRotation*D, roughnessToMip(r)).rgb*envMapIntensity; }
#else
  #define envMapIntensity 1.
  vec3 env(vec3 D, float r) { return vec3(.1); }
#endif`;

const TRACE = HEAD + /* glsl */`
flat varying vec4 gA; flat varying float gN; uniform sampler2D tInk; uniform float rays; uniform mat4 projectionMatrix; uniform vec4 mtKey, mtBench, mtBenchL, mtBenchG; uniform vec3 mtKeyE; vec3 sky, top, foot; vec4 through; vec2 C; float ringT, ringA, inkL;
/* dark grains of the stone, as they look through glass */
float grain(vec2 u, float r) { u /= 3.; vec2 i = floor(u); vec3 h = fract(sin(vec3(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)), dot(i, vec2(419.2, 371.9))))*43758.5); h.z *= h.z; return 1. - .27*low(.22*h.z - .03, .34*h.z, length(u - i - .3 - .4*h.xy))*low(.1, .5, r); }
/* what is seen from p in the direction D: room, work light, block, worktop, and a strip 42 mm high at the back edge of the worktop, which only this shader knows. r: how blurred.
   lamps: with the light of the lamps on the worktop; mirror images are calmer without it */
vec3 see(vec3 p, vec3 D, float r, bool lamps) {
  vec3 c = env(D, r), w = vec3(D.x, abs(D.y), D.z), q; vec2 b; float s = 700.*max(r - .05, 0.), z = 25. + s*1.3, t = dot(lampP - p, lampN)/min(dot(D, lampN), -1e-3), d = length(p + D*t - lampP); bool deep = p.y < pit + .05;
  if (t > 0.) c += lampC*(low(z*.92 - s, z*1.08, d)*625./(z*z) + .06*exp(-d*d/2600.));
  if (D.y > -.004 && !deep) return c;
  t = deep ? 0. : max(p.y + gA.y - bA[0].y - 2., 0.)/-D.y; q = p + D*t; b = abs(q.xz + gA.xz - nest.xy) - nest.zw;
  if (deep || max(b.x, b.y) < 0.) return (deep ? foot : vec3(1.))*min(env(w, .4)*.7 + (lamps ? lit(q + gA.xyz)*.05 : vec3(0.)), .76)*mix(.6, 1., smoothstep(0., 9., t));
  q = p - D*(p.y + gA.y)/D.y; b = abs((q.xz + gA.xz)*.001 + gT.xz - mtBench.xy) - mtBench.zw;
  if (max(b.x, b.y) < 0.) return min(mtBenchL.rgb + (lamps ? top*lit(q + gA.xyz) : vec3(0.)), .76)*grain(q.xz, r) + (mtBenchG.x + .7*pow(max(1. - w.y, 0.), 5.))*env(w, max(r, mtBenchG.y));
  t = ((mtBench.y - mtBench.w - gT.z)*1e3 - p.z - gA.z)/min(D.z, -1e-3); q = p + D*t; return D.z < 0. && q.y + gA.y < 42. ? mtBenchL.rgb*mix(.20, .62, smoothstep(-6., 42., q.y + gA.y))*grain(q.xy, r + .25) : c; }
/* where a ray cuts a round wall of radius r: the way to the first and to the second place */
vec2 cut(vec3 p, vec3 D, float r) { float a = dot(D.xz, D.xz), b = dot(p.xz, D.xz), d = b*b - a*(dot(p.xz, p.xz) - r*r); return d < 0. ? vec2(1e5) : (vec2(-1., 1.)*sqrt(d) - b)/a; }
/* pull: how far the lip of the beaker is drawn out at its spout; slope: how that changes from place to place; side: the normal of the wall */
float pull(vec3 p) { if (spout == 0. || p.y < H - 14.) return 0.; float u = smoothstep(H - 14., H + 1., p.y); return spout*u*u*smoothstep(.84, 1., dot(normalize(p.xz), vec2(-.94, .34))); }
vec3 slope(vec3 p) { float a = pull(p); vec2 e = vec2(.2, 0.); return a == 0. ? vec3(0.) : (vec3(pull(p + e.xyy), pull(p + e.yxy), pull(p + e.yyx)) - a)/.2; }
vec3 side(vec3 p) { return normalize(vec3(p.x, 0., p.z)/length(p.xz) - slope(p)); }
/* how far p is from the rim, a round lip on a thin wall. N: the direction in which that grows */
float rim(vec3 p, out vec3 N) { float r = length(p.xz), x = r - pull(p) - I, w = x - W*.5, l, s; vec2 e = vec2(x - P, p.y - H + P); vec3 o = vec3(p.x, 0., p.z)/r - slope(p); l = length(e); s = max(abs(w) - W*.5, e.y); if (l - P < s) { N = (o*e.x + vec3(0., e.y, 0.))/l; return l - P; } N = o*sign(w); return s; }
/* the way along the ray to the rim, searched from t on. s: 1 from outside, -1 from inside the glass. Each step goes to where the ray meets the plane that touches the nearest point */
float walk(vec3 p, vec3 D, float t, float s, out vec3 N) { float d = 0., f; for (int i = 0; i < 6; i++) { d = rim(p + D*t, N); f = -s*dot(N, D); if (f < .02) return 1e5; t += s*d/f; } return abs(d) < .1 ? t : 1e5; }
/* the liquid is drawn up at the wall, and a ring runs from the middle to the wall: height and slope of its surface */
vec2 level(float r) { float u = 1.6*exp((min(r, I) - I)*.5), c = r - ringT*I*1.3, g = ringA*exp(-c*c*.05); return vec2(L + u + g*cos(c*1.05), u*.5 - g*(1.05*sin(c*1.05) + .1*c*cos(c*1.05))); }
/* where the ray meets the surface of the liquid, searched from t on */
float surface(vec3 p, vec3 D, float t, out vec3 N) { for (int i = 0; i < 5; i++) { vec3 q = p + D*t; float r = max(length(q.xz), .001); vec2 h = level(r); float f = D.y - h.y*dot(q.xz, D.xz)/r; t -= (q.y - h.x)/(abs(f) < .05 ? .05*sign(f) : f); N = normalize(vec3(-h.y*q.x/r, 1., -h.y*q.z/r)); if (i == 4 && abs(q.y - h.x) > .08) t = 1e5; } return t; }
/* a rounded edge (middle c, radius k) instead of the sharp one met at t. s: 1 from inside, -1 from outside */
float bend(vec3 p, vec3 D, float t, vec2 c, float k, float s, inout vec3 N) { float f = 0.; for (int i = 0; i < 4; i++) { vec3 q = p + D*t; float r = length(q.xz); vec2 e = vec2(r, q.y) - c; f = length(e); e /= f; N = vec3(q.x/r*e.x, e.y, q.z/r*e.x); f -= k; t -= f*s/max(s*dot(N, D), .2); } return s < 0. && abs(f) > .2 ? 1e5 : t; }
/* where the ray meets the inner bottom, a shallow bowl with a radius of 130 mm */
float bowl(vec3 p, vec3 D, float s) { float a = dot(D.xz, D.xz)/260., b = dot(p.xz, D.xz)/130. - D.y, c = B + dot(p.xz, p.xz)/260. - p.y, d = b*b - 4.*a*c; if (d < 0.) return 1e5; d = 2.*c/(s*sqrt(d) - b); return d > .03 ? d : 1e5; }
/* the way to the next surface, its normal N, and what is behind it (to): 0 the air inside, 1 glass, 2 liquid, 3 the room. m: where the ray is now, the same numbers */
float next(vec3 p, vec3 D, int m, bool first, out vec3 N, out int to) {
  float h = H - 2.*P - .5, o = m == 1 ? R : I, t, s; vec3 q, n = vec3(0.); to = m == 1 ? 3 : 1; N = n;
  /* from outside, starting at the case round the glass: the wall, the round foot, the rim, or past it into the open mouth */
  if (first) { t = dot(gP - p, D); s = cut(p, D, R + pull(gP)).x; if (spout > 0. && s < 9e4) s = cut(p, D, R + pull(p + D*s)).x; q = p + D*s;
    if (s < 9e4 && q.y < h || neck > 0.) { N = side(q); if (s < 9e4 && pit == 0. && q.y < K) s = bend(p, D, s, vec2(R - K, K), K, -1., N); if (s > 9e4 || q.y < pit) { to = 3; N = n; return t; } return s; }
    s = walk(p, D, t, 1., N); if (s < t + 12.) return s; to = 0; N = n; return t; }
  if (m == 1 && p.y > h) { s = walk(p, D, 5., -1., N); if (s < 5.) { q = p + D*s; if (length(q.xz) - pull(q) < R - W*.5 || dot(q.xz, D.xz) < 0.) to = 0; return s; } }
  t = cut(p, D, o + pull(p)).y; q = p + D*t; if (spout > 0. && q.y > H - 14.) { t = cut(p, D, o + pull(q)).y; q = p + D*t; }
  if (m == 0) {
    if (t > 9e4) { to = 3; return 0.; }
    if (q.y < L + 1.6) { to = 2; if (D.y < -.01) t = min(t, (L - p.y)/D.y); s = surface(p, D, t, N); return s < 9e4 ? s : t; }
    if (q.y < h || neck > 0.) { N = side(q); return t; }
    s = walk(p, D, max(t - 5., 0.), 1., N); if (s < t + 9.) return s; to = 3; N = n; return t; }
  if (m == 2) {
    N = side(q); s = bowl(p, D, -1.); if (s < t) { t = s; q = p + D*t; N = normalize(vec3(-q.x, 130., -q.z)); } if (length(q.xz) > C.x && q.y < C.y) t = bend(p, D, t, C, K*1.1, 1., N);
    s = length(p.xz); s = D.y - level(s).y*dot(p.xz, D.xz)/s < .02 ? 1e5 : p.y > L + .3 ? 0. : D.y > .01 ? (L - p.y)/D.y : 1e5; if (s < t + 3.) { s = surface(p, D, s, n); if (s > -.8 && s < t) { t = max(s, 0.); N = n; to = 0; } } return t; }
  N = side(q); if (q.y > h && neck == 0.) { s = walk(p, D, t + 3., -1., n); if (s < t + 3. && s > 0.) { t = s; N = n; } return t; }
  /* back into the hollow: through its wall, its bottom or the round edge between them */
  s = cut(p, D, I + pull(p)).x; float y = p.y + D.y*s, u = s > .05 && y > C.y ? s : 1e5;
  if (u < 9e4) n = side(p + D*u); else { u = bowl(p, D, 1.); if (s > .05 && s < u && y > B) u = s; if (u < 9e4) { q = p + D*u; n = normalize(vec3(-q.x, 130., -q.z)); if (length(q.xz) > C.x) u = bend(p, D, u, C, K*1.1, -1., n); } }
  if (u < t) { N = n; to = p.y + D.y*u < L + 1.6 ? 2 : 0; return u; }
  if (D.y < 0. && p.y + D.y*t < 0.) { t = -p.y/D.y; N = vec3(0., -1., 0.); } q = p + D*t; if (pit == 0. && q.y < K && length(q.xz) > R - K) t = bend(p, D, t, vec2(R - K, K), K, 1., N);
  return t; }
float fresnel(float c, float k) { float s = k*k*(1. - c*c); if (s >= 1.) return 1.; float t = sqrt(1. - s), a = (k*c - t)/(k*c + t), b = (k*t - c)/(k*t + c); return .5*(a*a + b*b); }
/* the white scale on the outside of beaker and bottle */
float ink(vec3 p) { if (gN < 3.5) return 0.; float s = gN - 4.; vec2 u = vec2(R*(atan(p.x, p.z) - mix(.46, -.10, s))/26. + .5, (p.y - 5.)/60.); return min(u.x, u.y) < 0. || max(u.x, u.y) > 1. ? 0. : textureLod(tInk, vec2((u.x + s)*.5, u.y), inkL).r; }
/* how much colour there is at p: the dose sinks, curls up and spreads */
float tint(vec3 p) {
  if (dose >= 1.) return conc; if (dose <= 0.) return 0.;
  float d = L - p.y, u = dose; vec2 w = vec2(sin(p.y*.31 + u*4.), cos(p.y*.27 + u*3.))*2. + vec2(sin(p.z*.5 + p.y*.4), sin(p.x*.47 - p.y*.36))*1.5; float r = length(p.xz + w*smoothstep(0., 14., d)), front = 46.*sqrt(u), wide = 2.4 + 22.*u*u + 6.*u*smoothstep(0., 10., d - front + 18.);
  return conc*mix(1.8*sqrt(u)*low(front - 9., front, d)*exp(-r*r/(wide*wide)) + .12*u, 1., smoothstep(.45, 1., u)); }
float beam(vec3 l) { return smoothstep(.90, .98, dot(-l, lampN)); }
/* light that reaches p in the liquid from the room, the key light and the work light, weakened on its way in */
vec3 inner(vec3 p, vec3 a) {
  vec2 k = normalize(mtKey.xz); float b = dot(p.xz, k), e = max(I*I - dot(p.xz, p.xz), 0.); vec3 l = lampP - p; float q = dot(l, l); l /= sqrt(q); vec3 c = sky + mtKeyE*envMapIntensity*.3*exp(-a*min((sqrt(b*b + e) - b)*1.5, max(L - p.y, 0.)*1.3));
  b = dot(p.xz, normalize(l.xz)); return c + lampC*beam(l)*15e3/(q + 9e3)*exp(-a*(sqrt(b*b + e) - b)*1.05); }
/* one ray. sum: all its light; far: what comes straight on from behind; open: how much of that is let through; stop: where it enters the liquid */
void ray(vec3 p, vec3 D, inout vec3 sum, inout vec3 far, inout float open, inout vec3 stop) {
  const float n[4] = float[4](1., 1.5, 1.336, 1.); int m = 0, to; vec3 V = D, N, c = vec3(0.), thr = vec3(1.), e = c, da = D, stain = exp(-dye*conc*step(.001, dose)*I); float r = .05; bool wet = false;
  for (int i = 0; i < 7; i++, r += .045) {
    float t = next(p, D, m, i == 0, N, to);
    if (m == 2) { wet = true; bool even = dose <= 0. || dose >= 1.; float h = t/(even ? 2. : 5.);
      for (int j = 0; j < 5; j++) { if (even && j > 1) break; vec3 q = p + D*h*(float(j) + .5); float k = tint(q), g = .0004 + .0110*min(k, 1.5); vec3 a = dye*k + g; c += thr*(1. - exp(-g*h))*inner(q, a)*mix(vec3(.9, .97, 1.), vec3(1.5, .006, .36), min(1., k*1.6)); thr *= exp(-a*h); } }
    p += D*t; if (dot(N, N) < .5) { if (to == 3) break; m = to; continue; }
    /* shallow waves: no glass is quite even */
    N = normalize(N + .006*sin(p.yzx*vec3(.31, .43, .52) + gA.x)); if (dot(N, D) > 0.) N = -N;
    if (i == 0) { float k = ink(p); if (k > .01) { vec3 l = lampP - p; float w = dot(l, l); l /= sqrt(w); c += k*.8*(env(N, 1.) + mtKeyE*envMapIntensity*RECIPROCAL_PI*max(dot(N, mtKey.xyz), 0.) + lampC*9e3/w*max(dot(N, l), 0.)*beam(l)); thr *= 1. - k; } }
    /* some light comes from what the foot stands on */
    if (m == 1 && to == 3 && p.y < .3) { c += thr*.35*foot*see(p + vec3(0., 18., 0.), vec3(0., -1., 0.), .5, true); thr *= .65; }
    float k = n[m]/n[to], F = fresnel(-dot(D, N), k); if (to == 2 && i < 3 && p.y > B + .5 && stop == gP) stop = p;
    if (F > .999) { D = reflect(D, N); p += N*.02; continue; }
    /* a thin wall mirrors twice in nearly the same direction, so one look into the room is enough for both */
    if (m == 0) da = D; if (m == 0 || to == 3 && wet) e = see(p, reflect(da, N), r, false)*(wet ? stain : vec3(1.)); if (m == 0 || to != 2) c += thr*F*min(e, 2.5);
    thr *= 1. - F; D = refract(D, N, k); p -= N*.02; if (to == 3 || max(thr.r, thr.b) < .01) break; m = to;
  }
  float w = wet ? 0. : smoothstep(.985, .998, dot(D, V)); vec3 b = thr*see(p, D, r, true); sum += min(c, 2.) + b; far += b*w; open += dot(thr, vec3(.3333))*w; }`;
const GLASS = /* glsl */`{
  body(int(gN + .5)); lamps(); lampP -= gA.xyz; sky = env(vec3(0., 1., 0.), 1.); top = mtBenchL.rgb/(PI*sky); foot = exp(-dye*conc*min(dose*1.3, 1.)*L*.4); C = vec2(I - K*1.1, B + K*1.1 + pow(I - K*1.1, 2.)/260.);
  /* a: share of the time of a dose that is over, counted from the moment at which the first drop lands. A ring begins at every quarter of it. film.mjs fills a vial with EASE.press,
     u * u * (3 - 2 * u), and this line turns that curve back; set() below does the same. With another curve there both have to change. The drops come from film.mjs with a step of their own (DROP) */
  float a = .5 - sin(asin(1. - 2.*dose)/3.), w = 0.; ringT = fract(a*4.); ringA = gN > 3.5 ? 0. : .7*smoothstep(0., .3, ringT)*low(.72, 1., a)*(1. - ringT);
  vec3 o = (cameraPosition - gT)*1e3 - gA.xyz, D = normalize(gP - o), x = dFdx(D), y = dFdy(D), stop = gP, sum = vec3(0.), far = sum; float mm = length(gP - o)*length(x); inkL = log2(4.3*mm);
  if (neck > 0. && gP.y > tall - 9.) { /* the shoulder of the bottle is only a thin skin, without rays */
    vec3 M = normal*mat3(viewMatrix), h = normalize(vec3(D.x, 0., D.z)); float F = fresnel(max(-dot(D, M), .02), .667); F = 2.*F/(1. + F); w = (1. - F)*(1. - F); far = w*see(gP, D, .05, true); sum = far + F*(see(gP, reflect(D, M), .05, false) + (1. - F)*see(gP, reflect(D, M - 2.*dot(M, h)*h), .1, false)); }
  else {
    /* the smaller the glass is in the picture, the more rays a pixel gets. Foot, rim and outline are full of fine lines and get most of them. mm: width of a pixel on the glass */
    float e = abs(o.x*D.z - o.z*D.x)/length(D.xz)/R, k = clamp(24.*mm*mm*rays, 2., 16.); int n = int(k*(gP.y < B + 4. && gN > 3.5 ? 1.5 : gP.y > H - 5. || e > .88 ? 1. : gP.y < B + 4. || abs(gP.y - L - .6) < 2.4 ? .8 : .35) + .5);
    k = float(n); for (int i = 0; i < 16; i++) { if (i >= n) break; vec2 u = vec2((float(i) + .5)/k, fract(float(i)*.618034 + .5/k)) - .5; ray(o, normalize(D + x*u.x + y*u.y), sum, far, w, stop); }
    sum /= k; far /= k; w /= k; }
  outgoingLight = sum; gl_FragColor = vec4(sum, 1.); through = vec4(pow(clamp(far/max(sum, 1e-5), 0., 1.), vec3(.4545)), pow(clamp(w, 0., 1.), .4545));
  /* the depth of the pixel is where the ray enters the liquid. So the tip of the pipette is hidden below the surface and can be seen above it */
  vec4 z = projectionMatrix*viewMatrix*vec4((stop + gA.xyz)*.001 + gT, 1.); gl_FragDepth = stop != gP ? clamp(z.z/z.w*.5 + .5, gl_FragCoord.z, 1.) : gl_FragCoord.z;
}`;
/* Light on the worktop. Every body is a round lens for light from the side: what goes through the liquid is spread between the places where neighbouring rays come down, what enters
   through its surface falls steeply to the foot, the empty part lets most of it pass. One patch for each body and lamp lies on the worktop and multiplies the picture there.
   kind: number of the body; 0 work light, 1 key light, 2 the shadow of the block in the work light */
const PLACE = /* glsl */`
{ gT = modelMatrix[3].xyz; int i = int(kind.x); body(i); lamps(); vec3 o = bA[i].xyz, k = kind.y < .5 ? lampP - o : keyN*1e6; float f = length(k.xz), y = position.y*1e3 - o.y, T = (neck > 0. ? tall : H) + 12.; way = vec4(-k.xz/f, f, k.y); blur = kind.y < .5 ? 25./f : 2e5/f; who = kind;
  float a = position.x < .5 ? -R - 2. : k.y - y > T*1.2 ? min(T*f/(k.y - y - T), 300.) : 300., c = position.z*(R*(1. + a/f) + 2.5*(blur*max(a, 0.) + .6)); gP = vec3(o.xz + way.xy*a + vec2(-way.y, way.x)*c, position.y*1e3).xzy;
  if (kind.y > 1.5) { vec2 s = vec2(position.x*2. - 1., position.z), u = sign(nest.xy - lampP.xz); gP.xz = nest.xy + s*(nest.zw + 2.) + 50.*max(s*u, 0.)*u; }
  mvPosition = viewMatrix*vec4(gP*.001 + gT, 1.); gl_Position = projectionMatrix*mvPosition; }`;
const LENS = /* glsl */`
float up(float x) { return .5 + .5*tanh(clamp(1.25*x, -9., 9.)); }
#define SIDE(r) (up((c + (r)*m)/e) - up((c - (r)*m)/e))
#define THIN(v) exp(-dye*conc*min(dose*1.3, 1.)*(v))
/* the share of the light that arrives at q, over 1 where it is gathered. h: its way, seen from above; d, y: how far and how high its source is; w: how large it looks */
vec3 lens(vec3 q, vec2 h, float d, float y, float w) {
  float T = neck > 0. ? tall : H, a = dot(q.xz, h), c = q.z*h.x - q.x*h.y, s = (y - q.y)/(d + a), m = 1. + a/d, e = max(w*a, 0.) + .6, l = length(q.xz); if (a < -R || a*s > T + 12. + e || abs(c) > R*m + 2.5*e) return vec3(1.);
  float g = 1. + s*s, n = sqrt(1.785*g - s*s), x = c/m, r = sqrt(max(R*R - x*x, 0.)), b = a - r, y1 = q.y + b*s, f = max(w*b, 0.)/m*sqrt(g)*.9 + .8, o = sqrt(1.785 - 1./g), reach = (L - q.y)*sqrt(max(1. - o*o, 0.))/o + 1.5, top = L + 1. - 2.*r*s/n;
  /* the foot is rounded, so low light gets under it */
  float z = K - clamp(q.y + a*s, 0., K), u1 = R - K + sqrt(max(K*K - z*z, 0.)), u2 = R - K*.8, in1 = sqrt(max(u2*u2 - x*x, 0.)), under = low(R - K, R, l)*(.25 + 1.5*smoothstep(-.1, .8, a/R)*exp(-3.*c*c/(R*R)));
  float hw = R*(.24 + .021*max(a - R, 0.)), v = e*.6 + 1.5, waist = up((c + hw)/v) - up((c - hw)/v), dry = smoothstep(L + 2. - f, L + 2. + f, y1)*.8/(1. + .0036*a)*SIDE(I*.94), x0 = 0., k0 = 0.;
  vec3 sum = waist*(SIDE(R)*.36*smoothstep(R - 4., R + 12., a)*low(R + 34., R + 54., l)*THIN(3.) + (o < 1. ? low(reach*.6, reach*1.6, b)*min(2.*r, (L - B)/(o*sqrt(g)))/reach*.62 : 0.)*THIN(13.)) + dry, foc = vec3(0.);
  if (y1 < top + f) for (int i = 0; i <= ${STEPS}; i++) {
    float u = (float(i)/${STEPS/2}. - 1.)*.97, i1 = asin(u), r1 = asin(u/n), t = 2.*r1 - i1, X = I*sin(t) + (a - I*cos(t))*tan(clamp(u*I/d - 2.*(i1 - r1), -1.35, 1.35)), k = up((c - X)/e), dx = X - x0;
    if (i > 0 && abs(dx) > .01) foc += (k0 - k)/dx*(1. - .7*u*u*u*u)*THIN(max(2.*I*cos(r1) - max(B - y1, 0.)*n/s, 0.)); x0 = X; k0 = k; }
  sum += foc*low(top - f, top + f, y1)*m*I*${(0.97*2/STEPS).toFixed(4)};
  return max(1. + low(T - f, T + f, y1)*(smoothstep(-.6, .8, b)*sum + under*THIN(L*.7) - SIDE(u1)*smoothstep(-.8, .8, a + in1)), 0.); }
#ifdef XL_TONE
  #define SHOWN(c) xlTone(xlGrade(c, 0.))
#else
  #define SHOWN(c) min(c, 1.)
#endif`;
const FALLS = /* glsl */`{
  int i = int(who.x + .5); body(i); lamps(); vec3 all = PI*env(vec3(0., 1., 0.), 1.) + lit(gP), k = vec3(1.);
  if (who.y < 1.5) k = lens(gP - bA[i].xyz, way.xy, way.z, way.w, blur);
  else { vec2 g = (lampP.xz - gP.xz)*(bA[0].y + 2.)/lampP.y, e = sign(g)*nest.zw, t = (nest.xy - gP.xz - e)/g, u = (nest.xy - gP.xz + e)/g; k -= smoothstep(0., .22, min(min(u.x, u.y), 1.) - max(max(t.x, t.y), 0.)); }
  gl_FragColor = vec4(pow(max(SHOWN((all - (abs(who.y - 1.) < .5 ? keyC*keyN.y : work)*(1. - k))*.19), 1e-3)/max(SHOWN(all*.19), 1e-3), vec3(.4545))*.5, 1.);
}`;

export function build(THREE, M, F) {
  const V = F.VIALS, root = new THREE.Group(), PI = Math.PI, V4 = THREE.Vector4, MM = 1e3; root.name = 'lab';
  const add = (g, m, name, order = 0) => { const x = new THREE.Mesh(g, m); x.name = name; x.castShadow = x.receiveShadow = !order; x.renderOrder = order; root.add(x); return x; };

  /* ======== shapes. Their corners are given in millimetres, the meshes are in metres */
  const shape = (idx, ...list) => list.reduce((g, [name, a, n]) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)), new THREE.BufferGeometry().setIndex(idx));
  /* corners [r, y, radius] become a line with round corners */
  const round = (P, n = 5) => P.flatMap((p, i) => { if (!p[2]) return [[p[0], p[1]]]; const [u, v] = [P[i - 1], P[i + 1]].map((a) => [a[0] - p[0], a[1] - p[1]]), lu = Math.hypot(...u), lv = Math.hypot(...v), d = Math.min(p[2]/Math.tan(Math.acos((u[0]*v[0] + u[1]*v[1])/(lu*lv))/2), lu*0.499, lv*0.499);
    return Array.from({ length: n + 1 }, (_, j) => { const t = j/n, x = (1 - t)**2*d/lu, z = t*t*d/lv; return [p[0] + u[0]*x + v[0]*z, p[1] + u[1]*x + v[1]*z]; }); });
  /* a line [r, y] led round the y axis, the outside on its right; edges sharper than 35 degrees stay edges. w, d: round a rectangle of that half size instead of a point; an r below 0
     then means the middle of that rectangle. move: a last change of every point; ribs: so many shallow ribs */
  const turn = (P, seg = 40, { w = 0, d = 0, move, ribs = 0 } = {}) => {
    const pos = [], nor = [], idx = [], rows = [], n = seg/4, C = [], S = P.slice(1).map((p, i) => { const x = p[0] - P[i][0], y = p[1] - P[i][1], l = Math.hypot(x, y) || 1; return [y/l, -x/l]; });
    for (let q = 0; q < 4; q++) for (let j = 0; j <= n; j++) { const a = (q + j/n)*PI/2, b = a + (ribs ? 0.6*Math.sin(a*ribs) : 0); C.push([Math.cos(a), Math.sin(a), q % 3 ? -w : w, q < 2 ? d : -d, Math.cos(b), Math.sin(b)]); } C.push(C[0]);
    P.forEach((p, i) => { const a = S[i - 1] || S[i], b = S[i] || a; if (a[0]*b[0] + a[1]*b[1] > 0.82 && (P[i + 1] || p)[0] >= 0) { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); rows.push([p, x/l, y/l, 1]); } else rows.push([p, ...a, 0], [p, ...b, 1]); });
    for (const [p, x, y] of rows) for (const c of C) { const q = p[0] < 0 ? [0, p[1], 0] : [c[2] + p[0]*c[0], p[1], c[3] + p[0]*c[1]]; for (const v of move ? move(...q) : q) pos.push(v/MM); nor.push(x*c[4], y, x*c[5]); }
    const k = C.length; for (let i = 0; i < rows.length - 1; i++) if (rows[i][3]) for (let j = 0; j < k - 1; j++) { const a = i*k + j, b = a + k; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    return shape(idx, ['position', pos, 3], ['normal', nor, 3]); };
  /* several shapes in one mesh, each with a value of its own, a number or a colour, in the attribute `name` */
  const join = (L, name, val) => { const pos = [], nor = [], own = [], idx = []; L.forEach((g, i) => { const a = g.attributes, k = pos.length/3, c = [val[i]].flat(); for (const v of g.index.array) idx.push(v + k); for (const v of a.position.array) pos.push(v); for (const v of a.normal.array) nor.push(v); for (let j = a.position.count; j--;) own.push(...c); });
    return shape(idx, ['position', pos, 3], ['normal', nor, 3], [name, own, own.length/pos.length*3]); };
  const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x/MM, y/MM, z/MM));

  /* ======== the glass: four vials, the beaker, a bottle. The names are those of body() above. area: of the liquid in mm2, rise: how much one dose lifts the level in a vial.
     No two vials are filled alike: the levels are up to 0.3 mm off. The liquid in the beaker stands 6.5 mm above the place to which the film leads the tip (F.VIALS.deep), so the tip
     never draws air */
  const area = (b) => PI*(b.R - b.W)**2, foot = V.foot*MM, rise = (V.fill[1] - V.fill[0])*MM, vial = { R: V.r*MM, H: V.h*MM, W: 1.35, B: 4.2, K: 3.2, P: 1.3, pit: 2, conc: 0.85, y: foot, z: V.z*MM };
  const BODY = [...V.xs.map((x, i) => ({ ...vial, x: x*MM, L: V.fill[0]*MM - foot + [0.2, -0.25, 0.3, -0.1][i] })),
    { R: 24.5, H: 68, W: 1.5, B: 2.8, K: 5.5, P: 1.5, conc: 1.2, spout: 6.5, x: V.beaker[0]*MM, y: 0, z: V.beaker[1]*MM, L: V.deep*MM + 6.5, dose: 1 },
    { R: 23.5, H: 66, W: 1.9, B: 3.2, K: 4.5, P: 1, conc: 0, neck: 14.5, tall: 53, x: 204, y: 0, z: -142, L: 37, dose: 1 }];
  const four = (...n) => ({ value: BODY.map((b) => new V4(...n.map((k) => b[k] || 0))) }), U = { bA: four('x', 'y', 'z', 'R'), bB: four('H', 'W', 'B', 'K'), bC: four('P', 'pit', 'L', 'conc'), bD: four('dose', 'spout', 'neck', 'tall'), nest: { value: new V4() }, dye: { value: new THREE.Vector3(...DYE) }, rays: { value: 1 }, tInk: { value: null } };
  const inc = (n) => '#include <' + n + '>', swap = (s, ...p) => { for (let i = 0; i < p.length; i += 2) s = s.replace(p[i], () => p[i + 1]); return s; };
  /* A material of three.js whose light is worked out by the shaders above. They are put in at the #include lines of its shader. A new version of three.js that gives one of these pieces
     another name breaks the glass without a message */
  const own = (o, name, varying, place, head, main, ...more) => { const m = new THREE.MeshPhysicalMaterial(o); m.name = name; m.customProgramCacheKey = () => 'lab ' + name; m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, (M.$ || {}).room, U); sh.vertexShader = swap(sh.vertexShader, inc('common'), inc('common') + varying, inc('project_vertex'), inc('project_vertex') + place);
    sh.fragmentShader = swap(sh.fragmentShader, inc('lights_physical_pars_fragment'), inc('lights_physical_pars_fragment') + head, inc('opaque_fragment'), main, ...['lights_fragment_begin', 'lights_fragment_maps', 'lights_fragment_end', 'premultiplied_alpha_fragment'].flatMap((n) => [inc(n), '']), ...more); }; return m; };
  const glass = own({ color: 0, roughness: 0.04, transparent: true, premultipliedAlpha: true }, 'glass and liquid', `\nattribute float body; uniform vec4 bA[${N}]; flat varying vec4 gA; flat varying vec3 gT; flat varying float gN; varying vec3 gP;`, '\ngA = bA[int(body + .5)]; gN = body; gT = modelMatrix[3].xyz; gP = position*1e3 - gA.xyz;', TRACE, GLASS, inc('colorspace_fragment'), inc('colorspace_fragment') + '\ngl_FragColor = vec4(gl_FragColor.rgb*(1. - through.rgb), 1. - through.a);');
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a)/(b - a))); return t*t*(3 - 2*t); }, far = [5, 4, 0, 1, 2, 3];          /* far: the glasses in the order in which they are drawn, from the back to the front */
  /* a case of few faces round each glass; the true outline comes from the rays */
  add(join(far.map((i) => { const b = BODY[i], n = b.neck ? 48 : 16, k = 1/Math.cos(PI/n), o = (b.R - b.W + 2*b.P + 0.05)*k, r = b.R*k, y = b.y ? 2.05 : 0, move = (x, y, z) => { const l = Math.hypot(x, z) || 1, e = 1 + (b.spout ? (b.spout + 2)*ss(b.H - 14, b.H - 2, y)*ss(0.75, 0.97, (z*0.34 - x*0.94)/l)*Math.min(1, l/b.R)/l : 0); return [x*e + b.x, y + b.y, z*e + b.z]; };
    return turn(b.neck ? round([[0, 0], [r, 0], [r, b.tall + 1.5, 12], [b.neck + 0.6, b.tall + 4, 6], [b.neck + 0.3, b.H]], 4) : [[0, y], [r, y], [r, b.H - 14], [r, b.H - 2*b.P - 0.6], [o, b.H - 1.6*b.P], [o, b.H + 0.02], [0, b.H + 0.02]], n, { move }); }), 'body', far), glass, 'glass', 6);
  /* the scales: left half beaker, right half bottle. Every line stands at the height of its volume, in millilitres */
  { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff'; g.font = '600 20px sans-serif'; g.textBaseline = 'middle';
    [[BODY[4], 80, 0], [BODY[5], 60, 128]].forEach(([b, most, x]) => { for (let v = 10; v <= most; v += 10) { const y = 256 - (b.B + 0.5 + v*MM/area(b) - 5)/60*256, big = v % 20 === 0; g.fillRect(x + 20, y - 1, big ? 44 : 26, 2.2); if (big) g.fillText(v, x + 72, y + 1); } });
    U.tInk.value = new THREE.CanvasTexture(c); }

  /* ======== things of plastic and metal. put(shape, colour, x, y, z, angles): with a colour it goes into the mesh of plastic, with 0 into that of brushed metal */
  const white = [0.80, 0.82, 0.83], blue = [0.030, 0.11, 0.40], grey = [0.26, 0.31, 0.38], milk = [0.80, 0.83, 0.86], dark = [0.012, 0.016, 0.024], steel = [0.30, 0.315, 0.34], things = [], hues = [], metal = [], put = (g, c, ...p) => { at(g, ...p); c ? hues.push(c) && things.push(g) : metal.push(g); };

  /* the block, in the colour of steel. The vials stand 2 mm deep in it */
  const top = foot + 2, mid = (V.xs[0] + V.xs[3])/2*MM, w = (V.xs[3] - V.xs[0])/2*MM + 24.5, d = 22.5, plate = new THREE.Shape(); U.nest.value.set(mid, vial.z, w + 4.5, d + 4.5);
  put(turn(round([[3.5, 0.9], [4.5, 0.9, 0.7], [4.5, top, 0.8], [2.9, top]], 3), 32, { w, d }), steel, mid, 0, vial.z);
  [[w, d], [-w, d], [-w, -d], [w, -d]].forEach(([x, y], q) => plate.absarc(x, y, 2.9, q*PI/2, (q + 1)*PI/2));
  for (const b of BODY.slice(0, 4)) { plate.holes.push(new THREE.Path().absarc(b.x - mid, 0, b.R + 0.75, 0, 2*PI, true)); put(turn([[b.R + 0.75, top], [b.R + 0.25, top - 0.5]], 96), steel, b.x, 0, b.z); put(turn([[b.R + 0.25, top - 0.5], [b.R - 0.4, top - 0.5]], 96), dark, b.x, 0, b.z); }
  put(new THREE.ShapeGeometry(plate, 24).rotateX(-PI/2).scale(1/MM, 1/MM, 1/MM), steel, mid, top, vial.z);

  /* round the block: caps in a tray, wash bottle, cap of the bottle, a balance */
  { const x = 192, z = 44; put(turn(round([[9, 0.3], [9.4, 0.5, 0.5], [11, 8.4, 0.4], [12, 8.4, 0.3], [12, 9.2, 0.3], [10.4, 9.2, 0.5], [8.2, 1.5, 1.4], [-1, 1.5]], 3), 32, { w: 29, d: 29 }), 0, x, 0, z);
    /* a snap cap: skirt with a rim to push at, hollow top, a ring inside */
    for (const [c, ...p] of [[white, x - 18.8, 1.6, z + 18.2], [white, x + 18.9, 1.6, z + 18.8], [milk, x - 18.2, 10.3, z - 18.8, PI], [white, x + 18, 6.2, z - 13.4, -0.2546]])
      put(turn(round([[0, 6.6], [12.6, 6.6], [13, 1.4, 0.5], [14.2, 1.4, 0.5], [14.5, 6.6], [15.7, 6.6], [16.1, 0, 0.3], [18.4, 0, 0.6], [18.4, 1.4, 0.6], [17.3, 1.8, 0.4], [16.9, 8.7, 0.8], [15.2, 8.7, 0.6], [14.6, 7.8, 0.6], [0, 7.8]], 3), 40), c, ...p); }
  { const x = -262, z = -104, V3 = THREE.Vector3, line = new THREE.CatmullRomCurve3([[0, 128, 0], [0, 140, 0], [7, 151, 2], [20, 153, 6], [35, 144, 11], [45, 131, 15]].map((p) => new V3(...p).divideScalar(MM))), tube = new THREE.TubeGeometry(line, 32, 1, 12), p = tube.attributes.position, c = new V3(), q = new V3();
    for (let i = 0; i < p.count; i++) { const k = Math.floor(i/13); line.getPointAt(k/32, c); q.fromBufferAttribute(p, i).sub(c).multiplyScalar((k < 22 ? 2.5 : 2.5 - (k - 22)*0.15)/MM).add(c); p.setXYZ(i, q.x, q.y, q.z); } put(tube, milk, x, 0, z, 0, 0.4);
    put(turn(round([[0, 0.3], [24.5, 0.3, 4], [24.5, 64]])), [0.68, 0.74, 0.80], x, 0, z); put(turn(round([[24.5, 64], [24.5, 97, 16], [11, 108, 4], [10.5, 112]])), milk, x, 0, z); put(turn(round([[10, 109], [14.4, 109, 0.5], [14, 122, 1.4], [5, 124, 1.2], [3.8, 130, 1.2], [0, 130]]), 140, { ribs: 28 }), blue, x, 0, z); }
  { const { x, z, neck, H } = BODY[5], y = H - 76; put(turn(round([[neck + 0.4, 67], [19.4, 67, 0.7], [19.4, 70, 0.7], [16, 70]])), blue, x, y, z); put(turn(round([[17, 70.6], [21.6, 70.6, 0.6], [21.2, 91, 2.2], [0, 91.4]]), 180, { ribs: 36 }), blue, x, y, z); }
  { const x = 398, z = 6; put(turn(round([[6, 3], [9, 9, 3], [9, 40, 6], [0.8, 45.6, 0.7], [0, 45.7], [-1, 45.7]]), 40, { w: 66, d: 84, move: (a, y, b) => [a, y > 12 ? y - (b + 90)*0.075*(y - 12)/34 : y, b] }), white, x, 0, z); put(turn(round([[4, 0], [3.4, 1.4, 0.5], [-1, 1.4]], 3), 24, { w: 42, d: 7 }), dark, x, 33.1, z + 66, 0.075);
    put(turn(round([[0, 0], [7, 0], [7, 9], [44, 9, 1], [45, 12.5, 1], [43.4, 12.5, 0.6], [43, 11, 0.8], [0, 11]]), 44), 0, x, 36, z - 24); for (const a of [-58, 58]) for (const b of [-76, 76]) put(turn(round([[7, 0], [8, 0, 0.6], [8, 4]]), 20), grey, x + a, 0, z + b); }
  add(join(things, 'color', hues), M.shell.with({ color: 0xffffff, vertexColors: true, roughness: 0.40, clearcoat: 0.2 }), 'plastic'); add(join(metal, 'one', metal.map(() => 1)), M.steelBrushed, 'metal');

  /* ======== light that falls through the glass */
  { const pos = [], kind = [], idx = [], patch = (body, lamp) => { const k = pos.length/3; for (const a of [0, 1]) for (const c of [-1, 1]) pos.push(a, 1.4e-4, c), kind.push(body, lamp); idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); };
    patch(0, 2); for (let i = 0; i < 6; i++) for (const l of i < 5 ? [0, 1] : [1]) patch(i, l);
    const v = '\nflat varying vec4 way; flat varying vec2 who; flat varying float blur;', D = THREE;
    add(shape(idx, ['position', pos, 3], ['kind', kind, 2]), own({ transparent: true, depthWrite: false, toneMapped: false, blending: D.CustomBlending, blendSrc: D.DstColorFactor, blendDst: D.SrcColorFactor, blendSrcAlpha: D.ZeroFactor, blendDstAlpha: D.OneFactor }, 'light through glass', '\n' + inc('lights_pars_begin') + '\nattribute vec2 kind;' + v + HEAD, PLACE, HEAD + v + LENS, FALLS, ...['tonemapping_fragment', 'colorspace_fragment', 'fog_fragment', 'dithering_fragment'].flatMap((n) => [inc(n), ''])), 'light through glass', 1).frustumCulled = false; }

  /* ======== the drop, and what the tip carries: the inside of the tip, from its end upwards. A smaller amount is the same shape in a smaller size: the volume goes with the third power.
     hang: here the end of the tip stands over a vial, 9 mm above its rim, as in film.mjs. sink: how much the level in the beaker falls when all four vials get their dose */
  const pink = M.liquidOf(COLOUR), hang = V.foot + V.h + 0.009, sink = rise*area(vial)*4/area(BODY[4]);
  const drop = add(turn(Array.from({ length: 15 }, (_, i) => { const a = (i/14 - 0.5)*PI, u = Math.max(Math.sin(a), 0); return [2.2*Math.cos(a)*(1 - 0.2*u), 2.2*Math.sin(a)*(1 + 0.35*u) - 2.97]; }), 24), pink, 'drop');
  const tip = new THREE.Mesh(turn([[0, 0], [0.4, 0], [1.2, 5.8], [1.88, 11.4], [2.52, 17.4], [3.08, 23.4], [3.56, 29.4], [3.94, 35.4], [4.18, 41.4], [3.2, 40.6], [0, 40.3]], 24), pink); tip.name = 'liquid in the tip'; tip.rotation.x = -PI/2; tip.position.z = F.LEN.pipette;

  function set(s) {
    let n = 0, y = hang, g = 0;
    for (let i = 0; i < 4; i++) { const v = Math.max(0, Math.min(1, s.vials[i])), a = 2 - 4*Math.sin(Math.asin(1 - 2*v)/3); U.bD.value[i].x = s.even ? Math.max(0, Math.min(1, s.even[i])) : v; U.bC.value[i].z = BODY[i].L + rise*v; if (v > 0 && a < 3) { n = i; g = Math.min(1, a % 1/0.34); } }
    U.bC.value[4].z = BODY[4].L - sink*(1 - s.beaker); tip.visible = s.tip > 0.004; tip.scale.setScalar(Math.cbrt(Math.max(s.tip, 0.004)));
    if (s.drop) { n = s.drop.i; y = s.drop.y; g = Math.min(1, 0.45 + (hang - y)*700); } drop.visible = g > 0.05; if (drop.visible) { drop.position.set(V.xs[n], y, V.z); drop.scale.set(g, 0.5 + g*0.5, g); }
  }
  const still = { beaker: 0, tip: 0.25, vials: [1, 1, 1, 0], drop: null }; set(still);
  return { root, set, still, tip, colour: COLOUR, rays: U.rays };
}
