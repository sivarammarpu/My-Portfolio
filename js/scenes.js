/* 3D scenes for the Experience cards. One WebGL renderer draws every visible card, each card copies its frame. */
window.initScenes=(box,calm)=>{
const T=THREE,cards=[...box.children],gl=document.createElement('canvas');
let R;try{R=new T.WebGLRenderer({canvas:gl,antialias:true,alpha:true,powerPreference:'high-performance'})}catch(e){return}
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.05;
const C=(h)=>new T.Color(h),V=(x,y,z)=>new T.Vector3(x,y,z);
// studio reflections
const es=new T.Scene();es.background=C(0x0d0b0a);
const soft=(w,h,x,y,z,c,k)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:C(c).multiplyScalar(k),side:2}));m.position.set(x,y,z);m.lookAt(0,0,0);es.add(m)};
soft(9,5,0,9,2,0xfff4e6,7);soft(3,8,-9,2,3,0xffffff,5);soft(3,7,9,1,-2,0xff6a3a,6);soft(8,2,0,2,10,0xfff0e0,2.2);
const pm=new T.PMREMGenerator(R),env=pm.fromScene(es,.03).texture;
const M=(c,o={})=>new T.MeshPhysicalMaterial({color:c,roughness:.36,metalness:0,clearcoat:.7,clearcoatRoughness:.22,envMapIntensity:.85,...o});
const cream=M(0xf1ebe0),stone=M(0xa59c8d),dark=M(0x2b2723,{roughness:.42,metalness:.35}),ink=M(0x191715,{roughness:.3,metalness:.5}),hot=M(0xff4a1f,{roughness:.24,clearcoat:1}),glow=new T.MeshBasicMaterial({color:C(0xff5a2a).multiplyScalar(1.9),toneMapped:false}),mint=new T.MeshBasicMaterial({color:0x7ee0b0,toneMapped:false});
const rr=(w,h,r)=>{const s=new T.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s};
const gbox=(w,h,d,r=.12,b=.04)=>{const g=new T.ExtrudeGeometry(rr(w-2*b,h-2*b,Math.max(.01,r-b)),{depth:d-2*b,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:4,curveSegments:10});g.center();return g};
const add=(p,g,m,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const ease=x=>x<0?0:x>1?1:x*x*x*(x*(x*6-15)+10),span=(t,a,b)=>ease((t-a)/(b-a)),back=x=>{x=Math.min(1,Math.max(0,x))-1;return 1+2.4*x*x*x+1.4*x*x};
const stage=(y,fov,cx,cy,cz)=>{const s=new T.Scene();s.environment=env;
 const k=new T.DirectionalLight(0xfff1e0,2.6);k.position.set(-4,8,6);k.castShadow=true;k.shadow.mapSize.set(1024,1024);k.shadow.radius=6;k.shadow.bias=-.0006;k.shadow.normalBias=.03;Object.assign(k.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:1,far:24});s.add(k);
 const r=new T.PointLight(0xff5a2a,60,18);r.position.set(5,2.5,-4);s.add(r);
 const f=new T.Mesh(new T.PlaneGeometry(60,60),new T.ShadowMaterial({opacity:.55}));f.rotation.x=-Math.PI/2;f.position.y=y;f.receiveShadow=true;s.add(f);
 const g=new T.Group();s.add(g);const cam=new T.PerspectiveCamera(fov,2,.1,60);cam.home=V(cx,cy,cz);return{s,g,cam,look:V(0,0,0)}};

// 1. a web page that builds itself in layers
const web=()=>{const o=stage(-1.75,26,0,1.1,10.5),g=o.g;g.position.y=.05;
 add(g,gbox(4.9,3,.16,.22),dark);const parts=[];const L=(geo,m,x,y,z,n)=>{const q=add(g,geo,m,x,y,z);q.z0=z;q.n=n;q.x0=x;parts.push(q);return q};
 L(gbox(4.6,.34,.1,.12),ink,0,1.2,.15,1);[[-2.1,glow],[-1.9,stone],[-1.7,stone]].forEach(([x,m])=>L(new T.SphereGeometry(.06,24,16),m,x,1.2,.25,1.15));
 L(gbox(2.25,.42,.16,.1),cream,-1.05,.62,.18,2);L(gbox(1.75,.14,.1,.06),stone,-1.3,.22,.16,2.5);L(gbox(1.95,.14,.1,.06),stone,-1.2,-.02,.16,2.8);L(gbox(1.4,.14,.1,.06),stone,-1.475,-.26,.16,3.1);
 const btn=L(gbox(1.15,.44,.2,.16),hot,-1.6,-.85,.2,3.8);L(gbox(1.85,2,.18,.16),hot,1.2,-.1,.18,3);
 const sun=L(new T.SphereGeometry(.42,48,32),cream,1.5,.35,.5,4.2);L(new T.TorusGeometry(.5,.1,24,64),ink,.95,-.5,.42,4.6);
 const cs=new T.Shape();[[0,0],[0,-1],[.25,-.77],[.43,-1.16],[.6,-1.08],[.43,-.7],[.76,-.68]].forEach((p,i)=>i?cs.lineTo(...p):cs.moveTo(...p));
 const cg=new T.ExtrudeGeometry(cs,{depth:.1,bevelEnabled:true,bevelSize:.035,bevelThickness:.035,bevelSegments:4});const cur=add(g,cg,cream,0,0,1.3);cur.scale.setScalar(.62);
 o.tick=t=>{const c=t%8,out=span(c,.4,2)-span(c,4.2,5.6);parts.forEach(p=>{const d=p.n*.05,e=span(c,.3+d,1.8+d)-span(c,4+d,5.4+d);p.position.z=p.z0+p.n*.3*e});
  const press=span(c,6.3,6.5)-span(c,6.6,6.9);btn.position.z-=press*.12;
  const m=span(c,5.2,6.2)-span(c,7.2,8);cur.position.set(1.9-3.35*m,-.35-.45*m,1.75-out*-.5-m*1.15-press*.14);cur.rotation.set(-.15,.25,.1);
  sun.position.y=.35+Math.sin(t*1.3)*.06;g.rotation.set(.04+out*.1,-.32-out*.42+Math.sin(t*.5)*.07,.02+out*.03)};return o};

// 2. cloud sending packets to servers
const cloud=()=>{const o=stage(-1.9,27,0,1.35,10.8),g=o.g,cl=new T.Group();g.add(cl);const puff=M(0xf6f1e8,{roughness:.55,clearcoat:.25});
 [[0,.12,0,.86],[-.82,-.1,.08,.6],[.86,-.06,.02,.66],[-1.42,-.28,0,.38],[1.48,-.26,0,.4],[.35,.42,-.2,.62],[-.35,-.22,.42,.5],[.45,-.24,.42,.5]].forEach(([x,y,z,r])=>add(cl,new T.SphereGeometry(r,56,40),puff,x,y,z));
 const pk=[],led=[];[-2.35,0,2.35].forEach((x,i)=>{const z=i==1?.55:0;for(let k=0;k<3;k++){const y=-1.66+k*.42;add(g,gbox(1.3,.36,1.1,.09),k==1?ink:dark,x,y,z);[0,1].forEach(j=>{const l=add(g,new T.SphereGeometry(.04,16,12),j?glow:mint,x-.46+j*.15,y,z+.56);l.castShadow=false;led.push([l,i*3+k+j*1.7])});for(let j=0;j<3;j++)add(g,gbox(.2,.06,.04,.03,.012),stone,x+.02+j*.24,y,z+.555)}
  const curve=new T.CatmullRomCurve3([V(x*.36,.65,z*.3),V(x*.5,.1,z*.5),V(x*.95,-.1,z),V(x,-.68,z)]);add(g,new T.TubeGeometry(curve,48,.035,12),stone);
  for(let k=0;k<4;k++){const p=add(g,new T.SphereGeometry(.095,24,18),glow);p.castShadow=false;pk.push([p,curve,k/4+i*.09,i==1?-1:1])}});
 const lamp=new T.PointLight(0xff5a2a,9,5);lamp.position.set(0,-.2,1.2);g.add(lamp);
 o.tick=t=>{cl.position.set(0,1.05+Math.sin(t*.9)*.09,0);cl.rotation.y=Math.sin(t*.35)*.22;const b=1+Math.sin(t*1.8)*.012;cl.scale.set(b,2-b,b);
  pk.forEach(([p,c,f,d])=>{let u=(t*.3+f)%1;if(d<0)u=1-u;p.position.copy(c.getPoint(u));p.scale.setScalar(Math.sin(u*Math.PI)**.4)});
  led.forEach(([l,f])=>l.visible=Math.sin(t*5+f*2.1)+Math.sin(t*3.1+f)>-.7);lamp.intensity=8+Math.sin(t*3)*2.5;g.rotation.y=Math.sin(t*.4)*.2};return o};

// 3. graduation cap inside a live neural network
const grad=()=>{const o=stage(-1.95,27,0,1.5,10.6),g=o.g,cap=new T.Group();g.add(cap);
 const sk=add(cap,new T.CylinderGeometry(.86,.98,.72,64,1,false),stone,0,-.4,0);sk.material=M(0xd8d0c3);add(cap,new T.TorusGeometry(.975,.05,20,80),hot,0,-.75,0).rotation.x=Math.PI/2;
 const bd=add(cap,gbox(2.7,2.7,.15,.1),cream,0,.06,0);bd.rotation.set(-Math.PI/2,0,Math.PI/4);add(cap,new T.SphereGeometry(.12,32,20),hot,0,.17,0).scale.y=.6;
 const cord=new T.CatmullRomCurve3([V(0,.19,0),V(.7,.19,.35),V(1.3,.17,.62)]);add(cap,new T.TubeGeometry(cord,32,.032,12),hot);
 const ts=new T.Group();ts.position.set(1.3,.17,.62);cap.add(ts);add(ts,new T.CylinderGeometry(.03,.03,.62,12),hot,0,-.31,0);add(ts,new T.SphereGeometry(.1,24,18),hot,0,-.62,0);for(let i=0;i<16;i++){const a=i/16*6.283;const s=add(ts,new T.CylinderGeometry(.02,.026,.5,8),hot,Math.cos(a)*.065,-.9,Math.sin(a)*.065);s.rotation.set(Math.sin(a)*.12,0,-Math.cos(a)*.12)}
 const net=new T.Group();g.add(net);const N=[],E=[];for(let i=0;i<30;i++){const y=1-2*(i+.5)/30,r=Math.sqrt(1-y*y),a=i*2.39996;N.push(V(Math.cos(a)*r*3.7,y*1.75,Math.sin(a)*r*2.5))}
 const ng=new T.SphereGeometry(.085,24,18),ns=N.map((p,i)=>add(net,ng,i%5==0?hot:cream,p.x,p.y,p.z));
 N.forEach((p,i)=>N.map((q,j)=>[p.distanceTo(q),j]).sort((a,b)=>a[0]-b[0]).slice(1,4).forEach(([,j])=>{if(!E.some(e=>e[0]==j&&e[1]==i))E.push([i,j])}));
 const lg=new T.BufferGeometry().setFromPoints(E.flatMap(([a,b])=>[N[a],N[b]]));net.add(new T.LineSegments(lg,new T.LineBasicMaterial({color:0x8f857a,transparent:true,opacity:.45})));
 const pu=Array.from({length:14},(_,i)=>{const p=add(net,new T.SphereGeometry(.055,16,12),glow);p.castShadow=false;p.i=i;return p});
 o.tick=t=>{cap.position.y=.28+Math.sin(t*1.1)*.1;cap.rotation.set(.2+Math.sin(t*.7)*.06,-.35+Math.sin(t*.45)*.4,Math.sin(t*.9)*.07);ts.rotation.set(Math.sin(t*1.9)*.2,0,Math.sin(t*1.6+.6)*.28);
  net.rotation.y=t*.16;net.rotation.x=Math.sin(t*.3)*.08;pu.forEach(p=>{const f=t*.75+p.i*.37,k=Math.floor(f),u=f-k,e=E[(k*7+p.i*5)%E.length];p.position.lerpVectors(N[e[0]],N[e[1]],ease(u));p.scale.setScalar(.5+Math.sin(u*Math.PI))});
  ns.forEach((n,i)=>n.scale.setScalar(1+.35*Math.max(0,Math.sin(t*2+i*1.7))**6))};return o};

// 4. a puzzle cube that keeps solving
const cube=()=>{const o=stage(-2.15,27,0,2.4,10.4),g=o.g,q=[],pv=new T.Group();g.add(pv);g.position.y=.05;const geo=gbox(.93,.93,.93,.15,.085),ms=[cream,dark,cream,stone,hot,dark,cream,hot,stone];
 for(let i=0;i<27;i++){const x=i%3-1,y=(i/3|0)%3-1,z=(i/9|0)-1;q.push(add(g,geo,ms[(i*5+(i/9|0)*2)%9],x*.98,y*.98,z*.98))}
 const core=new T.PointLight(0xff4a1a,0,6);g.add(core);let k=-1,ax='x',sg=1;const D=1.15;
 const bake=()=>{[...pv.children].forEach(c=>{g.attach(c);['x','y','z'].forEach(a=>c.position[a]=Math.round(c.position[a]/.98)*.98)});pv.rotation.set(0,0,0)};
 const start=n=>{bake();ax='xyz'[(n*7+n%2)%3];sg=n%3?1:-1;const l=(n*5)%3-1;pv.updateMatrixWorld();q.filter(c=>Math.round(c.position[ax]/.98)==l).forEach(c=>pv.attach(c))};
 o.tick=t=>{const n=Math.floor(t/D);if(n!=k){pv.rotation.set(0,0,0);if(k>=0)pv.rotation[ax]=sg*Math.PI/2;g.updateMatrixWorld(true);k=n;start(n)}
  const u=(t/D)%1,e=ease(u/.82);pv.rotation[ax]=sg*Math.PI/2*e;const b=Math.sin(Math.min(1,u/.82)*Math.PI);pv.scale.setScalar(1+b*.035);core.intensity=b*26;
  g.rotation.set(.12+Math.sin(t*.4)*.1,t*.28+.6,0);g.position.y=.05+Math.sin(t)*.06};return o};

const S=[web,cloud,grad,cube].map((f,i)=>{const a=cards[i].querySelector('.art'),w=document.createElement('div'),c=document.createElement('canvas');w.className='stage3';a.replaceWith(w);w.append(a,c);
 const o=f();o.c=c;o.x=c.getContext('2d');o.card=cards[i];o.born=0;o.px=o.py=o.tx=o.ty=0;
 o.card.addEventListener('pointermove',e=>{const r=o.card.getBoundingClientRect();o.tx=(e.clientX-r.left)/r.width-.5;o.ty=(e.clientY-r.top)/r.height-.5});o.card.addEventListener('pointerleave',()=>o.tx=o.ty=0);return o});
let dpr=Math.min(2,devicePixelRatio||1),GW=0,GH=0;
const draw=(o,t,now)=>{const w=o.c.clientWidth,h=o.c.clientHeight;if(!w)return;const W=Math.round(w*dpr),H=Math.round(h*dpr);if(o.c.width!=W||o.c.height!=H){o.c.width=W;o.c.height=H}
 if(GW!=W||GH!=H){R.setSize(W,H,false);GW=W;GH=H}
 const a=w/h,i=calm?1:Math.min(1,(now-o.born)/1300);o.px+=(o.tx-o.px)*.07;o.py+=(o.ty-o.py)*.07;
 const far=Math.max(1,1.75/a);o.cam.aspect=a;o.cam.position.set(o.cam.home.x+o.px*3.2,o.cam.home.y-o.py*2,o.cam.home.z).multiplyScalar(far+(1-ease(i))*.45);o.cam.lookAt(o.look);o.cam.updateProjectionMatrix();
 o.tick(t);const s=Math.max(.001,back(i));o.g.scale.setScalar(s);o.g.rotation.y+=(1-ease(i))*-1.6;
 R.render(o.s,o.cam);o.x.clearRect(0,0,W,H);o.x.drawImage(gl,0,0);o.c.classList.add('on')};
box.shot=(t)=>S.forEach(o=>{o.born=-9e9;draw(o,t,0)});
if(calm){S.forEach(o=>draw(o,3,0));addEventListener('resize',()=>S.forEach(o=>draw(o,3,0)));return}
let last=0,avg=16,clock=0,n=0;
const loop=now=>{requestAnimationFrame(loop);const dt=Math.min(50,now-last);last=now;const vis=S.filter(o=>o.card.classList.contains('in'));if(!vis.length||document.hidden){avg=16;return}
 clock+=dt/1000;vis.forEach(o=>{if(!o.born)o.born=now;draw(o,clock+S.indexOf(o)*2.3,now)});
 avg+=(dt-avg)*.05;if(++n>90&&avg>26&&dpr>.8){dpr=Math.max(.8,dpr*.75);n=0;avg=16}};
if(!window.__still)requestAnimationFrame(loop);
};
