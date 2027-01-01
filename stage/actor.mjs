import{TEAM,TwoArms,add,arm,solve,sub,turned}from'./arms.mjs';
export const SIDES=['right','left'];
const RAD=Math.PI/180,FLOOR= -0.90,EYES=0.66;
const CALM={colour:0.72,roughness:0.64,clearcoatRoughness:0.30};
const WAVES=0.0007;
const LINE={dark:0.55,near:0.5,far:1.4,left:0.25};
const CUT=0.0005;
const GAPS=[['deltoid','upper',0.0908,0.0475,0],['elbow','fore',0.0808,0.0402,0.016],['wrist','flange',0.0508,0.0338,0]];
function shade(parts,white){
 const done=new Set();
 for(const s of SIDES)for(const[above,below,y0,r0,back]of GAPS)for(const[name,z0]of[[above,back],[below,0]])parts[s][name].children[0].traverse((m)=>{
  if(m.material!==white||done.has(m.geometry))return;done.add(m.geometry);const{position:p,normal:n}=m.geometry.attributes;
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i)+z0,r=Math.hypot(x,z),d=p.getY(i)+y0;if(Math.abs(d)<0.0022&&r>r0-0.0045){n.setXYZ(i,x/r,0,z/r);if(above==='deltoid'&&Math.abs(d)>0.0002)p.setY(i,Math.sign(d)*Math.max(0.0002,Math.abs(d)-0.0006)-y0);}}
  n.needsUpdate=p.needsUpdate=true;
 });
}
function joint(wrist,seam){
 wrist.traverse((o)=>{
  if(o.material!==seam)return;const g=o.geometry,a=['position','normal','uv'].map((k)=>[...g.attributes[k].array]),I=[...g.index.array],n=72,k=a[0].length/3;
  for(const v of[-1,0,1])for(let i=0;i<=n;i++){const c=Math.cos(i/n*2*Math.PI),s=Math.sin(i/n*2*Math.PI),q=v?0.1:3;a[0].push(0.03395*c,0.0185-TEAM.hand+v*CUT,0.03395*s);a[1].push(q*c,v*0.98,q*s);a[2].push(0,0);}
  for(let j=0;j<2;j++)for(let i=0;i<n;i++){const p=k+j*(n+1)+i,q=p+n+1;I.push(p,q,p+1,p+1,q,q+1);}
  ['position','normal','uv'].forEach((name,i)=>g.setAttribute(name,new g.attributes[name].constructor(a[i],i<2?3:2)));g.setIndex(I);
 });
}
export const sizes=(F)=>({...TEAM,half:F.SHOULDER.x,upper:F.SHOULDER.L1,fore:F.SHOULDER.L2,base:F.D-TEAM.hand});
export const shape=(F,fine=0.6)=>({fine,size:{SX:F.SHOULDER.x,L1:F.SHOULDER.L1,L2:F.SHOULDER.L2,LW:TEAM.hand,TB:F.D-TEAM.hand}});
export const chest=(F,lean=0)=>[0,F.SHOULDER.y-lean*0.25,F.SHOULDER.z+lean];
const known=new Map();
const pair=(F)=>{if(!known.has(F))known.set(F,Object.fromEntries(SIDES.map((s)=>[s,arm(s,sizes(F))])));return known.get(F);};
export function limb(F,side,place,lean=0){
 const o=chest(F,lean),r=solve(pair(F)[side],{...place,p:sub(place.p,o)});
 return{...r,S:add(r.S,o),E:add(r.E,o),W:add(r.W,o),p:add(r.p,o)};
}
export function turnRing(tool,other,angle){
 const c=Math.cos(angle*RAD),s=Math.sin(angle*RAD);let found=false;
 for(const m of tool.children){
  const twin=m.isMesh&&other.children.find((o)=>o.isMesh&&o.material===m.material);if(!twin)continue;
  const{position:p,normal:n}=m.geometry.attributes,q=twin.geometry.attributes.position;let k=0;
  while(k<p.count&&k<q.count&&p.getX(k)===q.getX(k)&&p.getY(k)===q.getY(k)&&p.getZ(k)===q.getZ(k))k++;
  for(const a of[p,n]){for(let i=0;i<k;i++){const x=a.getX(i),y=a.getY(i);a.setXY(i,x*c-y*s,x*s+y*c);}a.needsUpdate=true;}
  if(k)found=true;
 }
 if(found)tool.userData.ring=angle;return found;
}
export class Robot{
 constructor(THREE,body,F,base=null){
  this.F=F;this.body=body;this.root=body.root;this.parts=body.parts;
  this.held={right:null,left:null};this.point=new THREE.Vector3();
  this.root.traverse((o)=>{if(o.isMesh)o.receiveShadow=true;});
  for(const s of SIDES){
   const P=this.parts[s],b=base&&base(s);
   if(!b)continue;
   P.base.parent.add(b);P.base.removeFromParent();
   if(P.halo)P.halo.removeFromParent();
  }
  const white=body.M.white;white.mt.A.x=WAVES;const calm=white.clone();calm.color.multiplyScalar(CALM.colour);calm.roughness=CALM.roughness;calm.clearcoatRoughness=CALM.clearcoatRoughness;
  for(const o of this.parts.torso.children)if(!/^(left|right|neck)/.test(o.name))o.traverse((m)=>{if(m.material===white)m.material=calm;});
  shade(this.parts,white);
  const line=this.line=new THREE.ShaderMaterial({
   uniforms:{dark:{value:0}},transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.ZeroFactor,blendDst:THREE.SrcColorFactor,
   vertexShader:'varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = p.xyz; gl_Position = projectionMatrix * p; }',
   fragmentShader:'uniform float dark; varying vec3 n, v; void main() { gl_FragColor = vec4(vec3(1. - dark * smoothstep(.30, .95, max(1., length(n)) * abs(dot(normalize(n), normalize(v))))), 1.); }'
  });
  joint(this.parts.right.wrist.children[0],body.M.seam);
  this.root.traverse((o)=>{if(o.material===body.M.seam){o.material=line;o.receiveShadow=false;}});
  this.arms=new TwoArms(this.parts.torso,this.parts,sizes(F));
 }
 stand(lean=0){
  const[x,y,z]=chest(this.F,lean);
  this.root.position.set(x,FLOOR,z);this.body.setHeight(y-FLOOR);
  this.root.updateMatrixWorld(true);this.arms.update();
 }
 reach(side,place,turn=0){return this.arms.set(side,turn?turned(place,turn):place);}
 report(side){return this.arms.last[side];}
 hold(side,tool){
  if(tool===this.held[side])return;
  const was=this.held[side],mount=this.parts[side].mount;
  if(was&&was.parent===mount)was.removeFromParent();
  this.held[side]=tool;
  if(tool){tool.position.set(0,0,0);tool.rotation.set(0,0,-(tool.userData.ring||0)*RAD);mount.add(tool);}
 }
 look(yaw,pitch){
  const a=yaw*RAD,b=pitch*RAD,far=0.6;
  this.body.look(this.point.set(Math.sin(a)*Math.cos(b)*far,EYES+Math.sin(b)*far,this.F.SHOULDER.z+Math.cos(a)*Math.cos(b)*far));
 }
 shine(dish=1,lamp=0.5){
  this.body.glow(dish);const l=this.parts.lamp;if(!l)return;
  if(this.lent){const h=this.lent;l.position.copy(h.p);l.target.position.copy(h.t);l.color.copy(h.c);Object.assign(l,h.o);this.lent=null;}
  l.intensity=lamp;
 }
 lend(from,at,lamp,wide=0.07,colour=[1,0.96,0.90]){
  const l=this.parts.lamp;if(!l)return;const far=Math.hypot(...sub(at,from)),q=this.point;
  if(!this.lent)this.lent={p:l.position.clone(),t:l.target.position.clone(),c:l.color.clone(),o:{angle:l.angle,distance:l.distance}};
  l.parent.updateWorldMatrix(true,false);l.position.copy(l.parent.worldToLocal(q.fromArray(from)));l.target.position.copy(l.parent.worldToLocal(q.fromArray(at)));
  l.color.setRGB(...colour);l.angle=Math.atan(wide/far);l.distance=far*1.3;l.intensity=lamp;
 }
 detail(mm){const u=Math.min(1,Math.max(0,(mm-LINE.near)/(LINE.far-LINE.near)));this.body.detail(mm);this.line.visible=this.body.M.seam.visible;this.line.uniforms.dark.value=LINE.dark*(1-u+u*LINE.left);}
}
