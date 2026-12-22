// Conexión con Google Calendar desde el navegador (sin servidor y sin secretos).
// El ID de cliente es público: identifica la app, no da acceso a nada por sí solo.
const CID='1067974104204-bohkrfp831sh6oadiuuacsmg2otrouma.apps.googleusercontent.com';
const SCOPE='https://www.googleapis.com/auth/calendar.events';
const API='https://www.googleapis.com/calendar/v3/calendars/primary/events';
const TK='3d-calendar-gtok';
let tok=null;
try{tok=JSON.parse(localStorage.getItem(TK)||'null')}catch{}
export const valid=()=>!!tok&&tok.exp>Date.now();
export function forget(revoke){
  if(revoke&&tok)try{window.google?.accounts?.oauth2?.revoke?.(tok.t)}catch{}
  tok=null;try{localStorage.removeItem(TK)}catch{}}

function loadGis(){return new Promise((ok,ko)=>{
  if(window.google?.accounts?.oauth2)return ok();
  const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;
  s.onload=()=>ok();s.onerror=()=>ko(new Error('No se pudo cargar el inicio de sesión de Google'));document.head.append(s)})}

// Tiene que llamarse desde un toque o clic (abre la ventanita de Google)
export async function signIn(){await loadGis();
  return new Promise((ok,ko)=>{
    const c=google.accounts.oauth2.initTokenClient({client_id:CID,scope:SCOPE,prompt:'',
      callback:r=>{
        if(r.error)return ko(new Error(r.error_description||r.error));
        if(!google.accounts.oauth2.hasGrantedAllScopes(r,SCOPE))return ko(new Error('Falta el permiso para ver y cambiar eventos del calendario'));
        tok={t:r.access_token,exp:Date.now()+(r.expires_in-90)*1e3};
        try{localStorage.setItem(TK,JSON.stringify(tok))}catch{}ok()},
      error_callback:e=>ko(new Error(e.type==='popup_closed'?'Se cerró la ventana de Google':'No se pudo abrir la ventana de Google'))});
    c.requestAccessToken()})}

export class AuthError extends Error{}
async function api(url,opt={}){
  if(!valid())throw new AuthError('Hay que volver a conectar Google');
  const r=await fetch(url,{...opt,headers:{Authorization:'Bearer '+tok.t,...(opt.headers||{})}});
  if(r.status===401){forget();throw new AuthError('Hay que volver a conectar Google')}
  if(!r.ok){let m='';try{m=(await r.json()).error?.message}catch{}const e=new Error(m||'Google respondió '+r.status);e.status=r.status;throw e}
  return r.json()}

export async function list(from,to){
  const out=[];let page='';
  do{const q=new URLSearchParams({timeMin:from.toISOString(),timeMax:to.toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'2500'});
    if(page)q.set('pageToken',page);
    const j=await api(API+'?'+q);out.push(...(j.items||[]));page=j.nextPageToken}while(page);
  return out}

const p2=n=>String(Math.floor(Math.abs(n))).padStart(2,'0');
export const rfc=d=>{const o=-d.getTimezoneOffset();
  return`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:00${o<0?'-':'+'}${p2(o/60)}:${p2(o%60)}`};

// Solo cambia el horario. Nunca toca invitados, título ni nada más, y no le avisa a nadie.
export function move(gid,etag,a,b,tz){
  const zone=tz||Intl.DateTimeFormat().resolvedOptions().timeZone;
  return api(`${API}/${encodeURIComponent(gid)}?sendUpdates=none`,{method:'PATCH',
    headers:{'Content-Type':'application/json',...(etag?{'If-Match':etag}:{})},
    body:JSON.stringify({start:{dateTime:rfc(a),timeZone:zone},end:{dateTime:rfc(b),timeZone:zone}})})}
