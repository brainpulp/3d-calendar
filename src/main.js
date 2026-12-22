import * as T from 'three';
import {seedMonth} from './examples.js';
import * as G from './google.js';
import {play,toggle,enabled,wake} from './sound.js';
const $=s=>document.querySelector(s);
const MES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const DIAS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const DIA=['lun','mar','mié','jue','vie','sáb','dom'];
const SHAPES=[['Encuentro','circular'],['Tarea','cuadrada'],['Fecha clave','en punta']];
const AREAS=[['Trabajo','#2f86de'],['Casa','#f0ad1f'],['Salud','#2fa36b'],['Familia','#e6533c'],['Ocio','#b065cf']];
// X = día de la semana, Y = semana, Z = hora (la mañana contra el tablero)
const C=1.3,LEN=4.8,ROD=.1,Z0=-LEN/2;

/* ---------- datos ---------- */
const KEY='3d-calendar-v1';
let db={events:[],seeded:[],examples:true,h0:9,h1:17,google:false,gstyle:{}};
try{db=Object.assign(db,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db))}catch{}};
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const plus=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const monday=d=>plus(d,-((d.getDay()+6)%7));
const weeksBetween=(a,b)=>Math.round((b-a)/6048e5);
const hhmm=h=>{const m=Math.round(h*60);return`${m/60|0}:${String(m%60).padStart(2,'0')}`};
const uid=()=>Math.random().toString(36).slice(2);
// Con Google conectado se ven sus eventos (y los propios de acá), sin los ejemplos inventados
let gEv=[],allDay=0;
const evs=()=>db.google?gEv.concat(db.events.filter(e=>!e.ex)):db.events;
function seed(y,m){
  if(!db.examples||db.google)return;
  for(const k of[-1,0,1]){const d=new Date(y,m+k,1),id=iso(d).slice(0,7);
    if(!db.seeded.includes(id)){db.seeded.push(id);db.events.push(...seedMonth(d).map(e=>({...e,id:uid(),ex:1})))}}
}

/* ---------- estado ---------- */
const now=new Date(),today=iso(now);
let Y=now.getFullYear(),M=now.getMonth(),view='iso',week=null,rows=5,first;
let sel=null,back='iso',spot={r:0,c:0}; // vista Día: casillero elegido, a qué vista volver y dónde está la varilla
const offS=new Set,offC=new Set;
// d: vista de un solo día
// f: anillos concéntricos (frente), w: anillos finos con texto (semana), op: opacidad, sh: sombra, fl/wa: renglones de horas
const V={
 frente:{th:0,ph:Math.PI/2,f:1,w:0,op:1,sh:0,fl:0,wa:0,d:0},
 arriba:{th:0,ph:1e-4,f:0,w:0,op:.42,sh:0,fl:1,wa:0,d:0},
 costado:{th:-Math.PI/2,ph:Math.PI/2,f:0,w:0,op:.42,sh:0,fl:0,wa:1,d:0},
 iso:{th:-Math.PI/4,ph:Math.acos(1/Math.sqrt(3)),f:0,w:0,op:1,sh:.45,fl:.6,wa:0,d:0},
 mes:{th:-8*Math.PI/180,ph:82*Math.PI/180,f:0,w:0,op:1,sh:.3,fl:.6,wa:0,d:0},
 semana:{th:0,ph:1e-4,f:0,w:1,op:1,sh:0,fl:1,wa:0,d:0},
 dia:{th:0,ph:.48,f:0,w:0,op:1,sh:.35,fl:0,wa:0,d:1}};
const S={...V.iso,x:0,y:0,z:0,zoom:60,fy:0,sz:1,vis:[1,1,1,1,1,1],cv:[1,1,1,1,1,1,1]};

/* ---------- escena ---------- */
const canvas=$('#c');
const R=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;
const scene=new T.Scene,cam=new T.OrthographicCamera(-1,1,1,-1,.1,200);
scene.add(new T.HemisphereLight(0xffffff,0x9fb2bb,2.1));
const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(-6,11,13);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:1,far:40});
sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;scene.add(sun);
const world=new T.Group;scene.add(world);
const lam=(c,o={})=>new T.MeshLambertMaterial({color:c,...o});
// rayas de los anillos: una franja por hora, contada desde que empieza el evento (aH = horas transcurridas)
const uS={value:.5}; // la última hora va siempre en color pleno, así de frente se lee el área
const striped=m=>{m.onBeforeCompile=s=>{s.uniforms.uS=uS;
  s.vertexShader='attribute float aH;varying float vH;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvH=aH;');
  s.fragmentShader='uniform float uS;varying float vH;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat sH=sin(vH*PI),wH=fwidth(sH)*.7+1e-4;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),uS*(1.-smoothstep(-wH,wH,sH)));')};return m};
const ringMat=AREAS.map(a=>striped(lam(a[1]))),hotMat=AREAS.map(a=>striped(lam(a[1],{emissive:a[1],emissiveIntensity:.35})));
const mBoard=lam('#1d3643'),mTile=lam('#2f5263'),mWk=lam('#274655'),mToday=lam('#6f95a5'),mKnob=lam('#f4f3ea');
const floorMat=new T.LineBasicMaterial({color:'#7f969f',transparent:true}),wallMat=floorMat.clone();
const markMat=floorMat.clone();
let days=[],rings=[],floor,wall,marks,board,tiles=[];

/* Sección del anillo: puntos [radial, axial, lado] con sus normales */
const PROF=[circ(),
 poly([[1,-1,-1],[1,1,1],[-1,1,1],[-1,-1,-1]]),
 poly([[1,0,-1],[1,0,1],[0,1,1],[-1,0,1],[-1,0,-1],[0,-1,-1]])];
function poly(p){return p.map((q,i)=>{const r=p[(i+1)%p.length];let da=r[0]-q[0],db=r[1]-q[1];if(!da&&!db)db=r[2]-q[2];
  const l=Math.hypot(da,db),n=[db/l,-da/l];return{p:[q,r],n:[n,n]}})}
function circ(){const o=[],N=7;for(const s of[1,-1]){const g=j=>{const a=(s>0?0:Math.PI)+Math.PI*j/N;return[Math.cos(a),Math.sin(a),s]};
  for(let i=0;i<N;i++){const a=g(i),b=g(i+1);o.push({p:[a,b],n:[a,b]})}
  const e=-s;o.push({p:[[e,0,s],[e,0,-s]],n:[[e,0],[e,0]]})}return o}
const SEG=44,mix=(a,b,t)=>a+(b-a)*t;
function ringGeo(shape,split){const P=PROF[shape],N=P.length,ix=[];let v=0;
  for(let k=0;k<N;k++){for(let i=0;i<SEG;i++){const a=v+i,b=a+SEG+1;ix.push(a,a+1,b,b,a+1,b+1)}v+=2*(SEG+1)}
  if(split)for(const c of[0,1]){for(let i=1;i<N-1;i++)c?ix.push(v,v+i+1,v+i):ix.push(v,v+i,v+i+1);v+=N} // tapas de los que comparten horario
  const g=new T.BufferGeometry;for(const[n,k]of[['position',3],['normal',3],['aH',1]])g.setAttribute(n,new T.BufferAttribute(new Float32Array(v*k),k));
  g.setIndex(ix);return g}
/* El radio es siempre el mismo: la duración solo cambia el largo. Los eventos superpuestos se reparten la vuelta, como columnas. */
function shapeRing(r){
  const {f,w}=S,{half}=r,n=r.group.n,step=Math.min(.078,.32/Math.max(1,r.n-1)),base=mix(.22,.11,w);
  const t=mix(base,step*.4,f),rad=mix(ROD+base,.315+step*r.k,f),ax=Math.min(t,half);
  const gap=n>1?.05*(1-f):0,sweep=mix(2*Math.PI/n,2*Math.PI,f)-2*gap,a0=Math.PI/2+r.lane*2*Math.PI/n+gap;
  const co=[],si=[];for(let i=0;i<=SEG;i++){const a=a0+sweep*i/SEG;co.push(Math.cos(a));si.push(Math.sin(a))}
  const A=r.mesh.geometry.attributes,p=A.position.array,m=A.normal.array,h=A.aH.array;let o=0;
  const put=(q,i,nx,ny,nz)=>{const rr=rad+q[0]*t,z=q[1]*ax+q[2]*(half-ax),j=o*3;
    p[j]=rr*co[i];p[j+1]=rr*si[i];p[j+2]=z;m[j]=nx;m[j+1]=ny;m[j+2]=nz;h[o++]=r.h+z/r.hl};
  for(const s of PROF[r.e.shape])for(const k of[0,1])for(let i=0;i<=SEG;i++)put(s.p[k],i,s.n[k][0]*co[i],s.n[k][0]*si[i],s.n[k][1]);
  if(n>1)for(const c of[0,1]){const i=c?SEG:0,d=c?1:-1;for(const s of PROF[r.e.shape])put(s.p[0],i,-si[i]*d,co[i]*d,0)}
  for(const k in A)A[k].needsUpdate=true;r.mesh.geometry.computeBoundingSphere();r.out=rad+t}

const FONT='Bahnschrift,"DIN Alternate","Avenir Next",sans-serif';
const knobs=new Map; // se reusan: al arrastrar se rearma la escena muchas veces
function knobTex(n,isToday){const k=n+'|'+isToday;if(!knobs.has(k))knobs.set(k,makeKnob(n,isToday));return knobs.get(k)}
function makeKnob(n,isToday){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
  x.fillStyle=isToday?'#15252e':'#f4f3ea';x.fillRect(0,0,128,128);x.fillStyle=isToday?'#fff':'#15252e';
  x.font='600 78px '+FONT;x.textAlign='center';
  const m=x.measureText(n);x.fillText(n,64,64+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
const rowY=r=>((rows-1)/2-r)*C,colX=c=>(c-3)*C,hz=h=>Z0+(h-db.h0)/(db.h1-db.h0)*LEN;
const shown=e=>!offS.has(e.shape)&&!offC.has(e.area);

function build(){
  seed(Y,M);const keep=hot?.e;hot=null;
  world.traverse(o=>{o.geometry?.dispose();if(o.userData.own){if(o.userData.own!==2)o.material.map?.dispose();o.material.dispose()}});
  world.clear();days=[];rings=[];tiles=[];
  first=monday(new Date(Y,M,1));rows=weeksBetween(first,monday(new Date(Y,M+1,0)))+1;
  const H=db.h1-db.h0;board=new T.Mesh(new T.BoxGeometry(7*C+.16,rows*C+.16,.16),mBoard);
  board.position.z=Z0-.1;board.receiveShadow=true;world.add(board);
  // rayado: una franja por hora
  const sc=document.createElement('canvas');sc.width=1;sc.height=H;const sx=sc.getContext('2d');
  for(let i=0;i<H;i++){sx.fillStyle=i%2?'#f7f5ec':'#5d7885';sx.fillRect(0,i,1,1)}
  const st=new T.CanvasTexture(sc);st.magFilter=st.minFilter=T.NearestFilter;st.generateMipmaps=false;st.colorSpace=T.SRGBColorSpace;
  const rodM=lam('#fff',{map:st}),rodG=new T.CylinderGeometry(ROD,ROD,LEN,20,1).rotateX(-Math.PI/2);
  const knobG=new T.CylinderGeometry(.25,.25,.1,36).rotateX(Math.PI/2),capG=new T.CircleGeometry(.235,36),tileG=new T.PlaneGeometry(C-.07,C-.07);
  let outside=0;
  for(let i=0;i<rows*7;i++){
    const d=plus(first,i),key=iso(d),r=i/7|0,c=i%7,inM=d.getMonth()===M,g=new T.Group;
    g.position.set(colX(c),rowY(r),0);world.add(g);
    const rod=new T.Mesh(rodG,rodM);rod.castShadow=true;rod.userData={day:key,own:1};g.add(rod);
    const knob=new T.Mesh(knobG,key===today?mBoard:mKnob);knob.position.z=-Z0+.05;knob.castShadow=true;knob.userData={day:key,knob:1};g.add(knob);
    const cap=new T.Mesh(capG,new T.MeshBasicMaterial({map:knobTex(d.getDate(),key===today)}));cap.position.z=-Z0+.102;cap.userData={day:key,own:2,knob:1};g.add(cap);
    if(inM){const t=new T.Mesh(tileG,key===today?mToday:c>4?mWk:mTile);t.position.set(colX(c),rowY(r),Z0-.01);t.receiveShadow=true;t.userData={day:key};world.add(t);tiles.push({t,r,c})}
    const day={g,r,c,inM,d,key,knob,cap};days.push(day);
    const all=evs().filter(e=>e.date===key).sort((a,b)=>a.start-b.start||b.dur-a.dur);
    const inside=all.filter(e=>e.start<db.h1&&e.start+e.dur>db.h0);day.out=all.length-inside.length;if(inM)outside+=day.out;
    const ev=inside.filter(shown);let ends=[],group=null,till=0;
    ev.forEach((e,k)=>{
      if(e.start>=till-1e-6){ends=[];group={n:1};till=0}till=Math.max(till,e.start+e.dur);
      let lane=ends.findIndex(x=>x<=e.start+1e-6);if(lane<0)lane=ends.length;ends[lane]=e.start+e.dur;group.n=ends.length;
      const a=Math.max(e.start,db.h0),b=Math.min(e.start+e.dur,db.h1),m=new T.Mesh(undefined,ringMat[e.area]);
      m.position.z=(hz(a)+hz(b))/2;m.castShadow=true;g.add(m);
      const o={mesh:m,e,lane,group,k,n:ev.length,h:(a+b)/2-e.start+1-Math.ceil(b-e.start-1e-6)%2,hl:LEN/H,half:(hz(b)-hz(a))/2-.018,day};m.userData={ring:o};rings.push(o)});
    for(const o of rings)if(o.day===day)o.mesh.geometry=ringGeo(o.e.shape,o.group.n>1);
  }
  const lines=(pts,mat)=>{const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(pts,3));const l=new T.LineSegments(g,mat);world.add(l);return l};
  const a=[],b=[],k1=[],x=3.5*C+.08,y=rows*C/2+.08;
  for(let h=db.h0;h<=db.h1;h++){const z=hz(h);a.push(-x,0,z,x,0,z);b.push(x,-y,z,x,y,z);k1.push(-.85,0,z,.85,0,z)}
  for(let c=0;c<=7;c++){const q=(c-3.5)*C;a.push(q,0,Z0,q,0,-Z0)}
  for(let r=0;r<=rows;r++){const q=(r-rows/2)*C;b.push(x,q,Z0,x,q,-Z0)}
  floor=lines(a,floorMat);wall=lines(b,wallMat);marks=lines(k1,markMat);
  $('#out').textContent=[outside?`${outside} ${outside>1?'eventos quedan':'evento queda'} fuera de este horario.`:'',
    db.google&&allDay?`${allDay} de día completo no se dibuja${allDay>1?'n':''}.`:''].filter(Boolean).join(' ');
  lastShape='';buildLabels();
  const k=keep&&rings.find(r=>r.e===keep);if(k)showTip(k);else showTip(null);
}

/* ---------- carteles ---------- */
let L=[];const LB=$('#labels');
function lab(tag,cls,html,pos,on,ax=.5,ay=.5){const el=document.createElement(tag);el.className=cls;el.innerHTML=html;LB.append(el);const o={el,pos,on,ax,ay};L.push(o);return o}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function buildLabels(){
  LB.textContent='';L=[];const x=3.5*C,top=rowY(0)+C/2;
  DIA.forEach((n,c)=>{const o=lab('button','day',n,[colX(c),top+.36,Z0-.42],()=>sel==null&&(Math.abs(Math.sin(S.th))<.95||S.ph<.5));
    o.upd=()=>{const d=week!=null&&plus(first,week*7+c),t=d?`${n} ${d.getDate()}`:n;if(o.t!==t){o.el.textContent=o.t=t;o.el.classList.toggle('now',!!d&&iso(d)===today);o.el.classList.toggle('go',!!d);o.el.tabIndex=d?0:-1;o.el.title=d?'Ver este día':''}};
    o.el.onclick=()=>{if(week!=null)openDay(plus(first,week*7+c))}});
  if(sel!=null){for(let h=db.h0;h<=db.h1;h++)lab('div','hr',h+' h',[colX(spot.c)-.93,rowY(spot.r),hz(h)],()=>S.d>.6&&(h-db.h0)%hourSkip()===0,1);
    rings.filter(r=>r.day===days[sel]).forEach((r,i)=>{const e=r.e,line=document.createElement('div');line.className='line';line.style.background=AREAS[e.area][1];LB.append(line);
      const o=lab('div','flag',`<div style="--c:${AREAS[e.area][1]};--i:${i}"><strong>${esc(e.title)}</strong><b>${hhmm(e.start)} a ${hhmm(e.start+e.dur)}</b></div>`,null,()=>S.d>.6,0,.5);
      o.ring=r;o.flag=1;o.line=line})}
  else for(let h=db.h0;h<=db.h1;h++)lab('div','hr',h+' h',()=>[-x-.5,(week!=null?rowY(week):rowY(rows-1))-C/2-(S.ph>.5?.3:0),hz(h)],()=>S.f<.5&&(h-db.h0)%hourSkip()===0);
  for(let r=0;r<rows;r++){const a=plus(first,r*7),b=plus(a,6),o=lab('button','wk',`${a.getDate()} al ${b.getDate()}`,[-x-.62,rowY(r),Z0-.62],()=>week==null&&S.ph>.5);
    o.el.title='Ver esta semana';o.el.onclick=()=>{play('view',{n:5});go('semana',r)}}
  for(const r of rings){const o=lab('div','ev',`${esc(r.e.title)}<b>${hhmm(r.e.start)}</b>`,()=>[colX(r.day.c)+r.out+.07,rowY(r.day.r),r.mesh.position.z],
    ()=>week===r.day.r&&S.w>.9&&S.ph<.5&&S.zoom*C>104,0,.5);o.ring=r}
}
const hourSkip=()=>{const a=proj([0,0,hz(db.h0)]),b=proj([0,0,hz(db.h0+1)]),d=Math.hypot(a[0]-b[0],a[1]-b[1]);return d<9?4:d<21?2:1};
const v3=new T.Vector3;
function proj(p){v3.set(p[0],p[1],p[2]*S.sz).project(cam);return[(v3.x+1)/2*innerWidth,(1-v3.y)/2*innerHeight]}
/* Banderas: cada una sale del borde derecho de su anillo; si no entran a la altura justa, se corren y el hilo las sigue uniendo */
let raised=false;
function placeFlags(){
  const fl=L.filter(o=>o.flag);if(!fl.length)return;
  const show=S.d>.6;for(const o of fl)o.el.hidden=o.line.hidden=!show;if(!show)return;
  if(!raised){raised=true;fl.forEach((o,i)=>play('flag',{h:o.ring.e.start,s:o.ring.e.shape,t:i*.07}))}
  const A=area(),top=A.t-14,bot=innerHeight-A.b+14;let X=0;
  for(const o of fl){const r=o.ring,n=r.group.n,w=2*Math.PI/n,a0=Math.PI/2+r.lane*w,a1=a0+w,z=2*Math.PI;
    const t=n===1||a0<z&&a1>z?0:Math.cos(a0)>Math.cos(a1)?a0+.25:a1-.25; // el punto del arco que queda más a la derecha
    o.a=proj([colX(r.day.c)+Math.cos(t)*r.out*.97,rowY(r.day.r)+Math.sin(t)*r.out*.97,r.mesh.position.z]);X=Math.max(X,o.a[0])}
  X+=innerWidth<=820?20:34;const wmax=Math.max(110,Math.min(300,innerWidth-A.r-X));
  LB.classList.remove('tight');for(const o of fl)o.el.style.maxWidth=wmax+'px';
  const tall=()=>fl.reduce((s,o)=>s+(o.hh=o.el.offsetHeight)+5,0);
  if(tall()>bot-top){LB.classList.add('tight');tall()}
  // las que se pisan forman un grupo, centrado en sus anillos
  const G=[];for(const o of[...fl].sort((a,b)=>Math.round((a.ring.mesh.position.z-b.ring.mesh.position.z)*1e3))){let g={m:[o],h:o.hh+5,y:o.a[1]-o.hh/2};
    for(let p;(p=G.at(-1))&&p.y+p.h>g.y;){G.pop();const n=p.m.length+g.m.length;g={y:(p.y*p.m.length+(g.y-p.h)*g.m.length)/n,h:p.h+g.h,m:[...p.m,...g.m]};g.y=Math.max(top,Math.min(g.y,bot-g.h))}
    g.y=Math.max(top,Math.min(g.y,bot-g.h));G.push(g)}
  for(const g of G){let y=g.y;for(const o of g.m){o.y=y;y+=o.hh+5}}
  for(const o of fl){if(o.a[1]<40||o.a[1]>innerHeight-60){o.el.hidden=o.line.hidden=true;continue} // con zoom, las que quedaron fuera de la pantalla
    const m=o.y+o.hh/2,dx=X-o.a[0],dy=m-o.a[1];o.el.classList.toggle('hot',o.ring===hot);
    o.el.style.transform=`translate(${X}px,${o.y}px)`;
    o.line.style.width=Math.hypot(dx,dy)+'px';o.line.style.transform=`translate(${o.a[0]}px,${o.a[1]-1}px) rotate(${Math.atan2(dy,dx)}rad)`}
}
function placeLabels(){
  placeFlags();
  const used={};
  for(const o of L){if(o.flag)continue;const on=o.on();o.el.hidden=!on;if(!on)continue;o.upd?.();
    let[x,y]=proj(typeof o.pos==='function'?o.pos():o.pos);
    if(o.ring){o.el.style.width=Math.max(60,(C-o.ring.out-.4)*S.zoom)+'px'; // hasta el anillo del día siguiente
      const k=o.ring.day.c,h=o.el.offsetHeight;if(used[k]!=null&&y-h/2<used[k])y=used[k]+h/2+1;used[k]=y+h/2}
    o.el.style.transform=`translate(${x}px,${y}px) translate(${-o.ax*100}%,${-o.ay*100}%)`}
}

/* ---------- cámara ---------- */
const basis=(th,ph)=>{const s=Math.sin(ph),c=Math.cos(ph),a=Math.sin(th),b=Math.cos(th);return{d:[s*a,c,s*b],r:[b,0,-a],u:[-c*a,s,-c*b]}};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const area=(v=view)=>innerWidth<=820?{l:v==='costado'||v==='iso'||v==='mes'?34:14,r:12,t:118,b:140}:{l:24,r:262,t:100,b:136};
function frame(v,sz=1){ // encuadre que entra justo en el espacio libre; en pantallas altas estira las horas
  const b=basis(V[v].th,V[v].ph),x=3.5*C,wk=v==='semana',y0=(wk?rowY(week):rowY(rows-1))-.65,y1=(wk?rowY(week):rowY(0))+.65;
  const one=v==='dia',cx0=colX(spot.c),cy0=rowY(spot.r);
  let X=[1e9,-1e9],U=[1e9,-1e9];
  const add=p=>{const a=dot(p,b.r),c=dot(p,b.u);X=[Math.min(X[0],a),Math.max(X[1],a)];U=[Math.min(U[0],c),Math.max(U[1],c)]};
  if(one)for(const i of[cx0-1.2,cx0+2.5])for(const j of[cy0-.6,cy0+.6])for(const k of[Z0-.1,-Z0+.15])add([i,j,k*sz]);
  else for(const i of[-x-.8,x+.1])for(const j of[y0-(v==='costado'?.5:0),y1+(v==='frente'||v==='iso'||v==='mes'?.5:0)])for(const k of[Z0-(v==='frente'?.2:.65),-Z0+.15])add([i,j,k*sz]);
  const A=area(v),zoom=Math.min((innerWidth-A.l-A.r)/(X[1]-X[0]),(innerHeight-A.t-A.b)/(U[1]-U[0])),cx=(X[0]+X[1])/2,cu=(U[0]+U[1])/2;
  if(sz===1&&V[v].ph<.5){const s=Math.min(1.9,(innerHeight-A.t-A.b)/zoom/(U[1]-U[0]));if(s>1.05)return frame(v,s)}
  return{zoom,sz,x:b.r[0]*cx+b.u[0]*cu,y:b.r[1]*cx+b.u[1]*cu,z:b.r[2]*cx+b.u[2]*cu}}
function applyCam(){
  const A=area(),cx=(A.l+innerWidth-A.r)/2,cy=(A.t+innerHeight-A.b)/2,b=basis(S.th,S.ph);
  cam.left=-cx/S.zoom;cam.right=(innerWidth-cx)/S.zoom;cam.top=cy/S.zoom;cam.bottom=-(innerHeight-cy)/S.zoom;cam.updateProjectionMatrix();
  cam.position.set(S.x+b.d[0]*60,S.y+b.d[1]*60,S.z+b.d[2]*60);cam.up.set(...b.u);cam.lookAt(S.x,S.y,S.z);cam.updateMatrixWorld()}
var lastShape='',hot=null,hotDay=null;
function draw(){
  world.scale.z=S.sz;world.updateMatrixWorld();applyCam();
  const sig=S.f.toFixed(4)+S.w.toFixed(4);if(sig!==lastShape){lastShape=sig;rings.forEach(shapeRing)}
  {const k=S.d,c=colX(spot.c),r=rowY(spot.r);board.scale.set(mix(1,C/(7*C+.16),k),mix(1,C/(rows*C+.16),k),1);board.position.x=mix(0,c,k);board.position.y=mix(0,r,k);
    for(const o of tiles){const s=o.r===spot.r&&o.c===spot.c?1:Math.max(.001,1-k);o.t.scale.set(s,s,1);o.t.visible=s>.01}
    marks.position.set(c,r,0);markMat.opacity=k;marks.visible=k>.01}
  for(const d of days){const v=S.vis[d.r]*S.cv[d.c]*(d.inM?1:S.w),s=d.key===hotDay?1.22:1;d.knob.scale.set(s,s,1);d.cap.scale.set(s,s,1);d.g.visible=v>.01;d.g.scale.set(Math.max(v,.01),Math.max(v,.01),1)}
  uS.value=mix(.2,.5,Math.max(0,(S.op-.42)/.58));const tr=S.op<.995;for(const m of[...ringMat,...hotMat]){if(m.transparent!==tr){m.transparent=tr;m.depthWrite=!tr;m.needsUpdate=true}m.opacity=tr?S.op:1}
  for(const r of rings)r.mesh.material=(r===hot?hotMat:ringMat)[r.e.area];
  sun.shadow.intensity=S.sh;floor.position.y=S.fy;floorMat.opacity=S.fl;floor.visible=S.fl>.01;wallMat.opacity=S.wa;wall.visible=S.wa>.01;
  R.render(scene,cam);placeLabels()}
let raf=0,anim=null;
const paint=()=>{raf||=requestAnimationFrame(tick)};
function tick(){raf=0;
  if(anim){const p=Math.min(1,(performance.now()-anim.t)/anim.d),k=p<.5?4*p**3:1-(-2*p+2)**3/2,{from,to}=anim;
    for(const q in to)S[q]=Array.isArray(to[q])?to[q].map((v,i)=>mix(from[q][i],v,k)):q==='zoom'?from.zoom*(to.zoom/from.zoom)**k:mix(from[q],to[q],k);
    if(p>=1)anim=null}
  draw();if(anim)paint()}
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
function animate(to,d=850){S.th=Math.atan2(Math.sin(S.th),Math.cos(S.th));anim={t:performance.now(),d:calm?1:d,from:{...S},to};paint()}

/* ---------- vistas ---------- */
const defWeek=()=>{const i=days.findIndex(d=>d.key===today&&d.inM);return i<0?0:i/7|0};
const defDay=()=>{const i=days.findIndex(d=>d.key===today&&d.inM);return i<0?days.findIndex(d=>d.inM):i};
let unf=0;
function go(v,wk,d){ // wk: fila en Semana, casillero en Día
  showTip(null);hotDay=null;canvas.title='';const was=sel;if(v==='dia'&&view!=='dia')back=view||'iso';
  view=v;sel=v==='dia'?(wk??sel??defDay()):null;week=v==='semana'?(wk??week??defWeek()):sel!=null?sel/7|0:null;
  if(sel!=null)spot={r:week,c:sel%7};
  if(sel!==was){raised=false;LB.classList.add('unfurl');clearTimeout(unf);unf=setTimeout(()=>LB.classList.remove('unfurl'),2200);buildLabels()}
  animate({...V[v],...frame(v),fy:(week!=null?rowY(week):rowY(rows-1))-C/2,vis:S.vis.map((_,i)=>week==null||i===week?1:0),cv:S.cv.map((_,i)=>sel==null||i===sel%7?1:0)},d);
  ui();history.replaceState(null,'','#'+v)}
function showDay(d,dur){const key=iso(d);let far=false;
  if(d.getMonth()!==M||d.getFullYear()!==Y){far=true;setMonth(d.getFullYear(),d.getMonth())}
  const i=days.findIndex(q=>q.key===key);if(far||dur===1){S.vis=S.vis.map((_,r)=>r===(i/7|0)?1:0);S.cv=S.cv.map((_,c)=>c===i%7?1:0)}
  if(far)sel=null;go('dia',i,dur)}
const openDay=d=>{play('dayin');showDay(d)};
function closeDay(){play('dayout');const r=week;go(back==='dia'?'iso':back,back==='semana'?r:null)}
addEventListener('keydown',e=>{if(e.key==='Escape'&&sel!=null&&!dlg.open&&!drag)closeDay()});
function free(){ // al girar a mano se vuelve a los anillos sólidos
  if(!view)return;view=null;animate({sz:1,f:0,w:0,op:1,sh:.45,fl:.6,wa:0},350);ui()}
function occupancy(){let busy=0,n=0;for(const d of days)if(d.inM){const ev=evs().filter(e=>e.date===d.key&&shown(e));
  for(let h=db.h0;h<db.h1;h+=.25){n++;if(ev.some(e=>e.start<=h+.01&&e.start+e.dur>h+.01))busy++}}return Math.round(busy/n*100)}
function ui(){
  document.querySelectorAll('#views button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===view));
  let t=`${MES[M]} ${Y}`;
  if(week!=null){const a=plus(first,week*7),b=plus(a,6),s=d=>MES[d.getMonth()].toLowerCase();t=a.getMonth()===b.getMonth()?`${a.getDate()} al ${b.getDate()} de ${s(a)}`:`${a.getDate()} ${s(a).slice(0,3)} al ${b.getDate()} ${s(b).slice(0,3)}`}
  let cap='';
  if(sel!=null){const d=days[sel],n=DIAS[sel%7],m=MES[M].toLowerCase(),q=rings.filter(r=>r.day===d).length;
    t=innerWidth<=820?`${n.slice(0,3)} ${d.d.getDate()} de ${m.slice(0,3)}`:`${n} ${d.d.getDate()} de ${m}`;
    cap=(q?`${q} evento${q>1?'s':''}. Arrastrá una bandera para cambiar la hora.`:'No hay eventos a la vista. Tocá la varilla para agregar uno.')+
      (d.out?` Hay ${d.out} más fuera de ${db.h0} a ${db.h1} h.`:'')}
  $('#title').textContent=t;
  $('#cap').textContent=cap||{frente:'El mes de siempre: cada varilla, de punta, es un día. Los anillos son sus eventos, del primero (adentro) al último.',
   arriba:'Todas las semanas superpuestas. Donde el color es más intenso, ese día y esa hora se repiten más.',
   costado:`Cada fila es una semana. Más intenso, más días ocupados a esa hora. ${MES[M]} está ocupado al ${occupancy()}%.`,
   iso:'Cada varilla es un día, cada raya una hora y cada anillo un evento. Arrastrá para girar.',
   mes:'El ángulo donde se ven todos los días del mes a la vez. Cada raya de un anillo es una hora.',
   semana:'Una sola semana vista de arriba. La mañana está arriba y la tarde, abajo.'}[view]||'Arrastrá para girar. Tocá el número de un día para verlo solo, una varilla para agregar un evento o un anillo para cambiarlo.'}
function refresh(){build();ui();paint()}
function setMonth(y,m){const d=new Date(y,m,1);Y=d.getFullYear();M=d.getMonth();build();sync()}
function step(n){play('page',{n});
  if(sel!=null){showDay(plus(days[sel].d,n),1);return}
  if(week!=null){const mo=plus(first,(week+n)*7);let r=week+n;
    if(r<0||r>=rows){const t=n>0?plus(mo,6):mo;setMonth(t.getFullYear(),t.getMonth());r=weeksBetween(first,mo)}
    S.vis=S.vis.map((_,i)=>i===r?1:0);go('semana',r,1)}
  else{setMonth(Y,M+n);go(view||'iso',null,view?300:850)}}
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
$('#hoy').onclick=()=>{play('page',{n:1});if(sel!=null){showDay(now,1);return}const w=week!=null;week=null;setMonth(now.getFullYear(),now.getMonth());go(w?'semana':view||'iso')};
document.querySelectorAll('#views button').forEach((b,n)=>b.onclick=()=>{const v=b.dataset.v;$('#side').classList.remove('open');$('#more').setAttribute('aria-expanded',false);play(v==='dia'?'dayin':sel!=null?'dayout':'view',{n});if(v==='dia'&&sel==null&&week!=null){const i=days.findIndex(d=>d.key===today);go(v,i>=0&&(i/7|0)===week&&days[i].inM?i:days.findIndex(d=>d.r===week&&d.inM));return}go(v)});

/* ---------- panel ---------- */
const prof=i=>`<svg viewBox="0 0 44 18" fill="currentColor"><path d="M0 7.500h44v3H0z" opacity=".45"/>${['<circle cx="22" cy="3.800" r="3.800"/><circle cx="22" cy="14.200" r="3.800"/>','<path d="M18.500 0h7v7h-7zM18.500 11h7v7h-7z"/>','<path d="m22-.500 4.200 4.200L22 7.900l-4.200-4.200zM22 10.100l4.200 4.200L22 18.500l-4.200-4.200z"/>'][i]}</svg>`;
const keyBtn=(box,html,set,i)=>{const b=document.createElement('button');b.className='key';b.innerHTML=html;b.setAttribute('aria-pressed',true);b.title='Mostrar u ocultar';
  b.onclick=()=>{set.has(i)?set.delete(i):set.add(i);const y=!set.has(i);play(y?'on':'off');b.setAttribute('aria-pressed',y);refresh()};box.append(b)};
SHAPES.forEach((s,i)=>{keyBtn($('#kshape'),`${prof(i)}<span>${s[0]}, ${s[1]}</span>`,offS,i);
  $('#oshape').insertAdjacentHTML('beforeend',`<label><input type="radio" name="shape" value="${i}">${prof(i)}${s[0]}</label>`)});
AREAS.forEach((a,i)=>{const d=`<span class="dot" style="background:${a[1]}"></span>`;keyBtn($('#kcol'),`${d}<span>${a[0]}</span>`,offC,i);
  $('#ocol').insertAdjacentHTML('beforeend',`<label><input type="radio" name="area" value="${i}">${d}${a[0]}</label>`)});
function hours(){const o=(a,b,s)=>{let t='';for(let h=a;h<=b;h++)t+=`<option value="${h}"${h===s?' selected':''}>${h} h</option>`;return t};
  $('#h0').innerHTML=o(0,db.h1-4,db.h0);$('#h1').innerHTML=o(db.h0+4,24,db.h1)}
hours();for(const k of['h0','h1'])$('#'+k).onchange=e=>{db[k]=+e.target.value;save();hours();refresh()};
$('#more').onclick=()=>{const o=$('#side').classList.toggle('open');play(o?'open':'close');$('#more').setAttribute('aria-expanded',o)};
const snd=$('#snd'),sndUi=()=>{const o=enabled();snd.setAttribute('aria-pressed',o);snd.title=o?'Apagar los sonidos':'Prender los sonidos'};
snd.onclick=()=>{if(enabled())play('off');if(toggle()){wake();play('on')}sndUi()};sndUi();
document.addEventListener('change',()=>play('tick')); // listas, tipo y área
document.addEventListener('click',e=>{if(e.target.closest('#gbox button,#gline button'))play('tap')},true);
let sure=0;const clr=$('#clear');clr.hidden=!db.examples||db.google;
clr.onclick=()=>{play(sure?'del':'tap');if(!sure){sure=setTimeout(()=>{sure=0;clr.textContent='Borrar los ejemplos'},4000);clr.textContent='Tocá de nuevo para borrarlos';return}
  clearTimeout(sure);db.examples=false;db.events=db.events.filter(e=>!e.ex);save();clr.hidden=true;refresh()};


/* ---------- alta y edición ---------- */
const form=$('#form'),F=form.elements,dlg=$('#dlg'),tip=$('#tip');let editing=null;
F.dur.innerHTML=[.5,.75,1,1.5,2,3,4,6,8].map(d=>`<option value="${d}">${d<1?d*60+' min':String(d).replace('.',',')+' h'}</option>`).join('');
const okLink=u=>/^https:\/\/(www|calendar)\.google\.com\//.test(u||'');
function edit(e,isNew){editing=isNew?null:e;const g=!!e.gid;
  $('#dt').textContent=isNew?'Evento nuevo':g?'Evento de Google Calendar':'Evento';$('#del').hidden=!!isNew||g;
  for(const k of['name','date','time','dur'])F[k].disabled=g;
  if(![...F.dur.options].some(o=>+o.value===e.dur))F.dur.insertAdjacentHTML('beforeend',`<option value="${e.dur}">${durTx(e.dur)}</option>`);
  F.name.value=e.title;F.date.value=e.date;F.time.value=hhmm(e.start).padStart(5,'0');F.dur.value=e.dur;F.shape.value=e.shape;F.area.value=e.area;
  const n=$('#gnote');n.hidden=!g&&!(isNew&&db.google);
  n.innerHTML=g?`Para cambiar el día o la hora, arrastralo en el calendario. La forma y el color se guardan solo acá.${okLink(e.link)?` <a href="${esc(e.link)}" target="_blank" rel="noopener">Abrir en Google Calendar</a>`:''}`
    :'Este evento se guarda solo acá, no en Google Calendar.';
  $('#side').classList.remove('open');showTip(null);said=false;play('open');dlg.showModal()}
let said=false;dlg.addEventListener('close',()=>{if(!said)play('close')}); // guardar y borrar tienen su propio sonido
const blank=(date,start=db.h0)=>edit({title:'',date,start,dur:1,shape:0,area:0},true);
$('#add').onclick=()=>blank(days.some(d=>d.inM&&d.key===today)?today:iso(new Date(Y,M,1)));
$('#cancel').onclick=()=>dlg.close();
$('#del').onclick=()=>{if(editing?.gid)return;said=true;play('del');db.events=db.events.filter(e=>e!==editing);save();dlg.close();refresh()};
form.onsubmit=()=>{said=true;play('ok');
  if(editing?.gid){const s=db.gstyle[editing.gid]={shape:+F.shape.value,area:+F.area.value};Object.assign(editing,s);save();refresh();return}
  const[h,m]=F.time.value.split(':').map(Number),start=h+m/60;
  const e={title:F.name.value.trim()||'Sin título',date:F.date.value,start,dur:Math.min(+F.dur.value||editing?.dur||1,24-start),shape:+F.shape.value,area:+F.area.value};
  if(editing){Object.assign(editing,e);delete editing.ex}else db.events.push({...e,id:uid()});save();refresh()};

/* ---------- avisos ---------- */
let toastT=0;
function toast(t,bad){if(bad)play('bad');else if(t.startsWith('Listo'))play('ok');const el=$('#toast');el.textContent=t;el.classList.toggle('bad',!!bad);el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,bad?6000:3200)}

/* ---------- Google Calendar ---------- */
const GC=[0,0,2,4,3,1,1,0,0,0,2,3]; // color de Google (1 lavanda … 11 tomate) → área
const plain=h=>h?new DOMParser().parseFromString(String(h).replace(/<br\s*\/?>/gi,'\n').replace(/<\/p>/gi,'\n'),'text/html').body.textContent.trim():'';
function conv(g){
  if(g.status==='cancelled')return null;
  if(!g.start?.dateTime){allDay++;return null}
  const a=new Date(g.start.dateTime),b=new Date(g.end?.dateTime||g.start.dateTime),start=a.getHours()+a.getMinutes()/60,st=db.gstyle[g.id]||{};
  const ms=Math.max(9e5,b-a),other=!(g.organizer?.self||g.guestsCanModify),odd=g.eventType&&g.eventType!=='default';
  return{id:'g:'+g.id,gid:g.id,etag:g.etag,title:g.summary||'(sin título)',date:iso(a),start,dur:Math.min(ms/36e5,24-start),ms,
    desc:plain(g.description).slice(0,600),loc:g.location||'',link:g.htmlLink,tz:g.start.timeZone,
    lock:other?'Lo organiza otra persona: no se puede mover desde acá.':odd?'Este tipo de evento no se puede mover desde acá.':'',
    shape:st.shape??(g.attendees?.length>1||g.hangoutLink?0:1),area:st.area??(GC[+g.colorId||0]??0)}}
let seq=0,syncing=0,lastSync=0,gErr='',gSig='';
async function sync(){
  if(!db.google||!G.valid()||!first){gui();return}
  const n=++seq,from=first,to=plus(first,rows*7);syncing++;gui();
  try{const items=await G.list(from,to);if(n!==seq)return;
    const sig=from.getTime()+'|'+items.map(g=>g.id+g.etag).join();lastSync=Date.now();gErr='';
    if(sig!==gSig){if(drag)return;gSig=sig;allDay=0;gEv=items.map(conv).filter(Boolean);refresh()}}
  catch(e){if(n===seq)gErr=e.message}
  finally{syncing--;gui()}}
const hm=t=>new Date(t).toTimeString().slice(0,5);
function gui(){
  const on=db.google,ok=on&&G.valid(),line=$('#gline'),box=$('#gbox');
  line.hidden=!on;
  line.innerHTML=!on?'':!ok?'<button class="relink">Volver a conectar Google</button>'
    :`<span>Google Calendar · ${gErr?'<b>'+esc(gErr)+'</b>':syncing?'actualizando…':lastSync?'al día '+hm(lastSync):'conectando…'}</span>`;
  box.innerHTML=!on?'<button class="main gbtn" id="gon">Conectar Google Calendar</button><p>Trae los eventos de tu calendario principal. Si movés o estirás uno, se cambia también en Google.</p>'
    :`<p>${ok?'Conectado a tu calendario principal. Se actualiza solo cada minuto.':'La conexión con Google venció (dura una hora).'}</p>`+
     (ok?'<button class="plain" id="gnow">Actualizar ahora</button> · ':'<button class="main gbtn relink">Volver a conectar</button><br>')+'<button class="plain" id="goff">Desconectar</button>';
  document.querySelectorAll('#gon,.relink').forEach(b=>b.onclick=connect);
  $('#gnow')&&($('#gnow').onclick=()=>{gSig='';sync()});
  $('#goff')&&($('#goff').onclick=()=>{G.forget(true);db.google=false;gEv=[];gSig='';save();clr.hidden=!db.examples;refresh();gui();toast('Desconectado de Google Calendar')});
}
async function connect(){
  try{await G.signIn();const was=db.google;db.google=true;save();clr.hidden=true;gSig='';if(!was)refresh();toast('Conectado. Trayendo tus eventos…');await sync();
    if(!gErr)toast(`Listo: ${gEv.length} evento${gEv.length===1?'':'s'} de Google en estas semanas`)}
  catch(e){toast(e.message,1)}gui()}
setInterval(()=>{if(document.visibilityState==='visible'&&!dlg.open)sync()},60000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});

async function pushMove(e,o,mode){
  const[y,m,d]=o.date.split('-').map(Number),A0=new Date(y,m-1,d,0,Math.round(o.start*60)),B0=new Date(A0.getTime()+o.ms);
  const[y2,m2,d2]=e.date.split('-').map(Number),A=new Date(y2,m2-1,d2,0,Math.round(e.start*60));
  const a=mode==='end'?A0:A,b=mode==='move'?new Date(A.getTime()+o.ms):mode==='end'?new Date(A0.getTime()+Math.round(e.dur*60)*6e4):B0;
  toast('Guardando en Google…');syncing++;gui();
  try{const r=await G.move(e.gid,e.etag,a,b,e.tz);e.etag=r.etag;e.ms=b-a;gSig='';toast('Listo: cambiado en Google Calendar')}
  catch(err){Object.assign(e,o);refresh();
    toast(err.status===412?'Ese evento cambió en Google mientras tanto. Lo recargué sin tocarlo.':'No se pudo guardar en Google: '+err.message,1);if(err.status===412){gSig='';}}
  finally{syncing--;gui();if(gSig==='')sync()}}

/* ---------- mouse y dedos ---------- */
const at=(x,y)=>L.find(o=>{if(!o.ring||o.el.hidden)return;const b=o.el.getBoundingClientRect();return x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom})?.ring;
const ringAt=(x,y)=>{const h=pick(x,y);return[h?.object.userData.ring||at(x,y)||null,h]};
const durTx=d=>{const h=Math.floor(d+1e-6),m=Math.round((d-h)*60);return[h&&h+' h',m&&m+' min'].filter(Boolean).join(' ')};
const coarse=matchMedia('(pointer:coarse)');
let fingerY=0; // en el celular el panel va del lado contrario al dedo
function showTip(r){if(hot!==r){hot=r;paint()}tip.hidden=!r;if(!r)return;tip.classList.toggle('low',fingerY>0&&fingerY<innerHeight*.5);
  {const t=Math.min($('#side').getBoundingClientRect().bottom+14,innerHeight-260);tip.style.top=t+'px';tip.style.maxHeight=innerHeight-t-12+'px'} // en PC, debajo de la columna derecha
  const e=r.e,[y,m,dd]=e.date.split('-').map(Number),d=new Date(y,m-1,dd),a=new Date(y,m-1,dd,0,Math.round(e.start*60));
  const ms=e.ms||Math.round(e.dur*60)*6e4,b=new Date(a.getTime()+ms),same=iso(b)===e.date||(b.getHours()===0&&b.getMinutes()===0&&ms<=864e5);
  const fin=same?hhmm(b.getHours()+b.getMinutes()/60).replace(/^0:00$/,'24:00'):`${DIA[(b.getDay()+6)%7]} ${b.getDate()}, ${hhmm(b.getHours()+b.getMinutes()/60)}`;
  const src=e.gid?'De Google Calendar':e.ex?'Evento de ejemplo':'Guardado solo acá';
  const hint=drag?'Soltalo para guardarlo.':e.lock?e.lock:coarse.matches?'Mantenelo apretado y arrastralo para moverlo; desde una punta, para estirarlo. Tocá de nuevo para abrirlo.':'Arrastralo para moverlo; desde una punta, para estirarlo. Clic para abrirlo.';
  tip.innerHTML=`<b>${esc(e.title)}</b><span><i style="background:${AREAS[e.area][1]}"></i>${SHAPES[e.shape][0]}, ${AREAS[e.area][0]}</span><span>${DIAS[(d.getDay()+6)%7]} ${d.getDate()} de ${MES[d.getMonth()].toLowerCase()}</span><span class="when">${hhmm(e.start)} a ${fin} <small>(${durTx(ms/36e5)})</small></span>${e.loc?`<span class="loc">${esc(e.loc)}</span>`:''}${e.desc?`<p>${esc(e.desc)}</p>`:''}<em>${src}</em><em class="hint">${hint}</em>`}
const ray=new T.Raycaster,P=new Map;let moved=0,pinch=null;
function pick(x,y){ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},cam);
  return ray.intersectObjects(world.children,true).find(h=>h.object.isMesh&&h.object.parent.visible&&(h.object.userData.ring||h.object.userData.day))}

/* Arrastrar: la varilla más cercana al dedo da el día y la posición a lo largo de ella, la hora */
let drag=null,pend=null,press=0;
function hourOn(day,x,y){const A=proj([colX(day.c),rowY(day.r),hz(db.h0)]),B=proj([colX(day.c),rowY(day.r),hz(db.h1)]);
  const vx=B[0]-A[0],vy=B[1]-A[1],L2=vx*vx+vy*vy,t=L2<1?0:Math.max(0,Math.min(1,((x-A[0])*vx+(y-A[1])*vy)/L2));
  return{h:db.h0+t*(db.h1-db.h0),d:Math.hypot(x-A[0]-t*vx,y-A[1]-t*vy),len:Math.sqrt(L2),vx,vy}}
function dayAt(x,y,cur){let best=cur,bd=hourOn(cur,x,y).d-14;
  for(const d of days){if(d===cur||!d.g.visible||d.g.scale.x<.5)continue;const q=hourOn(d,x,y).d+(d.r!==cur.r?2:0)+(d.c!==cur.c?1:0);if(q<bd){bd=q;best=d}}
  return best}
const hitHour=h=>h?.object.userData.ring?db.h0+(h.point.z/S.sz-Z0)/LEN*(db.h1-db.h0):null;
function modeAt(r,x,y,hh,touch){const e=r.e,q=hourOn(r.day,x,y);if(q.len<=40||hh==null&&sel!=null)return['move',q];
  const hv=hh??q.h,px=q.len/(db.h1-db.h0),zone=Math.min(touch?22:12,e.dur*px*.3)/px,st=Math.max(e.start,db.h0),en=Math.min(e.start+e.dur,db.h1);
  let m=hv>=en-zone?'end':hv<=st+zone?'start':'move';
  if(m==='end'&&(e.start+e.dur>db.h1+1e-6||e.ms&&e.ms/36e5>e.dur+.01))m='move';if(m==='start'&&e.start<db.h0)m='move';return[m,q]}
function startDrag(p){const r=p.r,e=r.e,[mode,q]=modeAt(r,p.x,p.y,p.hh,p.touch);
  drag={e,mode,o:{date:e.date,start:e.start,dur:e.dur,ms:e.ms},h0:q.h,fixed:q.len<=40,day0:r.day,day:r.day,sig:'',changed:false};
  play('grab');canvas.classList.add('grab');canvas.style.cursor='';showTip(r)}
const r4=v=>Math.round(v*4)/4,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function dragMove(x,y){const d=drag,e=d.e,o=d.o;
  const day=d.mode==='move'?dayAt(x,y,d.day):d.day0;d.day=day;
  const dh=d.fixed?0:hourOn(day,x,y).h-d.h0;
  let date=o.date,start=o.start,dur=o.dur;
  if(d.mode==='move'){date=day.key;start=clamp(r4(o.start+dh),0,23.75);dur=Math.min((o.ms||o.dur*36e5)/36e5,24-start)}
  else if(d.mode==='end'){dur=clamp(r4(o.start+o.dur+dh),o.start+.25,24)-o.start}
  else{const end=o.start+o.dur;start=clamp(r4(o.start+dh),0,end-.25);dur=end-start}
  const sig=date+'|'+start+'|'+dur;if(sig===d.sig)return;d.sig=sig;
  if(date!==e.date)play('day',{h:start});else if(start!==e.start||dur!==e.dur)play('step',{h:d.mode==='end'?start+dur:start});
  Object.assign(e,{date,start,dur});d.changed=date!==o.date||start!==o.start||dur!==o.dur;build();paint()}
function endDrag(ok){const d=drag;drag=null;canvas.classList.remove('grab');if(!d)return;const e=d.e;
  if(!ok||!d.changed){play('close');if(d.changed){Object.assign(e,d.o);refresh()}else if(hot)showTip(hot);return}
  play('drop',{h:e.start,s:e.shape});
  if(e.gid)pushMove(e,d.o,d.mode);else save();
  ui();if(hot)showTip(hot)}

// el número del día (con el dedo alcanza con tocar cerca)
function knobAt(x,y,r,h,touch){if(h?.object.userData.knob)return days.find(d=>d.key===h.object.userData.day);if(!touch||r)return null;
  let best=null,bd=17;for(const d of days){if(!d.g.visible||d.g.scale.x<.5)continue;const p=proj([colX(d.c),rowY(d.r),-Z0+.1]),q=Math.hypot(x-p[0],y-p[1]);if(q<bd){bd=q;best=d}}return best}
let turned=0,zoomed=0;
const sTurn=(a)=>{turned+=a;if(turned>.14){turned=0;play('turn')}},sZoom=k=>{zoomed+=Math.log(k);if(Math.abs(zoomed)>.12){play('zoom',{n:zoomed});zoomed=0}};
canvas.onpointerdown=e=>{fingerY=e.pointerType==='mouse'?0:e.clientY;canvas.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);if(P.size===1)moved=0;pinch=null;$('#side').classList.remove('open');
  clearTimeout(press);pend=null;
  if(P.size>1){if(drag)endDrag(false);return}
  if(e.button!==0)return;
  const[r,h]=ringAt(e.clientX,e.clientY);if(!r||r.e.lock)return;
  const touch=e.pointerType!=='mouse',p={r,x:e.clientX,y:e.clientY,hh:hitHour(h),touch};
  if(!touch||r===hot)pend=p; // con el dedo: el que ya está elegido se arrastra directo; si no, manteniendo apretado
  else press=setTimeout(()=>{if(P.size===1&&moved<6){pend=null;startDrag(p);navigator.vibrate?.(12);paint()}},380)};
canvas.onpointermove=e=>{
  const o=P.get(e.pointerId);
  if(!o){if(e.pointerType!=='mouse')return;const[r,h]=ringAt(e.clientX,e.clientY);canvas.classList.toggle('hit',!!(h||r));
    const kd=h?.object.userData.knob?h.object.userData.day:null;if(kd!==hotDay){hotDay=kd;canvas.title=kd?(sel!=null?'Volver':'Ver este día'):'';if(kd)play('tick');paint()}
    let cur='';if(r&&!r.e.lock){const[m,q]=modeAt(r,e.clientX,e.clientY,hitHour(h),false);cur=m==='move'?'move':Math.abs(q.vy)>Math.abs(q.vx)?'ns-resize':'ew-resize'}
    canvas.style.cursor=cur;if(r!==hot){showTip(r);if(r)play('hover',{h:r.e.start,s:r.e.shape})}return}
  if(drag){dragMove(e.clientX,e.clientY);return}
  const dx=e.clientX-o[0],dy=e.clientY-o[1];
  if(P.size===1){if(moved<6&&(moved=Math.hypot(dx,dy))<6)return;
    clearTimeout(press);
    if(pend){startDrag(pend);pend=null;dragMove(e.clientX,e.clientY);return}
    o[0]=e.clientX;o[1]=e.clientY;showTip(null);canvas.classList.add('grab');
    if(e.buttons&2||e.shiftKey){stop();pan(dx,dy)}else{sTurn(Math.hypot(dx,dy)*.006);if(sel!=null){stop();S.th=clamp(S.th-dx*.006,-.6,.6);S.ph=clamp(S.ph-dy*.006,.05,.95)} // en Día se inclina un poco, sin perder las banderas
      else{free();S.th-=dx*.006;S.ph=Math.max(1e-4,Math.min(Math.PI-.01,S.ph-dy*.006))}}
  }else{o[0]=e.clientX;o[1]=e.clientY;moved=99;showTip(null);const[a,b]=[...P.values()],n={d:Math.hypot(a[0]-b[0],a[1]-b[1]),x:(a[0]+b[0])/2,y:(a[1]+b[1])/2};
    if(pinch){stop();zoomBy(n.d/pinch.d);pan(n.x-pinch.x,n.y-pinch.y)}pinch=n}
  paint()};
const stop=()=>{if(anim){Object.assign(S,anim.to);anim=null}};
function pan(dx,dy){const b=basis(S.th,S.ph);['x','y','z'].forEach((k,i)=>{S[k]+=(-b.r[i]*dx+b.u[i]*dy)/S.zoom})}
const zoomBy=k=>{sZoom(k);S.zoom=Math.max(15,Math.min(500,S.zoom*k))};
canvas.onpointerup=canvas.onpointercancel=e=>{if(!P.delete(e.pointerId))return;clearTimeout(press);pinch=null;canvas.classList.remove('grab');
  if(drag){endDrag(e.type==='pointerup');pend=null;return}pend=null;
  if(e.type==='pointerup'&&moved<6&&!P.size&&e.button===0){const[r,h]=ringAt(e.clientX,e.clientY),touch=e.pointerType!=='mouse';
    const kd=knobAt(e.clientX,e.clientY,r,h,touch);if(kd){sel!=null?closeDay():openDay(kd.d);return}
    if(touch&&r!==hot&&(r||hot)){showTip(r);play(r?'pick':'tap',r?{h:r.e.start,s:r.e.shape}:{});return} // con el dedo: primero los datos, después la edición
    if(r){edit(r.e);return}if(!h)return;const u=h.object.userData;
     blank(u.day,h.object.parent===world||S.f>.5?db.h0:Math.max(db.h0,Math.min(db.h1-1,Math.floor(db.h0+(h.point.z/S.sz-Z0)/LEN*(db.h1-db.h0)))))}};
canvas.onpointerleave=e=>{if(e.pointerType==='mouse'&&!drag){showTip(null);canvas.style.cursor=''}};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.addEventListener('wheel',e=>{e.preventDefault();stop();showTip(null);zoomBy(Math.exp(-e.deltaY*.0012));paint()},{passive:false});
// si el navegador pierde el contexto gráfico (pasa en el celular), al volver se rearma todo
canvas.addEventListener('webglcontextrestored',()=>setTimeout(()=>{knobs.clear();build();sun.shadow.map?.dispose();sun.shadow.map=null;paint()}));
const size=()=>R.setSize(innerWidth,innerHeight,false);
addEventListener('resize',()=>{size();view?go(view,null,1):paint()});

size();build();gui();sync();
const start=location.hash.slice(1);go(V[start]?start:'iso',null,1);
