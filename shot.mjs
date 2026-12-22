// Prueba: capturas de cada vista + agregar, editar, borrar, girar y navegar
import {createRequire} from 'module';const {chromium}=createRequire('F:/code/housemaker/')('playwright');
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const[n,w,h]of[['pc',1440,900],['cel',390,800]]){
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:n==='cel',deviceScaleFactor:n==='cel'?2:1,offline:true});const p=await c.newPage();
  p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>['error','warning'].includes(m.type())&&!/GPU stall/.test(m.text())&&console.log(m.text()));
  const wait=()=>p.waitForTimeout(2500),shot=s=>p.screenshot({path:`shots/${n}-${s}.png`});
  await p.goto('file:///F:/code/3d-calendar/index.html');await wait();
  for(const v of['iso','frente','arriba','costado','semana']){await p.click(`[data-v=${v}]`);await wait();await shot(v)}
  const title=()=>p.textContent('#title');
  if(n==='pc'){
    const t=[await title()];for(let i=0;i<3;i++){await p.click('#next');await p.waitForTimeout(400);t.push(await title())}
    for(let i=0;i<3;i++){await p.click('#prev');await p.waitForTimeout(400)}t.push(await title());console.log('semanas:',t.join(' | '));
    const mine=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('3d-calendar-v1')||'{}').events?.filter(e=>!e.ex));
    await p.click('#add');await p.fill('[name=name]','Prueba <b>');await p.fill('[name=time]','15:30');await p.click('#form .main');await wait();console.log('alta',JSON.stringify(await mine()));await shot('alta');
    await p.reload();await wait();console.log('tras recargar',(await mine()).length,await title());
    const tap=async(txt)=>{const q=await p.locator('#labels .ev',{hasText:txt}).first().boundingBox();await p.mouse.click(q.x-40,q.y+q.height/2);await p.waitForTimeout(300)};
    await p.click('[data-v=semana]');await wait();
    await tap('Prueba');console.log('abre:',await p.inputValue('[name=name]'));await p.fill('[name=name]','Cambiado');await p.click('#form .main');await wait();console.log('edita',(await mine())[0].title);
    await tap('Cambiado');await p.click('#del');await wait();console.log('borra',(await mine()).length);
    await p.click('[data-v=iso]');await wait();await p.mouse.move(600,450);await p.mouse.down();await p.mouse.move(760,380,{steps:8});await p.mouse.up();await wait();await shot('girado');
    await p.selectOption('#h1','21');await p.click('[data-v=frente]');await p.click('#next');await wait();await shot('frente-enero');
    await p.click('#clear');await p.click('#clear');await wait();console.log('sin ejemplos, quedan',await p.evaluate(()=>JSON.parse(localStorage.getItem('3d-calendar-v1')).events.length));
  }else{await p.click('#more');await p.waitForTimeout(400);await shot('opciones')}
}
await b.close();
