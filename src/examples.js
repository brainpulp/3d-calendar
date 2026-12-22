// Eventos inventados. forma: 0 encuentro, 1 tarea, 2 fecha clave. área: 0 trabajo, 1 casa, 2 salud, 3 familia, 4 ocio
// FIJOS: [día de la semana, hora, duración, forma, área, título]
const FIJOS=[[1,9,1,0,0,'Reunión semanal'],[1,14,2,1,0,'Diseño'],[2,10,1,0,2,'Gimnasio'],[2,15,1.5,1,0,'Escribir informe'],[3,9,2,1,0,'Diseño'],[3,13,1,0,3,'Almuerzo en familia'],[4,10,1,0,2,'Gimnasio'],[4,14,1,0,0,'Llamada con cliente'],[5,11,1.5,1,1,'Compras'],[5,16,1,0,4,'Café con amigos'],[6,11,2,0,4,'Bicicleta'],[0,12,3,0,3,'Asado']];
// SUELTOS: [forma, área, título, duración]
const SUELTOS=[[1,1,'Arreglos en casa',2],[0,2,'Dentista',1],[2,0,'Entrega de proyecto',1],[2,1,'Vence la luz',.5],[0,0,'Entrevista',1],[1,0,'Presupuesto',1.5],[2,3,'Cumpleaños',1],[0,4,'Cine',2],[1,1,'Jardín',1.5],[2,2,'Estudios médicos',1],[1,3,'Trámites',1],[0,0,'Taller',3]];
export function seedMonth(d){
  let s=d.getFullYear()*12+d.getMonth()+7;
  const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return(s>>>8)/16777216};
  for(let i=0;i<5;i++)rnd();
  const out=[],y=d.getFullYear(),m=d.getMonth(),n=new Date(y,m+1,0).getDate();
  for(let i=1;i<=n;i++){
    const date=`${y}-${String(m+1).padStart(2,'0')}-${String(i).padStart(2,'0')}`,w=new Date(y,m,i).getDay();
    for(const[f,start,dur,shape,area,title]of FIJOS)if(f===w&&rnd()<.78)out.push({date,start,dur,shape,area,title});
    const k=w%6?rnd()*2.4|0:rnd()*1.5|0;
    for(let j=0;j<k;j++){
      const[shape,area,title,dur]=SUELTOS[rnd()*SUELTOS.length|0],start=9+(rnd()*(8-dur)*2|0)/2;
      const clash=out.some(e=>e.date===date&&e.start<start+dur&&e.start+e.dur>start);
      if(!clash||rnd()<.15)out.push({date,start,dur,shape,area,title})}}
  return out}
