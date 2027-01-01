export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const len=(a)=>Math.hypot(a[0],a[1],a[2]);
export const unit=(a)=>{const l=len(a)||1e-12;return[a[0]/l,a[1]/l,a[2]/l];};
export const mix=(a,b,u)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export const RAD=Math.PI/180;
export const qmul=(a,b)=>[
 a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
 a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
export const qinv=(q)=>[-q[0],-q[1],-q[2],q[3]];
export const qrot=(q,v)=>{const t=mul(cross(q,v),2);return add(add(v,mul(t,q[3])),cross(q,t));};
export const qturn=(axis,angle)=>{const s=Math.sin(angle/2);return[axis[0]*s,axis[1]*s,axis[2]*s,Math.cos(angle/2)];};
export const qunit=(q)=>{const l=Math.hypot(q[0],q[1],q[2],q[3])||1;return[q[0]/l,q[1]/l,q[2]/l,q[3]/l];};
export const qlog=(q)=>{const s=Math.hypot(q[0],q[1],q[2]),a=2*Math.atan2(s,Math.abs(q[3])),k=(s<1e-9?2:a/s)*(q[3]<0? -1:1);return[q[0]*k,q[1]*k,q[2]*k];};
export const qexp=(r)=>{const a=len(r);return a<1e-12?[r[0]/2,r[1]/2,r[2]/2,1]:qturn(mul(r,1/a),a);};
export function qbasis(x,y,z){
 const t=x[0]+y[1]+z[2];let s,q;
 if(t>0){s=0.5/Math.sqrt(t+1);q=[(y[2]-z[1])*s,(z[0]-x[2])*s,(x[1]-y[0])*s,0.25/s];}
 else if(x[0]>y[1]&&x[0]>z[2]){s=2*Math.sqrt(1+x[0]-y[1]-z[2]);q=[0.25*s,(y[0]+x[1])/s,(z[0]+x[2])/s,(y[2]-z[1])/s];}
 else if(y[1]>z[2]){s=2*Math.sqrt(1+y[1]-x[0]-z[2]);q=[(y[0]+x[1])/s,0.25*s,(z[1]+y[2])/s,(z[0]-x[2])/s];}
 else{s=2*Math.sqrt(1+z[2]-x[0]-y[1]);q=[(z[0]+x[2])/s,(z[1]+y[2])/s,0.25*s,(x[1]-y[0])/s];}
 return qunit(q);
}
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
const axes=(q)=>[qrot(q,X),qrot(q,Y),qrot(q,Z)];
export const DOWN=[0,-1,0];
export function aim(point,dir=DOWN,side=Z,length=0){
 const z=unit(dir);let y=sub(side,mul(z,dot(side,z)));
 if(len(y)<1e-4)y=sub(X,mul(z,dot(X,z)));
 y=unit(y);
 return{p:sub(point,mul(z,length)),q:qbasis(cross(y,z),y,z)};
}
export const points=(place)=>qrot(place.q,Z);
export const tip=(place,length=0)=>add(place.p,mul(points(place),length));
export const back=(place,m)=>({...place,p:sub(place.p,mul(points(place),m))});
export const shift=(place,v)=>({...place,p:add(place.p,v)});
export const turned=(place,degrees)=>({...place,q:qmul(place.q,qturn(Z,degrees*RAD))});
export const BODY={
 half:0.18,
 upper:0.30,fore:0.27,
 hand:0.10,base:0.0315,
 hinge:0,
 soft:0.94,full:0.995,
 fold:37,
 lift:50,
 calm:88,
 limit:{deltoid:[-8,88],elbow:[0,143],wrist:[0,114]}
};
export const TEAM={...BODY,half:0.19,upper:0.345,fore:0.325,hinge:0.016};
export function arm(side,body){
 const b={...BODY,...body},s=side==='left'?1:-1,L1=b.upper,L2=b.fore;
 const mid=unit([s*0.15,-0.50,0.85]),low=unit(sub(DOWN,mul(mid,-mid[1]))),out=mul(cross(mid,low),s);
 return{
  side,s,body:b,S:[s*b.half,0,0],L1,L2,D:b.hand+b.base,mid,low,out,
  a1:Math.asin(b.hinge/L1),a2:Math.asin(b.hinge/L2),
  far:(L1+L2)*b.soft,most:(L1+L2)*b.full,least:Math.sqrt(L1*L1+L2*L2-2*L1*L2*Math.cos(b.fold*RAD))
 };
}
export function elbowAt(A,u,lift=A.body.lift){
 const c=Math.cos(lift*RAD),s=Math.sin(lift*RAD),e=[A.low[0]*c+A.out[0]*s,A.low[1]*c+A.out[1]*s,A.low[2]*c+A.out[2]*s];
 return unit(sub(e,mul(add(A.mid,u),dot(u,e)/Math.max(1e-6,1+dot(A.mid,u)))));
}
function tame(A,d){
 const w=A.most-A.far,n0=A.least,n1=A.least*1.06,v=n1-n0;
 return d>A.far?A.most-w*Math.exp((A.far-d)/w):d<n1?n0+v*Math.exp((d-n1)/v):d;
}
const over=(x,w)=>(x<=0?0:x<w?x*x/(2*w):x-w/2);
function bones(A,u,d,[tx,ty,tz],lift){
 const e=elbowAt(A,u,lift),c=(A.L1*A.L1-A.L2*A.L2+d*d)/(2*d),h=Math.sqrt(Math.max(0,A.L1*A.L1-c*c)),E=add(A.S,add(mul(u,c),mul(e,h)));
 const x=cross(u,e),y1=unit(sub(A.S,E)),z1=cross(x,y1),ca=Math.cos(A.a1),sa=Math.sin(A.a1),y=add(mul(y1,ca),mul(z1,sa)),z=sub(mul(z1,ca),mul(y1,sa));
 const inner=Math.acos(clamp((A.L1*A.L1+A.L2*A.L2-d*d)/(2*A.L1*A.L2),-1,1)),j4=Math.PI-inner+A.a1+A.a2;
 const cb=Math.cos(j4),sb=Math.sin(j4),fy=sub(mul(y,cb),mul(z,sb)),fz=add(mul(z,cb),mul(y,sb)),hy=mul(tz,-1);
 const m01=dot(x,hy),m11=dot(fy,hy),m21=dot(fz,hy),s6=Math.hypot(m01,m21),flat=s6<1e-7;
 return{e,E,inner,j:[Math.atan2(y[2],y[1]),Math.asin(clamp(-y[0],-1,1)),Math.atan2(z[0],x[0]),j4,
  flat?0:Math.atan2(m01,m21),Math.atan2(s6,m11),flat?Math.atan2(dot(x,ty),dot(x,tx)):Math.atan2(dot(fy,tx),-dot(fy,ty))]};
}
export function solve(A,place,o=place){
 const T=axes(place.q),z=T[2],v=sub(sub(place.p,mul(z,A.D)),A.S),d0=len(v)||1e-9,u=mul(v,1/d0),d=tame(A,d0),B=A.body;
 let lift=o.lift??B.lift,b=bones(A,u,d,T,lift);
 if(o.lift===undefined){
  const need=1.5*over(b.j[5]/RAD-B.calm,20)+2.2*over(-3-b.j[1]*A.s/RAD,6),room=95-lift;
  lift+=room*(1-Math.exp(-need/room))+(o.raise||0);
  if(lift!==B.lift)b=bones(A,u,d,T,lift);
 }
 const short=Math.abs(d0-d),tight=[],L=B.limit,at={deltoid:b.j[1]*A.s/RAD,elbow:b.j[3]/RAD,wrist:b.j[5]/RAD},W=add(A.S,mul(u,d));
 for(const k in L)if(at[k]<L[k][0]-0.01||at[k]>L[k][1]+0.01)tight.push(k+' '+at[k].toFixed(0)+'\u00b0');
 return{
  ok:short<5e-4&& !tight.length,short,why:[short<5e-4?'':d0>d?'too far':'too near',...tight].filter(Boolean).join(', '),
  reach:d0/(A.L1+A.L2),elbow:b.inner/RAD,bend:at.wrist,lift,side:A.side,S:A.S,E:b.E,W,e:b.e,p:add(W,mul(z,A.D)),q:place.q,j:b.j
 };
}
export const JOINTS=['shoulder','deltoid','upper','elbow','fore','wrist','flange'];
export function joints(THREE,A){
 const b=A.body,h=b.hinge,P={arm:A},g=(x=0,y=0,z=0)=>{const q=new THREE.Group();q.position.set(x,y,z);return q;};
 P.shoulder=g(...A.S);P.deltoid=g();P.upper=g();P.elbow=g(0,-Math.sqrt(A.L1*A.L1-h*h),h);P.fore=g(0,0,-h);
 P.wrist=g(0,-Math.sqrt(A.L2*A.L2-h*h),0);P.flange=g();P.seat=g(0,-b.hand,0);P.seat.rotation.x=Math.PI/2;P.mount=g(0,0,b.base);
 [...JOINTS,'seat','mount'].reduce((a,k)=>{if(a)P[a].add(P[k]);return k;},'');
 return P;
}
export function pose(P,j){
 P.shoulder.rotation.x=j[0];P.deltoid.rotation.z=j[1];P.upper.rotation.y=j[2];P.elbow.rotation.x= -j[3];
 P.fore.rotation.y=j[4];P.wrist.rotation.x=j[5];P.flange.rotation.y=j[6];
}
export class TwoArms{
 constructor(torso,parts,body){
  this.torso=torso;this.parts=parts;
  this.arms={left:arm('left',body),right:arm('right',body)};
  this.last={left:null,right:null};
  this.wound={left:[0,0],right:[0,0]};
  this.onshort=null;
  this.tq=torso.quaternion.clone();this.tp=torso.position.clone();
 }
 update(){this.torso.updateWorldMatrix(true,false);this.torso.getWorldQuaternion(this.tq);this.torso.getWorldPosition(this.tp);return this;}
 local(place){const q=qinv(this.tq.toArray());return{...place,p:qrot(q,sub(place.p,this.tp.toArray())),q:qmul(q,place.q)};}
 set(side,place,o=place){
  const r=solve(this.arms[side],this.local(place),o),was=this.last[side],w=this.wound[side];
  pose(this.parts[side],r.j);
  [4,6].forEach((k,i)=>{const a=r.j[k]/RAD;w[i]=was?w[i]+((a-w[i]+540)%360+360)%360-180:a;});
  this.last[side]=r;
  if(!r.ok&&this.onshort)this.onshort(side,r);
  return r;
 }
 point(side,name){return add(qrot(this.tq.toArray(),this.last[side][name]),this.tp.toArray());}
}
export function report(list,body){
 const A={left:arm('left',body),right:arm('right',body)};
 return list.map(([name,side,place,o])=>{
  const r=solve(A[side],place,o);
  return`${r.ok?'ok ':'NO '} ${name.padEnd(26)} ${side.padEnd(5)}  reach ${(r.reach*100).toFixed(0).padStart(3)} %   elbow ${r.elbow.toFixed(0).padStart(3)}\u00b0   bend ${r.bend.toFixed(0).padStart(3)}\u00b0${r.ok?'':`   ${r.why}${r.short>=5e-4?`, ${(r.short*1000).toFixed(0)} mm short`:''}`}`;
 }).join('\n');
}
