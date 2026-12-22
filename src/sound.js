// Sonidos sintetizados en el momento: sin archivos, andan sin internet.
const KEY='3d-calendar-sonido';
let ctx=null,out=null,noise=null,on=true;
try{on=localStorage.getItem(KEY)!=='no'}catch{}
export const enabled=()=>on;
export function toggle(){on=!on;try{localStorage.setItem(KEY,on?'si':'no')}catch{}return on}

// El navegador solo deja sonar después de un clic, toque o tecla
export function wake(){
  if(!on)return;
  if(!ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;ctx=new A;
    out=ctx.createGain();out.gain.value=.55;const c=ctx.createDynamicsCompressor();out.connect(c);c.connect(ctx.destination);
    noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  if(ctx.state!=='running')ctx.resume().catch(()=>{})}
addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')wake()},true);
for(const k of['pointerup','click','keydown'])addEventListener(k,wake,true);

function env(v,t,a,d){const g=ctx.createGain();g.gain.setValueAtTime(1e-4,t);g.gain.exponentialRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(1e-4,t+a+d);g.connect(out);return g}
function tone(f,{t=0,d=.12,v=.2,type='sine',to=f,a=.004}={}){const s=ctx.currentTime+.005+t,o=ctx.createOscillator();o.type=type;
  o.frequency.setValueAtTime(f,s);if(to!==f)o.frequency.exponentialRampToValueAtTime(to,s+a+d);o.connect(env(v,s,a,d));o.start(s);o.stop(s+a+d+.02)}
function air(f,to,{t=0,d=.3,v=.2,q=1.2,a=.05}={}){const s=ctx.currentTime+.005+t,n=ctx.createBufferSource(),b=ctx.createBiquadFilter();n.buffer=noise;n.loop=true;
  b.type='bandpass';b.Q.value=q;b.frequency.setValueAtTime(f,s);b.frequency.exponentialRampToValueAtTime(to,s+a+d);n.connect(b);b.connect(env(v,s,a,d));n.start(s,Math.random()*.5);n.stop(s+a+d+.02)}

// Cada hora tiene su nota y cada forma de anillo su timbre
const PENT=[0,2,4,7,9],TYPE=['sine','triangle','square'],VOL=[1,1.1,.3];
const note=(h=12)=>{const i=Math.max(0,Math.round((h-5)*.7));return 262*2**((PENT[i%5]+12*(i/5|0))/12)};
const glide=(h=12)=>330*2**((h-6)/12);
const SFX={
  tap:()=>tone(620,{d:.05,v:.13,type:'triangle',to:480}),
  tick:()=>tone(900,{d:.03,v:.08,type:'triangle'}),
  on:()=>{tone(520,{d:.06,v:.13});tone(780,{t:.06,d:.09,v:.13})},
  off:()=>{tone(780,{d:.06,v:.12});tone(520,{t:.06,d:.09,v:.12})},
  view:({n=0})=>{air(350+n*90,1500+n*160,{d:.45,v:.22,a:.18});tone(294*2**(PENT[n%5]/12),{t:.3,d:.3,v:.09})},
  page:({n=1})=>{air(n>0?700:2200,n>0?2200:700,{d:.13,v:.22,a:.03});tone(n>0?520:440,{t:.08,d:.08,v:.1,type:'triangle'})},
  dayin:()=>{air(260,2600,{d:.5,v:.26,a:.22});tone(196,{d:.55,v:.12,to:392,a:.1})},
  dayout:()=>{air(2400,280,{d:.45,v:.22,a:.08});tone(392,{d:.4,v:.1,to:196,a:.03})},
  flag:({h,s=0,t=0})=>{air(900,2600,{t,d:.07,v:.16,a:.012,q:.8});tone(note(h),{t:t+.02,d:.35,v:.13*VOL[s],type:TYPE[s]})},
  hover:({h,s=0})=>tone(note(h),{d:.07,v:.05*VOL[s],type:TYPE[s]}),
  pick:({h,s=0})=>tone(note(h),{d:.25,v:.16*VOL[s],type:TYPE[s]}),
  grab:()=>{tone(180,{d:.08,v:.25,to:300});tone(1200,{d:.02,v:.05})},
  step:({h})=>tone(glide(h),{d:.045,v:.13,type:'triangle'}),
  day:({h})=>{tone(150,{d:.07,v:.24,to:110});tone(glide(h),{t:.02,d:.05,v:.1,type:'triangle'})},
  drop:({h,s=0})=>{tone(170,{d:.12,v:.32,to:80});tone(note(h),{t:.04,d:.35,v:.15*VOL[s],type:TYPE[s]})},
  turn:()=>tone(1500,{d:.012,v:.035,type:'triangle'}),
  zoom:({n=1})=>tone(n>0?760:560,{d:.03,v:.06}),
  open:()=>{tone(392,{d:.09,v:.12});tone(587,{t:.06,d:.16,v:.12})},
  close:()=>{tone(587,{d:.07,v:.1});tone(392,{t:.05,d:.12,v:.1})},
  ok:()=>[523,659,784].forEach((f,i)=>tone(f,{t:i*.08,d:.22,v:.13})),
  del:()=>{air(1800,200,{d:.25,v:.25,a:.01});tone(300,{d:.25,v:.16,to:70})},
  bad:()=>{tone(196,{d:.14,v:.2,type:'triangle'});tone(147,{t:.15,d:.24,v:.2,type:'triangle'})}};
let last={};
export function play(k,o={}){
  if(!on||!ctx)return;const n=performance.now();
  if(n-(last[k]||0)<(k==='flag'?0:28))return;last[k]=n; // que no se amontonen
  window.__sfx?.push(k);SFX[k](o)}
