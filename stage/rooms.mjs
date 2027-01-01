import{build as buildTools}from'./tools.mjs';
import{RoomLight}from'./light.mjs';
const TAU=Math.PI*2,FLOOR= -0.90,HALF=0.80;
const TOP={front:0.300,slot:[-0.195,-0.282],back:-0.345,thick:0.038,end:0.735};
const MOOD={bench:'workshop',lab:'laboratory',home:'home',kitchen:'kitchen',craft:'craft'};
const PLATE={eye:[0,0.80,2.34],at:[-0.25,-0.05,-3.0],wide:7.40,high:2.30,gain:{bench:0.95,lab:0.62,home:1,kitchen:1,craft:0.9}};
const GLOW={bench:0xffd2a0,lab:0xc4dcff,home:0xffba7c,kitchen:0xffc488,craft:0xffcf9e};
export function build(THREE,M,F,o={}){
 const V3=THREE.Vector3,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),ss=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
 const S=F.STATION,n=F.ROOMS.length,root=new THREE.Group();root.name='rooms';
 function outline(pts,step=45){
  const out=[],n=pts.length;
  pts.forEach((p,i)=>{
   const a=pts[(i+n-1)%n],b=pts[(i+1)%n],ux=a[0]-p[0],uy=a[1]-p[1],vx=b[0]-p[0],vy=b[1]-p[1],lu=Math.hypot(ux,uy),lv=Math.hypot(vx,vy),n0=[-uy/lu,ux/lu];
   const turn=Math.atan2(ux* -vy+uy*vx,-(ux*vx+uy*vy)),half=Math.max(1e-6,Math.abs(Math.tan(turn/2))),r=Math.min(p[2]||0.0003,0.49*Math.min(lu,lv)/half),d=r*half,s=turn>0?1:-1;
   const cx=p[0]+ux/lu*d-n0[0]*r*s,cy=p[1]+uy/lu*d-n0[1]*r*s,k=Math.max(1,Math.ceil(Math.abs(turn)*180/Math.PI/step-0.01)),a0=Math.atan2(n0[1],n0[0]);
   for(let q=0;q<=k;q++){const w=a0+turn*q/k,c=Math.cos(w),e=Math.sin(w);out.push([cx+c*r*s,cy+e*r*s,c,e,s>0?r:1]);}
  });
  return out;
 }
 const circle=(r,n=24,x=0,y=0)=>Array.from({length:n},(_,i)=>{const a=i/n*TAU,c=Math.cos(a),s=Math.sin(a);return[x+c*r,y+s*r,c,s];}),rect=(x0,y0,x1,y1,r)=>outline([[x0,y0,r],[x1,y0,r],[x1,y1,r],[x0,y1,r]]);
 function sweep(line,frames,{r=0,ends=true,soft=2}={}){
  const first=frames[0],last=frames[frames.length-1],turn=Array.from({length:soft+1},(_,i)=>i/soft*Math.PI/2),ring=(f,s,w)=>({f,inset:r*(1-Math.sin(w)),d:-s*r*(1-Math.cos(w)),a:Math.sin(w),b:s*Math.cos(w)}),plain=(f)=>({f,inset:0,d:0,a:1,b:0});
  const mid=frames.slice(1,-1).map(plain),rings= !ends?frames.map(plain):r?[...turn.map((w)=>ring(first,-1,w)),...mid,...turn.reverse().map((w)=>ring(last,1,w))]:[plain(first),...mid,plain(last)];
  const pos=[],nor=[],idx=[],n=line.length,put=(g,p,cap)=>{const{f,d}=g,i=Math.min(g.inset,p[4]||1),x=p[0]-p[2]*i,y=p[1]-p[3]*i;for(let c=0;c<3;c++){pos.push(f.o[c]+f.u[c]*x+f.v[c]*y+f.t[c]*d);nor.push(cap?f.t[c]*cap:(f.u[c]*p[2]+f.v[c]*p[3])*g.a+f.t[c]*g.b);}};
  for(const g of rings)for(const p of line)put(g,p);
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=a+n,e=b+n;idx.push(a,b,c,b,e,c);}
  if(ends)for(const[g,s]of[[rings[0],-1],[rings[rings.length-1],1]]){const at=pos.length/3;for(const p of line)put(g,p,s);for(const[a,b,c]of THREE.ShapeUtils.triangulateShape(line.map((p)=>{const i=Math.min(g.inset,p[4]||1);return new THREE.Vector2(p[0]-p[2]*i,p[1]-p[3]*i);}),[]))s>0?idx.push(at+a,at+b,at+c):idx.push(at+a,at+c,at+b);}
  return{pos,nor,idx};
 }
 const alongX=(line,x0,x1,r=0.0015)=>sweep(line.map(([z,y,a,b,c])=>[-z,y,-a,b,c]).reverse(),[x0,x1].map((x)=>({o:[x,0,0],u:[0,0,-1],v:[0,1,0],t:[1,0,0]})),{r});
 const around=(x,z)=>(w,ahead=0,out=0)=>{const s=Math.sin(w),c=Math.cos(w);return{o:[x+s*out,0,z+c*out+ahead],u:[s,0,c],v:[0,1,0],t:[-c,0,s]};};
 const turned=(line,x,z,k=24)=>{const f=around(x,z);return sweep(line,Array.from({length:k+1},(_,i)=>f(-i/k*TAU)),{ends:false});};
 const facing=(line,at,k=16)=>{const g=turned(line,0,0,k);for(const l of[g.pos,g.nor])for(let i=0;i<l.length;i+=3){const y=l[i+1];l[i+1]= -l[i+2];l[i+2]=y;}for(let i=0;i<g.pos.length;i+=3)for(let c=0;c<3;c++)g.pos[i+c]+=at[c];return g;};
 const fork=(line,x,z,arm,r=0.0018)=>{const f=around(x,z),q=1.5*Math.PI,out=0.0010;return sweep(line,[f(q,arm,out),f(q,arm*0.45,out*0.2),...Array.from({length:15},(_,i)=>f(q-Math.PI*i/14)),f(q-Math.PI,arm*0.45,out*0.2),f(q-Math.PI,arm,out)],{r});};
 function bent(line,pts,x,r=0.001,k=8){const c=new THREE.CatmullRomCurve3(pts.map(([y,z])=>new V3(0,y,z)),false,'centripetal'),fr=[];for(let i=0;i<=k;i++){const p=c.getPointAt(i/k),t=c.getTangentAt(i/k);fr.push({o:[x,p.y,p.z],u:[1,0,0],v:[0,t.z,-t.y],t:[0,t.y,t.z]});}return sweep(line,fr,{r});}
 function merge(list,painted){
  let nv=0,ni=0;for(const g of list){nv+=g.pos.length;ni+=g.idx.length;}
  const p=new Float32Array(nv),q=new Float32Array(nv),k=painted?new Float32Array(nv):null,x=new Uint32Array(ni);let v=0,i=0;
  for(const g of list){p.set(g.pos,v);q.set(g.nor,v);if(k)if(g.col)k.set(g.col,v);else for(let j=0;j<g.pos.length;j++)k[v+j]=g.rgb?g.rgb[j%3]:1;for(let j=0;j<g.idx.length;j++)x[i++]=g.idx[j]+v/3;v+=g.pos.length;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(q,3));if(k)g.setAttribute('color',new THREE.BufferAttribute(k,3));g.setIndex(new THREE.BufferAttribute(x,1));return g;
 }
 const mesh=(g,m,name,cast)=>{const e=new THREE.Mesh(g,m);e.name=name;e.castShadow= !!cast;e.receiveShadow=true;return e;};
 const FIT={driver:[[0.1350,0.02095],[0.1300,0.02172],[0.1255,0.02228]],pipette:[[0.1712,0.01064],[0.1670,0.01112],[0.1620,0.01168]],torch:[[0.1515,0.0262],[0.1513,0.0286],[0.1450,0.0306]],glue:[[0.1343,0.0181],[0.1335,0.0209],[0.1290,0.0225]],knife:[[0.2092,0.0149],[0.2050,0.0175],[0.2000,0.0198]]};
 const R=F.RAIL,BAR=outline([[-0.0060,-0.0035,0.0026],[0.0060,-0.0035,0.0026],[0.0060,0.0035,0.0026],[-0.0060,0.0035,0.0026]]);
 const CLAMP=outline([[-0.0170,-0.0155,0.006],[0.0165,-0.0155,0.005],[0.0165,-0.0012,0.0008],[0.0112,-0.0012],[0.0112,0.0012],[0.0165,0.0012,0.0008],[0.0165,0.0160,0.005],[-0.0170,0.0160,0.006]]).map(([a,b,...c])=>[a+R.z,b+R.y,...c]),JAW=R.y+0.0160;
 function holder(key,x){
  const z=F.SEAT.z,h=F.SEAT.y-F.HOLD[key],t=0.0015,body=[alongX(CLAMP,x-0.0090,x+0.0090,0.0018)],lining=[],metal=[turned(outline([[0,JAW-0.001],[0.0036,JAW-0.001],[0.0036,JAW+0.0024,0.0008],[0.0019,JAW+0.0024],[0.0019,JAW+0.0006],[0,JAW+0.0006]]),x,R.z+0.0128,14)];
  if(key==='soft'){
   const r=F.POST.soft;body.push(bent(circle(0.0062,14),[[R.y,R.z+0.012],[R.y,z-0.013],[R.y+0.004,z-0.004],[R.y+0.014,z],[h-0.010,z]],x,0.001,16),turned(outline([[0,h-0.0100],[0.0062,h-0.0100],[r,h-0.0050,0.003],[r,h-0.0017,0.0008],[0,h-0.0017]]),x,z));lining.push(turned(outline([[0,h-0.0018],[r-0.0007,h-0.0018],[r-0.0007,h,0.0009],[0,h]]),x,z));return{body,lining,metal};
  }
  let back,mid;
  if(key==='iron'){
   const a=F.RING.iron,b=a+0.0120;back=z-b;mid=h-0.0052;body.push(fork(outline([[a,h-0.0088,0.0020],[b,h-0.0088,0.0030],[b,h-0.0014,0.0014],[a,h-0.0014,0.0010]]),x,z,a*0.95));lining.push(fork(outline([[a+0.0020,h-0.0018],[b-0.0020,h-0.0018],[b-0.0020,h,0.0009],[a+0.0020,h,0.0009]]),x,z,a*0.95-0.0016,0.0006));
  }else{
   const[a,b,c]=FIT[key].map(([d,r])=>[r+0.00028,F.SEAT.y-d]),w=0.0042;back=z-Math.max(b[0],c[0])-t-w;mid=(a[1]+c[1])/2-0.0014;
   lining.push(fork(outline([a,[a[0]+t*0.6,a[1]-t,0.0004],[b[0]+t,b[1]-t*0.7,0.0015],[c[0]+t,c[1],0.0006],[c[0],c[1]+0.0004,0.0006],[b[0],b[1],0.0015]]),x,z,a[0]*0.80-0.0010,0.0004));
   body.push(fork(outline([[a[0]+0.0004,a[1]-0.0042,0.0012],[Math.max(a[0],b[0]-0.004)+t+w*0.7,a[1]-0.0042,0.0030],[b[0]+t+w,b[1]-0.0020,0.0050],[c[0]+t+w*0.8,c[1]-0.0008,0.0018],[c[0]+t-0.0002,c[1]-0.0008,0.0006],[b[0]+t-0.0002,b[1]-t*0.8,0.0015],[a[0]+t*0.6,a[1]-t-0.0002,0.0004]]),x,z,a[0]*0.80));
  }
  const zb=back+0.0030;body.push(bent(BAR,mid>R.y+0.018?[[JAW-0.005,R.z+0.001],[(JAW+mid)/2-0.004,R.z+0.0015],[mid-0.005,Math.min(zb-0.0045,R.z+0.007)],[mid,zb]]:[[clamp(mid,R.y-0.0110,R.y+0.0110),R.z+0.0125],[clamp(mid,R.y-0.0125,R.y+0.0125)*0.5+mid*0.5,(R.z+0.0125+zb)/2+0.001],[mid,zb]],x));return{body,lining,metal};
 }
 const MARKS=`
float mkLine(vec2 p, vec4 l, float w) { vec2 a = p - l.xy, b = l.zw - l.xy; float d = length(a - b * clamp(dot(a, b) / dot(b, b), 0., 1.)), f = max(fwidth(p.x), 1e-5); return smoothstep(w + f, w - f * .4, d) * min(1., w / f * 1.6); }
float mkRing(vec2 p, vec3 c, float w) { float d = abs(length(p - c.xy) - c.z), f = max(fwidth(p.x), 1e-5); return smoothstep(w + f, w - f * .4, d) * min(1., w / f * 1.6); }
float mkSpot(vec2 p, vec3 c, float soft) { return smoothstep(c.z + soft, c.z - soft, length(p - c.xy)); }
`;
 function marked(m,name,code){
  const was=m.onBeforeCompile,key=m.customProgramCacheKey()+' '+name,f=(sh,r)=>{was(sh,r);sh.fragmentShader=sh.fragmentShader.replace('void main() {',MARKS+'void main() {').replace('diffuseColor.rgb = max(s.color, 0.);',`if (s.n.y > .5) { vec2 p = s.p.xz; vec4 cl = mtN(texture2D(mtMix, p * 7.)); ${code} } diffuseColor.rgb = max(s.color, 0.);`);};
  f.toString=()=>key;m.onBeforeCompile=f;m.customProgramCacheKey=()=>key;return m;
 }
 const list=(type,l)=>`${type}[${l.length}](${l.map((q)=>`${type}(${q.map((v)=>v.toFixed(4)).join(',')})`).join(',')})`;
 const CUTS=[[-0.402,0.045,-0.372,0.128],[-0.352,0.076,-0.336,0.121],[0.262,0.041,0.285,0.129],[0.318,0.071,0.323,0.107],[-0.232,0.092,-0.197,0.170]],LINES=[[-0.33,-0.11,-0.20,-0.075],[-0.31,-0.095,-0.215,-0.071],[0.21,-0.055,0.345,-0.118],[0.235,-0.020,0.300,-0.036],[-0.275,0.022,-0.180,0.005],[0.155,0.066,0.262,0.096],[0.36,-0.03,0.47,0.018],[-0.52,-0.02,-0.40,-0.052]],HOLES=[[-0.262,-0.031,0.0021],[-0.236,-0.036,0.0021],[0.232,0.018,0.0031],[0.392,-0.092,0.0021],[-0.168,0.118,0.0026],[0.470,0.052,0.0031]];
 const used=`for (int i = 0; i < ${CUTS.length}; i++) { float k = mkLine(p, ${list('vec4',CUTS)}[i], .00055); s.color *= 1. - .45 * k; s.rough += .2 * k; }
for (int i = 0; i < ${LINES.length}; i++) { float k = mkLine(p, ${list('vec4',LINES)}[i], .00020); s.color *= 1. - .34 * k; }
for (int i = 0; i < ${HOLES.length}; i++) { vec3 h = ${list('vec3',HOLES)}[i]; float k = mkSpot(p, h, .0002); s.color *= 1. - .86 * k; s.color *= 1. + .22 * mkRing(p, h + vec3(0., 0., .0006), .0004); }
{ float part = smoothstep(-.6, .5, cl.x); s.color *= 1. - .30 * part * mkRing(p, vec3(.300, -.072, .0425), .0011) - .16 * part * mkRing(p, vec3(.331, -.058, .0425), .0010); }
{ float o = mkSpot(p + cl.xy * .004, vec3(-.300, .020, .030), .018) * .24 + mkSpot(p + cl.yx * .005, vec3(.402, .030, .042), .026) * .20; s.color *= mix(vec3(1.), vec3(.62, .52, .44), o); s.rough -= .10 * o; }
{ float w = smoothstep(.16, .30, p.y) * (.6 + .3 * cl.x); s.color = mix(s.color, vec3(dot(s.color, vec3(.33))) * vec3(1.02, .97, .90), .28 * w); s.color *= 1. - .05 * smoothstep(.2, 2., cl.x) - .05 * smoothstep(.3, 1.8, cl.y); }`;
 const DOTS=[[-0.245,0.032,0.0030],[-0.236,0.041,0.0013],[0.196,0.071,0.0022],[0.372,-0.040,0.0034],[0.361,-0.029,0.0012],[-0.392,-0.081,0.0026],[0.158,-0.132,0.0016],[-0.166,0.104,0.0020]],SLITS=[[-0.36,0.02,-0.21,-0.03],[-0.34,0.052,-0.19,0.000],[0.17,0.112,0.30,0.075],[0.20,-0.02,0.33,-0.07]];
 const played=`for (int i = 0; i < ${SLITS.length}; i++) { float k = mkLine(p, ${list('vec4',SLITS)}[i], .00022); s.color = mix(s.color, s.color * 1.45 + .01, .5 * k); }
for (int i = 0; i < ${DOTS.length}; i++) { vec3 h = ${list('vec3',DOTS)}[i]; float k = mkSpot(p + cl.xy * .0003, h, .00025), n = float(i); s.color = mix(s.color, .24 + .17 * cos(6.28 * (n * .37 + vec3(.0, .33, .67))), k * .35); s.rough = mix(s.rough, .22, k); } vec4 fl = mtN(texture2D(mtMix, vec2(p.x * 9. + cl.x * .05, p.y * 41.))); s.color *= 1. + .035 * fl.y + .02 * fl.x;`;
 const ply=M.beech.with({color:0xd9bb92,A:[0.0029,0,0.0030,0.30],B:[0,0.8,0.62,1],tint:0xa57c4e});ply.mt.axis=new THREE.Matrix3().set(1,0,0,0,0,1,0,1,0);
 const own={
  rail:M.anodizedNatural.with({color:0x5f656d,roughness:0.42,A:[0.010,0.20,0.10,0.6]}),body:M.graphite.with({color:0xffffff,vertexColors:true,roughness:0.42}),pad:M.rubber.with({color:0xa88f6e,roughness:0.78}),
  bench:M.slate.with({color:0x25323f}),lab:M.shell.with({color:0xaab0b6}),home:M.beech.with({color:0xcbb08a,tint:0xa58258}),kitchen:M.slate.with({color:0x16282a}),craft:M.beech.with({color:0xd8bc94,tint:0xb48f63,B:[0,0.8,0,0.7]})
 };
 const rgb=(c)=>{const k=new THREE.Color(c);return[k.r,k.g,k.b];},HOLDER=rgb(0x2b2f36),INSIDE=rgb(0x0b0d11);
 const top={bench:marked(M.beechTop.with({color:0xa28a71,tint:0x816b52}),'used',used),lab:M.ceramic.with({color:0x9ba1a8,C:[1]}),home:M.beech.with({color:0xb8a893,tint:0x9e8b76,A:[0.115,0,0.0040,0.34],B:[0,0.8,0.22,0.8]}),kitchen:M.stone.with({color:0x484e55,A:[19,0.24,0.012,0.16],B:[0,0.02,0.015,0],tint:0x31373f,tint2:0x5a636e}),craft:marked(M.slate.with({color:0x5b6f65,roughness:0.66,clearcoat:0,A:[0.006,0.016,0.03,0.004]}),'played',played),...(o.tops||{})};
 const edge={bench:0.0045,lab:0.0030,home:0.0050,kitchen:0.0028,craft:0.0010};
 const WHOLE={glue:[0.0290,0.0605]},RIBS=[24,0.00085,0.0015,0.0660];
 const kinds=o.tools||buildTools(THREE,M,F).tools,stock={};
 function thin(g,m4,[turns,long,deep,from=0],[low,high]=[9,9]){
  const p=g.attributes.position,q=g.attributes.normal,c=g.attributes.color,at=new Map(),to=new Uint32Array(p.count),pos=[],nor=[],col=[],num=[],idx=[],v=new V3(),w=new V3(),m3=new THREE.Matrix3().getNormalMatrix(m4);
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(m4);w.fromBufferAttribute(q,i).applyMatrix3(m3).normalize();const r=Math.hypot(v.x,v.y),out=r>1e-5?(w.x*v.x+w.y*v.y)/r:0,way=Math.abs(w.z)>1.13*Math.abs(out)?(w.z>0?0:1):out>0?2:3,turn=r<0.0012?0:Math.round(Math.atan2(v.y,v.x)/TAU*turns+turns)%turns,key=v.y>0&&v.z>low&&v.z<high? -1-i:((Math.round((v.z-from)/long)+128)*128+Math.min(127,Math.round(r/deep)))*256+turn*4+way;let k=at.get(key);
   if(k===undefined){at.set(key,k=num.length);num.push(0);pos.push(0,0,0);nor.push(0,0,0);col.push(0,0,0);}to[i]=k;num[k]++;k*=3;pos[k]+=v.x;pos[k+1]+=v.y;pos[k+2]+=v.z;nor[k]+=w.x;nor[k+1]+=w.y;nor[k+2]+=w.z;if(c){col[k]+=c.getX(i);col[k+1]+=c.getY(i);col[k+2]+=c.getZ(i);}else{col[k]++;col[k+1]++;col[k+2]++;}
  }
  num.forEach((c,k)=>{const l=Math.hypot(nor[k*3],nor[k*3+1],nor[k*3+2])||1;for(let i=k*3;i<k*3+3;i++){pos[i]/=c;col[i]/=c;nor[i]/=l;}});
  const x=g.index;for(let i=0;i<x.count;i+=3){const a=to[x.getX(i)],b=to[x.getX(i+1)],c=to[x.getX(i+2)];if(a===b||b===c||c===a)continue;
   const A=a*3,B=b*3,C=c*3,ux=pos[B]-pos[A],uy=pos[B+1]-pos[A+1],uz=pos[B+2]-pos[A+2],vx=pos[C]-pos[A],vy=pos[C+1]-pos[A+1],vz=pos[C+2]-pos[A+2];if((uy*vz-uz*vy)*(nor[A]+nor[B]+nor[C])+(uz*vx-ux*vz)*(nor[A+1]+nor[B+1]+nor[C+1])+(ux*vy-uy*vx)*(nor[A+2]+nor[B+2]+nor[C+2])<0)idx.push(a,c,b);else idx.push(a,b,c);}return{pos,nor,col,idx};
 }
 const spare=(key)=>stock[key]||(stock[key]=(()=>{const g=kinds[key],out=[];g.updateWorldMatrix(true,true);const back=g.matrixWorld.clone().invert();g.traverse((e)=>{if(e.isMesh&&e.visible&& !e.material.transparent&&e.geometry.index&& !/mirror|led|lens|glass/i.test(e.material.name))out.push({m:e.material,g:thin(e.geometry,back.clone().multiply(e.matrixWorld),/shell/i.test(e.material.name)?[40,0.0012,0.0010]:key==='glue'&& /rubber/i.test(e.material.name)?RIBS:[24,0.0022,0.0015],WHOLE[key])});});return out;})());
 const hung=(g,x)=>{const pos=new Float32Array(g.pos.length),nor=new Float32Array(g.pos.length);for(let i=0;i<pos.length;i+=3){pos[i]=x+g.pos[i];pos[i+1]=F.SEAT.y-g.pos[i+2];pos[i+2]=F.SEAT.z+g.pos[i+1];nor[i]=g.nor[i];nor[i+1]= -g.nor[i+2];nor[i+2]=g.nor[i+1];}return{pos,nor,col:g.col,idx:g.idx};};
 const rooms=F.ROOMS.map((Q)=>{
  const g=new THREE.Group(),id=Q.id,t=TOP,e=edge[id],x0= -HALF+0.0012,x1=HALF-0.0012,low=id==='craft'?0.0030:t.thick,rail=[],body=[],inside=[],lining=[],front=[];g.name=id;root.add(g);
  const slab=(y0,y1,e0,e1,m,name)=>{const l=[[t.slot[0],t.front],[t.back,t.slot[1]]].map(([a,b])=>alongX(outline([[a,y0,e0],[b,y0,e0],[b,y1,e1],[a,y1,e1]],22.5),x0,x1));for(const s of[-1,1])l.push(alongX(outline([[t.slot[1]-0.006,y0],[t.slot[0]+0.006,y0],[t.slot[0]+0.006,y1-0.00005],[t.slot[1]-0.006,y1-0.00005]]),s<0?x0:t.end,s<0? -t.end:x1,0.0022));g.add(mesh(merge(l),m,name));};
  slab(-low,0,id==='craft'?0.0004:0.002,e,top[id],'top');if(id==='craft')slab(-t.thick,-low-0.0001,0.0015,0.0006,ply,'layers');
  for(const[z0,z1]of[[t.slot[0]-0.0008,t.slot[0]+0.0022],[t.slot[1]-0.0022,t.slot[1]+0.0008]])inside.push(alongX(rect(z0,-0.30,z1,-t.thick-0.0005),-t.end-0.003,t.end+0.003,0));
  const zf=t.front-0.024,col=(2*HALF-0.008)/3;inside.push(alongX(rect(-0.12,FLOOR+0.09,zf-0.021,-t.thick-0.004,0.002),-HALF,HALF,0),alongX(rect(-0.10,FLOOR,zf-0.070,FLOOR+0.09,0.002),-HALF,HALF,0),alongX(rect(t.back+0.006,-0.010,t.front-0.006,-0.006),HALF-0.006,HALF+0.006,0));
  for(let c=0;c<3;c++)for(const[y0,y1]of[[-0.190,-t.thick-0.007],[FLOOR+0.094,-0.193]]){
   const a= -HALF+0.004+c*col+0.0014,b=a+col-0.0028,m=(a+b)/2,yh=(y0+y1)/2+0.012;front.push(alongX(rect(zf-0.0195,y0,zf,y1,0.0016),a,b,0.0016));if(y0< -0.5)continue;
   if(id==='home'||id==='bench')(id==='home'?front:rail).push(facing(outline([[0,0],[0.008,0,0.001],[0.0065,0.010,0.004],[0.0150,0.016,0.004],[0.0150,0.023,0.004],[0,0.026,0.01]]),[m,yh,zf]));else if(id==='craft')inside.push(facing(outline([[0,-0.001],[0.0165,-0.001],[0.0165,0.0004],[0,0.0004]]),[m,yh,zf],24));
   else{rail.push(alongX(rect(zf+0.022,yh-0.004,zf+0.029,yh+0.004,0.0016),m-0.070,m+0.070,0.0016));for(const s of[-1,1])rail.push(facing(outline([[0,0],[0.0036,0],[0.0036,0.024],[0,0.024]]),[m+s*0.056,yh,zf],10));}
  }
  rail.push(alongX(circle(R.r,28,R.z,R.y),-R.half,R.half,0.003));for(const x of[-0.655,0,0.655])rail.push(turned(outline([[0,0.0002],[0.0140,0.0002,0.0006],[0.0140,0.0030,0.0012],[0.0068,0.0044,0.003],[0.0058,R.y-0.004],[0,R.y-0.004]]),x,R.z));
  let few=null;const by=new Map();for(const[key,x]of Q.rack){const h=holder(key,x),waits=Math.abs(Math.abs(x)-F.SEAT.x)>1e-6;if(waits&& !few)few=[rail,body,lining].map((l)=>l.reduce((n,q)=>n+q.idx.length,0));body.push(...h.body);lining.push(...h.lining);rail.push(...h.metal);if(waits)for(const q of spare(key)){if(!by.has(q.m))by.set(q.m,[]);by.get(q.m).push(hung(q.g,x));}}
  for(const q of body)q.rgb=HOLDER;for(const q of inside)q.rgb=INSIDE;
  g.add(mesh(merge(rail),own.rail,'bar',true),mesh(merge(body,true),own.body,'holders',true),mesh(merge(inside,true),own.body,'inside'),mesh(merge(lining),own.pad,'linings',true),mesh(merge(front),own[id],'front'));for(const[m,l]of by)g.add(mesh(merge(l,true),m,'spare tools',true));
  if(few)['bar','holders','linings'].forEach((n,i)=>{g.children.find((e)=>e.name===n).geometry.userData.few=few[i];});
  return g;
 });
 function backdrop(){
  const A=new V3(...PLATE.at),fw=A.clone().sub(new V3(...PLATE.eye)).normalize(),rt=new V3().crossVectors(fw,new V3(0,1,0)).normalize(),up=new V3().crossVectors(rt,fw),blank=new THREE.DataTexture(new Uint8Array([5,9,18,255]),1,1);blank.colorSpace=THREE.SRGBColorSpace;blank.needsUpdate=true;
  const u={pA:{value:blank},pB:{value:blank},at:{value:A},fw:{value:fw},rt:{value:rt},up:{value:up},box:{value:new THREE.Vector4(PLATE.wide,PLATE.high,960,0.024)},off:{value:new THREE.Vector4(0,9,9,F.WALL.z)},gain:{value:new THREE.Vector2(1,1)},hotA:{value:new THREE.Color()},hotB:{value:new THREE.Color()}};
  const loader=new THREE.TextureLoader(),base=o.plates||'/images/stage/',pics=F.ROOMS.map(()=>blank);
  const ready=Promise.all(F.ROOMS.map((Q,i)=>loader.loadAsync(base+Q.id+'.webp').then((t)=>{t.colorSpace=THREE.SRGBColorSpace;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;pics[i]=t;}).catch(()=>{})));
  const m=new THREE.MeshBasicMaterial({depthWrite:false,fog:false,toneMapped:false});
  shade(m,'rooms.mjs backdrop',u,`
uniform sampler2D pA, pB; uniform vec3 at, fw, rt, up; uniform vec4 box, off; uniform vec2 gain; uniform vec3 hotA, hotB;
vec3 far(sampler2D t, vec3 d, float x, vec3 hot) {
vec3 a = at + vec3(x, 0., 0.), p; float k = dot(a - cameraPosition, fw) / dot(d, fw); p = cameraPosition + d * k - a; vec2 q = vec2(dot(p, rt), dot(p, up)) / box.xy + .5, s = 1. / box.xy;
float near = distance(cameraPosition, vec3(0., .16, -.16)), r = box.w * max(k - near, 0.) / near, r0 = box.w * 1.06; r = sqrt(max(r * r - r0 * r0, 0.)) + box.x / box.z * .9;
float lod = max(0., log2(r * box.z / box.x * .42)); vec3 c = vec3(0.); for (int i = 0; i < 20; i++) { float w = (float(i) + .5) / 20.; vec2 e = r * sqrt(w) * vec2(cos(float(i) * 2.399963), sin(float(i) * 2.399963)); vec3 p = textureLod(t, q + e * s, lod).rgb; c += p * mix(vec3(1.), hot, smoothstep(.50, 1., max(p.r, max(p.g, p.b)))); } return c / 20.;
}`,`vec3 d = normalize(vP - cameraPosition); float wx = cameraPosition.z > off.w ? cameraPosition.x + d.x * (off.w - cameraPosition.z) / d.z : cameraPosition.x;
gl_FragColor = vec4(wx < off.z ? far(pA, d, off.x, hotA) * gain.x : far(pB, d, off.y, hotB) * gain.y, 1.);`);
  const e=new THREE.Mesh(new THREE.PlaneGeometry(16,7),m);e.position.set(-0.4,0.2,-3.2);e.renderOrder=10;e.frustumCulled=false;e.name='behind';e.userData={u,pics,ready};root.add(e);return e;
 }
 function shade(m,key,u,head,last){
  const f=(sh)=>{Object.assign(sh.uniforms,u);sh.vertexShader='varying vec3 vP;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvP = (modelMatrix * vec4(transformed, 1.)).xyz;');sh.fragmentShader='varying vec3 vP;\n'+sh.fragmentShader.replace('#include <common>','#include <common>\n'+head).replace('#include <opaque_fragment>',last).replace('#include <premultiplied_alpha_fragment>','');};
  f.toString=()=>key;m.onBeforeCompile=f;m.customProgramCacheKey=()=>key;
 }
 const lit=F.ROOMS.map((Q)=>new THREE.Color(GLOW[Q.id]).multiplyScalar(0.27));
 function wall(g,i){
  const W=F.WALL,deep=0.16,u={size:{value:new THREE.Vector4(W.w/2,W.soft*0.24,W.z,W.z-deep)},x:{value:0},wake:{value:1},left:{value:lit[i]},right:{value:lit[(i+1)%n]}},m=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,fog:false,toneMapped:false,premultipliedAlpha:true});
  shade(m,'rooms.mjs wall',u,`
uniform vec4 size; uniform float x, wake; uniform vec3 left, right;
float board(float k) { return fract(sin(k * 12.9898 + 4.1) * 43758.5453); }
vec4 hit(float q, float h, float lo, float hi) {
float w = size.x, up = .55 + .6 * smoothstep(.1, 1., h), high = smoothstep(.25, 1.1, h); vec3 near = (q < 0. ? left : right) * wake;
if (abs(q) > w) { float far = q < 0. ? (q + w) / min(lo + w, -1e-5) : (q - w) / max(hi - w, 1e-5); return far > 1. ? vec4(0.) : vec4(near * mix(.55, 1.15, far) * up, 1.); }
float e = w - abs(q);
if (e < .058) { vec3 c = vec3(.030, .032, .038) * (.8 + .5 * high); c += near * .85 * exp(-e / .0055) * up + near * .06 * exp(-e / .030); return vec4(c * (1. - .75 * smoothstep(.0035, 0., abs(e - .0545))), 1.); }
float b = (q + .0475) / .095, g = .0475 - abs(fract(b) - .5) * .095; vec3 c = vec3(.0125, .0165, .0285) * (.72 + .85 * high) * (.84 + .34 * board(floor(b))) + near * .030 * exp(-(e - .058) / .10);
c *= 1. - .82 * smoothstep(.0075, .0035, g); return vec4(c + vec3(.013, .017, .026) * smoothstep(.0150, .0085, g) * smoothstep(.0060, .0085, g) * (.6 + high), 1.);
}`,`
float k = (cameraPosition.z - size.z) / (cameraPosition.z - size.w), c0 = cameraPosition.x - x, lo = c0 + (-size.x - c0) * k, hi = c0 + (size.x - c0) * k, all = 0.; vec4 sum = vec4(0.);
for (int i = 0; i < 32; i++) { float t = (float(i) + .5) / 16. - 1., w = sqrt(1. - t * t); all += w; sum += w * hit(vP.x - x + size.y * t, vP.y, lo, hi); }
gl_FragColor = sum / all;`);
  const e=new THREE.Mesh(new THREE.PlaneGeometry(W.w+0.45,3.4),m);e.position.set(S/2,0.4,W.z);e.renderOrder=50;e.name='wall';e.userData={u};g.add(e);return e;
 }
 const back=backdrop(),walls=rooms.map(wall);
 const mixTop=new THREE.Color(),tint=new THREE.Color(),bounce=F.ROOMS.map((Q)=>{const m=top[Q.id],c=m.color.clone();if(m.mt&&m.mt.kind==='wood')c.lerp(tint.setRGB(m.mt.tint.x,m.mt.tint.y,m.mt.tint.z),0.5);return c;}),gain=F.ROOMS.map((Q)=>PLATE.gain[Q.id]||1),mood=F.ROOMS.map((Q)=>MOOD[Q.id]),hot=F.ROOMS.map((Q)=>new THREE.Color(GLOW[Q.id]).multiplyScalar(1.75));let light=null;
 const index=(k)=>(typeof k==='string'?F.ROOMS.findIndex((Q)=>Q.id===k):((k%n)+n)%n),free=(k,step,a,b,c)=>{while(k===a||k===b||k===c)k=(k+step+n)%n;return k;},place=(k,x)=>{const g=rooms[k];g.position.x=x;g.visible=Math.abs(x)<2.65;walls[k].userData.u.x.value=x+S/2;};
 function set({roll=0,from,to,u,room,mix,glow=1}={}){
  let a,b,part;if(from===undefined){const k=Math.floor(roll/S+1e-6);part=roll/S-k;a=index(k);b=index(k+1);}else{a=index(from);b=to===undefined?a:index(to);part=u||0;if(a===b){b=index(a+1);part=0;}}
  const x= -part*S,right=free((b+1)%n,1,a,b),left=free((a-1+n)%n,-1,a,b,right);for(let k=0;k<n;k++)if(k!==a&&k!==b&&k!==left&&k!==right)rooms[k].visible=false;place(left,x-S);place(a,x);place(b,x+S);place(right,x+2*S);
  const wake=0.16+0.84*ss(0,0.14,part)*ss(1,0.86,part);for(const w of walls)w.userData.u.wake.value=wake;
  walls[left].userData.u.right.value=lit[a];walls[a].userData.u.right.value=lit[b];walls[b].userData.u.right.value=lit[right];
  const q=back.userData.u,pics=back.userData.pics,dim=0.45+0.55*glow;q.pA.value=pics[a];q.pB.value=pics[b];q.off.value.set(x,x+S,x+S/2,F.WALL.z);q.gain.value.set(gain[a]*dim,gain[b]*dim);q.hotA.value=hot[a];q.hotB.value=hot[b];
  if(light){const A=room===undefined?a:index(room),B=room===undefined?b:(A+1)%n,k=mix===undefined?ss(0.38,0.62,part):mix;light.between(mood[A],mood[B],k,mixTop.copy(bounce[A]).lerp(bounce[B],k));light.dim(glow);}
 }
 function warm(k){if(light){light.map(mood[k]);light.r.initTexture(back.userData.pics[k]);}}
 function bring(renderer,scene,more={}){light=new RoomLight(renderer,scene,more);return light;}
 set();
 return{root,rooms,set,bring,warm,ready:back.userData.ready,walls,back,get light(){return light;},get look(){return light?light.look:{};}};
}
