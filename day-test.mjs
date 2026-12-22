// Prueba: clic en el número → vista Día con banderas, y sonidos. node day-test.mjs [url]
import {createRequire} from 'module';const {chromium}=createRequire('F:/code/housemaker/')('playwright');
const url=process.argv[2]?.startsWith('http')&&process.argv[2]||'file:///F:/code/3d-calendar/index.html',tag=process.argv[2]?.startsWith('http')?'web-dia-':'dia-';
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const D='2026-12-22',ev=[[D,9,1,0,0,'Reunión semanal'],[D,10,.5,1,1,'Pagar expensas'],[D,11,2,1,0,'Diseño de la casa nueva con los planos de la escalera'],[D,12,1.5,0,3,'Almuerzo con Laura'],[D,12.5,.5,2,2,'Turno médico'],[D,15,1,2,2,'Dentista'],[D,16,1,0,4,'Café con amigos'],[D,20,1,0,4,'Cine'],['2026-12-23',10,1,0,2,'Gimnasio'],['2026-12-18',14,3,1,0,'Taller']]
 .map(([date,start,dur,shape,area,title],i)=>({id:'t'+i,date,start,dur,shape,area,title}));
let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok ':'MAL',n,x)};
for(const[n,w,h]of[['pc',1440,900],['cel',390,800]].filter(q=>!process.argv[3]||q[0]===process.argv[3])){
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:n==='cel',isMobile:n==='cel',deviceScaleFactor:n==='cel'?2:1}),p=await c.newPage();console.log('---',n);
  p.on('pageerror',e=>{bad++;console.log('ERR',e.message)});p.on('console',m=>['error','warning'].includes(m.type())&&!/GPU stall/.test(m.text())&&console.log(m.text()));
  await p.addInitScript(e=>{window.__sfx=[];if(!localStorage.getItem('3d-calendar-v1'))localStorage.setItem('3d-calendar-v1',JSON.stringify({events:e,seeded:[],examples:false,h0:9,h1:17}));
    const o=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d,...a){if(d instanceof AudioDestinationNode){const an=this.context.createAnalyser();an.fftSize=32768;o.call(this,an);window.__an=an}return o.call(this,d,...a)}},ev);
  const wait=(t=1700)=>p.waitForTimeout(t),shot=s=>p.screenshot({path:`shots/${tag}${n}-${s}.png`}),title=()=>p.textContent('#title');
  const sfx=()=>p.evaluate(()=>window.__sfx.splice(0).join(' ')),flags=()=>p.locator('#labels .flag:visible').count(),dlg=()=>p.evaluate(()=>document.querySelector('#dlg').open);
  const peak=()=>p.evaluate(()=>{const a=new Float32Array(32768);window.__an?.getFloatTimeDomainData(a);return Math.max(...a.map(Math.abs))});
  const start=t=>p.evaluate(t=>JSON.parse(localStorage.getItem('3d-calendar-v1')).events.find(e=>e.title.startsWith(t)).start,t);
  const flag=async t=>{const q=await p.locator('#labels .flag',{hasText:t}).boundingBox();return[q.x+q.width/2,q.y+q.height/2]};
  await p.goto(url);await wait();
  const tap=(x,y)=>n==='cel'?p.touchscreen.tap(x,y):p.mouse.click(x,y);
  // buscar el número de un día: donde el cursor dice "Ver este día" (en el cel, tocar los números visibles)
  for(const v of['iso','frente']){
    await p.click(`[data-v=${v}]`);await wait();let hit=null;
    if(n==='pc'){for(let y=180;y<740&&!hit;y+=6)for(let x=250;x<1150;x+=6){await p.mouse.move(x,y);if(await p.evaluate(()=>document.querySelector('#c').title)==='Ver este día'){hit=[x+3,y+3];break}}}
    else{for(let y=v==='iso'?330:260;y<600&&!hit;y+=9)for(let x=60;x<360;x+=9){await p.touchscreen.tap(x,y);await p.waitForTimeout(25);if(await dlg())await p.evaluate(()=>document.querySelector('#dlg').close());if(await p.getAttribute('[data-v=dia]','aria-pressed')==='true'){hit=[x,y];break}}}
    if(!hit){ok('número tocable en '+v,false);continue}
    if(n==='pc')await p.mouse.click(...hit);await wait(700);const pk=await peak();await wait();
    ok(`clic en número (${v}) abre Día`,await p.getAttribute('[data-v=dia]','aria-pressed')==='true',await title());ok('sale sonido',pk>.005,pk.toFixed(3));
    await p.keyboard.press('Escape');await wait();ok('Escape vuelve a '+v,await p.getAttribute(`[data-v=${v}]`,'aria-pressed')==='true');
  }
  // desde Semana, tocando el nombre del día
  await p.goto(url+'#semana');await p.reload();await wait();await p.locator('#labels .day').nth(1).click();await wait(2600);
  ok('día desde Semana',/^Mar/.test(await title()),await title());ok('7 banderas',await flags()===7,await flags());ok('aviso de lo que queda fuera',/1 más fuera/.test(await p.textContent('#cap')));console.log('   sonidos:',await sfx());await shot('banderas');
  const bx=await p.evaluate(()=>[...document.querySelectorAll('.flag')].map(e=>{const r=e.getBoundingClientRect();return[r.top,r.bottom,r.right]}).sort((a,b)=>a[0]-b[0]));
  ok('banderas sin pisarse ni salirse',bx.every((q,i)=>q[2]<=w&&(!i||q[0]>=bx[i-1][1]-.5)),'');
  // mover arrastrando la bandera / el anillo
  const hr=await p.evaluate(()=>[...document.querySelectorAll('#labels .hr')].filter(e=>!e.hidden).map(e=>[parseInt(e.textContent),e.getBoundingClientRect().top]));const px=(hr.at(-1)[1]-hr[0][1])/(hr.at(-1)[0]-hr[0][0]);
  let f=await flag('Dentista');
  if(n==='pc'){await p.mouse.move(...f);await wait(200);await p.mouse.down();for(let i=1;i<=10;i++)await p.mouse.move(f[0],f[1]-px*i/20);await shot('arrastrando');await p.mouse.up();await wait(400);
    ok('arrastrar bandera media hora antes',await start('Dentista')===14.5,await start('Dentista'));let s=await sfx();ok('sonidos de arrastre',/grab/.test(s)&&/step/.test(s)&&/drop/.test(s),s);
    f=await flag('Dentista');await p.mouse.click(...f);await wait(400);ok('clic en bandera abre',await dlg(),await p.inputValue('[name=name]'));await p.click('#cancel');
    await p.click('#next');await wait();ok('flecha: día siguiente',/23/.test(await title())&&await flags()===1,await title());await p.click('#prev');await wait();
    for(let i=0;i<10;i++)await p.click('#next');await wait();ok('cruza de mes',/1 de enero/.test(await title()),await title());await p.click('#hoy');await wait();console.log('   hoy:',await title());
    await p.click('#snd');await wait(200);await sfx();await p.click('#next');await wait(300);ok('silencio',await sfx()==='');await p.reload();await wait();ok('silencio recordado',await p.getAttribute('#snd','aria-pressed')==='false');await p.click('#snd');await p.click('#prev');await wait(300);ok('vuelve el sonido',/page/.test(await sfx()));
    await p.click('#hoy');await wait();await p.mouse.move(1100,700);await p.mouse.down();await p.mouse.move(1030,730,{steps:8});await p.mouse.up();await wait(300);await shot('inclinado');ok('al inclinar siguen las banderas',await flags()>0&&await start('Diseño')===11);ok('sin nombres de otros días',await p.locator('#labels .day:visible').count()===0);
    await p.selectOption('#h0','0');await p.selectOption('#h1','24');await wait();await shot('24h');ok('barra de vistas entra',await p.evaluate(()=>document.querySelector('#views').getBoundingClientRect().left>=0));
    await p.click('[data-v=semana]');await wait();await shot('semana');await p.click('[data-v=iso]');await wait();await shot('iso');
  }else{ok('barra de vistas entra',await p.evaluate(()=>{const v=document.querySelector('#views');return v.getBoundingClientRect().left>=0&&v.scrollWidth<=v.clientWidth}));await tap(...f);await wait(400);ok('toque muestra datos',await p.isVisible('#tip'));await shot('toque');await tap(...await flag('Dentista'));await wait(400);ok('segundo toque abre',await dlg());await p.click('#cancel');await wait(300);await p.click('[data-v=iso]');await wait();await shot('iso')}
  console.log('   sonidos:',await sfx());await c.close()}
await b.close();console.log(bad?`FALLAS: ${bad}`:'TODO BIEN');
