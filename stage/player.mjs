import*as FILM from'./film.mjs';
import{Player as Clock}from'./clock.mjs';
import{add,aim,mul,turned}from'./arms.mjs';
import{Robot,SIDES,chest,limb,shape,turnRing}from'./actor.mjs';
const FILES={
 three:()=>import('../vendor/three/three.module.min.mjs'),
 view:()=>import('./view.mjs'),
 materials:()=>import('./materials.mjs'),
 moods:()=>import('./moods.mjs'),
 body:()=>import('./robot.mjs'),
 tools:()=>import('./tools.mjs'),
 rooms:()=>import('./rooms.mjs'),
 effects:()=>import('./effects.mjs'),
 words:()=>import('./words.mjs'),
 bench:()=>import('./stool.mjs'),
 lab:()=>import('./lab.mjs'),
 home:()=>import('./shirt.mjs'),
 kitchen:()=>import('./melon.mjs'),
 craft:()=>import('./house.mjs')
};
const NEEDED=['three','view','materials','moods','body','tools','rooms'];
const RINGS={iron:-70,soft:-65};
const LIT=0.5;
const MOMENTS=['brings','writes','call'];
export const LIGHT={
 workshop:{az:-80,el:46,key:54,c:[1,0.935,0.86],soft:1.2,edge:5,fill:0.03,line:9,room:0.5,keep:0.6,work:1.8,hush:1},
 laboratory:{az:-76,el:46,key:46,c:[0.94,0.97,1],soft:1.6,edge:5,fill:0.08,line:8,room:0.6,keep:0.6,work:1.6,hush:1,matt:1.6},
 home:{az:-80,el:42,key:52,c:[1,0.91,0.80],soft:1.2,edge:5,fill:0.03,line:8,room:0.5,keep:0.5,work:0.85,hush:1},
 kitchen:{az:-80,el:48,key:48,c:[1,0.94,0.87],soft:1.2,edge:5,fill:0.03,line:9,room:0.5,keep:0.5,work:1,hush:1},
 craft:{az:-57,el:40,key:49,c:[1,0.95,0.89],soft:1.5,edge:5,fill:0.04,line:8,room:0.55,keep:0.5,work:1,hush:1}
};
const COOL=[0.42,0.60,1];
export const SMALL={
 bench:[[-1.4,-0.4,2.4,2.8,'right','ring',0.7],[2.8,3.2,9.25,9.65,'right','fore',1.1],[9.65,9.95,10.45,10.75,'right','ring',0.16],[10.75,11.3,13.75,14.15,'right','fore',1.1]],
 lab:[[0.2,0.9,1.8,2.3,'right','ring',0.6],[2.4,3.1,6.3,6.7,'left','fore',1.8],[6.7,7.3,11.6,12.6,'right','ring',0.6]],
 home:[[0.4,1.1,2.3,2.6,'right','ring',0.4],[2.6,2.95,6.8,7.2,'right','fore',0.9],[7.2,7.8,9.6,9.8,'right','ring',0.22],[9.8,10.1,12.6,12.9,'right','fore',0.7],[12.9,13.1,13.4,14,'right','ring',0.22]],
 kitchen:[[0.5,1.2,2.2,2.8,'right','ring',0.7],[4.1,4.8,7.4,7.8,'right','upper',1.2],[7.8,8.6,14.3,14.8,'left','ring',0.7],[14.8,15.4,17.8,18.2,'right','upper',1.2],[18.2,18.6,18.8,19.5,'left','ring',0.47]],
 craft:[[0.1,0.8,2.3,2.8,'right','ring',0.6],[7.6,8.4,11,11.8,'right','ring',0.5]]
};
const FROM={ring:{right:[-0.22,0.15,0.33],left:[0.10,0.15,0.36],wide:0.07},upper:{right:[-0.16,0.30,0.55],left:[0.16,0.30,0.55],wide:0.30},fore:{right:[-0.16,0.30,0.55],left:[0.16,0.30,0.55],wide:0.30}};
const DUSK={room:'bench',x:0,z:-0.42,r:0.34,share:1,more:1.2,t:[0,1.3,2.4,3.2]};
const FACE={room:'bench',dark:-0.16,t:[-1.6,-0.5,1.1,1.8]},CLOTH={room:'home',share:0.35,t:[-2.2,-1.0,8.9,10.1]};
const night=(o,m)=>({
 key:{az:o.az,el:o.el,r:2.6,w:1.2,h:1.2,c:o.c,k:o.key,soft:[0.25,0.25]},
 cards:[
  {az:o.az-12,el:30,r:3.2,w:3.4,h:3.2,c:o.c,k:o.soft,soft:[0.5,0.5]},
  {az:112,el:18,r:3.4,w:0.9,h:3.4,c:COOL,k:o.edge,soft:[0.5,0.4]},
  {az:8,el:14,r:4.2,w:3.4,h:2.8,c:[0.70,0.78,1],k:o.fill,soft:[0.5,0.5]}
 ],
 arches:[
  {ang:74,w:12,from:-128,to:-14,ends:22,c:o.c,c2:o.c,k:o.line,tail:[28,9,0.12]},
  {ang:112,w:7,from:58,to:138,ends:18,c:COOL,c2:COOL,k:3,tail:[22,12,0.10]},
  {ang:157,w:6,from:-124,to:124,ends:40,c:[0.80,0.90,1],c2:[0.80,0.90,1],k:0.9,tail:[12,8,0.10]}
 ],
 keep:o.keep,work:o.work,hush:o.hush,room:m.room.map((v)=>v.map((x)=>x*o.room)),rim:{az:150,el:34,c:COOL,k:0.5},fill:{...m.fill,k:o.matt||0.12}
});
export const STANDARD={
 film:FILM,
 files:{},
 text:0,
 at:0,
 ratio:0,
 pixels:2.4e6,
 quality:null,
 auto:true,
 page:true,
 head:0.5,
 run:0.5,
 most:10,
 fov:21,
 light:LIGHT,
 small:SMALL,
 lens:0.0075,
 name:0.033
};
const{PI,abs,min,max,round,sin,cos,tan}=Math,DEG=PI/180;
const clamp=(v,a=0,b=1)=>min(b,max(a,v)),soft=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u);};
const rest=(ms=0)=>new Promise((go)=>setTimeout(go,ms));
const idle=()=>new Promise((go)=>(typeof requestIdleCallback==='function'?requestIdleCallback(go,{timeout:120}):setTimeout(go,0)));
const say=(c)=>`${c.fn}(${c.v})`;
class Pace{
 constructor(THREE,view){Object.assign(this,{view,list:[],calm:0,wait:10,step:1,good:7,back:0,busy:false,pause:0,long:60,from:undefined,was:0,flat:new THREE.OrthographicCamera(-1,1,1,-1,0,1)});}
 picture(dt,hidden){
  const{view,list}=this,{level}=view;if(this.busy|| !(dt>0))return;
  if(dt>1){list.length=0;return;}
  if(this.pause>0){this.pause-=dt;return;}
  this.calm+=dt;list.push(dt);if(this.calm>10){if(this.back)this.step*=2;this.back=0;this.good=min(this.good,level);}
  if(hidden&&this.calm>this.wait&&level>0){this.back=level;this.go(this.good<level?this.good:max(0,level-this.step));return;}
  const early=list.length<40;if(early&&(list.length<8||list.reduce((a,b)=>a+b)<1))return;
  const m=[...list].sort((a,b)=>a-b)[list.length>>1],far=m/view.o.slow;if(early&&far<2)return;list.length=0;
  if(m<=view.o.slow){this.from=undefined;return;}
  if(this.back){this.wait*=2;this.step=1;this.good=max(this.good,level+1);this.go(this.back);this.back=0;return;}
  if(this.from===undefined||m<this.was*0.92){this.from=level;this.was=m;}
  let next=level<6?min(6,level+(far>4?3:far>2?2:1)):7;const[w,h,own]=view.css;while(next<3&& !own&&abs(view.ratio(w,h,next)-view.scale)<0.05)next++;
  if(next>6){next=this.from;this.from=undefined;this.pause=this.long;this.long*=4;}
  this.go(next);
 }
 go(level){const{view}=this;this.busy=true;this.calm=0;this.list.length=0;view.renderer.compileAsync(view.gather(view.take(level)).mesh,this.flat).catch(()=>{}).then(()=>{this.busy=false;if(!view.gone)view.quality(level);});}
}
export class Player{
 constructor(canvas=null,options={}){
  const o=this.o={...STANDARD,...options},F=this.F=o.film;
  this.canvas=canvas;this.log={steps:[],missing:[]};
  this.clock=new Clock(F);this.ears={};this.clock.on('*',(e)=>this.hear(e));
  this.box=[0,0,0];this.shot=null;this.up=0;this.next={right:null,left:null};this.rings={};this.had=new Set();this.told={right:'',left:''};this.word={right:[],left:[]};
  this.wanted=this.running=this.gone=this.lost=this.fixed=false;this.near=this.awake=true;
  this.may=new Set();this.asked=null;this.full=this.went=false;
  this.index=Object.fromEntries(F.ROOMS.map((R,i)=>[R.id,i]));
  this.homes={};F.ROOMS.forEach((R,i)=>{for(const[k,x]of R.rack)if(abs(abs(x)-F.SEAT.x)<1e-6)this.homes[k]=[i,x];});
  this.locks=Object.fromEntries(SIDES.map((s)=>[s,F[s.toUpperCase()].filter((k)=>k.lock)]));
  this.clock.seek(o.at);
 }
 on(type,fn){(this.ears[type]=this.ears[type]||[]).push(fn);return this;}
 tell(type,detail={}){
  const e={type,at:this.clock.at,...detail};
  for(const fn of[...(this.ears[type]||[]),...(this.ears['*']||[])])fn(e);
  if(this.o.page&&typeof document!=='undefined')document.dispatchEvent(new CustomEvent('xl-stage',{detail:e}));
 }
 hear({type,...e}){
  if(type==='attached')type='lock';
  if(type==='goes on')type='playing';
  if(type==='call')return;
  this.tell(type,e);
 }
 build(){return this.built||(this.built=this.make());}
 async piece(name,make){
  if(this.gone)throw new Error('the film was closed');
  await idle();const a=performance.now(),r=make();this.log.steps.push([name,round((performance.now()-a)*10)/10]);return r;
 }
 async file(name){
  try{return await(this.o.files[name]||FILES[name])();}catch(e){if(NEEDED.includes(name))throw e;this.log.missing.push(name+': '+e.message);return null;}
 }
 async make(){
  const{F,canvas,o,log}=this,from=performance.now(),files={};
  for(const k in FILES){files[k]=this.file(k);files[k].catch(()=>{});}
  const[THREE,look,stuff,moods,body,tools,rooms,effects]=await Promise.all(['three','view','materials','moods','body','tools','rooms','effects'].map((k)=>files[k]));
  log.files=round(performance.now()-from);this.THREE=THREE;this.files=files;
  const view=this.view=await this.piece('canvas',()=>new look.View(canvas,{transparent:false,most:o.pixels}));if(o.quality!==null)this.quality=o.quality;
  const scene=this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(o.fov,1,0.1,40);this.spot=new THREE.Vector3();
  await stuff.ahead(async()=>{if(this.gone)throw new Error('the film was closed');await idle();});
  const M=this.M=await this.piece('materials',()=>stuff.materials());
  if(effects)this.fx=await this.piece('effects',()=>effects.build(THREE,M,F));
  const T=this.T=await this.piece('tools',()=>{
   const t=tools.build(THREE,M,F,{face:true});for(const s of SIDES)t.base(s);
   for(const[k,a]of Object.entries(RINGS))if(t.tools[k]&&t.tools.torch&&turnRing(t.tools[k],t.tools.torch,a))this.rings[k]=a;return t;
  });
  const shell=await this.piece('robot',()=>body.build(THREE,{...M,anodized:M.graphite},shape(F)));
  const robot=this.robot=new Robot(THREE,shell,F,(s)=>T.bases[s].group);scene.add(robot.root);
  if(this.fx){scene.add(this.fx.root);for(const s of SIDES)this.fx.line.put(s,T.bases[s].group);}
  const set=this.set=await this.piece('rooms',()=>rooms.build(THREE,M,F,{tools:T.tools}));scene.add(set.root);
  this.moods=moods.MOODS;this.kinds=moods.NAMES;this.sun=stuff.room.mtKeyE.value;this.pool=stuff.room.mtPool.value;this.wide0=this.pool.clone();await this.piece('light',()=>this.lamps());
  const first=this.index[this.clock.room],also=(first+F.ROOMS.length-1)%F.ROOMS.length;this.props={};await this.prop(F.ROOMS[first].id);
  const words=await files.words;if(words){this.words=await this.piece('words',()=>words.build(THREE,M,robot.body,F));if(this.words.root)scene.add(this.words.root);}
  this.follow();this.pose();
  await this.piece('programs',()=>view.ask(scene,this.camera,this.others([F.ROOMS[first].id])));
  for(const i of[first,also])await this.piece('light of '+F.ROOMS[i].id,()=>set.warm(i));
  await Promise.all([set.ready,this.words&&this.words.ready]);
  const r=view.renderer;if(this.fx)await this.piece('eye of the lamp',()=>this.fx.ready(Object.create(r,{compile:{value:(what,by)=>(what.isScene?r.compile(what,this.camera,scene):r.compile(what,by))}})));
  await this.piece('first pose',()=>{this.pose();this.place();});log.made=round(performance.now()-from);
  const own=view.prepare(scene,this.camera,this.others([F.ROOMS[first].id]));own.catch(()=>{});
  for(const R of F.ROOMS)if(!this.props[R.id]){const i=this.index[R.id];await this.prop(R.id);await this.piece('light of '+R.id,()=>set.warm(i));await this.piece('programs of '+R.id,()=>view.ask(scene,this.camera,undefined,set.rooms[i]));}
  await own;log.prepared=round(performance.now()-from);
  this.pace=new Pace(THREE,view);if(o.auto&& !this.fixed)await this.choose();
  await this.piece('first picture',()=>this.draw());log.ready=round(performance.now()-from);
  this.whole=this.finish(from);this.whole.catch(()=>{});
  this.tell('ready',{ms:log.ready});this.run();
  return this;
 }
 others(ids){return new Set(this.set.rooms.filter((_,i)=> !ids.includes(this.F.ROOMS[i].id)));}
 lamps(){
  const r=this.view.renderer,{render}=r,P=this.THREE.Material.prototype,{dispose}=P;r.render=(what,by)=>r.compile(what,by);P.dispose=()=>{};
  try{this.bringLight();}finally{r.render=render;P.dispose=dispose;}
  const l=this.light,M=l.maps;for(const k in M){M[k].full.dispose();M[k].low.dispose();delete M[k];}if(l.room)l.room.removeFromParent();
 }
 bringLight(){
  const{moods,o,set,view,scene}=this,was=moods.plain||{...moods};if(!moods.plain)Object.defineProperty(moods,'plain',{value:was});
  for(const k in o.light)if(was[k])moods[k]={...was[k],...night(o.light[k],was[k])};
  if(this.light)this.light.dispose();const light=this.light=set.bring(view.renderer,scene),apply=light.apply.bind(light);this.wide0.copy(this.pool);
  light.apply=(env)=>{apply(env);this.wide0.copy(this.pool);};return light;
 }
 async prop(id){
  const m=await this.files[id];if(!m||this.props[id])return;
  const p=await this.piece(id,()=>m.build(this.THREE,this.M,this.F));this.props[id]=p;p.set(this.clock.props(this.clock.at)[id]);this.set.rooms[this.index[id]].add(p.root);
 }
 async finish(from){
  const{F,log,view,scene,camera,o,may}=this,n=F.ROOMS.length,first=this.index[this.clock.room],left=F.ROOMS.map((_,i)=>F.ROOMS[(first+i)%n].id),all=(async()=>{
   while(left.length&& !this.gone){
    const id=left.includes(this.asked)?this.asked:left[0];left.splice(left.indexOf(id),1);view.o.lens=o.lens;await view.prepare(scene,camera,this.others([...may,id]));
    if(!may.size)this.lampOn();may.add(id);log['card '+id]=round(performance.now()-from);
   }
   await view.prepare(scene,camera);view.packs.on=true;
  })().finally(()=>{for(const R of F.ROOMS)may.add(R.id);this.full=true;});
  await all;if(!this.running&& !this.lost&& !this.gone)this.draw();log.whole=round(performance.now()-from);log.missing.length&&console.warn('the film runs without',log.missing.join(', '));
  return this;
 }
 lampOn(){
  const{THREE,view,scene,T}=this,l=this.fx&&this.fx.light;if(!l)return;const many=new THREE.InstancedMesh(new THREE.BoxGeometry(0.01,0.01,0.01),view.solidOne,1);many.castShadow=true;many.setMatrixAt(0,new THREE.Matrix4());scene.add(many);
  T.set('torch',{on:1,beam:0.5});l.follow(T.tools.torch,0.5);many.position.copy(l.lamp.target.position).sub(l.lamp.position).multiplyScalar(0.2).add(l.lamp.position);
  this.draw();many.removeFromParent();many.geometry.dispose();many.dispose();this.pose();this.draw();
 }
 stands(){const{view}=this,wait= !this.full||view.busy>0;view.quiet=wait;if(!wait&& !this.went){this.went=true;this.tell('moves');}return wait;}
 where(){
  const{clock,F}=this,r=clock.roll,w=clock.world(),n=F.ROOMS.length,id=(i)=>F.ROOMS[(i+n)%n].id;
  if(r.u>=1|| !clock.old&& !r.u){const on=r.u?r.to:r.from;return{from:on,to:id(this.index[on]+1),u:0,w,used:''};}
  if(!clock.old||r.from!==r.to)return{from:r.from,to:r.to,u:r.u,w,used:r.from};
  const i=this.index[r.to],here={u:r.u,room:r.to,mix:0};
  return r.u<0.505?{...here,from:r.to,to:id(i+1),w,used:r.to}:{...here,from:id(i-1),to:r.to,w:{...w,[r.to]:clock.props(clock.at)[r.to]},used:''};
 }
 coming(side,t){const L=this.locks[side];return(L.find((k)=>k.t1>t-1e-6)||L[0]).lock;}
 pose(){
  const{F,clock,set,T,robot,props,fx,o}=this,t=clock.at,L=clock.look,now=this.now=this.where(),w=now.w,tools=T.tools,hand={};
  robot.stand(L.lean);
  for(const s of SIDES){
   const has=clock.tool[s];hand[s]=clock.hands[s].at(clock.D.t);
   if(has|| !clock.free[s]|| !this.next[s])this.next[s]=has||this.coming(s,t);
   robot.reach(s,clock.hands[s].place(clock.D.t),(T.face[this.next[s]]||0)+(this.rings[this.next[s]]||0));robot.hold(s,tools[has]||null);
  }
  robot.look(L.yaw,L.pitch);
  const glow=this.seeing().glow??L.glow;set.set({from:now.from,to:now.to,u:now.u,room:now.room,mix:now.mix,glow});
  const{light,moods,sun}=this,own=(n)=>light.w.reduce((s,v,i)=>s+(v&&v*moods[this.kinds[i]][n]),0);light.lights.key.intensity=max(sun.x,sun.y,sun.z)*light.level**own('keep');
  const[d0,d1,d2,d3]=DUSK.t,dusk=clock.room===DUSK.room&& !clock.old?soft(d0,d1,t)*(1-soft(d2,d3,t)):0;this.pool.copy(this.wide0);
  if(dusk){const{pool:P,wide0:Q}=this,to=(a,b)=>a+(b-a)*dusk;P.set(to(Q.x,DUSK.x),to(Q.y,DUSK.z),to(Q.z,DUSK.r),to(Q.w,DUSK.share));light.lights.key.intensity*=to(1,DUSK.more);}
  const c=F.CLICKS.reduce((a,b)=>(abs(b.t-t)<abs(a.t-t)?b:a)),click=soft(c.t-1.2,c.t-0.4,t)*(1-soft(c.t+1.3,c.t+2.2,t));
  const left=clock.old?max(0,1-(clock.D.t-clock.cut.t)/0.25):1,near=(id)=>{const s=t-F.ROOMS[this.index[id]].at;return s>F.LENGTH/2?s-F.LENGTH:s;},during=(o)=>{const[a,b,c,d]=o.t,s=near(o.room);return soft(a,b,s)*(1-soft(c,d,s));};
  if(!clock.old)this.lit=[clock.room,clock.room===FACE.room?near(clock.room)+F.ROOMS[this.index[clock.room]].at:t];const[place,at]=left>0?this.lit:[clock.room,t];
  const jobs=(o.small[place]||[]).map((q)=>{const[a,b,c,d,...z]=q,s=F.ROOMS[this.index[place]].at;return[a+s,b+s,c+s,d+s,...z];}),tasks=jobs.filter(([a,,,d])=>at>a&&at<d),busy=jobs.reduce((v,[a,,,d])=>max(v,soft(a-0.25,a,at)*(1-soft(d,d+0.25,at))),0)*(left||1);
  if(!clock.free.left)this.work=w.light;
  {const v=0.20+0.62*glow;robot.shine(v+(FACE.dark-v)*during(FACE),o.head*(1-busy));}
  if(tasks.length){
   const[,,,,side,on]=tasks[0],W=clock.hands[side].place(clock.D.t),U=FROM[on];let p=add(W.p,[0,0.016,0]);if(on!=='ring'){const l=limb(F,side,W,L.lean);p=mul(on==='fore'?add(l.E,l.W):add(l.S,l.E),0.5);}
   robot.lend(add(p,U[side]),p,tasks.reduce((v,[a,b,e,d,,,cd])=>v+cd*soft(a,b,at)*(1-soft(e,d,at)),0)*(left||1),U.wide,place==='lab'?[0.94,0.97,1]:undefined);
  }
  if(!clock.old)this.had.clear();
  for(const k in this.homes){
   const o=tools[k],[i,x]=this.homes[k];if(!o)continue;
   if(o===robot.held.right||o===robot.held.left){o.visible=true;continue;}
   if(o.parent!==set.rooms[i]){const r=F.rest(k,x),q=aim(r.p,r.a,r.f);set.rooms[i].add(o);o.position.fromArray(q.p);o.quaternion.fromArray(q.q);o.rotateZ((T.face[k]||0)*DEG);}
   o.visible=F.ROOMS[i].id!==now.used|| !(clock.old?this.had.has(k):true);
  }
  const alone=this.shot? !!this.shot.alone:this.tall;
  if(alone!==this.alone){this.alone=alone;for(const g of set.rooms)for(const e of g.children){const q=e.geometry&&e.geometry.userData.few;if(e.name==='spare tools')e.visible= !alone;else if(q)e.geometry.setDrawRange(0,alone?q:Infinity);}}
  for(const id in props)if(set.rooms[this.index[id]].visible)props[id].set(w[id]);
  const stool=props.bench,bit=stool&&stool.turn?stool.turn(0,w.bench.screw[0])+stool.turn(1,w.bench.screw[1]):0,right=clock.tool.right,vial=props.lab;
  T.set('driver',{angle:-bit});T.set('torch',{on:this.work,beam:this.work*0.5});
  T.set('soft',{open:hand.left.open||F.FINGER.rest});
  T.set('pipette',{liquid:hand.right.draw||0,plunger:right==='pipette'?1-hand.right.draw:1,colour:vial&&vial.colour});
  T.set('iron',{hot:clock.level('iron')/100});T.set('knife',{stroke:clamp(clock.level('knife')/60),phase:t*9});
  T.set('glue',{hot:clock.level('glue','heat')/100,feed:w.craft.glue,bead:clock.level('glue','feed')/50});
  const R=F.TURN&&F.TURN[now.u<0.505?now.from:now.to];
  for(const s of SIDES)T.set(s,{turn:R?R[s]-(this.rings[this.next[s]]||0):undefined});
  if(fx){
   if(clock.tool.left==='torch'||clock.tool.right==='torch'){fx.light.follow(tools.torch,this.work*(1+(own('hush')-1)*click),{time:t});fx.light.lamp.intensity*=own('work')*(1-(1-CLOTH.share)*during(CLOTH));}else fx.light.set({level:0});
  }
 }
 get tall(){const[w,h,text]=this.box;return!text&&w<h*1.5;}
 seeing(){return this.shot||(this.tall?this.F.phone(this.clock.look):this.clock.look);}
 place(){
  const{camera,light,view,set}=this,[W,H,text]=this.box,k=this.seeing();
  const free=text?clamp((text+40)/(2*W),0,0.3):0,low=text?0:clamp((370-H)*0.58,0,58),f=tan(this.o.fov*DEG/2),d=max(k.h/2/f*H/(H-low),k.w/2/(f*W*(1-2*free)/H));
  camera.aspect=W/H;camera.setViewOffset(W,H,-free*W,low/2,W,H);
  camera.position.set(k.t[0]+d*sin(k.az)*cos(k.el),k.t[1]+d*sin(k.el),k.t[2]+d*cos(k.az)*cos(k.el));camera.lookAt(...k.t);camera.updateMatrixWorld();
  this.scale=H/(2*f*d);
  Object.assign(view.o,set.look);view.focus(this.spot.fromArray(k.t).lerp(camera.position,this.o.name/d),k.w);view.o.lens=this.o.lens*soft(0.80,0.45,k.w)*(this.clock.room==='kitchen'?0.47:1);this.robot.detail(1000/this.scale);
  if(light.veil){light.veil.visible=text>0;if(text)light.veil.material.uniforms.x.value.set((text-50)/W,(text+116)/W,0,0);}
  const l=this.fx&&this.fx.light.lamp,lit=l&&l.intensity>0?l.position.x*0.67+l.target.position.x*0.33+1.08:0;set.rooms.forEach((g,i)=>{const x=g.position.x;if(g.visible)g.visible=x===0||(x>0&&x<lit)||this.seen(x,text+40);
   if(!g.visible)return;const{SEAT,TOP,WALL,STATION,ROOMS}=this.F,far=(q,y,z)=>this.at([x+q,y,z]);
   const waits=ROOMS[i].spare.every((q)=>far(q+0.06,0.1,SEAT.z)[0]<text-50||far(q-0.07,0.1,SEAT.z)[0]>W),wall=far(STATION/2-WALL.w/2-0.3,0.3,WALL.z)[0]>W,front=far(0,0.004,TOP.front)[1]>H;
   for(const e of g.children)if(e.name==='spare tools')e.userData.away=waits;else if(e.name==='wall')e.userData.away=wall;else if(e.name==='front')e.userData.away=front;});
 }
 seen(x,from){
  const{F,camera}=this,s=F.STATION/2,[W]=this.box,P=[];
  for(const[q,y,z]of[[-s,0,F.TOP.end],[-s,0.5,F.TOP.end],[-s,0,F.TOP.front],[s,0,F.TOP.end],[s,0.5,F.TOP.end],[s,0,F.TOP.front],[s-F.WALL.w/2-F.WALL.soft,0.3,F.WALL.z],[s+F.WALL.w/2+F.WALL.soft,0.3,F.WALL.z]])if(this.spot.set(x+q,y,z).applyMatrix4(camera.matrixWorldInverse).z< -0.1)P.push(this.at([x+q,y,z])[0]);
  return max(...P)>from&&min(...P)<W;
 }
 at(p){const[W,H]=this.box,v=this.spot.fromArray(p).project(this.camera);return[(v.x*0.5+0.5)*W,(0.5-v.y*0.5)*H];}
 draw(){
  const{view,scene,camera,words,fx,clock}=this;if(this.lost||this.gone|| !this.box[0])return;
  this.place();if(this.props.lab&&this.props.lab.rays)this.props.lab.rays.value=this.o.still?8:this.canvas.width>1.4*this.box[0]||view.level>2?0:1;
  const{old,cut,D}=clock;if(!old)this.said=clock.at;const u=old?D.t-cut.t:0,at=this.shot&&this.shot.say||this.said+u;if(words)words.set(at,camera,max(0,1-u/0.25));
  if(fx){for(const s of SIDES){const q=this.F.sign(s,at);q.line*=max(0,1-u/0.2);fx.line.set(s,q);}fx.before(view,scene,camera);}
  view.render(scene,camera);
 }
 show(t,shot=null){if(this.o.still&&this.words)this.words.fit(shot&&t);if(shot&&this.o.still)shot=this.works(t,shot);this.clock.seek(t);this.shot=shot;this.up=this.o.run;this.next.right=this.next.left=null;this.pose();this.draw();this.report(false);return this;}
 works(t,shot){
  const F=this.F,room=(t)=>F.ROOMS.reduce((n,R)=>n+(R.at<=t),0),c=F.CALLS.filter((c)=>c.word&&c.on<=t&&room(c.on)===room(t)).pop();if(!c)return shot;
  const say=F.stands(c)+0.9,see=(t)=>(shot.alone?F.phone(F.camera(t)):F.camera(t)),size=(q)=>max(q.w,q.h),a=see(t),b=see(say);return{...shot,...b,h:size(b)*shot.h/size(a),say};
 }
 still(){return this.show(this.F.STILL.at,this.poster());}
 poster(){const{STILL,glow}=this.F;return{...(this.tall?STILL.phone:STILL.desktop),glow:max(glow(STILL.at),LIT)};}
 play(){this.wanted=true;if(this.shot)this.show(this.o.at);if(this.clock.halted)this.clock.pause(false);this.run();return this;}
 pause(){this.wanted=false;if(!this.clock.halted)this.clock.pause(true);return this;}
 seek(t){return this.show(t);}
 async until(id){this.asked=id;while(!this.may.has(id)&& !this.gone)await rest(16);if(this.gone||this.asked!==id)return false;this.asked=null;return true;}
 async pick(id){
  if(!(id in this.index))return false;await this.build();if(!this.may.has(id))this.play();if(!await this.until(id))return false;
  this.had=new Set(SIDES.map((s)=>this.clock.tool[s]).filter(Boolean));this.clock.pick(id);this.play();return true;
 }
 run(){
  if(this.running|| !this.wanted||this.gone||this.lost|| !this.near|| !this.awake|| !this.whole)return;
  this.running=true;let was=0;
  const frame=(now)=>{
   if(!this.wanted||this.gone||this.lost|| !this.near|| !this.awake){this.running=false;if(this.view)this.view.quiet=true;return;}
   const dt=was?(now-was)/1000:1/60,stands=this.stands(),size=this.box.join()+' '+this.view.level;was=now;
   if(!stands||size!==this.same){this.same=size;this.advance(stands?0:min(dt,0.05));this.draw();}
   if(this.o.auto&& !this.fixed&& !stands){const u=this.now.u;this.pace.picture(dt,u>0.42&&u<0.58);if(this.view.level!==this.level)this.tell('quality',{level:this.level=this.view.level});}
   requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
 }
 advance(dt){const{run}=this.o;if(this.up<run)dt*=soft(0,run,this.up+=dt);this.clock.step(dt);this.pose();this.report(true);}
 step(dt=1/60){this.advance(dt);this.draw();return this;}
 get quality(){return this.view?this.view.level:0;}
 set quality(n){this.fixed=true;if(this.view){this.view.quality(n);this.level=this.view.level;}}
 async choose(){
  const{view,o}=this,cost=async(q)=>{
   view.quality(q);this.draw();this.settle();let best=1e9;for(let i=0;i<6&&(i<2||best<o.most*1.5);i++){await rest();const a=performance.now();this.draw();this.settle();best=min(best,performance.now()-a);}return best;
  };
  let q=view.level,now=await cost(q);this.log.frame=[round(now*10)/10];
  while(now>o.most&&q<5){const next=await cost(q+1);this.log.frame.push(round(next*10)/10);if(next>now*0.88){view.quality(q);break;}q++;now=next;}
  if(now>120)throw new Error('too slow for the film');
  this.level=view.level;
 }
 settle(){const gl=this.view.renderer.getContext();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));}
 size(w,h,text=this.wide()){
  if(!(w>0&&h>0))return this;this.box=[w,h,text];if(this.view){this.view.size(w,h,this.o.ratio);if(this.whole&& !this.running)this.draw();}return this;
 }
 wide(){const t=this.o.text;return typeof t==='function'?t():t;}
 follow(){
  const c=this.canvas,fit=()=>this.size(c.clientWidth,c.clientHeight);if(this.box[0])this.size(...this.box);else fit();
  this.ends=[];const hear=(e,type,fn)=>{e.addEventListener(type,fn);this.ends.push(()=>e.removeEventListener(type,fn));};
  hear(c,'webglcontextlost',(e)=>{e.preventDefault();this.lost=true;this.tell('lost');});
  hear(c,'webglcontextrestored',()=>{this.lost=false;const{light,clock}=this;for(const k in light.maps)delete light.maps[k];light.a='';this.pose();this.draw();this.tell('back');this.run();});
  if(!this.o.auto)return;
  const r=new ResizeObserver(fit),i=new IntersectionObserver((l)=>{this.near=l[l.length-1].isIntersecting;this.run();},{rootMargin:'80px'});
  r.observe(c);i.observe(c);this.ends.push(()=>{r.disconnect();i.disconnect();});
  hear(document,'visibilitychange',()=>{this.awake= !document.hidden;this.run();});
 }
 dispose(){
  if(this.gone)return;this.gone=true;this.wanted=false;for(const f of this.ends||[])f();this.ears={};
  if(this.words&&this.words.dispose)this.words.dispose();
  if(this.scene)this.scene.traverse((o)=>{if(o.geometry)o.geometry.dispose();for(const m of[o.material].flat())if(m){for(const v of Object.values(m))if(v&&v.isTexture)v.dispose();m.dispose();}});
  if(this.light&&this.light.dispose)this.light.dispose();if(this.view)this.view.dispose();
 }
 lane(side){
  const{F,clock}=this,t=clock.at,tool=clock.tool[side],I=F.TOOLS[tool];if(!I)return null;
  const room=this.room(),now=t>F.LENGTH/2&&room===F.ROOMS[0].id?t-F.LENGTH:t,said=F.CALLS.filter((c)=>c.tool===tool&&c.room===room&& !c.silent&&F.brings(c)<=now),last=said[said.length-1],call=said.filter((c)=>c.fn===last.fn&&F.writes(c)<=now).pop(),did=said.filter((c)=>c.on<=now).pop();
  return{arm:side,at:now,tool,name:{en:I.name,zh:I.zh},fn:last?last.fn:'',brings:last?`${last.fn}(${I.fns[last.fn].unit?'0–100':'on/off'})`:'',call:call?say(call):'',works:!!call&&call.on<=now,reading:did?F.reading(tool,F.LABELS.some((l)=>l.silent&&l.tool===tool&&l.room===room&&l.t0<=now)?did.on+3:now,did.fn):'',last};
 }
 report(aloud){
  const{F,clock,word,told}=this;
  for(const s of SIDES){
   const l=this.lane(s),text=l?l.reading:'',c=l&&l.last,[was,had]=word[s],n=c?1+(F.writes(c)<=l.at)+(c.on<=l.at):0;
   if(aloud)for(let i=c===was?had:0;i<n;i++)this.tell(MOMENTS[i],{arm:s,tool:c.tool,fn:c.fn,...(i?{value:c.v,text:say(c)}:{text:l.brings})});
   word[s]=[c,n];if(text!==told[s]&&text&&aloud)this.tell('reading',{arm:s,tool:l.tool,fn:l.fn,text});told[s]=text;
  }
 }
 ring(side){
  const r=this.robot.report(side),o=chest(this.F,this.clock.look.lean),p=add(o,r.p),w=add(o,r.W),m=p.map((v,i)=>v+(w[i]-v)*0.12),[x,y]=this.at(m),far=this.camera.position.distanceTo(this.spot.fromArray(m));
  return{x,y,r:0.0355*this.box[1]/(2*tan(this.o.fov*DEG/2)*far)};
 }
 room(){const{clock,now,F}=this;return clock.old|| !now|| !now.u?clock.room:now.u>0.5+F.WALL.w/2/F.STATION?now.to:now.from;}
 state(){const{clock,F}=this,room=this.room(),i=this.index[room],R=F.ROOMS[i],{at}=clock;return{at:!i&&at>F.LENGTH/2?at-F.LENGTH:at,room,chip:R.chip,request:R.request,right:this.lane('right'),left:this.lane('left'),playing:this.wanted,quality:this.quality};}
 probe(t=this.clock.at){
  const{F}=this,lean=F.lean(t),look=F.camera(t),out={at:t,camera:{t:look.t,w:look.w,h:look.h,az:look.az,el:look.el},roll:F.roll(t),world:F.world(t),arms:{},volumes:[]},o=chest(F,lean);
  out.volumes.push({name:'body',a:add(o,[0,-0.02,0]),b:add(o,[0,-0.24,0]),r:0.10},{name:'head',a:add(o,[0,0.22,0.02]),b:add(o,[0,0.23,0.03]),r:0.082});
  for(const s of SIDES){
   const k=F.arm(F[s.toUpperCase()],t),q=turned(aim(k.p,k.a,k.f),k.tw||0),r=limb(F,s,q,lean),l=Math.hypot(...k.a),way=mul(k.a,1/l),tip=k.tool?add(k.p,mul(way,F.LEN[k.tool])):null;
   out.arms[s]={tool:k.tool||null,shoulder:r.S,elbow:r.E,wrist:r.W,mount:r.p,way,tip,ok:r.ok,why:r.why,reach:r.reach,fold:r.elbow,bend:r.bend,joints:r.j};
   out.volumes.push({name:s+' upper arm',a:r.S,b:r.E,r:0.0475},{name:s+' forearm',a:r.E,b:r.W,r:0.040},{name:s+' base',a:r.W,b:r.p,r:0.0355});
   if(tip)out.volumes.push({name:k.tool,a:r.p,b:tip,r:WIDE[k.tool]||0.03});
  }
  return out;
 }
}
const WIDE={driver:0.027,torch:0.032,pipette:0.030,iron:0.050,knife:0.030,soft:0.068,glue:0.045};
