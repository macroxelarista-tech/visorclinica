/* MACROXEL HPS v375 · Firebase compartida y nodal interno automático.
   No modifica visores ni licencias; requiere reglas HPS v375 para escrituras incrementales. */
(() => {
 'use strict';
 const api=window.electronSql;
 const hasBridge=!!(api&&api.hospitalTeamState&&api.hospitalTeamConnect&&api.hospitalTeamSlots&&api.hospitalTeamSync);
 const $=id=>document.getElementById(id);
 const val=id=>String($(id)?.value||'').trim();
 const fields={url:'hpsTeamUrl',apiKey:'hpsTeamApiKey',email:'hpsTeamEmail',slot:'hpsTeamSlot'};
 let current={},busy=false,modal=null,modalResolver=null,lastFocus=null,knownSlots={},previewTimer=null,previewGeneration=0;
 const slotLabels=["", "Equipo 1 · Principal", "Equipo 2", "Equipo 3", "Equipo 4", "Equipo 5"];
 function paintSlots(slots){
   knownSlots=slots||{};const select=$('hpsTeamSlot');if(!select)return;
   for(const option of select.options){const n=option.value,owner=knownSlots[n],other=!!owner&&owner.deviceId!==current.deviceId;option.disabled=other||(!!current.configured&&n!==current.slot);option.textContent=slotLabels[Number(n)]+(other?' · 🔒 Ocupado':owner?' · Esta computadora':'');}
   if(current.configured)select.value=current.slot;else if(select.selectedOptions[0]?.disabled)select.value=[...select.options].find(o=>!o.disabled)?.value||'';
   select.disabled=busy||!!current.configured||![...select.options].some(o=>!o.disabled);
   select.title=current.configured?'Número reservado a esta computadora. No se puede reasignar.':'Los equipos ocupados no se pueden seleccionar.';
 }
 const byStatus=message=>String(message||'').replace(/^Error invoking remote method [^:]+:\s*Error:\s*/i,'').replace(/^Error:\s*/i,'').trim();
 function humanize(error){
   const t=byStatus(error?.message||error||'Ocurrió un problema al conectar.');
   if(/No hay un Equipo configurado/i.test(t))return 'Primero selecciona el equipo y utiliza «Guardar y conectar». Después podrás sincronizar.';
   if(/Identificador del hospital/i.test(t))return 'No se pudo identificar el nodo interno. Verifica que todos los equipos utilicen la versión actualizada.';
   if(/AUTORIZACION_HPS|sin permiso|permission denied|401|403/i.test(t))return 'Firebase Authentication y las reglas de Realtime Database son permisos distintos. '+(t.includes('AUTORIZACION_HPS')?t.replace(/^AUTORIZACION_HPS:\s*/,''):'Comprueba que el UID del usuario esté autorizado en security/admins o en hps_sync_members/NODAL_INTERNO, y publica las reglas HPS 1.0.1 sin cambiar las rutas de los visores.');
   if(/Firebase Authentication rechazó/i.test(t))return 'Firebase Authentication rechazó el correo o la contraseña. Revisa los datos y confirma que el usuario esté habilitado en el proyecto hospitalario.';
   return t;
 }
 function buildModal(){
   if(modal)return modal;
   const root=document.createElement('div');root.id='mxHpsTeamModal';root.className='mx-hps-modal-backdrop';root.hidden=true;
   root.innerHTML='<section role="dialog" aria-modal="true" aria-labelledby="mxHpsModalTitle" aria-describedby="mxHpsModalText" class="mx-hps-modal-panel" tabindex="-1">'
     +'<div class="mx-hps-modal-header"><div><div class="mx-hps-modal-overline">MACROXEL HPS · Sincronización hospitalaria</div><h3 id="mxHpsModalTitle"></h3></div>'
     +'<button type="button" id="mxHpsModalClose" aria-label="Cerrar aviso" class="mx-hps-modal-close">×</button></div>'
     +'<p id="mxHpsModalText" class="mx-hps-modal-text"></p><div id="mxHpsModalExtra" class="mx-hps-modal-extra" hidden></div>'
     +'<div class="mx-hps-modal-footer"><button type="button" class="btn" id="mxHpsModalCancel">Cancelar</button><button type="button" class="btn ok" id="mxHpsModalAccept">Entendido</button></div></section>';
   document.body.appendChild(root);modal=root;
   const finish=accepted=>{
     if(root.hidden)return;
     root.hidden=true;document.body.classList.remove('mx-hps-modal-active');
     const res=modalResolver;modalResolver=null;res?.(!!accepted);
     if(lastFocus&&lastFocus.isConnected)lastFocus.focus({preventScroll:true});
     lastFocus=null;
   };
   $('mxHpsModalClose').addEventListener('click',()=>finish(false));
   $('mxHpsModalCancel').addEventListener('click',()=>finish(false));
   $('mxHpsModalAccept').addEventListener('click',()=>finish(true));
   root.addEventListener('keydown',event=>{
     if(event.key==='Escape'){event.preventDefault();finish(false);return;}
     if(event.key==='Tab'){
       const focusable=[...root.querySelectorAll('button:not([disabled])')];
       if(!focusable.length)return;
       if(event.shiftKey&&document.activeElement===focusable[0]){event.preventDefault();focusable[focusable.length-1].focus();}
       else if(!event.shiftKey&&document.activeElement===focusable[focusable.length-1]){event.preventDefault();focusable[0].focus();}
     }
   });
   return modal;
 }
 async function dialog({title,message,confirm=false,confirmLabel='Continuar',cancelLabel='Cancelar',slots=null,warning=false}={}){
   const host=buildModal();
   if(modalResolver)return false; // No presentar dos diálogos simultáneos.
   lastFocus=document.activeElement;
   host.classList.toggle('mx-hps-modal-warning',!!warning);
   $('mxHpsModalTitle').textContent=title||'Sincronización entre equipos';
   $('mxHpsModalText').textContent=message||'';
   const extra=$('mxHpsModalExtra');extra.replaceChildren();extra.hidden=true;
   if(slots){
     extra.hidden=false;const grid=document.createElement('div');grid.className='mx-hps-slots-grid';
     for(let n=1;n<=5;n++){
       const info=slots[String(n)],mine=info?.deviceId&&info.deviceId===current.deviceId;
       const chip=document.createElement('div');chip.className='mx-hps-slot-card'+(info?' is-occupied':' is-free');
       const titleEl=document.createElement('strong');titleEl.textContent=`Equipo ${n}`;
       const infoEl=document.createElement('span');infoEl.textContent=info?(mine?'✓ Esta computadora':'🔒 Ocupado'):'Disponible';
       const detail=document.createElement('small');detail.textContent=info?.name|| (n===1?'Principal':'Secundario');
       chip.append(titleEl,infoEl,detail);grid.appendChild(chip);
     }
     extra.appendChild(grid);
   }
   $('mxHpsModalCancel').hidden=!confirm;
   $('mxHpsModalCancel').textContent=cancelLabel;
   $('mxHpsModalAccept').textContent=confirm?confirmLabel:'Cerrar';
   host.hidden=false;document.body.classList.add('mx-hps-modal-active');
   $('mxHpsModalAccept').focus({preventScroll:true});
   return new Promise(resolve=>modalResolver=resolve);
 }
 function setBusy(value){
   busy=!!value;
   const stateConnected=!!current.configured;
   const controls={hpsTeamConnect:!hasBridge||busy,hpsTeamSyncNow:!hasBridge||busy||!stateConnected,hpsTeamShowSlots:!hasBridge||busy,hpsTeamDisconnect:!hasBridge||!api.hospitalTeamDisconnect||busy||!stateConnected};
   for(const [id,disabled] of Object.entries(controls)){const el=$(id);if(el)el.disabled=disabled;}
   paintSlots(knownSlots);
   if($('hpsTeamSyncNow'))$('hpsTeamSyncNow').title=!stateConnected?'Primero usa Guardar y conectar':'';
 }
 function display(s){
   current=s||{};if(current.configured&&current.slots)knownSlots=current.slots;else if(!current.configured)knownSlots={};
   window.__mxHpsViewerBlocked=!!current.configured&&current.status!=='SINCRONIZADO';
   if(current.status==='DESCONECTADO'||(!current.configured&&current.connectionCleared)){for(const id of ['hpsTeamUrl','hpsTeamApiKey','hpsTeamEmail','hpsTeamPassword'])if($(id))$(id).value='';}if(!$('mxHospitalTeamPanel'))return;
   const badge=$('hpsTeamBadge'),status=current.status||'SIN CONFIGURAR';
   badge.textContent=current.pendingSettings&&status==='SINCRONIZADO'?'AJUSTES PENDIENTES':status;
   badge.style.background=current.pendingSettings?'#fef3c7':status==='SINCRONIZADO'?'#dcfce7':/ERROR|SIN CONEXIÓN/.test(status)?'#fee2e2':'#e0f2fe';
   const parts=[];
   if(current.configured){
     parts.push('Equipo '+(current.slot||'?'));
     parts.push('Canal: nodal interno');
     if(current.revision!==undefined)parts.push('Revisión: '+current.revision);
     if(current.lastSync)parts.push('Última sincronización: '+current.lastSync);
     if(current.pendingSettings)parts.push('Ajustes guardados localmente, pendientes de Firebase: '+current.pendingSettings);
   }else parts.push('Selecciona Equipo 1–5 y utiliza la URL de Firebase, Web API Key y credenciales autorizadas.');
   if(/ERROR|SIN CONEXIÓN|PUBLICANDO BASE INICIAL|DESCARGANDO BASE INICIAL|CONECTANDO/.test(status)&&current.message)parts.push(current.message);
   $('hpsTeamDetails').textContent=parts.join(' · ');
   for(const [key,id] of Object.entries(fields)){
     const el=$(id);
     if(!el)continue;
     if(key==='url'){const common=String(window.mxConfiguredRemoteDbUrl?.()||'').trim();if(!el.value&&current.status!=='DESCONECTADO'&&!current.connectionCleared)el.value=common||current.url||'';el.readOnly=!!current.configured;}
     else if(!el.value&&current[key])el.value=current[key];
   }
   setBusy(busy);
 }
 function formData(){
   const input={};for(const [key,id] of Object.entries(fields))input[key]=val(id);
   input.password=val('hpsTeamPassword');
   // URL de los visores y del motor HPS: una sola fuente de configuración.
   if(!input.url)input.url=String(window.mxConfiguredRemoteDbUrl?.()||'').trim();
   return input;
 }
 function validate(input,{preview=false}={}){
   if(!input.url)return ['URL de Firebase requerida','Escribe la URL HTTPS de Realtime Database correspondiente al hospital.'];
   try{
     const u=new URL(input.url);
     if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!/(?:^|\.)(?:firebaseio\.com|firebasedatabase\.app)$/.test(u.hostname)||u.pathname.replace(/\/$/,'')!=='')return ['URL de Firebase incorrecta','Utiliza solamente la URL raíz HTTPS de Firebase Realtime Database, sin rutas adicionales.'];
   }catch(_e){return ['URL de Firebase incorrecta','Comprueba la dirección de Firebase Realtime Database.'];}
   if(!/^[A-Za-z0-9_-]{15,}$/.test(input.apiKey))return ['Web API Key requerida','Escribe la Web API Key de Firebase Authentication del proyecto correspondiente al hospital.'];
   if(!input.email.includes('@'))return ['Correo autorizado requerido','Escribe el correo registrado y autorizado en Firebase Authentication.'];
   if(!input.password)return ['Contraseña requerida',preview?'Para consultar candados antes de conectar, escribe la contraseña Firebase. Tras conectarte, ya podrás consultar los candados sin volver a escribirla.':'Escribe la contraseña de Firebase Authentication para reservar o recuperar la sesión del equipo.'];
   if(!/^[1-5]$/.test(input.slot))return ['Selecciona un equipo','Elige Equipo 1 (principal) o uno de los Equipos 2–5 (secundarios).'];
   return null;
 }
 async function action(work){
   if(busy)return;
   setBusy(true);
   try{await work();}
   catch(e){await dialog({title:'No se completó la operación',message:humanize(e),warning:true});}
   finally{setBusy(false);}
 }
 async function onConnect(){
   const input=formData(),error=validate(input);
   if(error){await dialog({title:error[0],message:error[1],warning:true});$('hpsTeamConnect')?.focus({preventScroll:true});return;}
   // Consultar la reserva antes del diálogo de confirmación. La reserva definitiva sigue siendo CAS en Firebase.
   if(!current.configured){
     setBusy(true);try{const slots=await api.hospitalTeamPreviewSlots(input);paintSlots(slots);if(slots?.[input.slot]&&slots[input.slot].deviceId!==current.deviceId){await dialog({title:'Equipo ocupado',message:'El Equipo '+input.slot+' está reservado a otra computadora, aunque esté apagada. Selecciona otro número disponible.',warning:true});return;}}
     catch(e){await dialog({title:'No se pudieron verificar los candados',message:humanize(e),warning:true});return;}finally{setBusy(false);}
   }
   const principal=input.slot==='1';
   const message=current.configured?'Se recuperarán únicamente las revisiones faltantes. No se reemplazará el equipo registrado ni se borrarán sus datos. ¿Confirmas la conexión?':principal
     ?'Si Firebase está vacío, el Equipo 1 publicará su base local. Si hay una base central existente sin principal, se descargará y reemplazará la copia local con respaldo previo. ¿Confirmas la conexión?'
     :`El Equipo ${input.slot} descargará la base publicada por el Equipo 1 en el nodal interno. Se reemplazará la copia local con respaldo previo si contiene movimientos. No puede reemplazar la información del principal. ¿Confirmas la conexión?`;
   if(!await dialog({title:principal?'Confirmar equipo principal':'Confirmar equipo secundario',message,confirm:true,confirmLabel:'Conectar equipo',warning:principal}))return;
   await action(async()=>{
     const result=await api.hospitalTeamConnect({...input,replaceLocal:!current.configured});
     $('hpsTeamPassword').value='';
     display(result);
     // La URL que usa la sincronización debe ser también la URL operativa de los visores.
     // Preservar el estado de conexión de visores (no activar una conexión apagada).
     const pool=window.mxRemoteDbPool?.()||{urls:[],active:''};
     if(typeof window.mxSetRemoteDbPool==='function'&&pool.active!==input.url){
       const urls=[...new Set([...(pool.urls||[]),input.url])];
       window.mxSetRemoteDbPool(urls,input.url);
       window.setRemoteConfigVisual?.();
     }
     await dialog({title:'Equipo conectado',message:`Equipo ${result.slot||input.slot} · ${result.status||'Conexión terminada'} · Nodal interno. ${result.message||''}`});
   });
 }
 async function onSync(){
   if(!current.configured){await dialog({title:'Primero configura el equipo',message:'Usa «Guardar y conectar» antes de sincronizar. No se pueden enviar ni recibir movimientos sin identificar esta computadora.'});return;}
   await action(async()=>display(await api.hospitalTeamSync()));
 }
 async function onSlots(){
   let input=null;
   if(!current.configured){
     input=formData();const error=validate(input,{preview:true});
     if(error){await dialog({title:error[0],message:error[1],warning:true});return;}
   }
   await action(async()=>{
     const slots=current.configured?await api.hospitalTeamSlots():await api.hospitalTeamPreviewSlots(input);
     paintSlots(slots);
     await dialog({title:'Candados de equipos',message:'Cada número permanece reservado mientras pertenezca a una computadora, incluso cuando esté apagada. El Equipo 1 debe registrarse primero.',slots:slots||{}});
   });
 }
 async function onDisconnect(){
   if(!current.configured||busy)return;
   if(typeof mxIsAdminUser==='function'&&!mxIsAdminUser()){await dialog({title:'Acceso restringido',message:'Solo el administrador puede desvincular un equipo.',warning:true});return;}
   const principal=current.slot==='1';
   if(!await dialog({title:'Desconectar Equipo '+current.slot,message:'Se liberará el número en Firebase y se retirarán la URL, correo y credenciales de esta computadora. Se conserva el inventario local y remoto. '+(principal?'Los satélites quedarán en pausa hasta que se conecte un Equipo 1.':''),confirm:true,confirmLabel:'Desconectar y liberar',warning:true}))return;
   await action(async()=>{
     window.__mxHpsViewerBlocked=true;
     try{const result=await api.hospitalTeamDisconnect('DESCONECTAR');display(result);window.setRemoteConfigVisual?.();await dialog({title:'Equipo liberado',message:'Firebase confirmó la desvinculación. Puedes registrar otra computadora en ese número. La base local se conserva.'});}
     catch(e){display(await api.hospitalTeamState());throw e;}
   });
 }
 function init(){
   if(!$('mxHospitalTeamPanel'))return;
   buildModal();
   // Reutilizar la URL ya configurada para los visores, sin pedirla por segunda vez.
   const url=window.mxConfiguredRemoteDbUrl?.()||'';
   if(url&&$('hpsTeamUrl')&&!$('hpsTeamUrl').value)$('hpsTeamUrl').value=url;
   window.addEventListener('mx-remote-db-url-changed',event=>{
     const next=String(event.detail?.url||'');
     if(next&&$('hpsTeamUrl')&&(!current.configured||$('hpsTeamUrl').value===current.url))$('hpsTeamUrl').value=next;
   });
   if(!hasBridge){
     $('hpsTeamBadge').textContent='NAVEGADOR · BASE LOCAL';
     $('hpsTeamBadge').style.background='#fef3c7';
     $('hpsTeamDetails').textContent='La versión navegador utiliza su propia base local. No se conecta al nodo compartido de los equipos 1–5 ni reserva folios globales. Para operar inventario compartido utiliza la aplicación de escritorio. Puedes importar un respaldo para consultar una copia independiente.';
     for(const id of ['hpsTeamUrl','hpsTeamApiKey','hpsTeamEmail','hpsTeamPassword','hpsTeamSlot'])if($(id))$(id).disabled=true;
     setBusy(false);if($('hpsTeamSlot'))$('hpsTeamSlot').disabled=true;return;
   }
   // En una instalación nueva, consultar automáticamente al completar credenciales.
   const refreshPreview=()=>{clearTimeout(previewTimer);const generation=++previewGeneration;if(current.configured||busy)return;const input=formData();if(validate({...input,slot:input.slot||'1'},{preview:true}))return;
     previewTimer=setTimeout(async()=>{if(busy||current.configured||generation!==previewGeneration)return;try{const slots=await api.hospitalTeamPreviewSlots(input);if(generation===previewGeneration&&!current.configured)paintSlots(slots);}catch(_e){/* conexión explícita mostrará el motivo */}},400);
   };
   for(const id of ['hpsTeamUrl','hpsTeamApiKey','hpsTeamEmail','hpsTeamPassword'])$(id)?.addEventListener('input',()=>{if(!current.configured){knownSlots={};paintSlots(knownSlots);}refreshPreview();});
   $('hpsTeamConnect').addEventListener('click',onConnect);
   $('hpsTeamSyncNow').addEventListener('click',onSync);
   $('hpsTeamShowSlots').addEventListener('click',onSlots);
   $('hpsTeamDisconnect')?.addEventListener('click',onDisconnect);
   api.onHospitalTeamState?.(state=>{
     if(state?.applied){for(const store of state.changedStores||[]){try{window.__mxClearSqlCache?.(store)}catch(_e){}}try{window.dispatchEvent(new CustomEvent('mx-hps-sync-applied',{detail:state}))}catch(e){console.warn('[HPS Team] aviso de cambios',e)}}
     display(state);
   });
   api.hospitalTeamState().then(display).catch(error=>{
     $('hpsTeamDetails').textContent='No se pudo obtener el estado del equipo.';
     console.warn('[HPS Team] Estado no disponible:',humanize(error));
   });
   setBusy(false);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
