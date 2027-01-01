import{aim,arm,solve,TEAM}from'./arms.mjs';
const N=17,CAP=[0.031,0.034],MID=[0.587,0.283],FROM=[0.5,0.163],TO=[0.672,0.414],STEP=0.645,EDGE=0.0012,COVER=0.69;
const OPEN=0.13,NEXT=0.024,DRY=0.2,GOLD=0.4,KEEP=0.73,LEAVE=0.05,REST=1,LAST=0.05;
const{min,max,abs,sqrt,sign}=Math,clamp=(v,a=0,b=1)=>min(b,max(a,v)),soft=(u)=>(u=clamp(u))*u*(3-2*u),mix=(a,b,u)=>a+(b-a)*u,back=(y)=>0.5-Math.sin(Math.asin(1-2*y)/3);
const way=(d)=>0.23+0.5*abs(d);
export function plan(F,pose){
 return F.CALLS.filter((c)=>c.word).map((c)=>{
 const{arm:side,tool,word:b,set:m}=c,A=arm(side,TEAM),e=c.on-LAST,row=[];
 const{S,E,W}=((t)=>{const q=F.arm(F[side.toUpperCase()],t),l=F.lean(t);return solve(A,{...aim(q.p,q.a,q.f),p:[q.p[0],q.p[1]-F.SHOULDER.y+l/4,q.p[2]-F.SHOULDER.z-l]});})(pose||m||b),z=F.camera(m||b).az;
 const now=[[S,E,0.345],[E,W,0.325]].map(([a,b,l])=>((b[0]-a[0])*Math.cos(z)-(b[2]-a[2])*Math.sin(z))/l),limb= +(abs(now[1])>0.65),own=sign(now[limb]);
 const thin=(c)=> /[()"–/]/.test(c),wide=(c)=>STEP*CAP[limb]*(thin(c)?0.8:1),long=(text)=>[...text].reduce((v,c)=>v+wide(c),0);
 const name=c.fn+'(',full=name+c.v+')',first=m?name+(F.TOOLS[tool].unit?'0–100)':'on/off)'):full,most=long(first),x=clamp(MID[limb]+own*long(full)/2,FROM[limb]+(own>0)*most,TO[limb]-(own<0)*most);
 const put=(c,k,w0,w=w0)=>row.push({c,k,w0,w,wide:wide(c),gold:false,open:0.1,fold:0.1,s:0.1,z:0.1,q:0.1});let p=0;
 [...full].forEach((c,i)=>{
  const j=first.indexOf(c,p),v=i>=name.length&&i<full.length-1,w=v?0.8:0.3;
  for(;p<j;p++)put(first[p],1,0.1);
  j<0?put(c,2,w):(p++,put(c,0,m&&v?0.1:w,w));row.at(-1).gold=v;
 });
 const edge=(text)=>[x,x-own*long(text)].sort((a,b)=>a-b),[lo,hi]=edge(first),[near,far]=edge(full),n=row.length,up=m?1:-1,from=m?EDGE:COVER,to=m?hi:lo,run=way(to-from),along=own*up<0,L=abs(to-from);
 const old=row.filter((l)=>l.k!==2),gone=row.filter((l)=>l.k!==1);let s=abs(x-from);
 old.forEach((l,i)=>{s+=l.wide;l.open=along?run*back(min(1,(s-l.wide*0.3)/L)):run-0.06+i*NEXT;});gone.forEach((l,i)=>{l.fold=NEXT*(own>0?gone.length-1-i:i);});
 const last=max(...old.map((l)=>l.open)),shut=along?old[0].open+0.06:last,door=m?lo:hi,rush=along?0.4*shut:way(door-from),tail=(gone.length-1)*NEXT+LEAVE,all=tail+way(far),pace=clamp((e-F.stands(c)-REST)/all,0.85,1.12),q=e-all*pace,
  lead=last+OPEN/2+DRY,swift=clamp((b-(c.calm||0))/lead,0.64,c.slow||1);
 return{call:c,side,tool,limb,own,row,x,near,far,from,to,run,door,shut,rush,tail,pace,swift,a:b-lead*swift,b,m:m||1e9,q,ring:q+pace*(LEAVE+way(near)),e,text:[first,full]};
 });
}
const HOOK='diffuseColor.rgb = max(s.color, 0.);';
const HEAD=(W)=>`uniform sampler2D wTex; uniform vec4 wP, wS, wL[${N}], wQ[5];
float wAt(vec2 p, vec4 l) { vec2 t = textureLod(wTex, (clamp(p, vec2(-31.5, -63.5), vec2(31.5, 63.5)) + vec2(32. + floor(l.y) * 64., 64.)) / vec2(${W}., 128.), 0.).rg; return mix(t.x, t.y, fract(l.y) * 1.25) * 2. - 1.; }
`;
const BODY=`{
vec2 c = vec2(s.p.x, s.p.z - wP.w), e = vec2(sin(wP.y), cos(wP.y)), p = vec2(wP.x + s.p.y, atan(e.x * c.y - e.y * c.x, dot(c, e)) * length(c)); float shut = 1., rim = p.x;  p.x += .7 * wQ[2].y / length(wQ[2].xz) * (length(c) - dot(c, e));
if (wP.z != 0. && abs(p.y) < .034) {
int m = wL[8].x < p.x ? 8 : 0; m += wL[m + 4].x < p.x ? 4 : 0; m += wL[m + 2].x < p.x ? 2 : 0; m += wL[m + 1].x < p.x ? 1 : 0;
vec4 a = wL[m], b = wL[m + 1], l = (p.x - a.x) * (b.z < 0. ? -b.z : 1.) < (b.x - p.x) * (a.z < 0. ? -a.z : 1.) ? a : b; float z = max(abs(l.z), .03); vec2 on = wP.z * vec2(l.z < 0. ? -1. / z : -1., 1. / z), q = on * (p - vec2(l.x, 0.)) + vec2(0., 1.8), u = on * dFdx(p), v = on * dFdy(p);
float ink = dot(clamp(vec4(wAt(q - u * .375 - v * .125, l), wAt(q - u * .125 + v * .375, l), wAt(q + u * .125 - v * .375, l), wAt(q + u * .375 + v * .125, l)) / min(max(length(u), length(v)) / 14., 1.) * 1.5 + .5, 0., 1.), vec4(.25)) * smoothstep(.06, .2, z) * wS.w;
s.color = mix(s.color, mix(vec3(.0045, .0075, .018), vec3(.36, .151, .0037), max(-l.w, 0.)), ink); s.glow += vec3(.006, .16, 1.05) * ink * max(l.w, 0.); s.coat *= 1. - ink; s.rough = mix(s.rough, .9, ink);
if (abs(p.x - l.x) < .0125) shut = smoothstep(.45, .1, z);
}
vec3 r = s.p - wQ[3].xyz, h = r * mat3(wQ[0].xyz, wQ[1].xyz, wQ[2].xyz); h.xy *= wQ[3].w / (wQ[3].w - h.z);
vec4 k = wQ[4]; float d = h.x * k.y + abs(h.y) * k.x > k.w ? h.x * k.x - abs(h.y) * k.y : wQ[0].w - length(vec2(h.x - k.z, h.y)), x = h.y * wQ[1].w > 0. ? wQ[2].w + h.z * wQ[2].y + h.y * wQ[1].w : p.x, px = length(vec2(dFdx(d), dFdy(d))), w = .5 * clamp(.001, 1.8 * px * xlUnit.x, 2.6 * px * xlUnit.x);
float ink = clamp((w - length(vec2(d, max(max(wS.x - x, x - wS.y) + w, 0.)))) / px + .5, 0., 1.) * shut;
ink = max(ink, clamp((2. * w + ${EDGE} - rim) / px + .5, 0., 1.) * smoothstep(0., .004, wS.z * .115 - abs(p.y)) * min(1., 2. - wS.z)) * step(0., h.z + .02) * wS.w;
s.color *= 1. - ink; s.coat *= 1. - ink; s.glow += vec3(.006, .16, 1.05) * ink;
}
`;
export function build(THREE,M,robot,F){
 const list=[],glyphs=[...new Set(plan(F).flatMap((e)=>e.row.map((l)=>l.c)))],W=64*glyphs.length,size=W*128,data=new Uint8Array(size*2),tex=new THREE.DataTexture(data,W,128,THREE.RGFormat),white=robot.M.white,root=new THREE.Group(),[d,v,r0,r1,z0,J]=Array.from({length:6},()=>new THREE.Vector3()),rel=new THREE.Matrix4(),put=(q,v,w)=>q.set(v.x,v.y,v.z,w),lay=(r)=>r.addScaledVector(d,-r.dot(d)).normalize();
 tex.magFilter=tex.minFilter=THREE.LinearFilter;
 const fit=(pose)=>{list.splice(0,99,...plan(F,pose));for(const{row}of list)for(const l of row){const g=glyphs.indexOf(l.c);l.g=g+l.w*0.8;l.g0=g+l.w0*0.8;}};fit();
 const draw=async()=>{
 const c=document.createElement('canvas'),x=c.getContext('2d'),turn=()=>new Promise((go)=>setTimeout(go)),far=[];
 let face='"Martian Mono"';if(!(await document.fonts.load(`condensed 300 84px ${face}`)).length)document.fonts.add(await new FontFace(face='Arm','url(/fonts/martian-mono-latin.woff2)',{weight:'100 800',stretch:'75%'}).load());
 c.width=W;c.height=256;x.textAlign='center';
 [300,700].forEach((w,k)=>{x.font=`condensed ${w} 84px ${face}`;glyphs.forEach((g,i)=>x.fillText(g,i*64+32,k*128+96));});
 const p=x.getImageData(0,0,W,256).data;
 for(const s of[1,-1]){
  let d=Float64Array.from({length:size*2},(_,i)=>{const c=(p[i*4+3]/255-0.5)*s;return c> -0.5?max(0,-c)**2:1e9;});
  for(const st of[1,-1,W,-W]){await turn();d=d.map((v,i)=>{for(let k=1;k<15&&k*k<v;k++)v=min(v,(d[i+k*st]??1e9)+k*k);return v;});}
  far.push(d);await turn();
 }
 const[a,b]=far;let f=a.map((v,i)=>sqrt(b[i])-sqrt(v));for(const st of[1,W])f=f.map((v,i)=>(f[i-st]+2*v+f[i+st])/4);
 f.forEach((v,i)=>{data[i%size*2+ +(i>=size)]=255*clamp(0.5+v/28);});
 tex.needsUpdate=true;
 };
 const skin=[white,robot.M.core].filter(Boolean);root.visible=false;
 const arms=['right','left'].map((side)=>{
 const P=robot.parts[side],L=Array.from({length:N},()=>new THREE.Vector4()),S=new THREE.Vector4(),shells=[];
 const parts=[['upper',0],['elbow',1,-0.016,'upper',-0.016],['fore',1,0,'upper',-0.016,'elbow'],['wrist',2,0,'fore'],['flange',2]].map(([key,limb,z=0,before,hinge=0,plane=key])=>{
  const s=[0.7692,0.4246,0.1][limb],u=new THREE.Vector4(s,0,1,z),Q=Array.from({length:5},()=>new THREE.Vector4());
  const own=skin.map((q)=>{
  const m=q.clone(),one=m.onBeforeCompile.one||{};(m.onBeforeCompile=()=>{}).one={...one,key:one.key+' words',own(h){
   one.own(h);for(const[k,value]of Object.entries({wTex:tex,wP:u,wL:L,wS:S,wQ:Q}))h.uniforms[k]={value};
   if(!h.fragmentShader.includes(HOOK))console.error('no line',HOOK);
   h.fragmentShader=h.fragmentShader.replace('void main() {',HEAD(W)+'$&').replace(HOOK,BODY+'$&');
  }};return m;
  });
  for(const c of P[key].children)if(!/^(left|right)\./.test(c.name))c.traverse((o)=>{const was=o.material,g=o.geometry,m=g&&own[skin.indexOf(was)];if(m){g.computeBoundingBox();shells.push({o,m,was,lo:s+g.boundingBox.min.y-0.03,hi:s+g.boundingBox.max.y+0.03});root.add(new THREE.Mesh(g,m));}});
  return{o:P[key],u,limb,Q,before:P[before],hinge,plane:P[plane]};
 });
 return{hand:P.mount.children,L,S,shells,parts};
 });
 function bend({o,u,Q,before,hinge,plane}){
 rel.copy(o.matrixWorld).invert();v.setFromMatrixColumn(plane.matrixWorld,2).transformDirection(rel);rel.multiply((before||o).matrixWorld);
 r0.setFromMatrixColumn(rel,1);z0.setFromMatrixColumn(rel,2);J.addVectors(z0,v).multiplyScalar(hinge/(1+z0.dot(v))).addScaledVector(v,u.w-hinge);
 d.sub(J);put(Q[3],J,d.length());d.normalize();const f=before?1/sqrt(1-r0.dot(d)**2):0;lay(r0);lay(r1.set(0,-1,0));v.copy(r0).sub(r1).normalize();z0.crossVectors(v,d);const c=abs(z0.dot(r0)),i=max(0.01,v.dot(r0)),R=min(0.022,0.0215*i/max(c,1e-3));
 put(Q[0],z0.dot(r0)<0?z0.negate():z0,R);put(Q[1],v,f/i);put(Q[2],d,u.x+J.y);Q[4].set(i,c,R/i,R*c/i);
 }
 function set(t,camera,ink=1){
 for(const{hand,L,S,shells,parts}of arms){
  let e,n=0,a=9,z=0;for(const o of hand)for(const w of list)if(w.tool===o.name&&t>w.a&&t<w.e+0.1)e=w;
  if(e){
  const{row,own,x,m,limb,from,to,door,near,far,shut,rush,tail,pace,swift}=e,late=t>e.q,u=late?(t-e.q)/pace:(t-e.a)/swift,turn=(t-m)/F.SETS,count=row.length;let s=x;
  if(late)S.set(mix(near,EDGE,soft((u-LEAVE)/way(near))),mix(far,EDGE,soft((u-tail)/way(far))),clamp((t-e.ring)/(e.e-e.ring))+max(0,t-e.e)*10,ink);
  else{const p=mix(from,to,soft(u/e.run)),q=mix(from,door,soft((u-shut)/rush+1));S.set(min(p,q),t<e.b?max(p,q):-9,m<1e8?max(0,2-u/0.12):0,ink);}
  if(S.y>S.x){a=S.x;z=S.y;}if(S.z)a=EDGE;
  for(const l of row){
   const part=l.k?abs(l.k-2+soft(turn*1.5-(l.k>1)*0.5)):1,wide=l.wide*part*own/2,v=u-(late?l.fold:l.open),o=soft(v/OPEN),gold=l.gold&&(m>1e8||turn>0);
   l.s=s-=wide;s-=wide;l.z=(late?1-o:l.k<2?o:1)*(part<1? -part:1);
   l.q=late?mix(gold? -KEEP:0,1,soft(v/OPEN*2)):gold? -(m>1e8?1-(1-KEEP)*soft((v-OPEN)/GOLD):soft(turn*4)*(1-(1-KEEP)*soft((turn-2/3)*F.SETS/GOLD))):1-soft((v-OPEN/2)/DRY);
  }
  for(let i=0;i<count;i++){const l=row[own>0?count-1-i:i];if(l.z)L[n++].set(l.s,mix(l.g0,l.g,soft(turn)),l.z,l.q);}
  if(n){a=min(a,L[0].x);z=max(z,L[n-1].x);}
  for(const p of parts){const{o,u}=p;o.worldToLocal(d.copy(camera.position));u.y=Math.atan2(d.x,d.z-u.w);u.z=p.limb===limb?own*67.2/CAP[limb]:0;bend(p);}
  }
  for(let i=0;i<shells.length;i++){const c=shells[i];c.o.material=z>c.lo&&a<c.hi?c.m:c.was;}
  while(n<N)L[n++].set(9,0,0,0);
 }
 }
 const end=()=>{list.length=0;};
 return{root,list,fit,set,ready:draw().catch((e)=>{end();console.warn('words',e.message);}),dispose(){end();set(0);for(const o of root.children)o.material.dispose();root.removeFromParent();tex.dispose();}};
}
