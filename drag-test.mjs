// Prueba: panel de datos, arrastrar y estirar (mouse y dedo) y sincronización con una Google simulada
import {createRequire} from 'module';import http from 'http';import fs from 'fs';
const {chromium}=createRequire('F:/code/housemaker/')('playwright');
const srv=http.createServer((q,r)=>{r.setHeader('Content-Type','text/html;charset=utf-8');r.end(fs.readFileSync('index.html'))}).listen(8765);
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const out=process.argv[2]||'shots';fs.mkdirSync(out,{recursive:true});
const now=new Date(),ymd=(d)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const D=(n,h,m=0)=>{const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+n,h,m);const o=-d.getTimezoneOffset(),p=x=>String(Math.abs(x)|0).padStart(2,'0');return`${ymd(d)}T${p(d.getHours())}:${p(d.getMinutes())}:00${o<0?'-':'+'}${p(o/60)}:${p(o%60)}`};
let gEvents=[
 {id:'a1',etag:'"1"',summary:'Reunión con Laura',start:{dateTime:D(0,10),timeZone:'America/Argentina/Buenos_Aires'},end:{dateTime:D(0,11,30)},location:'Oficina, Av. Siempreviva 742',description:'Repasar <b>presupuesto</b><br>y plazos',organizer:{self:true},attendees:[{email:'x@y'},{email:'z@w'}],colorId:'9',htmlLink:'https://www.google.com/calendar/event?eid=a1'},
 {id:'a2',etag:'"1"',summary:'Dentista',start:{dateTime:D(1,15)},end:{dateTime:D(1,16)},organizer:{self:true},colorId:'2'},
 {id:'a3',etag:'"1"',summary:'Charla de otro',start:{dateTime:D(0,14)},end:{dateTime:D(0,15)},organizer:{self:false,email:'otro@x'}},
 {id:'a4',etag:'"1"',summary:'Feriado',start:{date:ymd(now)},end:{date:ymd(now)},organizer:{self:true}}];
const patches=[];
async function fakeGoogle(c){
  await c.route('https://accounts.google.com/gsi/client',r=>r.fulfill({contentType:'text/javascript',body:`window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken:()=>setTimeout(()=>o.callback({access_token:'tok',expires_in:3600}),50)}),hasGrantedAllScopes:()=>true,revoke:()=>{}}}}`}));
  await c.route('https://www.googleapis.com/**',async r=>{const q=r.request(),h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,PATCH'};
    if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});
    if(q.method()==='PATCH'){const id=decodeURIComponent(q.url().split('/events/')[1].split('?')[0]),body=JSON.parse(q.postData()),e=gEvents.find(x=>x.id===id);
      patches.push({id,url:q.url().split('?')[1],ifMatch:q.headers()['if-match'],body});Object.assign(e,{start:body.start,end:body.end,etag:'"'+(+e.etag.slice(1,-1)+1)+'"'});
      return r.fulfill({status:200,headers:h,contentType:'application/json',body:JSON.stringify(e)})}
    return r.fulfill({status:200,headers:h,contentType:'application/json',body:JSON.stringify({items:gEvents})})})}
for(const[n,w,h]of[['pc',1440,900],['cel',390,800]]){
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:n==='cel',isMobile:n==='cel',deviceScaleFactor:2});await fakeGoogle(c);const p=await c.newPage();
  p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>m.type()==='error'&&!/GPU stall/.test(m.text())&&console.log('console',m.text()));
  const wait=(t=1800)=>p.waitForTimeout(t),shot=s=>p.screenshot({path:`${out}/${n}-${s}.png`});
  await p.goto('http://localhost:8765/');await wait();
  const lab=async t=>{const q=await p.locator('#labels .ev',{hasText:t}).first().boundingBox();return{x:q.x-38,y:q.y+q.height/2}};
  if(n==='pc'){
    // 1) hover en vista isométrica
    let hit=null;for(let y=200;y<700&&!hit;y+=9)for(let x=300;x<1100;x+=9){await p.mouse.move(x,y);if(await p.isVisible('#tip')){hit=[x,y];break}}
    console.log('hover iso',hit,(await p.textContent('#tip')).slice(0,80));await shot('hover');
    // 2) conectar Google (simulado)
    await p.click('#gon');await wait(2500);console.log('google:',await p.textContent('#gline'),'| toast:',await p.textContent('#toast'));
    await p.click('[data-v=semana]');await wait();await shot('google-semana');
    // 3) arrastrar 'Reunión con Laura' una hora para abajo y un día a la derecha
    let a=await lab('Reunión');await p.mouse.move(a.x,a.y);console.log('panel:',(await p.textContent('#tip')).replace(/\s+/g,' ').slice(0,200));
    const colW=1.3*await p.evaluate(()=>0)||0;
    const hourPx=await (async()=>{const l=await p.locator('#labels .hr').all();const ys=[];for(const x of l)if(await x.isVisible())ys.push((await x.boundingBox()).y);return(ys[1]-ys[0])||40})();
    const dayPx=await (async()=>{const l=await p.locator('#labels .day').all();const xs=[];for(const x of l)xs.push((await x.boundingBox()).x);return xs[1]-xs[0]})();
    console.log('px por hora',hourPx,'px por día',dayPx);
    await p.mouse.down();await p.mouse.move(a.x+dayPx*.5,a.y+hourPx*.5,{steps:6});await p.mouse.move(a.x+dayPx,a.y+hourPx,{steps:6});await shot('arrastrando');await p.mouse.up();await wait(1500);
    console.log('PATCH mover:',JSON.stringify(patches.at(-1)));
    // 4) estirar Dentista desde la punta de abajo, una hora
    a=await lab('Dentista');const box=await p.locator('#labels .ev',{hasText:'Dentista'}).first().boundingBox();
    // la punta inferior del anillo: media hora debajo del centro, menos un poquito
    const ey=a.y+hourPx*.5-4;await p.mouse.move(a.x,ey);console.log('cursor en la punta:',await p.evaluate(()=>document.querySelector('#c').style.cursor));
    await p.mouse.down();await p.mouse.move(a.x,ey+hourPx,{steps:8});await p.mouse.up();await wait(1500);
    console.log('PATCH estirar:',JSON.stringify(patches.at(-1)));
    // 5) el evento de otra persona no se mueve
    const before=patches.length;a=await lab('Charla');await p.mouse.move(a.x,a.y);console.log('bloqueado:',(await p.textContent('#tip')).includes('otra persona'));
    await p.mouse.down();await p.mouse.move(a.x+80,a.y+60,{steps:5});await p.mouse.up();await wait(800);console.log('patches tras intentar mover el ajeno:',patches.length-before);await p.click('[data-v=semana]');await wait();
    // 6) cambio hecho en Google aparece al actualizar
    gEvents[1].summary='Dentista (cambiado en Google)';gEvents[1].etag='"9"';await p.click('#gnow');await wait(2000);
    console.log('cambio de Google visible:',await p.locator('#labels .ev',{hasText:'cambiado en Google'}).count());
    a=await lab('Reunión');await p.mouse.move(a.x,a.y);await wait(300);await shot('panel-final');
    // 7) clic abre el diálogo, campos de horario bloqueados
    await p.mouse.click(a.x,a.y);await wait(400);console.log('diálogo:',await p.textContent('#dt'),'| título bloqueado:',await p.isDisabled('[name=name]'),'| borrar oculto:',await p.isHidden('#del'));await shot('dialogo');await p.click('#cancel');
    // 8) evento local de ejemplo: desconectar y arrastrar uno con mouse
    await p.click('#goff');await wait();console.log('desconectado, eventos de Google borrados de la vista:',await p.locator('#labels .ev',{hasText:'Reunión con Laura'}).count()===0);
  }else{
    await p.click('#more');await p.click('#gon');await wait(2500);await p.click('[data-v=semana]');await wait();
    // ubicar el anillo de 'Reunión con Laura' (ahora martes 22, 11:00 a 12:30) por las etiquetas de día y de hora
    const ev=gEvents[0],st=new Date(ev.start.dateTime),col=(st.getDay()+6)%7,mid=st.getHours()+st.getMinutes()/60+.75;
    const dx=(await p.locator('#labels .day').nth(col).boundingBox()),hrs={};
    for(const l of await p.locator('#labels .hr').all())if(await l.isVisible()){const bb=await l.boundingBox();hrs[parseInt(await l.textContent())]=bb.y+bb.height/2}
    const hk=Object.keys(hrs).map(Number).sort((x,y)=>x-y),pxh=(hrs[hk[1]]-hrs[hk[0]])/(hk[1]-hk[0]);
    const a={x:dx.x+dx.width/2,y:hrs[hk[0]]+(mid-hk[0])*pxh};console.log('cel anillo en',a,'px/h',pxh);const t=p.touchscreen;
    await t.tap(a.x,a.y);await wait(400);console.log('cel tap muestra panel:',await p.isVisible('#tip'),(await p.textContent('#tip')).slice(0,40));await shot('panel');
    // arrastrar con el dedo el elegido (CDP touch)
    const cdp=await c.newCDPSession(p);const tp=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    await tp('touchStart',a.x,a.y);for(let i=1;i<=10;i++){await tp('touchMove',a.x,a.y+i*6);await p.waitForTimeout(30)}await shot('arrastrando');await tp('touchEnd');await wait(1500);
    console.log('PATCH dedo:',JSON.stringify(patches.at(-1)));
    // girar con el dedo fuera de un anillo sigue funcionando
    await p.click('[data-v=iso]');await wait();await tp('touchStart',60,500);for(let i=1;i<=8;i++){await tp('touchMove',60+i*15,500);await p.waitForTimeout(20)}await tp('touchEnd');await wait(800);
    console.log('patches total',patches.length);await shot('girado');
  }
  await c.close();
}
await b.close();srv.close();
