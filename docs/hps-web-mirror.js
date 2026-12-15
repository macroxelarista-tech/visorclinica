/* Macroxel HPS · espejo web de consulta v1.0.10 · semáforo superior integrado, progreso real, semáforo Firebase y sesión de consulta recordada y reconexión incremental, proyección clínica en memoria, configuración automática, protocolo nodal 2. No publica ni reserva equipos. */
(()=>{
'use strict';
window.__mxWebMirror=true;
const STORES=['inventory','salidas','entradas','antibioticos','users','settings','movimientos','transferencias','medicos','cpm','conteo','pedidos','folios','prestamos_internos'];
const ALL=[...STORES,'kv'], ROOT='hps_sync_v1/NODAL_INTERNO/state', CONF='hps_web_mirror_config_v1', SESSION='hps_web_mirror_session_v1', KEYS='hps_web_mirror_projected_keys_v1';
const REMEMBER='hps_web_mirror_trusted_reader_v1';
let rememberReader=false,readerOnly=false;
const LIC='https://licenciasmacroxel-default-rtdb.firebaseio.com';
const rawFetch=window.fetch.bind(window), nativeTx=IDBDatabase.prototype.transaction;
const $=id=>document.getElementById(id), readJson=(s,k)=>{try{return JSON.parse(s.getItem(k)||'null')}catch{return null}};
const keyOK=k=>/^(?:mx_|macroxel_hospital_|__mx_financial_config|__mx_operation_mode|__mx_entry_destination_v1:|__mx_doc_types_v2$|__mx_cpm_dose_types_v268$|dashCadMax|dashSinMov)/i.test(k)&&!/(?:licen[cs]|device|secret|passw|token|auth|firebase|api.?key|uid|id.?(?:hardware|equipo)|session|sync|backup|reset|admin.?key|local.?only|machine|terminal|draft|pending|cache|tmp|last.?sync|_last_|usuario.?actual|patient.?search)/i.test(k)&&!/^(?:mx_wal_v1_|mx_install_id_v1$|mx_inventory_full_signature_v2$|mx_cpm_catalog_signature_v1010(?:\||$)|mx_cpm_inventory_(?:signatures|seq)_v1010$|mx_viewer_salida_users_signature_v110$|mx_remote_db_|mx_viewer_github_.*_local_v\d+$|mx_ecosystem_(?:connection_v\d+|migration_v\d+)$|mx_inventory_locations_migrated_v200$|mx_temp_snooze_until_v1$|mx_temp_last_fired_v1$)/i.test(k);
// Los datos sincronizados son exclusivos de esta pestaña. Las tablas ya
// se conservan en IndexedDB; las claves de compatibilidad se restauran
// desde IndexedDB tras validar la cuenta, sin ocupar la cuota de Web Storage.
const projection=new Map(),localArea=window.localStorage;
const nativeGet=Storage.prototype.getItem,nativeSet=Storage.prototype.setItem,nativeRemove=Storage.prototype.removeItem;
Storage.prototype.getItem=function(k){k=String(k);return this===localArea&&keyOK(k)?(projection.get(k)??null):nativeGet.call(this,k)};
Storage.prototype.setItem=function(k,v){k=String(k);if(this===localArea&&keyOK(k)){projection.set(k,String(v));return;}return nativeSet.call(this,k,v)};
Storage.prototype.removeItem=function(k){k=String(k);if(this===localArea&&keyOK(k)){projection.delete(k);return;}return nativeRemove.call(this,k)};
function cleanLegacyProjection(){
 // La versión anterior pudo fallar antes de guardar el manifiesto. Limpiar
 // únicamente las claves clínicas inequívocas de HPS; no borrar el origen
 // completo ni las claves genéricas de otros visores del mismo GitHub Pages.
 const keys=[];
 for(let i=0;i<localArea.length;i++){const k=localArea.key(i);if(k&&/^(?:mx_manual_cj_treatment_|macroxel_hospital_)/i.test(k)&&keyOK(k))keys.push(k);}
 for(const k of keys)nativeRemove.call(localArea,k);
 nativeRemove.call(localArea,KEYS);
}
// Liberar la cuota antigua antes de ejecutar el runtime principal.
try{cleanLegacyProjection()}catch(_e){}
let runtimeError='';
window.addEventListener('error',e=>{if(/sistema-inventario\.js/.test(e.filename||''))runtimeError='Error de inicio del sistema (línea '+e.lineno+').';});
const CACHE='__hps_web_mirror_cache_v2';
let sessionDbPromise;
function sessionDb(){if(!sessionDbPromise)sessionDbPromise=new Promise((resolve,reject)=>{const q=indexedDB.open('macroxel_hps_web_session_'+encodeURIComponent(location.pathname),1);q.onupgradeneeded=()=>q.result.createObjectStore('session');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});return sessionDbPromise;}
async function sessionRecord(mode,value){const db=await sessionDb();return new Promise((resolve,reject)=>{const tx=nativeTx.call(db,'session',mode),st=tx.objectStore('session');const q=mode==='readonly'?st.get('connection'):value?st.put(value,'connection'):st.delete('connection');tx.oncomplete=()=>resolve(q.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('No se pudo guardar la sesión.'));});}
function saveConfig(k,v){try{localArea.setItem(k,v)}catch(e){if(e.name!=='QuotaExceededError')throw e;sessionStorage.setItem(k,v);}}
function readConfig(k){return readJson(sessionStorage,k)||readJson(localArea,k);}
function dropConfig(k){localArea.removeItem(k);sessionStorage.removeItem(k);}
const decodeKey=k=>{if(!/^k[A-Za-z0-9_-]+$/.test(k))throw Error('Clave nodal inválida.');return new TextDecoder().decode(Uint8Array.from(atob(k.slice(1).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)))};
const eventKey=n=>String(n).padStart(14,'0');
const rowOf=(v,k)=>{const r=typeof v?.json==='string'?JSON.parse(v.json):null;if(!r||!Number.isSafeInteger(Number(r._id))||'r'+String(r._id)!==k||Number(v._id)!==Number(r._id))throw Error('Registro nodal inválido.');return r};
let cfg=null,tokens=null,revision=null,commit=null,ready=false,busy=false,verifiedAt=0,timer=0,epoch=0,controller=null,assets={},lockOK=false,queuedLogin=false,lastStatus='',lastKind='wait',retryDelay=5000;
window.__mxWebMirror=true;
window.mxWebMirrorReady=()=>ready&&Date.now()-verifiedAt<25000;
window.mxWebMirrorStatus=()=>({ready:window.mxWebMirrorReady(),revision});
window.mxWebMirrorPdfAssets=()=>({...assets});
// El runtime original no puede usar sus publicadores ni su conexión operativa.
// La única excepción RTDB del runtime es la licencia original de este navegador.
window.fetch=(input,init)=>{
 let u;try{u=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href)}catch{return Promise.reject(Error('URL inválida'))}
 if(/(?:^|\.)(?:firebaseio\.com|firebasedatabase\.app)$/.test(u.hostname)){
  const method=String(init?.method||input?.method||'GET').toUpperCase();
  if(u.origin===LIC&&/^\/licenses\/[^/]+\.json$/.test(u.pathname)&&['GET','PUT','PATCH'].includes(method))return rawFetch(input,init);
  return Promise.reject(Error('Espejo web: conexión operativa exclusiva de lectura.'));
 }
 return rawFetch(input,init);
};
IDBDatabase.prototype.transaction=function(names,mode,...rest){if(this.name.startsWith('macroxel_hps_web_mirror_')&&mode==='readwrite')throw new DOMException('Espejo web de solo consulta','ReadOnlyError');return nativeTx.call(this,names,mode,...rest)};
let firebaseState='offline',firebaseLast=0;
function signalFirebase(state){if(state==='online')firebaseLast=Date.now();firebaseState=state;renderFirebase();}
function renderFirebase(){
 const state=navigator.onLine===false?'offline':firebaseState==='online'&&Date.now()-firebaseLast>25000?'pending':firebaseState;
 const label=state==='online'?'Firebase conectado · espejo web':state==='pending'?'Firebase · verificando':'Firebase sin conexión';
 for(const el of document.querySelectorAll('[data-mx-web-firebase]')){if(el.dataset.connection!==state)el.dataset.connection=state;if(el.textContent!==label)el.textContent=label;}
 const badge=$('mxFirebaseStatus');if(!badge)return;
 const cls=state==='online'?'connected':state==='pending'?'warning':'offline';
 if(badge.hidden)badge.hidden=false;if(badge.style.display==='none')badge.style.removeProperty('display');
 for(const name of ['connected','warning','offline'])if(badge.classList.contains(name)!==(name===cls))badge.classList.toggle(name,name===cls);
 if(badge.title!==label)badge.title=label;if(badge.getAttribute('aria-label')!==label)badge.setAttribute('aria-label',label);
}
function progress(label,done=null,total=null){const wrap=$('mxWebProgressWrap'),bar=$('mxWebProgress'),info=$('mxWebProgressText');if(!wrap||!bar||!info)return;wrap.hidden=false;if(total!==null&&total>0&&done!==null){bar.max=total;bar.value=Math.min(done,total);info.textContent=label+' · '+done.toLocaleString('es-MX')+'/'+total.toLocaleString('es-MX')+' · '+Math.floor(100*Math.min(done,total)/total)+'%';}else{bar.removeAttribute('value');info.textContent=label;}}
function status(text,kind='wait'){lastStatus=text;lastKind=kind;$('mxWebMirrorStatus')&&( $('mxWebMirrorStatus').textContent=text,$('mxWebMirrorStatus').dataset.state=kind);const bar=$('mxWebMirrorBar');if(bar){bar.dataset.state=kind;const msg=$('mxWebBarMessage');if(msg)msg.textContent=text;}if(kind==='ok'||kind==='error'){const wrap=$('mxWebProgressWrap');if(wrap)wrap.hidden=true;}renderFirebase();}
function paint(){const b=$('mxWebConnect'),s=$('mxWebRefresh'),d=$('mxWebDisconnect'),r=$('mxWebRefreshVisible');if(b)b.disabled=busy||!lockOK;if(s)s.disabled=busy||!tokens;if(r)r.disabled=busy||!tokens;if(d)d.disabled=busy||!cfg;const login=$('btnLogin');if(!busy&&$('mxWebProgressWrap'))$('mxWebProgressWrap').hidden=true;if(login)login.title=window.mxWebMirrorReady()?'Entrar con tu usuario del hospital':busy?'Sincronización en proceso':'Conecta con tu cuenta autorizada';}
function continueLogin(){if(!queuedLogin||!window.mxWebMirrorReady())return;queuedLogin=false;const btn=$('btnLogin');if(btn&&!document.body.classList.contains('logged'))btn.click();}
function requestLogin(e){if(window.mxWebMirrorReady()||document.body.classList.contains('logged'))return;
 e.preventDefault();e.stopImmediatePropagation();if(!lockOK){status(lastKind==='error'?lastStatus:'Preparando almacenamiento local…',lastKind);return;}
 queuedLogin=true;
 if(busy)return;
 if(tokens){void tick();return;}
 if($('mxWebPassword')?.value){void connect();return;}
 queuedLogin=false;if($('mxWebDetails'))$('mxWebDetails').open=true;$('mxWebPassword')?.focus();if(lastKind!=='error')status('Ingresa la contraseña de conexión y presiona Entrar al sistema o Conectar.','wait');
}
function installLoginGuard(){
 document.addEventListener('click',e=>{if(e.target.closest?.('#btnLogin'))requestLogin(e)},true);
 document.addEventListener('keydown',e=>{if(e.key==='Enter'&&['lgUser','lgPass'].includes(e.target.id))requestLogin(e)},true);
}
function host(v){const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||!/(?:^|\.)(?:firebaseio\.com|firebasedatabase\.app)$/.test(u.hostname)||[LIC,'https://ecosistema-macroxel-default-rtdb.firebaseio.com'].includes(u.origin))throw Error('Usa la URL raíz HTTPS de la Firebase operativa del hospital.');return u.origin}
async function json(url,options={},signal=controller?.signal){const c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timeout=setTimeout(abort,60000);try{const r=await rawFetch(url,{...options,cache:'no-store',signal:c.signal,redirect:'error',referrerPolicy:'no-referrer'});const v=await r.json();if(!r.ok){const e=Error('Firebase rechazó la consulta (HTTP '+r.status+').');e.status=r.status;const code=v?.error?.message;if(typeof code==='string'&&/^[A-Z][A-Z0-9_]{2,80}$/.test(code))e.firebaseCode=code;throw e}return v}finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}}
async function storeSession(){const value={url:cfg.url,email:cfg.email,apiKey:cfg.apiKey,refresh:tokens.refresh,uid:tokens.uid};try{sessionStorage.setItem(SESSION,JSON.stringify(value))}catch{}if(rememberReader&&readerOnly){try{await sessionRecord('readwrite',value);localArea.removeItem(REMEMBER);}catch{rememberReader=false;const hint=$('mxWebConnectionHint');if(hint)hint.textContent='No se pudo recordar la conexión en este navegador.';}}}
async function clearSession(){sessionStorage.removeItem(SESSION);localStorage.removeItem(REMEMBER);try{await sessionRecord('readwrite',null)}catch{}}
async function savedSession(){let saved=null;try{saved=await sessionRecord('readonly')}catch{}return saved||readJson(localStorage,REMEMBER)||readJson(sessionStorage,SESSION);}
async function login(password){const v=await json('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(cfg.apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:cfg.email,password,returnSecureToken:true})});if(!v.idToken||!v.refreshToken||!v.localId)throw Error('Firebase Authentication no validó la cuenta.');tokens={id:v.idToken,refresh:v.refreshToken,uid:v.localId,until:Date.now()+Number(v.expiresIn||3600)*1000-90000};}
let renewing=null;
async function token(){if(tokens?.id&&tokens.until>Date.now())return tokens.id;if(!tokens?.refresh)throw Error('Inicia sesión en Firebase.');if(!renewing)renewing=(async()=>{const old=tokens;const v=await json('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(cfg.apiKey),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:old.refresh})});if(!v.id_token||v.user_id!==old.uid)throw Error('La sesión Firebase no corresponde a la cuenta autorizada.');tokens={id:v.id_token,refresh:v.refresh_token||old.refresh,uid:v.user_id,until:Date.now()+Number(v.expires_in||3600)*1000-90000};await storeSession();return tokens.id})().finally(()=>renewing=null);return renewing;}
async function get(path,params={}){const id=await token();return json(cfg.url+'/'+path+'.json?'+new URLSearchParams({auth:id,...params}));}
const remote=async(suffix,params)=>{try{const v=await get(ROOT+(suffix?'/'+suffix:''),params);signalFirebase('online');return v;}catch(e){signalFirebase('offline');throw e;}};
async function authorize(){// Firebase aplica sus propias reglas. No se exige un UID adicional al usuario.
 await remote('schema');
 const uid=encodeURIComponent(tokens.uid);const roles=await Promise.allSettled([get('hps_web_readers/NODAL_INTERNO/'+uid),get('security/admins/'+uid),get('hps_sync_members/NODAL_INTERNO/'+uid)]);readerOnly=roles.every(x=>x.status==='fulfilled')&&roles[0].value===true&&roles[1].value!==true&&roles[2].value!==true;
 const admin=roles[1].status==='fulfilled'&&roles[1].value===true;
 return {readerOnly,admin};
}
function connectionHint(text){const hint=$('mxWebConnectionHint');if(hint)hint.textContent=text;}
async function createBrowserReader(){
 // Solo tras una autorización explícita del usuario y una cuenta administradora
 // verificada. Nunca persistir el token del administrador ni la contraseña.
 const admin=tokens,uuid=crypto.randomUUID(),email='hps-visor-'+uuid+'@example.invalid',password=crypto.randomUUID()+crypto.randomUUID()+'aA1!';
 const api=encodeURIComponent(cfg.apiKey),uidPath=uid=>'hps_web_readers/NODAL_INTERNO/'+encodeURIComponent(uid);
 let created=null,granted=false,stage='crear cuenta de consulta';
 try{
  status('Creando acceso exclusivo de consulta para este navegador…');
  created=await json('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  if(!created.localId||!created.idToken||!created.refreshToken||created.localId===admin.uid)throw Error('No se creó un acceso independiente.');
  const u=cfg.url+'/'+uidPath(created.localId)+'.json?'+new URLSearchParams({auth:admin.id});
  stage='autorizar cuenta de consulta';await json(u,{method:'PUT',headers:{'Content-Type':'application/json'},body:'true'});granted=true;stage='verificar permisos de consulta';
  tokens={id:created.idToken,refresh:created.refreshToken,uid:created.localId,until:Date.now()+Number(created.expiresIn||3600)*1000-90000};
  const role=await authorize();if(!role.readerOnly)throw Error('No se pudo comprobar el permiso exclusivo de consulta.');
  return true;
 }catch(e){
  tokens=admin;readerOnly=false;
  if(created?.localId&&granted)try{await json(cfg.url+'/'+uidPath(created.localId)+'.json?'+new URLSearchParams({auth:admin.id}),{method:'DELETE'})}catch{}
  if(created?.idToken)try{await json('https://identitytoolkit.googleapis.com/v1/accounts:delete?key='+api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:created.idToken})})}catch{}
  connectionHint('Conexión temporal: no se pudo '+stage+(e.firebaseCode?' ('+e.firebaseCode+')':e.status?' (HTTP '+e.status+')':'')+'. Revisa las reglas HPS de consulta recordada y Authentication. No se guarda la contraseña administradora.');return false;
 }
}
async function head(){const [schema,hospital,rev,id]=await Promise.all(['schema','hospital','revision','commitId'].map(k=>remote(k)));if(schema===null)throw Object.assign(Error('Esta Firebase no contiene la base hospitalaria. Conecta Equipo 1 a esta misma URL y espera la publicación inicial.'),{missing:true});if(schema!==2||hospital!=='NODAL_INTERNO'||!Number.isSafeInteger(rev)||rev<0||typeof id!=='string'||!id)throw Error('Base inicial no disponible: espera a que Equipo 1 termine de publicarla.');return {rev,id};}
async function paged(path,n=500){const out=Object.create(null);let last=null;for(;;){const params={orderBy:JSON.stringify('$key'),limitToFirst:String(n+1)};if(last!==null)params.startAt=JSON.stringify(last);const page=await remote(path,params);if(page!==null&&(typeof page!=='object'||Array.isArray(page)))throw Error('Página nodal inválida.');const keys=Object.keys(page||{}).sort(),fresh=keys.filter(k=>last===null||k>last);for(const k of fresh)out[k]=page[k];if(keys.length<n+1||!fresh.length)return out;last=fresh.at(-1);}}
async function snapshot(initialHead=null){for(let attempt=0;attempt<4;attempt++){const before=attempt===0&&initialHead?initialHead:await head();let i=0;const stores={};progress('Descarga de tablas',0,STORES.length);async function worker(){while(i<STORES.length){const s=STORES[i++];const rows=await paged('snapshot/stores/'+s,['pedidos','transferencias'].includes(s)?100:500);stores[s]=Object.entries(rows).map(([k,v])=>rowOf(v,k));status('Descargando base · '+Object.keys(stores).length+'/'+STORES.length+' tablas');progress('Descarga de tablas',Object.keys(stores).length,STORES.length);}}await Promise.all([worker(),worker()]);status('Descargando configuración y tratamientos…');let completed=0;progress('Configuración y tratamientos',0,3);const [storage,kv,pdf]=await Promise.all(['storage','kv','pdfAssets'].map(async k=>{const v=await paged('snapshot/'+k,100);progress('Configuración y tratamientos',++completed,3);return v;}));status('Verificando integridad de la copia…');progress('Verificando integridad');const after=await head();if(before.rev===after.rev&&before.id===after.id)return {head:after,stores,storage:Object.fromEntries(Object.entries(storage).map(([k,v])=>[decodeKey(k),v]).filter(([k,v])=>keyOK(k)&&typeof v==='string')),kv:Object.fromEntries(Object.entries(kv).map(([k,v])=>[decodeKey(k),JSON.parse(v)]).filter(([k])=>keyOK(k))),pdf};}throw Error('La base cambia durante la descarga inicial. Reintentando sin instalar una copia parcial.');}
async function transaction(fn){if(typeof window.mxWebMirrorDatabase!=='function')throw Error(runtimeError||'El sistema principal no terminó de cargar. Recarga la página.');const db=await window.mxWebMirrorDatabase();if(!db||db.__mxLocalFallback)throw Error('IndexedDB no está disponible. Usa HTTPS o localhost.');return new Promise((resolve,reject)=>{const tx=nativeTx.call(db,ALL,'readwrite');tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error||Error('No se pudo guardar la copia local.'));try{fn(tx)}catch(e){try{tx.abort()}catch{}reject(e)}});}
function project(delta={},removed=[],pdf=null,replace=false){const gone=new Set(removed.filter(keyOK));if(replace)for(const k of projection.keys())if(!Object.hasOwn(delta,k))gone.add(k);for(const k of gone)projection.delete(k);for(const [k,v] of Object.entries(delta))if(keyOK(k)&&typeof v==='string'){projection.set(k,v);gone.delete(k);}if(pdf!==null)assets=replace?{...pdf}:{...assets,...pdf};return [...gone];}
function notify(stores,storageDelta={},storageRemoved=[],pdfAssetsChanged=false){for(const s of stores)try{window.__mxClearSqlCache?.(s)}catch{};window.dispatchEvent(new CustomEvent('mx-hps-sync-applied',{detail:{applied:true,changedStores:[...stores],storageDelta,storageRemoved,pdfAssetsChanged}}));}
async function install(s){
 status('Guardando copia hospitalaria en el navegador…');
 const kvRows=Object.entries(s.kv),total=STORES.reduce((n,k)=>n+s.stores[k].length,0)+kvRows.length+1;
 let done=0;progress('Guardando registros',0,total);
 await transaction(tx=>{
  const groups=[...STORES.map(name=>({name,rows:s.stores[name]})),{name:'kv',rows:kvRows}];let index=0,offset=0;
  function fail(e){console.error('[HPS WEB] Guardado local',e);try{tx.abort()}catch{}}
  function next(){try{
   if(index===groups.length){const q=tx.objectStore('kv').put({url:cfg.url,uid:tokens.uid,revision:s.head.rev,commit:s.head.id,storage:s.storage,pdf:s.pdf},CACHE);q.onsuccess=()=>progress('Registros guardados · confirmando transacción',++done,total);return;}
   const g=groups[index],st=tx.objectStore(g.name);
   if(offset===0){const clear=st.clear();if(!g.rows.length){clear.onsuccess=()=>{index++;next();};return;}}
   const end=Math.min(offset+750,g.rows.length);let q;
   for(let i=offset;i<end;i++){const row=g.rows[i];q=g.name==='kv'?st.put(row[1],row[0]):st.put(row);}
   const count=end-offset;offset=end;q.onsuccess=()=>{done+=count;progress('Guardando registros',done,total);if(offset===g.rows.length){index++;offset=0;}next();};
  }catch(e){fail(e);}}
  next();
 });
 progress('Preparando acceso a la copia local');const removed=project(s.storage,[],s.pdf,true);revision=s.head.rev;commit=s.head.id;notify(STORES,s.storage,removed,true);
}
async function applyEvents(target){const count=target.rev-revision;if(count<=0||count>1000)return false;progress('Recibiendo '+count+' revisiones nuevas');const data=await remote('events',{orderBy:JSON.stringify('$key'),startAt:JSON.stringify(eventKey(revision+1)),endAt:JSON.stringify(eventKey(target.rev))});const events=Object.entries(data||{}).sort(([a],[b])=>a.localeCompare(b));if(events.length!==count)return false;const list=events.map(([k,v],i)=>{if(k!==eventKey(revision+i+1)||v.rev!==revision+i+1||typeof v.payload!=='string'||v.kind==='reset')return null;return {...v,...JSON.parse(v.payload)}});if(list.some(e=>!e)||list.at(-1).id!==target.id)return false;
 const changed=new Set(),ops=[],delta=Object.create(null),removed=new Set();let pdf=null;for(const e of list){for(const op of e.ops||[]){if(op.type==='check')continue;if(!ALL.includes(op.store)||!['put','delete','clear'].includes(op.type))throw Error('Movimiento nodal incompatible.');if(op.store==='kv'&&!keyOK(String(op.key||'')))continue;ops.push(op);changed.add(op.store);}for(const [k,v] of Object.entries(e.storage||{}))if(keyOK(k)&&typeof v==='string'){delta[k]=v;removed.delete(k);}for(const k of e.storageRemove||[])if(keyOK(k)){delete delta[k];removed.add(k);}if(e.pdfAssets)pdf={...pdf,...e.pdfAssets};}
 const nextStorage=Object.fromEntries(projection);for(const k of removed)delete nextStorage[k];Object.assign(nextStorage,delta);
 progress('Aplicando cambios a la copia local');await transaction(tx=>{for(const op of ops){const st=tx.objectStore(op.store);if(op.type==='clear')st.clear();else if(op.type==='delete')st.delete(op.store==='kv'?op.key:Number(op.key));else if(op.store==='kv')st.put(op.value,op.key);else st.put(op.value);}
 tx.objectStore('kv').put({url:cfg.url,uid:tokens.uid,revision:target.rev,commit:target.id,storage:nextStorage,pdf:pdf===null?assets:{...assets,...pdf}},CACHE);});
 const gone=project(delta,[...removed],pdf);revision=target.rev;commit=target.id;notify(changed,delta,gone,pdf!==null);return true;}
async function purge(){ready=false;revision=null;commit=null;verifiedAt=0;await transaction(tx=>ALL.forEach(s=>tx.objectStore(s).clear()));project({},[],{},true);notify(STORES,{},[],true);}
async function restoreCopy(){const db=await window.mxWebMirrorDatabase();const meta=await new Promise((resolve,reject)=>{const tx=nativeTx.call(db,'kv','readonly'),q=tx.objectStore('kv').get(CACHE);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});if(!meta||meta.url!==cfg.url||meta.uid!==tokens.uid||!Number.isSafeInteger(meta.revision)||typeof meta.commit!=='string'){await purge();return false;}
 revision=meta.revision;commit=meta.commit;const removed=project(meta.storage||{},[],meta.pdf||{},true);notify(STORES,meta.storage||{},removed,true);return true;}
function logout(){if(document.body.classList.contains('logged'))$('btnLogout')?.click();}
async function sync(){if(!ready)progress('Comprobando revisión del Equipo 1');const h=await head();if(revision===null||h.rev<revision||(h.rev===revision&&h.id!==commit)){if(revision!==null){ready=false;logout();}await install(await snapshot(h));}else if(h.rev>revision){status('Sincronizando cambios · '+(h.rev-revision)+' revisiones…');if(!await applyEvents(h)){status('Historial de cambios incompleto · recuperando una copia íntegra…');await install(await snapshot());}}verifiedAt=Date.now();ready=true;status('Sincronizado · revisión '+revision+' · '+new Date(verifiedAt).toLocaleTimeString('es-MX'),'ok');}
function schedule(){clearTimeout(timer);if(tokens)timer=setTimeout(()=>void tick(),retryDelay);}
async function tick(){if(busy||!tokens)return;busy=true;paint();try{await sync();retryDelay=5000;}catch(e){if(e.missing||e.status===401||e.status===403){logout();try{await purge()}catch{};if(!e.missing){tokens=null;await clearSession();queuedLogin=false;if($('mxWebDetails'))$('mxWebDetails').open=true;}}else if(Date.now()-verifiedAt>=25000){ready=false;logout();}retryDelay=Math.min(30000,Math.max(5000,retryDelay*2));status('Sin actualización · '+(e.message||'Error de conexión')+(tokens?' · reintento automático':''),'error');}finally{busy=false;paint();schedule();continueLogin();}}
async function connect(auto=false){if(busy||!lockOK)return;if(!auto&&$('mxWebRemember')?.checked){try{navigator.storage?.persist?.()?.catch(()=>{});}catch{}}busy=true;paint();clearTimeout(timer);controller?.abort();controller=new AbortController();try{
 signalFirebase('pending');status('Validando licencia y conexión…');progress('Validando licencia y acceso');if(typeof window.mxWebMirrorLicense!=='function')throw Error(runtimeError||'El sistema no terminó de cargar. Recarga la página.');if(!await window.mxWebMirrorLicense())throw Error('Activa la licencia del navegador antes de conectar.');
 const next=auto?cfg:{url:host($('mxWebUrl').value.trim()),apiKey:$('mxWebApi').value.trim(),email:$('mxWebEmail').value.trim()};
 if(!next||!next.apiKey||!next.email)throw Error('Completa URL, clave API y correo de conexión. Solo se configura una vez.');
 next.url=host(next.url);const session=auto?await savedSession():null;rememberReader=auto?true:!!$('mxWebRemember')?.checked;readerOnly=false;cfg=next;
 saveConfig('hps_web_setup_draft',JSON.stringify(next));ready=false;logout();revision=null;commit=null;verifiedAt=0;
 if(auto){if(!session||session.url!==cfg.url||session.email!==cfg.email||session.apiKey!==cfg.apiKey)throw Error('Inicia sesión para recuperar la conexión.');tokens={refresh:session.refresh,uid:session.uid};}
 else{await clearSession();const pw=$('mxWebPassword').value;$('mxWebPassword').value='';if(!pw)throw Error('Ingresa la contraseña de conexión.');await login(pw);}
 const role=await authorize();if(auto&&!role.readerOnly){await purge();throw Error('La sesión de consulta ya no está autorizada. Conecta de nuevo.');}if(!auto&&rememberReader&&!readerOnly&&role.admin)await createBrowserReader();if(rememberReader&&readerOnly)connectionHint('Conexión de consulta autorizada. Guardando sesión segura…');else if(!rememberReader)connectionHint('Conexión válida durante esta sesión.');else if(!role.admin)connectionHint('Para recordar la conexión se requiere una cuenta exclusiva de consulta.');saveConfig(CONF,JSON.stringify(cfg));await storeSession();if(rememberReader&&readerOnly){connectionHint('Conexión recordada en este navegador. En adelante solo entra con tu usuario del sistema.');try{navigator.storage?.persist?.()?.catch(()=>{});}catch{}}status('Recuperando copia local…');progress('Abriendo copia local del navegador');await restoreCopy();if(revision!==null)status('Copia local recuperada · comprobando cambios desde revisión '+revision+'…');
 try{await sync();retryDelay=5000;if($('mxWebDetails'))$('mxWebDetails').open=false;}catch(e){if(e.status===401||e.status===403)throw e;retryDelay=5000;status('No se completó la carga · '+(e.message||'Error de conexión')+' · reintento automático','error');}
 }catch(e){tokens=null;ready=false;queuedLogin=false;signalFirebase('offline');const transient=auto&&(e.name==='AbortError'||e instanceof TypeError||e.status===429||e.status>=500);if(!transient)await clearSession();else setTimeout(()=>{if(lockOK&&!busy&&!tokens)void connect(true);},10000);const hint=transient?'Conexión temporalmente interrumpida. Se conserva tu sesión; reintento automático.':e.status===401||e.status===403?'Acceso rechazado. Usa una cuenta Firebase con permiso de lectura de la base hospitalaria.':e.message;status(hint||'No se pudo conectar.','error');if($('mxWebDetails'))$('mxWebDetails').open=true;}
 finally{busy=false;paint();schedule();continueLogin();}}
async function disconnect(){if(busy)return;queuedLogin=false;busy=true;clearTimeout(timer);controller?.abort();tokens=null;ready=false;signalFirebase('offline');await clearSession();rememberReader=false;readerOnly=false;logout();try{await purge();dropConfig(CONF);dropConfig('hps_web_setup_draft');cfg=null;if($('mxWebDetails'))$('mxWebDetails').open=true;if($('mxWebRemember'))$('mxWebRemember').checked=false;for(const id of ['mxWebUrl','mxWebApi','mxWebEmail','mxWebPassword'])$(id).value='';status('Desconectado · copia local eliminada');}catch(e){status('No se pudo limpiar la copia: '+e.message,'error');}finally{busy=false;paint();}}
function mount(){const panel=$('mxWebMirrorPanel'),target=document.body.classList.contains('logged')?$('mxHospitalTeamPanel'):$('mxWebLoginMount');if(panel&&target&&panel.parentElement!==target)target.appendChild(panel);const bar=$('mxWebMirrorBar');if(bar)bar.hidden=!document.body.classList.contains('logged');}
// Solo controles de consulta. La base local y la red también impiden escrituras.
const mutating=/\b(guardar|registrar|finalizar|eliminar|borrar|cancelar (?:pedido|salida|entrada)|importar|restaurar|reset|reiniciar|autorizar|suspender|publicar|enviar|surtir|confirmar|aplicar|ajustar|agregar|añadir|editar|transferir|descontar|modificar|activar|desactivar|procesar|cerrar (?:periodo|folio|tratamiento)|limpiar (?:base|inventario|historial))\b/i;
function guard(e){const el=e.target.closest?.('button,a,input[type=file],input[type=submit],[role=button]');if(!el||el.closest('#mxWebMirrorPanel')||!el.closest('#app'))return;const label=[el.textContent,el.title,el.getAttribute('aria-label')].join(' ');if(el.matches('input[type=file]')||mutating.test(label)||/^(?:btn(?:add|del|clr|imp|save|reset|edit|restore)|mx.*(?:delete|save|apply|finalize))/i.test(el.id)){e.preventDefault();e.stopImmediatePropagation();window.mxAlert?.('Espejo web de consulta. Realiza los movimientos desde un equipo autorizado.');}}
async function loadPublishedConfig(){
 if(!/^https?:$/.test(location.protocol))return {};
 try{const response=await rawFetch(new URL('macroxel-config.json',document.baseURI),{cache:'no-store',credentials:'same-origin',redirect:'error'});if(!response.ok)return {};const v=await response.json();if(v.purpose!=='hps-web-mirror')return {};
 const url=v.firebaseUrl||v.firebaseDatabaseUrl||'';return {url:url?host(url):'',apiKey:typeof v.firebaseApiKey==='string'?v.firebaseApiKey.trim():''};}catch{return {};}
}
function simplifyPanel(){const panel=$('mxWebMirrorPanel'),grid=panel?.querySelector('.mx-web-grid');if(!panel||!grid)return;const heading=panel.querySelector('h4'),intro=panel.querySelector('p'),actions=panel.querySelector('.mx-web-actions'),oldHint=panel.querySelector('small'),setup=$('mxWebSetup');
 if(heading)heading.textContent='MACROXEL HPS · VERSIÓN WEB';if(intro)intro.textContent='Espejo hospitalario · consulta del Equipo 1';
 const style=document.createElement('style');style.textContent='[data-mx-web-firebase]{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:800;color:inherit;margin:3px 0 6px}[data-mx-web-firebase]::before{content:"";display:inline-block;width:10px;height:10px;flex:0 0 10px;border-radius:50%;background:#dc2626}[data-mx-web-firebase][data-connection="online"]::before{background:#16a34a;box-shadow:0 0 0 3px #16a34a26}[data-mx-web-firebase][data-connection="pending"]::before{background:#eab308}#mxWebProgressWrap{margin:7px 0}#mxWebProgressWrap[hidden]{display:none!important}#mxWebProgress{display:block;width:100%;height:12px;accent-color:#16a34a}#mxWebProgressText{display:block;font-size:10px;font-weight:600;margin-top:4px}#mxWebMirrorBar [data-mx-web-firebase]{margin:0 8px}';document.head.append(style);
 const signal=document.createElement('span');signal.dataset.mxWebFirebase='';signal.setAttribute('role','status');intro?.after(signal);
 const wrap=document.createElement('div');wrap.id='mxWebProgressWrap';wrap.hidden=true;const bar=document.createElement('progress');bar.id='mxWebProgress';bar.setAttribute('aria-label','Avance de carga del espejo');const progressLabel=document.createElement('span');progressLabel.id='mxWebProgressText';progressLabel.setAttribute('aria-live','polite');wrap.append(bar,progressLabel);$('mxWebMirrorStatus')?.after(wrap);
 const top=$('mxWebMirrorBar');if(top){const version=document.createElement('strong');version.textContent='VERSIÓN WEB · HPS 1.0.10';const dot=document.createElement('span');dot.dataset.mxWebFirebase='';const msg=document.createElement('span');msg.id='mxWebBarMessage';top.replaceChildren(version,dot,msg);}
 renderFirebase();
 if(setup)setup.hidden=true;if(oldHint)oldHint.hidden=true;
 const details=document.createElement('details');details.id='mxWebDetails';details.open=true;const summary=document.createElement('summary');summary.textContent='Configurar conexión';summary.style.cssText='cursor:pointer;font-weight:800;margin:6px 0';details.append(summary);grid.before(details);details.append(grid);
 const label=document.createElement('label');label.style.cssText='display:flex;gap:6px;align-items:center;font-size:11px;margin:8px 0';const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.id='mxWebRemember';label.append(checkbox,document.createTextNode('Recordar acceso en este navegador de confianza (solo se configura una vez)'));details.append(label);if(actions)details.append(actions);
 const note=document.createElement('small');note.id='mxWebConnectionHint';note.textContent='Usa tu cuenta de conexión autorizada. No se solicita ningún UID ni se guarda la contraseña.';panel.append(note);
 const refresh=document.createElement('button');refresh.id='mxWebRefreshVisible';refresh.type='button';refresh.className='btn';refresh.textContent='Actualizar datos';refresh.style.cssText='margin-top:6px;width:100%';refresh.onclick=()=>void tick();panel.append(refresh);
 const btn=$('mxWebConnect');if(btn)btn.textContent='Conectar';const originalRefresh=$('mxWebRefresh');if(originalRefresh)originalRefresh.hidden=true;
}
async function init(){simplifyPanel();const saved=readConfig(CONF),draft=readConfig('hps_web_setup_draft'),published=await loadPublishedConfig();cfg=saved||draft||null;
 const initial={url:cfg?.url||published.url||'',apiKey:cfg?.apiKey||published.apiKey||'',email:cfg?.email||''};$('mxWebUrl').value=initial.url;$('mxWebApi').value=initial.apiKey;$('mxWebEmail').value=initial.email;
 const session=await savedSession();if($('mxWebRemember'))$('mxWebRemember').checked=true;
 $('mxWebConnect').onclick=()=>void connect();$('mxWebRefresh').onclick=()=>void tick();$('mxWebDisconnect').onclick=()=>void disconnect();$('mxWebPassword').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void connect();}});
 installLoginGuard();document.addEventListener('click',guard,true);new MutationObserver(mount).observe(document.body,{attributes:true,attributeFilter:['class']});mount();
 // El runtime de escritorio también actualiza este indicador. En el espejo,
 // su estado debe corresponder únicamente a la lectura autenticada del nodal.
 const originalBadge=$('mxFirebaseStatus');if(originalBadge)new MutationObserver(renderFirebase).observe(originalBadge,{attributes:true,attributeFilter:['class','hidden','style','title','aria-label']});
 renderFirebase();setInterval(renderFirebase,5000);
 if(!navigator.locks){status('Abre el espejo en Chrome o Edge mediante HTTPS o localhost.','error');return;}
 navigator.locks.request('macroxel-hps-web-mirror:'+location.pathname,{ifAvailable:true},async lock=>{if(!lock){status('El espejo ya está abierto en otra pestaña. Cierra esa pestaña y recarga.','error');return;}busy=true;paint();try{if(typeof window.mxWebMirrorDatabase!=='function')throw Error(runtimeError||'El sistema principal no terminó de cargar. Recarga la página.');await window.mxWebMirrorDatabase();}catch(e){status('No se pudo abrir la copia local: '+e.message,'error');lockOK=false;busy=false;paint();return;}lockOK=true;busy=false;paint();
 if(saved&&session){cfg=saved;if($('mxWebDetails'))$('mxWebDetails').open=false;void connect(true);}else status(initial.url?'Conexión preparada. La copia local se conserva; ingresa tu cuenta autorizada.':'Configura la URL del Equipo 1 una sola vez.');
 await new Promise(()=>{});});window.addEventListener('offline',()=>signalFirebase('offline'));window.addEventListener('online',()=>{if(tokens&&!busy){signalFirebase('pending');void tick();}});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&tokens&&!busy)void tick()});}
// Este script está antes del runtime principal en HTML. Durante los scripts
// defer, readyState ya es "interactive", pero DOMContentLoaded aún no ocurrió.
if(document.readyState==='complete')void init();else document.addEventListener('DOMContentLoaded',()=>void init(),{once:true});
})();
