/* Light that comes and goes:
   - the work light: the lamp in the tool torch with soft shadows, the light that comes back from the lit place, the beam in the air and the dust in it;
   - the thin blue line that the film draws round the lower edge of the base, the black ring on the wrist. The blue line along the arm is in words.mjs.

     const fx = build(THREE, M, F); scene.add(fx.root);                 before any material is compiled, see below. M and F are not used: the call has the form of the other modules
     fx.line.put('right', T.bases.right.group);                         the same for 'left': the line hangs on this base. T: build() of tools.mjs
     fx.ready(renderer);                                                asks early for the shaders of the lamp's own picture. view.prepare() does not know them

   In every frame, when robot and tools have their places:
     fx.light.follow(T.tools.torch, 0.8, { time: t });                  the lamp in this tool shines with 0.8 of its light. t: second of the film. Off: fx.light.set({ level: 0 })
     fx.line.set('right', F.sign('right', t));                          { grow: share of the edge, line: strength }, both 0..1. F: the module film.mjs
     fx.before(view, scene, camera); view.render(scene, camera);        before() draws what the lamp sees, so it comes first. While the lamp is off it costs almost nothing

   build() adds the lamp to the light part of the shaders of three.js itself (teach). view.mjs keeps that part when the first material is compiled: after that build() comes too late.
   Nothing in here has a clock. The dust needs the second of the film, not the clock of the browser: the same second always gives the same picture.
   The work light shows only when the room is darker. So the film takes the light of the room down to between 0.4 and 0.6 while the lamp works (glow in film.mjs).
   Metres, in the frame of the scene: +x to the viewer's right, +y up, +z towards the viewer. Strength of the lamp in candela. */

import { LOOK } from './view.mjs';

const DEG = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ================================================================ the work light
   A small lamp with a mirror. HOT and FIELD: the bright middle and the wide field round it, [lumen for each candela of the lamp, radius at the lens, growth of the radius per metre]. At this
   radius 61 % of the middle is left. SPILL: what the source sends past the mirror, for each candela. MIRROR: radius of the shining disc, it makes the edges of the shadows soft.
   SEE: pixels along one side of the lamp's own picture, HALF: half the angle of that picture. REACH: here the light ends. LAYER: the layer in which the lamp's camera finds its things. view.mjs
   uses the same number (WARM) in prepare(); that does no harm, before() sets it again in every frame */
const HOT = [0.0756, 0.0150, 0.115], FIELD = [0.380, 0.0200, 0.30], SPILL = 0.035, MIRROR = 0.0085, SEE = 1024, HALF = 35.5 * DEG, REACH = 0.66, LAYER = 27;
const f = (v) => { const s = String(+v.toFixed(6)); return /[.e]/.test(s) ? s : s + '.0'; };

/* how much light arrives at a place for each candela: z in front of the lens, r beside its axis, in metres. 32 on the axis at 0.2 m; a bare lamp of one candela gives 25 there. The beam is full up
   to 15 degrees beside the axis and ends at 33 degrees; along the axis it is full up to 0.36 m and ends at 0.65 m */
const BEAM = /* glsl */`
float lampBeam( float z, float r ) {
  if ( z <= 0. ) return 0.;
  vec2 w = vec2( ${f(HOT[1] ** 2)}, ${f(FIELD[1] ** 2)} ) + vec2( ${f(HOT[2] ** 2)}, ${f(FIELD[2] ** 2)} ) * z * z, e = vec2( ${f(HOT[0])}, ${f(FIELD[0])} ) / ( 6.28319 * w ) * exp( - .5 * r * r / w );
  float a = r / ( z + .004 );
  float edge = smoothstep( .66, .26, a ), end = smoothstep( ${f(REACH * 0.98)}, ${f(REACH * 0.55)}, z );
  return end * edge * ( e.x + e.y + ${f(SPILL)} / ( z * z + r * r + .002 ) );
}
`;
/* For every lit material. A spot light whose decay is below 0 is such a lamp; minus decay is the radius of the shining disc. Its map is the lamp's own picture, it holds what the lamp sees:
   r = 1 / distance of the nearest thing, along the beam; gba = the colour of that thing. Two texels in a corner, which the round beam never reaches, hold the lit place as a whole:
     (0, 0)   rgb: the middle of the place in the frame of the lamp, a: its spread in square metres
     (1, 0)   rgb: the light that comes back from it, a: 1 / distance of the nearest thing in the beam
   Frame of the lamp (lampFrame): for one who looks along the beam x goes to the right and y up, z goes along the beam. The camera `eye` in build() has the same frame, with the same change of
   the upward axis at 0.985 when the beam is almost upright: change both together.
   LOOKS: how often a pixel looks into this picture, first to find how far away the thing is that stands in the light, then to find how much of the disc it hides. Four neighbouring pixels
   share their looks, so a few for each are enough. TURN: from one look to the next the direction turns by the golden angle */
const TURN = [Math.cos(2.399963), Math.sin(2.399963)], LOOKS = [6, 10];
const LAMP = /* glsl */`
void lampFrame( SpotLight l, out vec3 x, out vec3 y ) { vec3 up = abs( dot( viewMatrix[ 1 ].xyz, l.direction ) ) > .985 ? viewMatrix[ 2 ].xyz : viewMatrix[ 1 ].xyz; x = normalize( cross( up, l.direction ) ); y = cross( l.direction, x ); }
/* which of its four this pixel is: 0 or 1 across and up. mean: the same number for all four */
vec2 lampPair() { vec2 s = vec2( ivec2( gl_FragCoord.xy ) & 1 ), d = vec2( dFdx( s.x ), dFdy( s.y ) ); return mix( s, 1. - s, step( d, vec2( 0. ) ) ); }
vec3 lampMean( vec3 v, vec2 s ) { v -= dFdx( v ) * ( s.x - .5 ); return v - dFdy( v ) * ( s.y - .5 ); }
/* the share of the shining disc that a point sees. q: the point, m: its normal, both in the frame of the lamp; size: radius of the disc; s: which of its four */
float lampShade( sampler2D map, vec3 q, vec3 m, float size, vec2 s ) {
  float z1 = 1. / q.z, turn = 1.570796 * ( s.x + 2. * s.y ), spin = 6.28319 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy - s, vec2( .03355528, .00291858 ) ) ) ), first = .25 * ( s.x + 2. * s.y + .5 );
  /* the surface goes on beside the point: 1 / distance grows evenly with the angle */
  vec2 c = q.xy * z1, slope = m.xy / min( dot( m, q ), - .12 * length( q ) ), way, o; vec3 b = vec3( 0., 0., z1 );
  const mat2 on = mat2( ${f(TURN[0])}, ${f(TURN[1])}, ${f(-TURN[1])}, ${f(TURN[0])} ); const float texel = ${f(2 * Math.tan(HALF) / SEE)}, k = ${f(0.5 / Math.tan(HALF))};
  float at = z1 + .0005 * z1 * z1 + texel * .8 * min( length( slope ), 12. ), wide = min( size * max( texelFetch( map, ivec2( 1, 0 ), 0 ).a * 1.12 - z1, 0. ) + texel * 1.5, .17 ), u, v; v = turn + spin * smoothstep( texel * 14., texel * 40., wide ); way = vec2( cos( v ), sin( v ) );
  for ( int i = 0; i < ${LOOKS[0]}; i ++ ) { u = ( float( i ) + first ) * ${f(1 / LOOKS[0])}; o = way * ( wide * u * u ); way = on * way; v = textureLod( map, .5 + k * ( c + o ), 0. ).r; if ( v > at + dot( slope, o ) && dot( o, o ) < pow2( size * ( v - z1 ) + texel * 1.5 ) ) b.xy += vec2( v, 1. ); }
  b = lampMean( b, s ); mat2 across = mat2( dFdx( c ), dFdy( c ) );
  if ( b.y < .01 ) return 1.;
  /* the picture is blended between its points, so at an edge a look gives something between blocker and surface: it counts for as much as it stands out */
  float gap = 1.6 / max( b.x / b.y - b.z - at + z1, .03 ); wide = max( size * ( b.x / b.y - b.z ), texel * 1.7 );
  /* a narrow edge: all pixels look in the same order, so it comes out clean and even. A wide one: four pixels share their looks */
  float loose = smoothstep( texel * 1.9, texel * 4.5, wide ); turn = turn * loose + spin * smoothstep( texel * 14., texel * 40., wide ); first = mix( .5, first, loose ); way = vec2( cos( turn ), sin( turn ) );
  /* and they spread over what this pixel covers: the eye can look along the surface */
  mat2 spread = mat2( wide, 0., 0., wide ) + .75 * across; float rim = texel * 1.7 + .75 * max( length( across[ 0 ] ), length( across[ 1 ] ) ), hit; vec2 sum = vec2( 0. );
  for ( int i = 0; i < ${LOOKS[1]}; i ++ ) { v = ( float( i ) + first ) * ${f(1 / LOOKS[1])}; o = spread * way * ( .5 * ( v + sqrt( v ) ) ); way = on * way; v = textureLod( map, .5 + k * ( c + o ), 0. ).r; hit = clamp( ( v - at - dot( slope, o ) ) * gap, 0., 1. ); v = hit * clamp( 2.5 - 2. * dot( o, o ) / pow2( size * max( v - z1, 0. ) + rim ), 0., 1. ); sum += vec2( v, 1. - hit + v ); }
  /* the mean of the four, and a part of what is this pixel's own: without it a sharp edge comes in blocks of two. Where hardly a look found something, the shadow has not begun yet */
  sum = mix( sum, lampMean( vec3( sum, 0. ), s ).xy, .92 * loose ); return 1. - clamp( sum.x / max( sum.y, .01 ), 0., 1. ) * smoothstep( 0., .5, b.y );
}
vec3 lampLight( SpotLight l, sampler2D map, vec3 pos, vec3 n ) {
  if ( l.color.g <= 0. ) return vec3( 0. );
  vec3 p = pos - l.position, x, y; lampFrame( l, x, y ); vec3 q = vec3( dot( p, x ), dot( p, y ), - dot( p, l.direction ) ), m = vec3( dot( n, x ), dot( n, y ), - dot( n, l.direction ) );
  /* all four go on or none: in the beam, and turned to the lamp */
  vec2 s = lampPair(); vec3 c = lampMean( vec3( q.z, dot( q.xy, q.xy ), dot( m, q ) ), s );
  if ( c.x < .01 || c.y > pow2( ( c.x + .004 ) * .67 ) || c.z > .002 ) return vec3( 0. );
  return l.color * ( lampBeam( q.z, length( q.xy ) ) * lampShade( map, q + m * .0012 * ( 1. - clamp( - dot( m, q ) / q.z, 0., 1. ) ), m, - l.decay, s ) );
}
/* light that the lit place gives back to everything round it, in its own colour. Inside the place its parts hand light on to each other: a fold of cloth that is turned away from the lamp is dark, but not black */
vec3 lampBack( SpotLight l, sampler2D map, vec3 pos, vec3 n ) {
  if ( l.color.g <= 0. ) return vec3( 0. );
  vec3 p = pos - l.position, x, y; vec4 at = texelFetch( map, ivec2( 0 ), 0 ); lampFrame( l, x, y );
  vec3 d = p - x * at.x - y * at.y + l.direction * at.z; float dd = dot( d, d ), z = - dot( p, l.direction ); d *= inversesqrt( dd + 1e-6 );
  return l.color * texelFetch( map, ivec2( 1, 0 ), 0 ).rgb * ( clamp( dot( normalize( viewMatrix[ 1 ].xyz * 1.2 + l.direction ), d ) + .1, 0., 1. ) * max( .15 - .85 * dot( n, d ), 0. ) / ( dd + at.w ) + 1.8 * lampBeam( z, sqrt( max( dot( p, p ) - z * z, 0. ) ) ) * at.w / ( at.w + .25 * dd ) );
}
`;
/* The lit place as a whole, for the two texels in the corner: middle and spread come from 32 looks along the beam, the nearest thing from 1024 */
const PLACE = BEAM + /* glsl */`
uniform sampler2D seen;
void main() {
  vec4 at = vec4( 0. ), back = vec4( 0. );
  for ( int i = 0; i < 32; i ++ ) {
    float r = .40 * sqrt( ( float( i ) + .5 ) / 32. ), a = float( i ) * 2.399963, share = lampBeam( .2, .2 * r ) * ${f(Math.PI * 0.08 ** 2 / 32)}; vec2 o = r * vec2( cos( a ), sin( a ) );
    vec4 v = textureLod( seen, .5 + o * ${f(0.5 / Math.tan(HALF))}, 0. ); if ( v.r < 1.6 ) continue;
    vec3 p = vec3( o, 1. ) / v.r; float w = share * ( .05 + v.b ); at += vec4( p, dot( p, p ) ) * w; back += vec4( v.gba * share, w );
  }
  float most = 0.; if ( gl_FragCoord.x > 1. ) for ( int i = 0; i < 1024; i ++ ) { vec2 o = ( vec2( ivec2( i & 31, i >> 5 ) ) + .5 ) / 16. - 1.; if ( dot( o, o ) < 1. ) most = max( most, textureLod( seen, .5 + .5 * o, 0. ).r ); }
  if ( back.w <= 0. ) { gl_FragColor = vec4( 0., 0., 0., most ); return; }
  at /= back.w; gl_FragColor = gl_FragCoord.x < 1. ? vec4( at.xyz, max( at.w - dot( at.xyz, at.xyz ), 0. ) + .0010 ) : vec4( back.rgb * .5730, most );
}
`;
/* What one sees of the light in the air. The way of the eye through the cone is walked in steps. It ends at the first thing in the picture, for that the depth picture of view.mjs is read; each step
   asks the lamp's picture whether light gets there. Light in the air is blended with the picture in the way called screen: it lifts the dark and leaves the bright as it is */
const AIR_K = 0.40, AIR_L = 0.33, STEPS = 8;          /* the visible cone: its radius is 27 mm at the lens and grows by AIR_K per metre, AIR_L is its length in metres */
const AIR_IN = /* glsl */`
#define texture2D texture
#define pow2( x ) ( ( x ) * ( x ) )
uniform mat4 lampEye; uniform sampler2D lampSeen, sceneDepth; uniform vec3 lampColour; uniform vec4 sceneZ;
`;
const AIR = AIR_IN + LOOK + BEAM + /* glsl */`
varying vec3 vW;
void main() {
  vec3 v = normalize( vW - cameraPosition ), o = ( lampEye * vec4( cameraPosition, 1. ) ).xyz * vec3( 1., 1., - 1. ), d = mat3( lampEye ) * v * vec3( 1., 1., - 1. );
  /* where the eye's ray enters and leaves the cone */
  float k = ${f(AIR_K)}, z0 = ${f(0.027 / AIR_K)}, h = o.z + z0, a = dot( d.xy, d.xy ) - k * k * d.z * d.z, b = dot( o.xy, d.xy ) - k * k * h * d.z, c = dot( o.xy, o.xy ) - k * k * h * h, q = b * b - a * c;
  if ( a <= 1e-4 || q <= 0. ) discard;
  q = sqrt( q ); vec2 t = vec2( - b - q, - b + q ) / a, s = ( vec2( .001, ${f(AIR_L)} ) - o.z ) / ( abs( d.z ) < 1e-5 ? 1e-5 : d.z );
  t = vec2( max( max( t.x, min( s.x, s.y ) ), 0. ), min( t.y, max( s.x, s.y ) ) );
  float depth = texelFetch( sceneDepth, min( ivec2( gl_FragCoord.xy * sceneZ.zw ), textureSize( sceneDepth, 0 ) - 1 ), 0 ).r;
  t.y = min( t.y, sceneZ.x / ( sceneZ.y - depth ) / - ( v.x * viewMatrix[ 0 ].z + v.y * viewMatrix[ 1 ].z + v.z * viewMatrix[ 2 ].z ) );
  if ( t.y <= t.x ) discard;
  float step1 = ( t.y - t.x ) / ${f(STEPS)}, at = t.x + step1 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), sum = 0.;
  for ( int i = 0; i < ${STEPS}; i ++ ) { vec3 p = o + d * at; at += step1; float near = texture( lampSeen, .5 + .5 * p.xy / ( p.z * ${f(Math.tan(HALF))} ) ).r; if ( near * p.z < 1.004 ) sum += lampBeam( p.z, length( p.xy ) ) * smoothstep( ${f(AIR_L)}, ${f(AIR_L * 0.45)}, p.z ) * pow2( max( 1. - dot( p.xy, p.xy ) / pow2( ( p.z + z0 ) * k ), 0. ) ); }
  vec3 c3 = lampColour * sum * step1; c3 *= xlLook.x; c3 = mix( 12.92 * c3, 1.055 * pow( max( c3, vec3( 1e-5 ) ), vec3( 1. / 2.4 ) ) - .055, step( .0031308, c3 ) );
  gl_FragColor = vec4( max( c3 * xlLeft() + xlGrain().rgb, 0. ), 0. );
}
`;
/* Specks of dust. They fill a box of 34 x 30 x 34 cm that goes with the beam, but each keeps its own place in the room and drifts slowly: the beam passes over them and does not carry them along.
   time: second of the film */
const DUST = AIR_IN + BEAM + /* glsl */`
attribute vec4 seed; uniform vec4 box; uniform vec3 pixels; uniform float time; varying float glow;
void main() {
  vec3 size = vec3( .34, .30, .34 ), p = fract( seed.xyz + time * ( seed.wxy - vec3( .5, .72, .5 ) ) * vec3( .016, .012, .016 ) + .012 * sin( time * .5 * ( .4 + seed.yzx ) + seed.zxy * 40. ) - box.xyz / size ) * size - .5 * size + box.xyz;
  vec4 v = viewMatrix * vec4( p, 1. ); vec3 q = ( lampEye * vec4( p, 1. ) ).xyz * vec3( 1., 1., - 1. ); gl_Position = projectionMatrix * v; glow = 0.; gl_PointSize = 0.;
  if ( q.z < .004 ) { gl_Position = vec4( 2., 2., 2., 1. ); return; }
  /* out of focus a speck is a wide faint disc, in focus a small bright point */
  float unit = projectionMatrix[ 1 ][ 1 ] * pixels.x * .5, wide = 1.6 + .00012 * unit / - v.z + abs( 1. / - v.z - 1. / pixels.y ) * unit * .0085, free = step( textureLod( lampSeen, .5 + .5 * q.xy / ( q.z * ${f(Math.tan(HALF))} ), 0. ).r * q.z, 1.004 );
  wide = min( wide, 14. * pixels.z ); glow = free * lampBeam( q.z, length( q.xy ) ) * smoothstep( .24, .07, q.z ) * smoothstep( .44, .30, length( q.xy ) / ( q.z + .02 ) ) * mix( .12, 1., seed.w * seed.w * seed.w ) * ( .45 + .55 * abs( sin( time * ( .6 + 1.6 * seed.x ) + seed.y * 30. ) ) ) * min( 1., pow2( .00022 * unit / v.z ) ) * 9. / ( wide * wide ); gl_PointSize = wide + 1.;
  if ( glow < .8 ) gl_Position = vec4( 2., 2., 2., 1. );
}
`, SPECK = AIR_IN + LOOK + /* glsl */`
varying float glow;
void main() { float r = length( gl_PointCoord - .5 ) * 2.; vec3 c = lampColour * glow * smoothstep( 1., .55, r ) * ( .7 + .3 * r ); c = pow( max( c, vec3( 0. ) ), vec3( .4545 ) ); gl_FragColor = vec4( min( c, vec3( .8 ) ) * xlLeft(), 0. ); }
`;
/* ================================================================ the line on the lower edge of the base
   A ribbon 0.12 mm above the round wall. Its numbers repeat the radius (35 mm) and the thickness (31.5 mm) of the base in tools.mjs (R, TB): change them together. The lower edge is the one at the
   tool. go: where the line begins, how much of the edge it covers, both in turns, and its strength. The line is 1 mm wide, but never narrower than 1.8 and never wider than 2.6 CSS pixels */
const LINE = /* glsl */`
uniform vec3 go; uniform float pixels; varying vec4 at;
void main() {
  float a = 6.28319 * ( go.x + go.y * position.x ), unit = - ( modelViewMatrix * vec4( 0., 0., .0315, 1. ) ).z * pixels, w = clamp( .001, 1.8 * unit, 2.6 * unit ), l = go.y * .2207;
  at = vec4( l * position.x, ( w + 2. * unit ) * position.y - unit, w, l ); gl_Position = projectionMatrix * modelViewMatrix * vec4( .03512 * cos( a ), .03512 * sin( a ), .0316 - at.y, 1. );
}
`, LINE_IN = LOOK + /* glsl */`
uniform vec3 go; varying vec4 at;
void main() { float r = at.z * .5, d = length( vec2( go.y < 1. ? max( r - min( at.x, at.w - at.x ), 0. ) : 0., at.y - r ) ); gl_FragColor = vec4( .169, .471, 1., clamp( ( r - d ) / fwidth( at.y ) + .5, 0., 1. ) * go.z * xlLeft() ); }
`;
/* Puts the lamp into the light part of all shaders of three.js, once for the whole page. The lines that view.mjs looks for in the same text stay as they are. When a new three.js has changed a text
   that is needed here this throws an error */
function teach(THREE) {
  const C = THREE.ShaderChunk; if (C.lampLight) return; C.lampLight = LAMP;
  const swap = (chunk, what, by) => { if (!C[chunk].includes(what)) throw new Error('effects.mjs: three.js changed near ' + what); C[chunk] = C[chunk].replace(what, by); };
  /* for shaders that ask only for the light at a place, without shadow (getSpotLightInfo): it has the spread and the falloff of this lamp as well */
  swap('lights_pars_begin', 'float getSpotAttenuation(', BEAM + 'float getSpotAttenuation(');
  swap('lights_pars_begin', 'if ( spotAttenuation > 0.0 ) {', 'if ( spotLight.decay < 0.0 ) {\n\t\t\tfloat lampZ = dot( lVector, spotLight.direction );\n\t\t\tlight.color = spotLight.color * lampBeam( lampZ, sqrt( max( dot( lVector, lVector ) - lampZ * lampZ, 0.0 ) ) );\n\t\t\tlight.visible = light.color.g > 0.0;\n\t\t} else if ( spotAttenuation > 0.0 ) {');
  C.shadowmap_pars_fragment += '\n#if NUM_SPOT_LIGHT_MAPS > 0\n' + LAMP + '#endif\n';          /* LAMP works in fragment shaders only. No vertex shader reads this part, but some read lights_pars_begin */
  const four = C.lights_fragment_begin.match(/spotLightCoord = vSpotLightCoord[\s\S]*?: directLight\.color;/); if (!four) throw new Error('effects.mjs: three.js changed near spotLightCoord');
  swap('lights_fragment_begin', four[0], `if ( spotLight.decay < 0.0 ) { directLight.color = lampLight( spotLight, spotLightMap[ SPOT_LIGHT_MAP_INDEX ], geometryPosition, nonPerturbedNormal ); } else {\n\t\t\t${four[0]}\n\t\t\t}`);
  swap('lights_fragment_begin', 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );\n\t#if NUM_SPOT_LIGHT_MAPS > 0\n\t\tif ( spotLights[ 0 ].decay < 0.0 ) irradiance += lampBack( spotLights[ 0 ], spotLightMap[ 0 ], geometryPosition, geometryNormal );\n\t#endif');
}

export function build(THREE, M, F, o = {}) {
  teach(THREE);
  const V3 = THREE.Vector3, root = new THREE.Group(); root.name = 'effects';

  /* ---------------------------------------------------------------- the lamp and its picture */
  const lamp = new THREE.SpotLight(0xfff7ec, 0, REACH, HALF, 0.3, -MIRROR); lamp.name = 'work light'; root.add(lamp, lamp.target);
  const seen = new THREE.WebGLRenderTarget(SEE, SEE, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, stencilBuffer: false });
  seen.texture.name = 'what the lamp sees'; lamp.map = seen.texture; const eye = lamp.shadow.camera; eye.near = 0.010; eye.layers.set(LAYER);
  const back = { value: new THREE.Color(0.4, 0.4, 0.4) };
  const see = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { back }, vertexShader: `varying float far;
    void main() { vec4 p = vec4( position, 1. );
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      p = modelViewMatrix * p; far = - p.z; gl_Position = projectionMatrix * p; }`, fragmentShader: 'varying float far; uniform vec3 back; void main() { gl_FragColor = vec4( 1. / far, back ); }' });
  /* the lit place as a whole: worked out in a small picture of its own, then put into the corner. A picture cannot be read and written at the same time */
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const place = new THREE.WebGLRenderTarget(2, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false });
  const step = (uniforms, fragmentShader) => { const m = new THREE.Mesh(sheet, new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader })); m.frustumCulled = false; return m; };
  const gather = step({ seen: { value: seen.texture } }, PLACE), put = step({ place: { value: place.texture } }, 'uniform sampler2D place; void main() { gl_FragColor = texelFetch( place, ivec2( gl_FragCoord.xy ), 0 ); }');
  /* The colour a thing gives back, one for the whole thing. Wood keeps its colour in the pattern (tint). Metal scatters little light, and a thing with colours at its vertices is darker on the whole */
  const own = new THREE.Color(), tint = new THREE.Color(); let give = 1;
  see.onBeforeRender = (r, s, c, g, e) => { const m = Array.isArray(e.material) ? e.material[0] : e.material; if (!m || !m.color) own.setRGB(0.4, 0.4, 0.4); else { own.copy(m.color); if (m.mt && m.mt.kind === 'wood') own.lerp(tint.setRGB(m.mt.tint.x, m.mt.tint.y, m.mt.tint.z), 0.5).multiplyScalar(1.7); if (m.metalness > 0.5) own.multiplyScalar(0.3); if (m.vertexColors) own.multiplyScalar(0.6); } back.value.copy(own).multiplyScalar(give); see.uniformsNeedUpdate = true; };

  /* the light in the air: one mesh for the cone, one for the dust */
  const screen = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const airU = { lampEye: { value: eye.matrixWorldInverse }, lampSeen: { value: seen.texture }, sceneDepth: { value: null }, lampColour: { value: new THREE.Color() }, sceneZ: { value: new THREE.Vector4(1, 1, 0.5, 0.5) } }, dustU = { ...airU, lampColour: { value: new THREE.Color() }, box: { value: new THREE.Vector4() }, time: { value: 0 }, pixels: { value: new THREE.Vector3(800, 2, 1) } };
  const cone = new THREE.CylinderGeometry(0.0275, 0.0275 + (AIR_K + 0.01) * AIR_L, AIR_L, 40, 1); cone.rotateX(-Math.PI / 2).translate(0, 0, AIR_L / 2);
  const beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({ ...screen, uniforms: airU, vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1. ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: '#define XL_TONE 0\n' + AIR })); beam.name = 'beam'; beam.renderOrder = 40;
  const N = 260, seeds = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) { const v = Math.sin(i * 12.9898 + 4.1414) * 43758.5453; seeds[i] = v - Math.floor(v); }
  const specks = new THREE.BufferGeometry(); specks.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); specks.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  const dust = new THREE.Points(specks, new THREE.ShaderMaterial({ ...screen, uniforms: dustU, vertexShader: DUST, fragmentShader: '#define XL_TONE 0\n' + SPECK })); dust.name = 'dust'; dust.renderOrder = 41; dust.frustumCulled = beam.frustumCulled = false; root.add(beam, dust);

  /* One line for each wrist, there only while it shines. userData.on: is the thing wanted now? before() makes it visible */
  const show = (e, on) => { e.userData.on = !!on; e.visible = !!on; }, band = new THREE.PlaneGeometry(1, 1, 120, 1).translate(0.5, 0.5, 0), lines = {}, pixels = { value: 1e-3 };
  for (const side of ['right', 'left']) {
    const m = lines[side] = new THREE.Mesh(band, new THREE.ShaderMaterial({ ...screen, side: THREE.BackSide, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { go: { value: new V3() }, pixels }, vertexShader: LINE, fragmentShader: '#define XL_TONE 0\n#define texture2D texture\n#define pow2( x ) ( ( x ) * ( x ) )\n' + LINE_IN }));
    m.name = 'line ' + side; m.renderOrder = 42; m.frustumCulled = false; show(m, false);
  }
  const line = {
    put(side, base) { base.add(lines[side]); },
    set(side, { grow = 1, line = 0 } = {}) { lines[side].material.uniforms.go.value.set(0, grow, line); show(lines[side], line > 0.004 && grow > 0); }
  };

  const D = new V3(), P = new V3(), Q = new THREE.Quaternion(), FWD = new V3(0, 0, 1); let level = 0, held = null;          /* held: the tool the lamp sits in */
  const light = {
    lamp, seen, place, beam, dust,
    /* at: middle of the lens, dir: where it shines, both a THREE.Vector3 or [x, y, z]. level: 0..1.5, 1 is 0.92 candela. air: how much one sees of the beam and the dust, 0: nothing. bounce: how much
       light comes back from the lit place. time: second of the film. lamp.intensity can be changed afterwards (player.mjs does): then the lit place changes, beam and dust stay */
    set({ at, dir, level: v = level, air = 1, bounce = 1, time = 0 } = {}) {
      give = bounce;
      level = clamp(v, 0, 1.5);
      if (at) { lamp.position.set(...(at.isVector3 ? at.toArray() : at)); }
      if (dir) { D.set(...(dir.isVector3 ? dir.toArray() : dir)).normalize(); }
      lamp.target.position.copy(lamp.position).add(D); eye.up.set(0, 1, 0); if (Math.abs(D.y) > 0.985) eye.up.set(0, 0, 1);
      lamp.intensity = level < 0.002 ? 0 : 0.92 * level;
      beam.position.copy(lamp.position); beam.quaternion.setFromUnitVectors(FWD, D); airU.lampColour.value.copy(lamp.color).multiplyScalar(lamp.intensity * air * 0.0070); dustU.lampColour.value.copy(lamp.color).multiplyScalar(lamp.intensity * air * 0.0042);
      dustU.box.value.set(...P.copy(lamp.position).addScaledVector(D, 0.13).toArray(), 0); dustU.time.value = time; const on = lamp.intensity > 0 && air > 0; show(beam, on); show(dust, on);
    },
    /* the lamp sits in this tool and shines along its +z. front: metres from the mount face to the lens. The mirror of the tool shines as well. Everything of this tool stays out of the light */
    follow(tool, v, more = {}, front = 0.1500) { held = tool; const l = tool.userData.light; if (l && l.mirror) l.mirror.material.emissiveIntensity = 2.8 * v; tool.updateWorldMatrix(true, false); light.set({ at: P.set(0, 0, front).applyMatrix4(tool.matrixWorld), dir: D.set(0, 0, 1).applyQuaternion(tool.getWorldQuaternion(Q)), level: v, ...more }); }
  };
  D.set(0, -1, 0); light.set({ at: [0, 1, 0], dir: [0, -1, 0], level: 0 });

  /* ---------------------------------------------------------------- in every frame, before the picture is drawn */
  const clear = new THREE.Color(), narrow = new THREE.PerspectiveCamera(64, 1, 0.01, 0.52), cut = new THREE.Frustum(), way = new THREE.Matrix4(), box = new THREE.Box3();
  let joined = null; const all = [beam, dust, lines.right, lines.left];
  /* beam, dust and line use the numbers of the picture itself (view.U): exposure, noise, the side where the page takes over; the beam also reads how far away things are (view.tPre) */
  function join(view, camera) {
    if (joined !== view) { joined = view; for (const e of all) Object.assign(e.material.uniforms, view.U); }
    airU.sceneDepth.value = view.tPre.depthTexture; const n = camera.near, e = camera.far; airU.sceneZ.value.set(n * e / (e - n), e / (e - n), view.tPre.width / view.W, view.tPre.height / view.H); dustU.pixels.value.set(view.H, view.away(camera), view.H / 640);
  }
  /* The line begins where the camera sees it. Its first ninth, 40 degrees, is drawn from one end to the other in the middle of the front while the tool turns; then both ends run round to the back.
     pixels: metres of one CSS pixel at a distance of one metre */
  function face(view, camera) {
    pixels.value = 2 / (camera.projectionMatrix.elements[5] * view.H / view.scale);
    for (const side in lines) { const m = lines[side], g = m.material.uniforms.go.value; if (m.visible) { m.worldToLocal(P.setFromMatrixPosition(camera.matrixWorld)); g.x = Math.atan2(P.y, P.x) / Math.PI / 2 - Math.max(1 / 9, g.y) / 2; } }
  }
  /* REST: names of the things in rooms.mjs that need no shadow from this lamp, because nobody sees it: the bar with its holders, the cupboards under the worktop, the tools that wait. When
     a name changes there, change it here as well, or the lamp draws these things too, which only costs time */
  const REST = /^(bar|holders|linings|inside|front|spare tools)$/, ball = new THREE.Sphere();
  function sees(e) {
    if (!e.visible) return;
    const m = Array.isArray(e.material) ? e.material[0] : e.material, away = e === held || REST.test(e.name);
    if (e.isMesh) {
      let on = !away && !!m && !m.transparent && m.depthWrite && m.visible && m.side !== THREE.BackSide && (e.castShadow || e.receiveShadow);
      if (on) {
        if (!e.geometry.boundingBox) e.geometry.computeBoundingBox(); if (e.isInstancedMesh && !e.boundingBox) e.computeBoundingBox();
        box.copy(e.isInstancedMesh ? e.boundingBox : e.geometry.boundingBox).applyMatrix4(e.matrixWorld).getBoundingSphere(ball); const d = P.copy(ball.center).sub(lamp.position).length();
        on = (e.castShadow || ball.radius > 0.25) && cut.intersectsBox(box) && (d < ball.radius || Math.acos(clamp(P.dot(D) / d, -1, 1)) - Math.asin(ball.radius / d) < 0.40);
      }
      if (on) e.layers.enable(LAYER); else e.layers.disable(LAYER);
    }
    if (!away) for (const c of e.children) sees(c);
  }
  const twin = new THREE.Scene(), speck = new THREE.PlaneGeometry(1e-4, 1e-4); twin.add(new THREE.Mesh(speck, see), new THREE.InstancedMesh(speck, see, 1));          /* a single thing and many copies: each kind has a shader of its own */
  /* Draws what the lamp sees and gives back the number of its draw calls. Robot, tools and lamp have to be at their places before it, view.render() comes after it.
     fresh: the first two calls show everything, also what is off, so that no shader is made in the middle of the film */
  let fresh = 2;
  function before(view, scene, camera) {
    const r = view.renderer || view; for (const e of all) e.visible = e.userData.on || fresh > 0;
    scene.updateMatrixWorld();
    if (view.U) { join(view, camera); face(view, camera); }
    if (!lamp.intensity && fresh < 1) return 0;
    fresh--;
    /* Only what stands in the bright part of the beam is drawn. Of the things that throw no shadow only the large ones, with a radius above 0.25 m: the light ends on them. Not the tool that holds the
       lamp, and not the things in REST */
    lamp.shadow.updateMatrices(lamp); cut.setFromProjectionMatrix(way.multiplyMatrices(narrow.projectionMatrix, eye.matrixWorldInverse)); sees(scene);
    const was = { target: r.getRenderTarget(), auto: r.autoClear, bg: scene.background, over: scene.overrideMaterial, alpha: r.getClearAlpha(), world: scene.matrixWorldAutoUpdate }; r.getClearColor(clear);
    r.setRenderTarget(seen); r.setClearColor(0x000000, 0); r.autoClear = true; scene.background = null; scene.overrideMaterial = see; scene.matrixWorldAutoUpdate = false;
    if (fresh > 0) r.render(twin, eye);
    const n = r.info.render.calls; r.render(scene, eye); const calls = r.info.render.calls - (r.info.autoReset ? 0 : n);
    /* the lit place as a whole, into the corner */
    r.setRenderTarget(place); r.render(gather, flat); r.autoClear = false; seen.viewport.set(0, 0, 2, 1); r.setRenderTarget(seen); r.render(put, flat); seen.viewport.set(0, 0, SEE, SEE);
    scene.overrideMaterial = was.over; scene.background = was.bg; scene.matrixWorldAutoUpdate = was.world; r.autoClear = was.auto; r.setClearColor(clear, was.alpha); r.setRenderTarget(was.target);
    return calls;
  }
  /* Asks for the shaders of the lamp's own picture, so that the browser compiles them in the background. view.prepare() cannot know them: they belong to a material and a target of this module. The
     compile() of r has to count the lamps of the scene of the film, or three.js makes other programs than the pictures need: see how player.mjs calls this */
  function ready(r) { const was = r.getRenderTarget(); for (const [what, by, target] of [[twin, eye, seen], [gather, flat, place], [put, flat, seen]]) { r.setRenderTarget(target); r.compile(what, by); } r.setRenderTarget(was); }
  return { root, light, line, before, ready };
}
