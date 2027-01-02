// Mandrake · backup, copying between profiles and between Stremio and Nuvio, and «Revisar y actualizar».
// Only declares functions: state and events live in app.js, which loads after these files.
function addonHost(u){try{return new URL(String(u).replace(/^stremio:\/\//,'https://')).host;}catch(_){return '';}}
function syncKeepCount(){
  var el=document.getElementById('keepCount');if(!el)return;
  var all=document.querySelectorAll('.keepExisting').length,kept=document.querySelectorAll('.keepExisting:checked').length;
  el.textContent='Ahora: conservas '+kept+' de '+all+'.';
}
function startAutoBackup(){
  var hint=document.getElementById('accountHint');
  var cardLine=document.getElementById('connectedBackup');
  var say=function(t){hint.textContent=t;cardLine.textContent=t;};
  var gen=authGeneration;
  say('Creando el respaldo de seguridad de tus complementos…');
  autoBackupPromise=runBackup(document.getElementById('backupBtn'),true).then(function(ok){
    if(gen!==authGeneration)return false; // the account changed: don't overwrite the new account's state
    if(ok){
      say('✓ Respaldo de seguridad creado y verificado.');
      // Optional own copy: the original button stays in step 2, which hardly anyone sees now.
      var dl=document.createElement('button');
      dl.type='button';dl.className='linkButton';dl.textContent='Descargar copia JSON';
      dl.addEventListener('click',function(){var j=document.getElementById('downloadJsonBackup');if(j)j.click();});
      cardLine.appendChild(document.createTextNode(' '));cardLine.appendChild(dl);
    }
    else say('✗ No se pudo crear el respaldo automático. Al continuar podrás reintentarlo.');
    return ok;
  });
  return autoBackupPromise;
}
async function runBackup(btn,auto){
  var box=document.getElementById('backupStatus');
  if(!connected)return false;
  setBusy(btn,true,'Creando y verificando…');
  try{
    var input=document.getElementById('aioBackupInput');
    var aioConfig=null;
    if(input.files&&input.files[0]){
      if(input.files[0].size>900000)throw new Error('La exportación AIOStreams supera 900 KB.');
      try{aioConfig=JSON.parse(await input.files[0].text());}
      catch(_){throw new Error('La exportación AIOStreams no es un JSON válido.');}
    }
    var gen=authGeneration;
    var d=await post('/api/backup',Object.assign({},authPayload(),{aioConfig:aioConfig}));
    if(gen!==authGeneration)return false; // the account or profile changed during the backup
    if(!d.verified)throw new Error('El servidor no confirmó la verificación');
    preparedBackupId=d.backupId;
    noteBackup(d.backupId,typeof installedAddons!=='undefined'?installedAddons.length:undefined);
    backupReady=true;
    installationComplete=false;
    analysisDone=false;
    aioInstancePlan=null;
    document.getElementById('organizer').hidden=false;
    document.getElementById('factoryFold').hidden=false;
    renderOrganizer(true);
    if(typeof loadAppTrakt==='function')loadAppTrakt();
    setSetupLocked(false);
    maxWizardStep=3;
    if(!auto)showWizardStep(2);
    document.getElementById('nextBackup').hidden=false;
    document.getElementById('backupBtn').className='secondary';
    document.getElementById('backupBtn').dataset.original='Rehacer respaldo';
    document.getElementById('backupBtn').textContent='Rehacer respaldo';
    document.querySelector('.backupCallout .section-kicker').textContent='RESPALDO VERIFICADO ✓';
    document.querySelector('.backupCallout p').textContent='Ya puedes pulsar «Continuar a preferencias» aquí mismo.';
    document.getElementById('backupIntro').textContent='Tus complementos y sus URL quedaron guardados y verificados. El AIOStreams anterior no se modificó.';
    var notice=document.getElementById('backupNotice');
    notice.className='note good';
    notice.textContent='Respaldo verificado. Se instalará un AIOStreams nuevo y el anterior permanecerá intacto.';
    document.getElementById('configureBtn').disabled=true;
    document.getElementById('restoreBtn').style.display='inline-block';
    var lines=[
      '✓ COPIA CREADA Y VERIFICADA',
      'Complementos protegidos: '+d.count,
      'AIOStreams anterior: '+(d.aio.needed?(d.aio.protected?'ajustes respaldados ('+(d.aio.source==='imported'?'exportación adjunta':'lectura de la instancia')+')':'URL respaldada; ajustes internos no disponibles'):'no hay AIOStreams instalado'),
      'Creado: '+new Date(d.createdAt).toLocaleString(),
      'Huella: '+d.fingerprint,
      '',
      'Se instalará un AIOStreams nuevo; el anterior no se modificará.'
    ];
    box.className='result note good show';
    box.innerHTML='<pre>'+esc(lines.join('\n'))+'</pre>'+
      '<div class="actions"><button class="secondary" id="downloadJsonBackup">Descargar copia JSON</button><span class="small">Guárdala en privado: puede contener URLs configuradas con tokens.</span></div>';
    var jsonBtn=document.getElementById('downloadJsonBackup');
    if(jsonBtn)jsonBtn.addEventListener('click',function(){
      var blob=new Blob([JSON.stringify(d.portable,null,2)],{type:'application/json'});
      var a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download=platformName().toLowerCase()+'-addons-config-'+new Date().toISOString().slice(0,19).replace(/:/g,'-')+'.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });
    document.getElementById('accountHint').textContent='Copia verificada ✓. Ya puedes configurar.';
    return true;
  }catch(e){
    backupReady=false;
    preparedBackupId='';
    document.getElementById('nextBackup').hidden=true;
    document.getElementById('backupBtn').className='primary';
    document.getElementById('backupBtn').dataset.original='Crear respaldo seguro';
    document.querySelector('.backupCallout .section-kicker').textContent='RESPALDO PENDIENTE';
    document.querySelector('.backupCallout p').textContent='No se pudo crear el respaldo. Revisa el mensaje de error y vuelve a pulsar «Crear respaldo seguro».';
    syncAioIntro();
    setSetupLocked(true);
    box.className='result note bad show';
    box.textContent='No se habilitó la configuración: '+e.message;
    return false;
  }finally{setBusy(btn,false);}
}
// ---- Stremio's own home order («Organize content», paid accounts): while it exists it wins over the addons' order ----
function homeOrderAuth(p,extra){
  return Object.assign({},authPayload(),{stremioProfileId:'',stremioPin:''},p.id?profileAuthFields(p.id):{},extra||{});
}
// Saves the order chosen in the wizard as Stremio's home order for one profile, so the home screen
// really shows it. Returns {text:''} when there was nothing to do (free account, or already in that order).
// The order the profile had before is kept in the addon backup made before the change: it only fits
// those addons, so it comes back with them from «Respaldo y restauración».
async function applyHomeOrder(p,backupId){
  if(document.getElementById('platform').value==='nuvio'||(typeof keepHomeOrder!=='undefined'&&keepHomeOrder))return {text:''};
  try{
    var r=await post('/api/home-order',homeOrderAuth(p,{op:'reset',backupId:backupId||''}));
    if(!r||!r.changed)return {text:''};
    return {text:'inicio de Stremio en este orden',before:!!(r.before&&r.before.saved)};
  }catch(e){return {text:'no se pudo ordenar el inicio de Stremio ('+e.message+')'};}
}
// Line for the install result. It goes right under the result, above the «other profiles» block.
function homeOrderResultLine(r){
  var text=r.text;
  var line=document.createElement('div');line.className='small';line.id='homeOrderResult';
  var failed=/^no se pudo/.test(text);
  line.innerHTML='<span>'+(failed?'⚠ ':'✓ ')+esc(text.charAt(0).toUpperCase()+text.slice(1))+'.</span>'+
    (failed||!r.before?'':' <span>El orden que tenías antes quedó en el respaldo y vuelve junto con tus complementos si lo restauras.</span>');
  return line;
}
function addResultLine(box,line){
  var before=box.querySelector('#profilesAfter')||box.querySelector('#otherAppRow');
  if(before)box.insertBefore(line,before);else box.appendChild(line);
}
// ---- Copy to other Stremio profiles ----
function otherProfiles(){return stremioProfilesList.filter(function(p){return p.id!==currentProfileId;});}
function lockedHint(p){return p&&p.canManageAddons===false?' En Stremio, «'+p.name+'» no tiene permiso para administrar complementos: si el problema sigue, actívalo en los perfiles de Stremio (desde la cuenta principal) y vuelve a intentarlo.':'';}
function afterInstallProfiles(box){
  // Only when «Todos los perfiles» was chosen: copying to one more profile is a tool now.
  if(document.getElementById('platform').value==='nuvio'||stremioProfilesList.length<2||profileMode!=='all')return;
  var wrap=document.createElement('div');wrap.className='note';wrap.id='profilesAfter';wrap.style.marginTop='14px';
  // Stremio things first: the other profiles go above the «use it in the other app» button.
  var otherApp=box.querySelector('#otherAppRow');
  if(otherApp)box.insertBefore(wrap,otherApp);else box.appendChild(wrap);
  wrap.innerHTML='<b>Otros perfiles</b><div class="small" id="profilesAfterState">Copiando la configuración a los demás perfiles…</div>';
  copyToAllProfiles(wrap.querySelector('#profilesAfterState'));
}
async function profileTransfer(path,target,extra){
  var tmdb=document.getElementById('tmdbKey');
  return post(path,Object.assign({source:authPayload(),target:Object.assign({},authPayload(),profileAuthFields(target.id)),sourceFingerprint:latestSourceFingerprint,
    language:document.getElementById('language')?document.getElementById('language').value:'es-MX',tmdbKey:tmdb&&!/^eyJ/.test(tmdb.value.trim())?tmdb.value.trim():''},extra||{}));
}
async function copyToAllProfiles(state){
  var list=otherProfiles(),lines=[];
  for(var i=0;i<list.length;i++){
    var p=list[i];
    state.innerHTML=lines.join('')+'<div>Copiando a «'+esc(p.name)+'»…</div>';
    try{
      var pre=await profileTransfer('/api/transfer-preview',p);
      if(pre.backupId)backupVaultAdd(pre.backupId);
      var keep=(pre.targetOnly||[]).map(function(a){return a.url;});
      var r=await profileTransfer('/api/transfer-apply',p,{backupId:pre.backupId,keepTargetUrls:keep});
      var ho=await applyHomeOrder(p,pre.backupId);
      lines.push(reviewLine('✓','«'+esc(p.name)+'»: '+r.total+' complementos'+(r.watchly==='own'?', con su propio Watchly':'')+(ho.text?', '+esc(ho.text):'')+'.'));
    }catch(e){lines.push(reviewLine('✗','«'+esc(p.name)+'»: no se pudo copiar ('+esc(e.message)+').'+(/No se pudo confirmar la restauración/.test(e.message)?'':' Ese perfil quedó como estaba.')+esc(lockedHint(p))));}
    state.innerHTML=lines.join('');
  }
  state.innerHTML=lines.join('')+'<div class="small">Lo que ya tenían esos perfiles y no es parte de esta configuración se conservó. Cierra y vuelve a abrir Stremio en cada perfil.</div>';
}
// Nuvio: the same setup on other profiles of the account. Lived on the final screen until the tools screen existed.
function openNuvioProfileCopy(){
  var dialog=document.getElementById('copyAccountsDialog'),content=document.getElementById('copyAccountsContent');
  document.getElementById('copyAccountsTitle').textContent='Copiar a otro perfil';
  var lead=document.querySelector('#copyAccountsDialog .copyLead');if(lead)lead.hidden=true;
  var current=Number(document.getElementById('profileId').value);
  content.innerHTML='<div class="copyFlow nuvioProfiles"><p class="small">Copia la configuración de este perfil a otros perfiles de la cuenta de Nuvio. Antes de cambiar cada perfil, el wizard guarda su respaldo.</p>'+
    '<div class="checks">'+nuvioProfilesList.filter(function(p){return Number(p.id)!==current;}).map(function(p){
      return '<div class="check"><input class="nuvioProfileTarget" type="checkbox" value="'+Number(p.id)+'" id="np'+Number(p.id)+'"><label for="np'+Number(p.id)+'"><b>'+esc(p.name)+'</b></label></div>';
    }).join('')+'</div>'+
    '<div class="actions"><button class="primary" id="applyOtherProfiles" type="button">Aplicar a los perfiles marcados</button></div><div class="small" id="otherProfilesStatus" role="status"></div>'+
    '<p class="small">Lo que ya viste no se copia con esto. <button class="linkButton" id="watchedAfter" type="button">Copiar lo visto a otro perfil</button></p></div>';
  content.querySelector('#watchedAfter').addEventListener('click',function(){openWatchedCopy();});
  var apply=content.querySelector('#applyOtherProfiles'),status=content.querySelector('#otherProfilesStatus');
  apply.addEventListener('click',async function(){
    var targets=Array.from(content.querySelectorAll('.nuvioProfileTarget:checked')).map(function(x){return Number(x.value);});
    if(!targets.length){status.textContent='Marca al menos un perfil.';return;}
    if(!confirm('¿Copiar la configuración de este perfil a '+targets.length+' perfil(es)? Sus complementos actuales se reemplazarán; cada uno queda respaldado antes del cambio.'))return;
    setBusy(apply,true,'Aplicando…');
    try{
      // One profile per request: Cloudflare limits the outbound calls each request can make.
      var all=[];
      for(var ti=0;ti<targets.length;ti++){
        status.textContent='Aplicando perfil '+(ti+1)+' de '+targets.length+'…';
        var one=await post('/api/nuvio-apply-profiles',Object.assign({},authPayload(),{targetProfiles:[targets[ti]],includeCollections:true}));
        all=all.concat(one.results||[]);
      }
      status.innerHTML=all.map(function(x){
        return x.ok?'✓ '+esc(x.name)+': '+x.total+' complementos'+(x.collections?' y colecciones':'')+(x.settings?', con los ajustes de la app':'')+'.'+(x.collectionsSkipped?' Sus colecciones no se cambiaron porque no se pudieron leer.':''):'✗ '+esc(x.name)+': '+esc(x.error);
      }).join('<br>');
    }catch(e){status.textContent='No se pudo aplicar: '+e.message;}
    finally{setBusy(apply,false);}
  });
  if(!dialog.open)dialog.showModal();
}
function openProfileCopy(){
  if(document.getElementById('platform').value==='nuvio'){openNuvioProfileCopy();return;}
  var dialog=document.getElementById('copyAccountsDialog'),content=document.getElementById('copyAccountsContent');
  document.getElementById('copyAccountsTitle').textContent='Copiar a otro perfil';
  var lead=document.querySelector('#copyAccountsDialog .copyLead');if(lead)lead.hidden=true;
  var others=otherProfiles(),cur=profileById(currentProfileId)||{};
  content.innerHTML='<div class="copyFlow">'+
    '<p class="small">Origen: perfil «'+esc(cur.name||'')+'», que no se modifica. El perfil de destino se respalda antes de cambiarlo y conserva lo que ya tiene. Todos los perfiles usan las mismas conexiones de Trakt, Simkl y MyAnimeList; Watchly se crea propio para cada perfil.</p>'+
    '<div class="copyStep" id="pcStep1"><div class="copyStepHead"><span class="copyNum">1</span><b>Elige el perfil de destino</b></div>'+
      '<div class="field"><label for="pcTarget">Perfil</label><select id="pcTarget">'+others.map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.name)+(p.hasPin?' 🔒':'')+(p.canManageAddons===false?NO_ADDON_PERM:'')+'</option>';}).join('')+'</select></div>'+
      '<div class="field" id="pcPinWrap" hidden><label for="pcPin">PIN del perfil</label><input id="pcPin" type="password" inputmode="numeric" autocomplete="off"></div></div>'+
    '<div class="copyStep" id="pcStep2"><div class="copyStepHead"><span class="copyNum">2</span><b>Elige qué complementos copiar</b></div>'+
      '<div class="actions"><button class="secondary" type="button" id="pcAll">Todos</button><button class="secondary" type="button" id="pcNone">Ninguno</button></div>'+
      '<div class="checks" id="pcList"><div class="small">Cargando tus complementos…</div></div>'+
      '<div class="actions"><button class="primary" type="button" id="pcPreview">Ver qué se copiará</button></div></div>'+
    '<div class="copyStep" id="pcStep3" aria-disabled="true"><div class="copyStepHead"><span class="copyNum">3</span><b>Copia</b></div><div id="pcPlan"></div></div>'+
    '<div id="pcStatus" class="small" role="status"></div></div>';
  if(!dialog.open)dialog.showModal();
  if(!others.length){content.innerHTML='<p>Esta cuenta no tiene otros perfiles de Stremio.</p>';return;}
  var sel=content.querySelector('#pcTarget'),pinWrap=content.querySelector('#pcPinWrap'),pin=content.querySelector('#pcPin');
  var syncPin=function(){var p=profileById(sel.value);pinWrap.hidden=!(p&&p.hasPin);pin.value=profilePins[sel.value]||'';};
  sel.addEventListener('change',syncPin);syncPin();
  pin.addEventListener('input',function(){profilePins[sel.value]=pin.value.trim();});
  var list=content.querySelector('#pcList');
  post('/api/connect',authPayload()).then(function(d){
    latestSourceFingerprint=d.sourceFingerprint||latestSourceFingerprint;
    list.innerHTML=(d.addons||[]).filter(function(a){return a.url;}).map(function(a,i){
      return '<div class="check"><input class="pcAddon" type="checkbox" checked id="pcA'+i+'" value="'+esc(a.url)+'"><label for="pcA'+i+'"><b>'+esc(a.name)+'</b><div class="small">'+esc(addonHost(a.url))+'</div></label></div>';
    }).join('');
  }).catch(function(e){list.innerHTML='<div class="small">No se pudo leer tus complementos: '+esc(e.message)+'</div>';});
  content.querySelector('#pcAll').addEventListener('click',function(){list.querySelectorAll('.pcAddon').forEach(function(x){x.checked=true;});});
  content.querySelector('#pcNone').addEventListener('click',function(){list.querySelectorAll('.pcAddon').forEach(function(x){x.checked=false;});});
  var status=content.querySelector('#pcStatus'),plan=content.querySelector('#pcPlan');
  content.querySelector('#pcPreview').addEventListener('click',async function(){
    var btn=this,target=profileById(sel.value);
    if(!target)return;
    if(target.hasPin&&!pin.value.trim()){pin.focus();status.textContent='Escribe el PIN del perfil.';return;}
    var boxes=Array.from(list.querySelectorAll('.pcAddon')),urls=boxes.filter(function(x){return x.checked;}).map(function(x){return x.value;});
    if(!urls.length){status.textContent='Marca al menos un complemento.';return;}
    var all=urls.length===boxes.length;
    setBusy(btn,true,'Respaldando…');status.textContent='';
    try{
      var pre=await profileTransfer('/api/transfer-preview',target,all?{}:{includeUrls:urls});
      if(pre.backupId)backupVaultAdd(pre.backupId);
      var keep=(pre.targetOnly||[]).map(function(a){return a.url;});
      content.querySelector('#pcStep1').classList.add('done');content.querySelector('#pcStep2').classList.add('done');
      content.querySelector('#pcStep3').setAttribute('aria-disabled','false');
      plan.innerHTML='<div class="small">Respaldo de «'+esc(target.name)+'»: '+esc(localBackupLabel(pre.backupLabel)||'guardado en este navegador')+'.</div>'+
        '<div class="small">Se copiarán '+urls.length+' complemento(s)'+(all?' (todos)':'')+'. «'+esc(target.name)+'» quedará con '+pre.count+' en total'+(keep.length?', incluidos '+keep.length+' que ya tenía':'')+'.</div>'+
        (pre.replaced&&pre.replaced.length?'<div class="small">Se reemplaza lo que ese perfil ya tenía de: '+esc(pre.replaced.join(', '))+'.</div>':'')+
        '<div class="actions"><button class="primary" type="button" id="pcApply">Copiar a «'+esc(target.name)+'»</button></div>';
      plan.querySelector('#pcApply').addEventListener('click',async function(){
        var ab=this;setBusy(ab,true,'Copiando…');
        try{
          var r=await profileTransfer('/api/transfer-apply',target,Object.assign({backupId:pre.backupId,keepTargetUrls:keep},all?{}:{includeUrls:urls}));
          content.querySelectorAll('.copyStep').forEach(function(x){x.hidden=true;});
          status.className='copyDone';
          status.textContent='✓ Listo. «'+target.name+'» quedó con '+r.total+' complementos'+(r.watchly==='own'?' y su propio Watchly':'')+'. Cierra y vuelve a abrir Stremio en ese perfil.';
          var fin=document.createElement('div');fin.className='actions';fin.style.marginTop='14px';
          var c=document.createElement('button');c.className='primary';c.type='button';c.textContent='Cerrar';
          c.addEventListener('click',function(){dialog.close();});
          var again=document.createElement('button');again.className='secondary';again.type='button';again.textContent='Copiar a otro perfil';
          again.addEventListener('click',function(){openProfileCopy();});
          fin.appendChild(c);if(otherProfiles().length>1)fin.appendChild(again);content.appendChild(fin);
        }catch(e){status.textContent='No se pudo copiar: '+e.message+lockedHint(target);setBusy(ab,false);}
      });
    }catch(e){status.textContent='No se pudo preparar la copia: '+e.message+lockedHint(target);}
    finally{setBusy(btn,false);}
  });
}
// ---- Copy what was watched to another Nuvio profile ----
// By account and target profile, only for this visit and never stored: what each copy added (to undo it)
// and, once it is confirmed, the names to show.
var watchedUndo={};
async function watchedRepeat(path,body,onStep){
  // The server moves a limited amount per request; repeat until nothing remains.
  var total=0,r;
  for(var i=0;i<12;i++){
    r=await post(path,body);
    var n=r.sent===undefined?r.removed:r.sent;total+=n;
    if(!r.remaining||!n)break;
    if(onStep)onStep(total);
  }
  return Object.assign({},r,{total:total});
}
function watchedList(r){
  return '<ul class="watchedList" tabindex="0" aria-label="Títulos">'+r.titles.map(function(t){
    var detail=t.episodes?(t.episodes===1?'1 episodio':t.episodes+' episodios'):t.season!==null&&t.season!==undefined?'T'+t.season+' E'+t.episode:'';
    return '<li><span class="watchedTitle" translate="no">'+esc(t.title)+'</span>'+(detail?' <span class="small">'+detail+'</span>':'')+'</li>';
  }).join('')+(r.moreTitles?'<li class="small">y '+r.moreTitles+' más</li>':'')+'</ul>';
}
function openWatchedCopy(){
  var dialog=document.getElementById('copyAccountsDialog'),content=document.getElementById('copyAccountsContent');
  document.getElementById('copyAccountsTitle').textContent='Copiar lo visto a otro perfil';
  var lead=document.querySelector('#copyAccountsDialog .copyLead');if(lead)lead.hidden=true;
  var current=document.getElementById('profileId').value;
  var profiles=Array.from(document.getElementById('profileId').options).map(function(o){return {id:o.value,name:o.textContent};});
  var nameOf=function(id){return (profiles.find(function(p){return p.id===String(id);})||{}).name||'';};
  var options=function(){return profiles.map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>';}).join('');};
  content.innerHTML='<div class="copyFlow">'+
    '<p class="small">Marca como vistas en un perfil las películas y episodios que ya viste en otro. Solo agrega lo que falta: no borra ni cambia nada de lo que ese perfil ya tenía.</p>'+
    '<div class="copyStep"><div class="field"><label for="wcSource">Copiar lo visto en</label><select id="wcSource">'+options()+'</select></div>'+
      '<div class="field"><label for="wcTarget">Agregarlo a</label><select id="wcTarget">'+options()+'</select></div>'+
      '<div class="actions"><button class="primary" type="button" id="wcPreview">Ver qué se copiará</button></div></div>'+
    '<div id="wcStatus" class="small" role="status"></div><div id="wcPlan"></div>'+
    '<p class="small">No incluye lo que está a medias en «Seguir viendo» ni la biblioteca. Si ese perfil toma el historial de Trakt, Simkl o MDBList, Nuvio mostrará el de ese servicio y no esta copia.</p></div>';
  if(!dialog.open)dialog.showModal();
  var source=content.querySelector('#wcSource'),target=content.querySelector('#wcTarget');
  var plan=content.querySelector('#wcPlan'),status=content.querySelector('#wcStatus'),btn=content.querySelector('#wcPreview');
  source.value=current;
  target.value=(profiles.find(function(p){return p.id!==current;})||{}).id||current;
  var body=function(extra){return Object.assign({},authPayload(),{sourceProfile:Number(source.value),targetProfile:Number(target.value)},extra||{});};
  var undoKey=function(id){return authPayload().email.toLowerCase()+'|'+id;};
  function lock(on){source.disabled=target.disabled=btn.disabled=on;}
  function undoButton(){
    var saved=watchedUndo[undoKey(target.value)];plan.textContent='';
    if(!saved)return;
    plan.innerHTML=(saved.titles.length?'<div class="copyStep"><div><b>Copiado a «'+esc(nameOf(target.value))+'»:</b></div>'+watchedList(saved)+
      '<div><b>Cómo verlo en Nuvio</b></div><div class="small">Cierra y vuelve a abrir Nuvio, entra a ese perfil y abre uno de estos títulos. Una película copiada muestra el botón «Marcar como no visto»; en una serie, los episodios copiados llevan ✓. Nuvio no tiene una lista con todo lo visto.</div></div>':'')+'<div class="actions"><button class="secondary" type="button" id="wcUndo">Deshacer esta copia</button></div><div class="small">Puedes deshacerla mientras no cierres ni recargues esta página.</div>';
    plan.querySelector('#wcUndo').addEventListener('click',async function(){
      var id=target.value;
      if(!confirm('¿Quitar de «'+nameOf(id)+'» lo que agregó esta copia? Lo demás no se toca.'))return;
      setBusy(this,true,'Deshaciendo…');lock(true);status.className='small';status.textContent='';
      try{
        var r=await watchedRepeat('/api/nuvio-watched-undo',body({items:watchedUndo[undoKey(id)].items}));
        delete watchedUndo[undoKey(id)];plan.textContent='';
        status.textContent='✓ Copia deshecha: se quitaron '+r.total+' de «'+nameOf(id)+'».'+(r.kept?' Se dejaron '+r.kept+' que cambiaron después o que Nuvio podría borrar con otros episodios.':'');
      }catch(e){status.textContent='No se pudo deshacer: '+e.message;setBusy(this,false);}
      finally{lock(false);}
    });
  }
  function changed(){status.className='small';status.textContent='';undoButton();}
  source.addEventListener('change',changed);target.addEventListener('change',changed);undoButton();
  btn.addEventListener('click',async function(){
    status.className='small';status.textContent='';plan.textContent='';
    if(source.value===target.value){status.textContent='Elige dos perfiles distintos.';return;}
    setBusy(btn,true,'Leyendo…');lock(true);
    try{
      var pre=await post('/api/nuvio-watched-preview',body()),to=target.value;
      if(!pre.missing.length){
        undoButton();
        status.textContent=pre.source?'«'+nameOf(to)+'» ya tiene todo lo visto en «'+nameOf(source.value)+'».':'«'+nameOf(source.value)+'» no tiene nada marcado como visto en Nuvio.';
        return;
      }
      plan.innerHTML='<div class="copyStep"><div>Se agregarán a «'+esc(nameOf(to))+'»:</div><div><b>Películas: '+pre.movies+' · Episodios y series: '+pre.episodes+'</b></div>'+watchedList(pre)+
        '<div class="actions"><button class="primary" type="button" id="wcApply">Copiar a «'+esc(nameOf(to))+'»</button></div></div>';
      plan.querySelector('#wcApply').addEventListener('click',async function(){
        setBusy(this,true,'Copiando…');lock(true);status.textContent='';
        // Kept before writing, so a copy that stops halfway can be undone too.
        var saved=watchedUndo[undoKey(to)]=watchedUndo[undoKey(to)]||{items:[],titles:[],moreTitles:0};
        saved.items=saved.items.concat(pre.missing);
        try{
          await watchedRepeat('/api/nuvio-watched-copy',body(),function(n){status.textContent='Copiados '+n+' de '+pre.missing.length+'…';});
          var after=await post('/api/nuvio-watched-preview',body());
          if(after.missing.length)throw new Error('Nuvio no guardó '+after.missing.length+' de '+pre.missing.length);
          saved.titles=pre.titles.concat(saved.titles);saved.moreTitles+=pre.moreTitles;
          undoButton();
          status.className='copyDone';
          status.textContent='✓ Listo. «'+nameOf(to)+'» quedó con '+after.target+' vistos.';
        }catch(e){undoButton();status.textContent='No se completó la copia: '+e.message+'.';}
        finally{lock(false);}
      });
    }catch(e){status.textContent='No se pudo leer lo visto: '+e.message;undoButton();}
    finally{setBusy(btn,false);lock(false);}
  });
}
// ---- Bring what was watched in Stremio into a Nuvio profile ----
// «box» is the optional block of the copy to Nuvio. Stremio is only read. What the copy added stays in this
// visit, to undo it; nothing is stored.
function stremioWatched(box,sourceAuth,targetAuth,targetName){
  var btn=box.querySelector('#swPreview'),status=box.querySelector('#swStatus'),plan=box.querySelector('#swPlan');
  function say(text,done){status.className=done?'copyDone':'small';status.textContent=text||'';}
  async function read(){
    var lib=await post('/api/stremio-watched-read',{source:sourceAuth}),items=lib.movies.slice(),unread=[];
    for(var i=0;i<lib.series.length;i+=20){
      say('Leyendo series: '+i+' de '+lib.series.length+'…');
      var r=await post('/api/stremio-watched-episodes',{series:lib.series.slice(i,i+20)});
      items=items.concat(r.rows);unread=unread.concat(r.unread);
    }
    return {items:items,unread:unread,skipped:lib.skipped};
  }
  function notes(lib){
    return (lib.unread.length?'<div class="small">'+esc('No se pudo leer lo visto de '+lib.unread.length+' series: '+lib.unread.slice(0,8).join(', ')+(lib.unread.length>8?'…':'')+'.')+'</div>':'')+
      (lib.skipped?'<div class="small">'+esc(lib.skipped+' títulos de Stremio no tienen un identificador que Nuvio reconozca y no se pasan.')+'</div>':'');
  }
  function undoButton(to,name,added,titles){
    plan.innerHTML=(titles?'<div class="copyStep"><div><b>Copiado a «'+esc(name)+'»:</b></div>'+watchedList(titles)+
      '<div><b>Cómo verlo en Nuvio</b></div><div class="small">Cierra y vuelve a abrir Nuvio, entra a ese perfil y abre uno de estos títulos. Una película copiada muestra el botón «Marcar como no visto»; en una serie, los episodios copiados llevan ✓. Nuvio no tiene una lista con todo lo visto.</div></div>':'')+
      '<div class="actions"><button class="secondary" type="button" id="swUndo">Deshacer esta copia</button></div><div class="small">Puedes deshacerla mientras no cierres ni recargues esta página.</div>';
    plan.querySelector('#swUndo').addEventListener('click',async function(){
      if(!confirm('¿Quitar de «'+name+'» lo que agregó esta copia? Lo demás no se toca.'))return;
      setBusy(this,true,'Deshaciendo…');btn.disabled=true;say('');
      try{
        var r=await watchedRepeat('/api/nuvio-watched-undo',Object.assign({},to,{targetProfile:to.profileId,items:added}));
        plan.textContent='';
        say('✓ Copia deshecha: se quitaron '+r.total+' de «'+name+'».'+(r.kept?' Se dejaron '+r.kept+' que cambiaron después o que Nuvio podría borrar con otros episodios.':''));
      }catch(e){say('No se pudo deshacer: '+e.message);setBusy(this,false);}
      finally{btn.disabled=false;}
    });
  }
  btn.addEventListener('click',async function(){
    say('');plan.textContent='';setBusy(btn,true,'Leyendo…');
    try{
      var to=targetAuth(),name=targetName(),lib=await read();
      if(!lib.items.length){plan.innerHTML=notes(lib);say('Esta cuenta de Stremio no tiene nada marcado como visto que se pueda pasar.');return;}
      var pre=await post('/api/stremio-watched-preview',{target:to,items:lib.items});
      say('');
      if(!pre.missing.length){plan.innerHTML=notes(lib);say('«'+name+'» ya tiene todo lo visto en «Stremio».');return;}
      plan.innerHTML='<div class="copyStep"><div>Se agregarán a «'+esc(name)+'»:</div><div><b>Películas: '+pre.movies+' · Episodios y series: '+pre.episodes+'</b></div>'+watchedList(pre)+notes(lib)+
        '<div class="actions"><button class="primary" type="button" id="swApply">Copiar a «'+esc(name)+'»</button></div></div>';
      plan.querySelector('#swApply').addEventListener('click',async function(){
        setBusy(this,true,'Copiando…');btn.disabled=true;say('');
        try{
          await watchedRepeat('/api/stremio-watched-copy',{target:to,items:lib.items},function(n){say('Copiados '+n+' de '+pre.missing.length+'…');});
          var after=await post('/api/stremio-watched-preview',{target:to,items:lib.items});
          if(after.missing.length)throw new Error('Nuvio no guardó '+after.missing.length+' de '+pre.missing.length);
          undoButton(to,name,pre.missing,pre);
          say('✓ Listo. «'+name+'» quedó con '+after.target+' vistos.',true);
        }catch(e){undoButton(to,name,pre.missing,null);say('No se completó la copia: '+e.message+'.');}
        finally{btn.disabled=false;}
      });
    }catch(e){say('No se pudo leer lo visto: '+e.message);}
    finally{setBusy(btn,false);}
  });
}
// From the tools screen: only the watched history, without copying add-ons.
function openStremioWatched(){
  var dialog=document.getElementById('copyAccountsDialog'),content=document.getElementById('copyAccountsContent');
  document.getElementById('copyAccountsTitle').textContent='Pasar lo visto a Nuvio';
  var lead=document.querySelector('#copyAccountsDialog .copyLead');if(lead)lead.hidden=true;
  content.textContent='';
  offerSecondPlatform(authPayload(),latestSourceFingerprint,content,{watchedOnly:true});
  if(!dialog.open)dialog.showModal();
}
function openCopyAccounts(){
  var dialog=document.getElementById('copyAccountsDialog');
  var content=document.getElementById('copyAccountsContent');
  document.getElementById('copyAccountsTitle').textContent='Usar en Stremio y Nuvio';
  var lead=document.querySelector('#copyAccountsDialog .copyLead');if(lead)lead.hidden=false;
  content.textContent='';
  if(!connected||!latestSourceFingerprint){
    content.innerHTML='<div class="note"><b>Primero elige el origen.</b><p class="small">En el paso 1 conecta la cuenta de Stremio o Nuvio cuya configuración quieres copiar. Después vuelve aquí: el wizard detectará automáticamente el sentido de la copia y te pedirá la cuenta de destino.</p></div>';
  }else{
    offerSecondPlatform(authPayload(),latestSourceFingerprint,content);
  }
  if(!dialog.open)dialog.showModal();
}
function offerSecondPlatform(sourceAuth, sourceFingerprint, container, options) {
  var watchedOnly=!!(options&&options.watchedOnly);
  // The source may have changed on this same page (order, removed or updated add-ons): each review starts from what it has now.
  async function readSource(){
    var now=await post('/api/connect',sourceAuth);
    sourceFingerprint=now.sourceFingerprint||sourceFingerprint;
  }
  var sourceName=sourceAuth.platform==='nuvio'?'Nuvio':'Stremio';
  var targetPlatform=sourceAuth.platform==='nuvio'?'stremio':'nuvio';
  var targetName=targetPlatform==='nuvio'?'Nuvio':'Stremio';
  var box=container||document.getElementById('copyAccountsContent');
  var panel=document.createElement('div');
  panel.style.marginTop='18px';
  // Redesign 2026-12-02 (author's request: it wasn't clear what to do or which button to press): three numbered steps,
  // one main button at a time and, when finished, «Listo» with a close button.
  panel.className='copyFlow'+(watchedOnly?' watchedOnly':'');
  panel.innerHTML=(watchedOnly?'<p class="small">Entra a la cuenta de Nuvio y elige el perfil. Los complementos de ese perfil no se tocan.</p>':
    '<h3>Copiar a '+targetName+'</h3>'+
    '<p class="small">'+sourceName+' no se modifica. Antes de cambiar '+targetName+', el wizard la respalda.'+
      (targetPlatform==='nuvio'?' Cinemeta y Streailer no se copian porque Nuvio no los usa; AIOStreams y el resto quedan iguales.':' Se conservan Cinemeta y Streailer si ya estaban en Stremio.')+'</p>')+
    '<div id="transferForm">'+
      '<div class="copyStep" id="copyStep1"><div class="copyStepHead"><span class="copyNum">1</span><b>Entra a tu cuenta de '+targetName+'</b></div>'+
        '<div class="row"><div class="field"><label for="transferEmail">Correo de '+targetName+'</label><input id="transferEmail" type="email" autocomplete="username"></div>'+
        '<div class="field"><label for="transferPassword">Contraseña de '+targetName+'</label><input id="transferPassword" type="password" autocomplete="current-password"></div></div>'+
        (targetPlatform==='nuvio'?'<div class="field" id="transferProfileField" hidden><label for="transferProfile">Perfil de Nuvio donde copiar</label><select id="transferProfile"></select></div>':'')+
        '<div class="actions"><button class="primary" type="button" id="transferConnect">Entrar a '+targetName+'</button></div></div>'+
      '<div class="copyStep" id="copyStep2" aria-disabled="true"><div class="copyStepHead"><span class="copyNum">2</span><b>Revisa qué se copiará</b></div>'+
        '<div class="actions"><button class="primary" type="button" id="transferPreview" disabled>Ver qué se copiará</button>'+
        '<button class="linkButton" type="button" id="transferCheck" disabled>¿Ya lo copiaste antes? Comprobar si '+targetName+' está igual</button></div></div>'+
      '<div class="copyStep" id="copyStep3" aria-disabled="true"><div class="copyStepHead"><span class="copyNum">3</span><b>Copia la configuración</b></div>'+
        '<div id="transferPlan" hidden></div></div>'+
      '<div id="transferStatus" class="small" role="status" style="margin-top:12px"></div></div>'+
    (targetPlatform==='nuvio'?'<div class="copyStep" id="copyWatched" hidden><div class="copyStepHead"><b>Lo que ya viste en Stremio'+(watchedOnly?'':' (opcional)')+'</b></div>'+
      '<p class="small">Marca como vistas en ese perfil de Nuvio las películas y episodios que ya viste en Stremio. Solo agrega lo que falta: no borra nada en Nuvio y Stremio no se modifica.</p>'+
      '<div class="actions"><button class="secondary" type="button" id="swPreview">Ver qué se pasará</button></div>'+
      '<div id="swStatus" class="small" role="status"></div><div id="swPlan"></div>'+
      '<p class="small">No incluye lo que está a medias en «Seguir viendo» ni la biblioteca. Si ese perfil toma el historial de Trakt, Simkl o MDBList, Nuvio mostrará el de ese servicio y no esta copia.</p></div>':'');
  box.appendChild(panel);
  var form=panel.querySelector('#transferForm'),status=panel.querySelector('#transferStatus');
  var connect=panel.querySelector('#transferConnect'),preview=panel.querySelector('#transferPreview'),check=panel.querySelector('#transferCheck');
  var plan=panel.querySelector('#transferPlan'), connectedTarget=null, transferBackup='', targetToken='';
  var watchedBox=panel.querySelector('#copyWatched');
  if(watchedBox)stremioWatched(watchedBox,sourceAuth,function(){return Object.assign(targetAuth(),{nuvioToken:targetToken});},function(){
    var select=panel.querySelector('#transferProfile'),option=select&&select.options[select.selectedIndex];
    return option?option.textContent:'Nuvio';
  });
  function stepState(n,state){var el=panel.querySelector('#copyStep'+n);if(!el)return;el.classList.toggle('done',state==='done');el.setAttribute('aria-disabled',state==='off'?'true':'false');}
  function reveal(el){try{el.scrollIntoView({behavior:'smooth',block:'nearest'});}catch(_){}}
  function targetAuth(){
    return {platform:targetPlatform,
      email:panel.querySelector('#transferEmail').value.trim(),
      password:panel.querySelector('#transferPassword').value,
      authKey:'',
      profileId:targetPlatform==='nuvio'?Number(panel.querySelector('#transferProfile')?.value||0):0};
  }
  form.addEventListener('input',function(e){if(plan.contains(e.target))return;connectedTarget=null;transferBackup='';targetToken='';if(watchedBox)watchedBox.hidden=true;preview.disabled=true;check.disabled=true;plan.hidden=true;stepState(1,'on');stepState(2,'off');stepState(3,'off');connect.className='primary';});
  form.addEventListener('change',function(e){if(plan.contains(e.target))return;transferBackup='';plan.hidden=true;});
  connect.addEventListener('click',async function(){
    var auth=targetAuth();
    if(!hasAuth(auth)){status.textContent='Ingresa el acceso de '+targetName+'.';return;}
    setBusy(connect,true,'Conectando…');
    try{
      var result=await post('/api/connect',auth);
      if(targetPlatform==='nuvio'){
        var select=panel.querySelector('#transferProfile');
        select.textContent='';
        (result.profiles||[]).forEach(function(p){
          var option=document.createElement('option');
          option.value=p.profile_index;
          option.textContent=p.name||p.profile_name||('Perfil '+p.profile_index);
          if(Number(p.profile_index)===Number(result.profileId))option.selected=true;
          select.appendChild(option);
        });
        panel.querySelector('#transferProfileField').hidden=false;
        targetToken=result.nuvioToken||'';watchedBox.hidden=false;
      }
      connectedTarget=targetAuth();
      preview.disabled=false;check.disabled=false;
      stepState(1,'done');stepState(2,'on');connect.className='secondary';
      status.textContent=watchedOnly?'✓ Entraste a Nuvio. Elige el perfil y pulsa «Ver qué se pasará».':'✓ Entraste a '+targetName+'. Sigue con el paso 2: «Ver qué se copiará».';
      reveal(watchedOnly?watchedBox:panel.querySelector('#copyStep2'));
    }catch(error){status.textContent='No se pudo conectar: '+error.message;}
    finally{setBusy(connect,false);}
  });
  check.addEventListener('click',async function(){
    if(!connectedTarget)return;
    setBusy(check,true,'Comprobando…');
    try {
      await readSource();
      var result=await post('/api/transfer-check',{source:sourceAuth,sourceFingerprint:sourceFingerprint,target:targetAuth()});
      status.textContent=result.matches&&result.sameAio
        ? 'Verificado: '+targetName+' ya tiene los '+result.actualCount+' complementos esperados y usa el mismo AIOStreams.'
        : 'Aún no coincide: '+targetName+' tiene '+result.actualCount+' complementos; se esperan '+result.proposedCount+'. Puedes respaldar y revisar antes de aplicar.';
    } catch(error){status.textContent='No se pudo comprobar: '+error.message;}
    finally{setBusy(check,false);}
  });
  preview.addEventListener('click',async function(){
    if(!connectedTarget)return;
    var target=targetAuth();
    setBusy(preview,true,'Respaldando…');
    try{
      await readSource();
      var result=await post('/api/transfer-preview',{source:sourceAuth,sourceFingerprint:sourceFingerprint,target:target});
      transferBackup=result.backupId;
      plan.hidden=false;stepState(2,'done');stepState(3,'on');
      var tmdbForm=document.getElementById('tmdbMode').value==='personal'?document.getElementById('tmdbKey').value.trim():'';
      var extras=(result.targetOnly||[]);
      plan.innerHTML='<div class="note"><b>Respaldo de '+targetName+' creado y verificado.</b><p>Al aplicar, '+targetName+' reemplazará su lista actual ('+
        result.previous.length+' complementos) por '+result.count+
        ' complementos copiados desde '+sourceName+'. Se reutilizará exactamente la misma instancia de AIOStreams.</p>'+
        '<p class="small">'+sourceName+' no se modificará.</p>'+
        (extras.length?'<div class="transferExtras"><b>Complementos que sólo tiene '+targetName+'</b><div class="small">Por defecto se quitan para que '+targetName+' quede igual a '+sourceName+'. Marca los que quieras conservar.</div><div class="checks">'+
          extras.map(function(a,i){return '<div class="check"><input class="keepTarget" type="checkbox" id="keepT'+i+'" value="'+esc(a.url)+'"><label for="keepT'+i+'"><b>'+esc(a.name)+'</b></label></div>';}).join('')+'</div></div>':'')+
        (targetPlatform==='nuvio'?'<div class="transferExtras"><b>Extras de Nuvio (opcional)</b><div class="checks">'+
          '<div class="check"><input id="transferCollections" type="checkbox" checked><label for="transferCollections"><b>Colecciones de inicio</b><div class="small">Filas Ver ahora, Géneros, Décadas, Temáticas e Internacional. Reemplaza las colecciones actuales del perfil; quedan en el respaldo.</div></label></div>'+
          (tmdbForm?'<div class="check"><input id="transferFranchises" type="checkbox" checked><label for="transferFranchises"><b>Franquicias</b><div class="small">Fila con sagas como Star Wars o Marvel, usando tu clave de TMDB.</div></label></div>':'')+
          '</div></div>':'')+
        '<button class="primary" type="button" id="transferApply">Copiar a '+targetName+'</button></div>';
      status.textContent='';
      reveal(plan);
      plan.querySelector('#transferApply').addEventListener('click',async function(){
        if(!confirm('¿Copiar la configuración de '+sourceName+' a '+targetName+'? Se reemplazará la lista de '+targetName+'; su respaldo ya está guardado y '+sourceName+' no se modificará.'))return;
        var button=this;
        setBusy(button,true,'Instalando…');
        try{
          var applied=await post('/api/transfer-apply',{source:sourceAuth,sourceFingerprint:sourceFingerprint,
            target:targetAuth(),backupId:transferBackup,
            keepTargetUrls:Array.from(plan.querySelectorAll('.keepTarget:checked')).map(function(x){return x.value;}),
            includeCollections:!!(plan.querySelector('#transferCollections')&&plan.querySelector('#transferCollections').checked),
            includeFranchises:!!(plan.querySelector('#transferFranchises')&&plan.querySelector('#transferFranchises').checked),
            tmdbKey:tmdbForm,
            language:document.getElementById('language').value});
          form.querySelectorAll('.copyStep').forEach(function(x){x.hidden=true;});
          plan.hidden=true;
          status.className='copyDone';
          status.textContent='✓ Listo. Copia completada: '+sourceName+' → '+targetName+'. '+targetName+' tiene '+applied.total+
            ' complementos verificados y utiliza el mismo AIOStreams. '+sourceName+' quedó intacto. Respaldo de '+targetName+': '+(localBackupLabel(applied.backupLabel)||'guardado en este navegador')+'.';
          if(applied.collections&&!applied.collections.applied){
            var collectionsWarn=document.createElement('div');collectionsWarn.className='small';
            collectionsWarn.textContent='⚠ Las colecciones de inicio de Nuvio no se cambiaron: '+applied.collections.error+'.';
            panel.appendChild(collectionsWarn);
          }
          else if(applied.collections){
            var collectionsNote=document.createElement('div');collectionsNote.className='small';
            collectionsNote.textContent='También se agregaron las colecciones de inicio de Nuvio.';
            panel.appendChild(collectionsNote);
          }
          var download=document.createElement('button');
          download.className='secondary';
          download.type='button';
          download.style.marginTop='10px';
          download.textContent='Descargar lista de '+targetName;
          download.addEventListener('click',function(){downloadJsonFile(targetName+'-complementos.json',applied.addons);});
          var finish=document.createElement('div');finish.className='actions';finish.style.marginTop='14px';
          var closeBtn=document.createElement('button');closeBtn.className='primary';closeBtn.type='button';closeBtn.textContent='Cerrar';
          closeBtn.addEventListener('click',function(){var d=document.getElementById('copyAccountsDialog');if(d&&d.open)d.close();});
          download.style.marginTop='0';finish.appendChild(closeBtn);finish.appendChild(download);panel.appendChild(finish);
          reveal(finish);
        }catch(error){status.textContent='No se completó la instalación en '+targetName+': '+error.message;}
        finally{setBusy(button,false);}
      });
    }catch(error){status.textContent='No se pudo preparar '+targetName+' para recibir la copia: '+error.message;}
    finally{setBusy(preview,false);}
  });
}
function isQuickMode(){return document.body.classList.contains('quickMode');}
// Quick install promises the recommended values for everything it does not ask: what was chosen before in
// «Paso a paso» is set aside and comes back on leaving. Language, Debrid and keys are not touched.
var QUICK_CHECKS=['kids','anime','no4k','cachedOnly','removeWatchHub','trailers','subtitles','openSubtitles','subSync','subMaker','stores','watchly',
  'nuvioCollections','nuvioPinCollections','nuvioSettings','nuvioInstantDebrid'];
function quickInputs(){
  return QUICK_CHECKS.map(function(id){return document.getElementById(id);}).concat(Array.from(document.querySelectorAll('.standaloneAddon,.catalogGroup'))).filter(Boolean);
}
// In free mode the Debrid-only boxes are off and remember their value for later: that is the one to read and set.
function choiceOf(el){return el.dataset.freePrevious===undefined?el.checked:el.dataset.freePrevious==='1';}
function setChoice(el,on){
  if(el.dataset.freePrevious!==undefined)el.dataset.freePrevious=on?'1':'0';
  else if(!el.disabled)el.checked=on;
}
function syncQuickChoices(){
  ['subtitles','subMaker'].forEach(function(id){document.getElementById(id).dispatchEvent(new Event('change'));});
  syncCatalogGroupsHint();
  if(typeof renderFormatPreview==='function')renderFormatPreview();
}
function useRecommended(){
  var selects=['resultFormat','maxSizeGb'].map(function(id){return document.getElementById(id);});
  quickChoicesSaved={profile:buildWizardProfile(),preset:document.getElementById('startPreset').value,checks:quickInputs().map(function(el){return [el,choiceOf(el)];}),
    selects:selects.map(function(el){return [el,el.value];}),order:catalogOrderState(),orderBefore:catalogOrderBeforeKeep,keep:keepHomeOrder};
  keepHomeOrder=false;catalogOrderBeforeKeep=null;
  applyPreset('recommended');applyCatalogOrder(null);
  quickInputs().forEach(function(el){if(!el.classList.contains('catalogGroup'))setChoice(el,el.defaultChecked);});
  selects.forEach(function(el){var d=Array.from(el.options).find(function(o){return o.defaultSelected;});if(d)el.value=d.value;});
  syncQuickChoices();
}
function bringBackChoices(){
  var s=quickChoicesSaved;quickChoicesSaved=null;if(!s)return;
  if(s.preset==='http'||s.preset==='nostreams'){document.getElementById('debridMode').value='free';syncDebridMode(true);}
  s.checks.forEach(function(x){setChoice(x[0],x[1]);});
  s.selects.forEach(function(x){x[0].value=x[1];});
  markPreset(s.preset);
  keepHomeOrder=s.keep;catalogOrderBeforeKeep=s.orderBefore;applyCatalogOrder(s.order);
  syncQuickChoices();
}
function setQuickMode(on){
  if(on===isQuickMode())return;
  document.body.classList.toggle('quickMode',on);
  if(on){quickModeSaved=document.body.classList.contains('simpleMode')?'simple':'custom';setWizardMode('simple',false);useRecommended();}
  else{bringBackChoices();if(quickModeSaved)setWizardMode(quickModeSaved,false);quickModeSaved=null;}
  applyPages();syncFloatingNext();
}
async function leaveAccountStep(btn){
  if(!connected)return;
  if(!backupReady&&autoBackupPromise){setBusy(btn,true,'Terminando el respaldo…');try{await autoBackupPromise;}finally{setBusy(btn,false);}}
  if(backupReady){advanceWizardStep(3);return;}
  // If the automatic backup failed, step 2 shows the reason and the retry button.
  advanceWizardStep(2);
}
// Review my setup: detects down or retired addons and lets the user remove them with a backup.
// ---- Extended «Revisar y actualizar» (2026-12-02): is everything working? ----
function reviewLine(mark,html){return '<div class="reviewLine">'+mark+' '+html+'</div>';}
function reviewDate(iso){
  var dt=new Date(iso);if(!isFinite(dt))return '';
  return dt.toLocaleDateString(document.documentElement.lang==='en'?'en-US':'es-CL',{day:'numeric',month:'short',year:'numeric'});
}
function reviewDiagnosticsHtml(d){
  var h='<div class="reviewDiag"><h3>¿Está todo funcionando?</h3>';
  h+='<div class="reviewBlock"><b>Prueba con una película</b><div id="reviewTest" class="small">Buscando una película conocida en tu configuración… (puede tardar hasta medio minuto)</div></div>';
  if(d.watchly&&d.watchly.installed){
    var w=d.watchly.status,wl;
    if(w==='ok')wl=reviewLine('✓','Watchly funciona: sus recomendaciones cargan.');
    else if(w==='auth')wl=reviewLine('✗','Watchly perdió el acceso a tu historial: sus filas salen con error 401.');
    else if(w==='nocatalogs')wl=reviewLine('✗','Watchly está instalado pero sin filas: no aparece en el inicio. Reconéctalo para recuperarlas.');
    else if(w==='empty')wl=reviewLine('ⓘ','Watchly responde, pero su primera fila vino vacía. Si sigue así, reconéctalo.');
    else wl=reviewLine('⚠','Watchly no respondió ahora. Si sus filas fallan en la app, reconéctalo.');
    h+='<div class="reviewBlock" id="watchlyBlock"><b>Watchly (recomendaciones)</b><div class="small" id="watchlyState">'+wl+'</div>'+
      (w!=='ok'?'<div class="actions"><button class="'+(w==='auth'||w==='nocatalogs'?'primary':'secondary')+'" type="button" id="watchlyReconnectBtn">Reconectar Watchly (con respaldo)</button></div>':'')+'</div>';
  }
  h+='<div class="reviewBlock"><b>Tus claves y conexiones</b><div id="reviewKeys" class="small"></div></div>';
  if(d.duplicates&&d.duplicates.length){
    h+='<div class="reviewBlock" id="dupBlock"><b>Complementos repetidos</b><div class="small">Están instalados más de una vez. Se conserva la primera copia de cada uno.</div>'+
      '<div class="checks" style="margin-top:6px">'+d.duplicates.map(function(x,i){
        return '<div class="check"><input class="dupAddon" type="checkbox" checked id="dupA'+i+'" value="'+esc(x.id)+'"><label for="dupA'+i+'"><b>'+esc(x.name)+'</b><div class="small">'+x.count+' copias</div></label></div>';
      }).join('')+'</div><div class="actions"><button class="primary" type="button" id="removeDupBtn">Quitar las copias repetidas (con respaldo)</button></div></div>';
  }
  if(d.hasAioMetadata){
    h+='<div class="reviewBlock" id="metaBlock"><b>AIOMetadata: actualizar</b><div class="small">Vuelve a crear AIOMetadata con lo que tienes elegido en el wizard (idioma, catálogos, Trakt, Simkl, MyAnimeList y su seguimiento) y lo cambia en el mismo lugar. No toca AIOStreams ni el resto.</div>'+
      '<div class="small" id="metaSummary" style="margin-top:6px"></div>'+
      '<div class="actions"><button class="secondary" type="button" id="metaUpdateBtn">Actualizar AIOMetadata (con respaldo)</button></div><div class="small" id="metaResult"></div></div>';
  }
  if(d.platform!=='nuvio')h+='<div class="reviewBlock"><b>¿Usas también Nuvio?</b><div class="small">Comprueba si Nuvio tiene los mismos complementos que Stremio.</div><div class="actions"><button class="linkButton" type="button" id="reviewNuvioBtn">Comparar con Nuvio →</button></div></div>';
  return h+'</div>';
}
function reviewKeyFields(){
  var list=Array.from(document.querySelectorAll('.debrid')).map(function(row){var sv=row.querySelector('.service').value;return [row.querySelector('.key'),sv,serviceNames[sv]||sv];});
  [['traktTokenKey','trakttoken','Trakt'],['simklTokenKey','simkltoken','Simkl'],['malTokenKey','maltoken','MyAnimeList'],['tmdbKey','tmdb','TMDB (clave)'],['tmdbToken','tmdbtoken','TMDB (token)'],
   ['mdblistKey','mdblist','MDBList'],['geminiKey','gemini','Gemini'],['subdlKey','subdl','SubDL'],['subsourceKey','subsource','SubSource'],['debridioKey','debridio','Debridio'],['rpdbKey','rpdb','RPDB'],['tvdbKey','tvdb','TVDB']]
    .forEach(function(x){list.push([document.getElementById(x[0]),x[1],x[2]]);});
  return list.filter(function(x){
    if(!x[0]||!x[0].value.trim())return false;
    if(['tvdb','rpdb'].indexOf(x[1])>=0&&document.getElementById(x[1]+'Mode')&&document.getElementById(x[1]+'Mode').value!=='personal')return false;
    if(x[1]==='easynews'&&!x[0].closest('.debrid').querySelector('.secret').value)return false;
    return true;
  });
}
async function reviewKeys(){
  var box=document.getElementById('reviewKeys');if(!box)return;
  var fields=reviewKeyFields();
  if(!fields.length){box.innerHTML=reviewLine('ⓘ','No hay claves guardadas en este navegador para revisar. Si marcas «Recordar mis claves» al configurar, aquí verás si alguna dejó de servir y cuándo vence tu Debrid.');return;}
  box.textContent='Comprobando '+fields.length+' claves…';
  var rows=[];
  for(var i=0;i<fields.length;i++){
    var f=fields[i],r;
    try{r=await validateKeyInput(f[0],f[1]);if(r==='unknown'){await new Promise(function(ok){setTimeout(ok,4000);});f[0].dataset.checkedValue='';r=await validateKeyInput(f[0],f[1]);}}catch(_){r='unknown';}
    var exp=f[0].dataset.keyExpires,name=esc(f[2]),line;
    if(r==='valid'&&exp){
      var days=Math.ceil((new Date(exp)-Date.now())/86400000),date=esc(reviewDate(exp));
      line=days<0?reviewLine('✗',name+': la suscripción venció el '+date+'.')
        :days<=7?reviewLine('⚠',name+' funciona, pero la suscripción vence el '+date+' (en '+days+' días).')
        :reviewLine('✓',name+' funciona · vence el '+date+' ('+days+' días).');
    }else if(r==='valid')line=reviewLine('✓',name+' funciona.');
    else if(r==='invalid')line=reviewLine('✗',name+': dejó de funcionar. Cámbiala en «Paso a paso» y vuelve a aplicar.');
    else line=reviewLine('⚠',name+': no se pudo comprobar ahora.');
    rows.push(line);
    box.innerHTML=rows.join('')+(i<fields.length-1?'<div>Comprobando…</div>':'');
    await new Promise(function(ok){setTimeout(ok,250);});
  }
}
async function reviewTest(){
  var box=document.getElementById('reviewTest');if(!box)return;
  try{
    var d=await postRaw('/api/test-setup',authPayload()),a=d.aio||{},s=d.subtitles||{},h='';
    if(!a.found)h+=reviewLine('ⓘ','No hay AIOStreams entre tus complementos.');
    else if(!a.ok)h+=reviewLine('⚠',a.reason==='timeout'?'AIOStreams tardó demasiado en responder. Prueba de nuevo en un minuto.':'AIOStreams no respondió a la prueba.');
    else if(a.count>0)h+=reviewLine('✓','AIOStreams encontró '+a.count+' fuentes para «'+esc(d.title)+'» en '+Math.max(1,Math.round(a.ms/1000))+' s.');
    else h+=reviewLine('✗','AIOStreams respondió sin fuentes para «'+esc(d.title)+'». Revisa tu clave Debrid (abajo) o que tu suscripción siga activa.');
    if(s.found){
      if(!s.ok)h+=reviewLine('ⓘ','Subtítulos: '+esc(s.name)+' no respondió a la prueba.');
      else if(s.count>0)h+=reviewLine('✓','Subtítulos: '+esc(s.name)+' encontró '+s.count+(s.langs&&s.langs.length?' ('+esc(s.langs.join(', '))+')':'')+'.');
      else h+=reviewLine('ⓘ','Subtítulos: '+esc(s.name)+' respondió sin resultados para esta película.');
    }
    box.innerHTML=h;
  }catch(e){box.textContent='No se pudo hacer la prueba ahora: '+e.message;}
}
function metaSummary(){
  var el=document.getElementById('metaSummary');if(!el)return;
  var on=function(id){var x=document.getElementById(id);return !!(x&&x.value.trim());};
  var chk=function(id){var x=document.getElementById(id);return !!(x&&x.checked);};
  var parts=[];
  parts.push(on('traktTokenKey')?'Trakt conectado':'sin Trakt');
  parts.push(on('simklTokenKey')?'Simkl conectado'+(chk('simklTrack')?', con seguimiento':''):'sin Simkl');
  parts.push(on('malTokenKey')?'MyAnimeList conectado'+(chk('malTrack')?', con seguimiento':''):'sin MyAnimeList');
  el.textContent='Se aplicará: '+parts.join(' · ')+'. Para cambiarlo, ajústalo en «Paso a paso» → Seguimiento y vuelve aquí.';
}
function setupReviewDiagnostics(d){
  reviewTest();
  reviewKeys();
  metaSummary();
  var wb=document.getElementById('watchlyReconnectBtn');
  if(wb)wb.addEventListener('click',async function(){
    setBusy(wb,true,'Reconectando…');
    try{
      var r=await post('/api/watchly-reconnect',collect());
      if(r.backupId)backupVaultAdd(r.backupId);
      var st=r.watchly&&r.watchly.status;
      if(st==='auth'){
        document.getElementById('watchlyState').innerHTML=reviewLine('✗','Watchly se volvió a conectar, pero sigue sin acceso a tu historial. Inténtalo de nuevo en unos minutos.');
        setBusy(wb,false);return;
      }
      document.getElementById('watchlyState').innerHTML=st==='ok'?reviewLine('✓','Watchly reconectado: sus recomendaciones ya cargan. Cierra y vuelve a abrir '+esc(platformName())+'.')
        :reviewLine('✓','Watchly reconectado. Sus filas pueden tardar unos minutos en llenarse; cierra y vuelve a abrir '+esc(platformName())+'.');
      wb.remove();
    }catch(e){alert('No se pudo reconectar Watchly: '+e.message);setBusy(wb,false);}
  });
  var db=document.getElementById('removeDupBtn');
  if(db)db.addEventListener('click',async function(){
    var ids=Array.from(document.querySelectorAll('.dupAddon:checked')).map(function(x){return x.value;});
    if(!ids.length){alert('Marca al menos uno.');return;}
    setBusy(db,true,'Quitando…');
    try{
      var r=await post('/api/remove-duplicates',Object.assign({},authPayload(),{ids:ids,sourceFingerprint:d.sourceFingerprint}));
      if(r.backupId)backupVaultAdd(r.backupId);
      document.getElementById('dupBlock').innerHTML='<b>Complementos repetidos</b>'+reviewLine('✓',(r.removed===1?'Se quitó 1 copia repetida':'Se quitaron '+r.removed+' copias repetidas')+'. Tu cuenta queda con '+r.total+' complementos. Respaldo: '+esc(localBackupLabel(r.backupLabel)||'guardado en este navegador')+'.');
    }catch(e){alert('No se pudieron quitar: '+e.message);setBusy(db,false);}
  });
  var mb=document.getElementById('metaUpdateBtn');
  if(mb)mb.addEventListener('click',async function(){
    if(catalogRowsBlocked())return;
    var tmdbBad=['tmdbKey','traktTokenKey','simklTokenKey','malTokenKey'].some(function(id){var x=document.getElementById(id);return x&&x.value.trim()&&x.dataset.keyCheck==='invalid';});
    if(tmdbBad){alert('Una de las claves que usa AIOMetadata está marcada con ✗ arriba. Corrígela antes de actualizar.');return;}
    if(!confirm('¿Actualizar AIOMetadata? Se crea uno nuevo con lo elegido y reemplaza al actual. Antes se guarda un respaldo.'))return;
    setBusy(mb,true,'Actualizando…');
    var res=document.getElementById('metaResult');
    try{
      var r=await post('/api/aiometadata-update',collect());
      if(r.backupId)backupVaultAdd(r.backupId);
      var t=r.tracking||{},tr=[t.simkl?'Simkl':'',t.mal?'MyAnimeList':''].filter(Boolean);
      res.innerHTML=reviewLine('✓','AIOMetadata actualizado'+(tr.length?'; el seguimiento en '+esc(tr.join(' y '))+' quedó activo':'')+'. Cierra y vuelve a abrir '+esc(platformName())+'. Respaldo: '+esc(localBackupLabel(r.backupLabel)||'guardado en este navegador')+'.');
      mb.remove();
    }catch(e){res.innerHTML=reviewLine('✗','No se pudo actualizar AIOMetadata: '+esc(e.message));setBusy(mb,false);}
  });
  var nb=document.getElementById('reviewNuvioBtn');
  if(nb)nb.addEventListener('click',function(){openCopyAccounts();});
}
