// Mandrake · base functions: wizard steps, remembered account, form, session, profiles, keys and service status.
// Only declares functions: state and events live in app.js, which loads after these files.
function siteTitle(){return document.documentElement.lang==='en'?'Stremio & Nuvio setup wizard, free | Mandrake':'Configura Stremio y Nuvio paso a paso, gratis | Mandrake';}
function syncDocumentTitle(){document.title=siteTitle();}
function showWizardStep(step){
  step=Number(step);
  if(step<1||step>maxWizardStep)return;
  if(step>=2&&!connected)return;
  if(step>=3&&!backupReady&&step!==currentWizardStep&&!(installationComplete&&step===5))return;
  currentWizardStep=step;
  document.querySelectorAll('[data-step]').forEach(function(el){el.hidden=Number(el.dataset.step)!==step;});
  applyPages();
  document.querySelectorAll('.steps button').forEach(function(btn){
    var n=Number(btn.dataset.goto);
    btn.disabled=(n>currentWizardStep&&!(installationComplete&&n===5))||n>maxWizardStep||n>=2&&!connected||n>=3&&!backupReady&&!(installationComplete&&n===5);
    btn.classList.toggle('active',n===step);
    btn.classList.toggle('done',n<step);
    if(n===step)btn.setAttribute('aria-current','step');else btn.removeAttribute('aria-current');
  });
  window.scrollTo({top:0,behavior:'smooth'});
  syncFloatingNext();
}
function advanceWizardStep(step){maxWizardStep=Math.max(maxWizardStep,step);showWizardStep(step);}
function resetWizardStep(step){maxWizardStep=step;showWizardStep(step);}
function bytesToBase64(bytes){
  var binary='';
  bytes.forEach(function(byte){binary+=String.fromCharCode(byte);});
  return btoa(binary);
}
function base64ToBytes(value){
  return Uint8Array.from(atob(value),function(char){return char.charCodeAt(0);});
}
function keyStore(mode,action){
  return new Promise(function(resolve,reject){
    var open=indexedDB.open('stremio-wizard',1);
    open.onupgradeneeded=function(){open.result.createObjectStore('keys');};
    open.onerror=function(){reject(open.error);};
    open.onsuccess=function(){
      var db=open.result,tx=db.transaction('keys',mode),req=action(tx.objectStore('keys'));
      tx.oncomplete=function(){db.close();resolve(req&&req.result);};
      tx.onerror=function(){db.close();reject(tx.error);};
    };
  });
}
async function rememberedCryptoKey(){
  if(!crypto.subtle||!window.indexedDB)throw new Error('Este navegador no permite guardar la cuenta de forma cifrada.');
  try{localStorage.removeItem('stremio-wizard-local-crypto-v1');}catch(_){}
  var key=await keyStore('readonly',function(store){return store.get('remember-v2');});
  if(!key){
    // Non-exportable key: the browser uses it, but no script can read or copy it.
    key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    await keyStore('readwrite',function(store){return store.put(key,'remember-v2');});
  }
  return key;
}
function syncForgetButton(){
  document.getElementById('forgetAccount').style.display=localStorage.getItem(rememberedStorageKey)&&document.getElementById('platform').value==='stremio'?'inline-block':'none';
}
async function saveRememberedAccount(authKey,email){
  var iv=crypto.getRandomValues(new Uint8Array(12));
  var data=new TextEncoder().encode(JSON.stringify({authKey:authKey,email:email||''}));
  var encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},await rememberedCryptoKey(),data);
  localStorage.setItem(rememberedStorageKey,JSON.stringify({v:2,iv:bytesToBase64(iv),data:bytesToBase64(new Uint8Array(encrypted))}));
  syncForgetButton();
}
function forgetRememberedAccount(){
  localStorage.removeItem(rememberedStorageKey);
  document.getElementById('rememberAccount').checked=false;
  syncForgetButton();
}
async function restoreRememberedAccount(){
  var saved=localStorage.getItem(rememberedStorageKey);
  if(!saved)return;
  try{
    var record=JSON.parse(saved);
    if(record.v!==2){forgetRememberedAccount();return;}
    var plain=await crypto.subtle.decrypt(
      {name:'AES-GCM',iv:base64ToBytes(record.iv)},
      await rememberedCryptoKey(),
      base64ToBytes(record.data)
    );
    var account=JSON.parse(new TextDecoder().decode(plain));
    if(!account.authKey)throw new Error('Falta la AuthKey');
    document.getElementById('email').value=account.email||'';
    document.getElementById('authKey').value=account.authKey;
    document.getElementById('rememberAccount').checked=true;
    restoringRemembered=true;
    document.getElementById('connectBtn').click();
  }catch(_){
    forgetRememberedAccount();
    document.getElementById('accountHint').textContent='No se pudo recuperar la cuenta guardada. Conéctala de nuevo.';
  }
}
function addonIdentity(a){
  return String(a.id || '').trim().toLowerCase() || String(a.url || '').trim().toLowerCase();
}
function downloadJsonFile(name,value){
  var blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});
  var link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.click();
  setTimeout(function(){URL.revokeObjectURL(link.href);},1000);
}
async function copyTextValue(text,button,doneLabel){
  var original=button.textContent;
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText)await navigator.clipboard.writeText(text);
    else{
      var area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';
      document.body.appendChild(area);area.select();document.execCommand('copy');area.remove();
    }
    button.textContent=doneLabel||'Copiado ✓';
  }catch(_){button.textContent='No se pudo copiar';}
  setTimeout(function(){button.textContent=original;},2200);
}
function downloadInstalledList(){
  var lines=['# Complementos instalados en '+platformName(),'Exportado: '+new Date().toLocaleString(),'','Las URL configuradas pueden contener claves privadas. Guarda esta lista en privado.',''];
  installedAddons.forEach(function(a){
    lines.push(a.index+'. '+a.name);
    lines.push('ID: '+(a.id||'(sin ID)'));
    lines.push('URL: '+(a.url||'(sin URL)'));
    lines.push('');
  });
  var blob=new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'});
  var link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=platformName().toLowerCase()+'-addons-instalados-'+new Date().toISOString().slice(0,10)+'.txt';
  link.click();
  setTimeout(function(){URL.revokeObjectURL(link.href);},1000);
}
function showInstalledAddons(addons){
  installedAddons=Array.isArray(addons)?addons:[];
  // The «keep what I have» choice only makes sense with an AIOMetadata already installed.
  if(typeof syncKeepCatalogs==='function')syncKeepCatalogs();
  syncAioInstallMode(true);
  var box=document.getElementById('installedAddons');
  var counts={};
  installedAddons.forEach(function(a){var key=addonIdentity(a);if(key)counts[key]=(counts[key]||0)+1;});
  var repeated=Object.keys(counts).filter(function(key){return counts[key]>1;});
  var html='<h3>Complementos instalados ('+installedAddons.length+')</h3>'+
    '<div class="small">Puedes guardar nombres y URL para reinstalarlos manualmente. Las URL pueden incluir claves privadas.</div>'+
    '<div class="actions"><button class="secondary" id="downloadInstalled">Descargar lista de complementos y URL</button></div>';
  if(repeated.length)html+='<p class="small" style="color:var(--warn)">⚠ '+repeated.length+' ID de complemento repetido'+(repeated.length===1?'':'s')+'. Revisa las variantes antes de conservarlas.</p>';
  html+='<div class="installedDisclosure">';
  installedAddons.forEach(function(a){
    var key=addonIdentity(a),dup=key&&counts[key]>1;
    html+='<div class="check" style="margin-top:8px;display:block"><b>'+esc(a.index+'. '+a.name)+'</b>'+
      (dup?' <span class="rec-tag tag-redundant">ID REPETIDO</span>':'')+
      '<div class="small">ID: '+esc(a.id||'Sin ID')+'</div><div class="small" style="overflow-wrap:anywhere">URL: '+esc(a.url||'No disponible')+'</div>'+
      (a.url?'<button class="secondary copyAddonUrl" type="button" data-index="'+(a.index-1)+'" style="margin-top:8px;padding:7px 11px">Copiar URL</button>':'')+'</div>';
  });
  html+='</div>';
  box.className='result note show';
  box.innerHTML=html;
  document.getElementById('downloadInstalled').addEventListener('click',downloadInstalledList);
  box.querySelectorAll('.copyAddonUrl').forEach(function(btn){
    btn.addEventListener('click',async function(){
      var url=installedAddons[Number(btn.dataset.index)]?.url;
      if(!url)return;
      try{
        await navigator.clipboard.writeText(url);
        btn.textContent='URL copiada ✓';
        setTimeout(function(){btn.textContent='Copiar URL';},2200);
      }catch(_){
        btn.textContent='No se pudo copiar';
        setTimeout(function(){btn.textContent='Copiar URL';},2200);
      }
    });
  });
}
function hasInstalledAio(){
  return installedAddons.some(function(a){return /aiostreams/i.test([a.name,a.id,a.url].join(' '));});
}
function syncAioInstallMode(){
  var exists=hasInstalledAio();
  document.getElementById('aioExportField').hidden=!exists;
  document.getElementById('backupIntro').textContent=exists
    ?'Guardaremos tus complementos y sus URL antes de instalar un AIOStreams nuevo. El AIOStreams anterior no se modificará; puedes añadir una copia de sus ajustes si ya tienes la exportación.'
    :'Guardaremos tus complementos y después instalaremos AIOStreams. No necesitas una exportación JSON.';
}
function catalogKey(c){return c.type+':'+c.id;}
function renderOrganizer(reset){
  if(reset||organizerOrder.length!==installedAddons.length){
    organizerOrder=installedAddons.map(function(_,i){return i;});
    organizerCatalogs={};
    installedAddons.forEach(function(a,i){
      organizerCatalogs[i]=(a.catalogs||[]).map(catalogKey);
    });
  }
  var html='';
  organizerOrder.forEach(function(index,position){
    var a=installedAddons[index];
    html+='<div class="check" style="display:block;margin:8px 0"><b>'+esc(a.name)+'</b> <span class="small">('+esc(a.id)+')</span>'+
      '<div class="actions"><button class="secondary orderMove" type="button" data-position="'+position+'" data-dir="-1" '+(position===0?'disabled':'')+'>↑ Subir</button>'+
      '<button class="secondary orderMove" type="button" data-position="'+position+'" data-dir="1" '+(position===organizerOrder.length-1?'disabled':'')+'>↓ Bajar</button></div>';
    if(platformName()!=='Nuvio'&&a.catalogs&&a.catalogs.length){
      html+='<details><summary class="small">Catálogos ('+a.catalogs.length+')</summary>';
      a.catalogs.forEach(function(c){
        var key=catalogKey(c),checked=(organizerCatalogs[index]||[]).includes(key);
        html+='<label class="small" style="display:block;margin:5px 0"><input class="organizerCatalog" type="checkbox" data-index="'+index+'" data-key="'+esc(key)+'" '+(checked?'checked':'')+'> '+esc(c.name)+'</label>';
      });
      html+='</details>';
    }
    html+='</div>';
  });
  document.getElementById('organizerList').innerHTML=html;
}
function buildWizardProfile(){
  var c=collect();
  var profile={format:'stremio-wizard-profile-v1',language:c.language,resultFormat:c.resultFormat,instanceMode:c.instanceMode,
    noDebrid:c.noDebrid,
    debridServices:c.noDebrid?[]:Array.from(document.querySelectorAll('.debrid .service')).map(function(x){return x.value;}),
    tmdbMode:c.tmdbMode,tvdbMode:c.tvdbMode,rpdbMode:c.rpdbMode,postersPlusStyle:c.postersPlusStyle,
    kids:c.kids,anime:c.anime,no4k:c.no4k,maxSizeGb:c.maxSizeGb,
    cachedOnly:c.cachedOnly,removeWatchHub:c.removeWatchHub,
    trailers:c.trailers,subtitles:c.subtitles,openSubtitles:c.openSubtitles,subSync:c.subSync,subMaker:c.subMaker,
    stores:c.stores,standaloneAddons:c.standaloneAddons,
    audioLanguages:c.audioLanguages,subtitleLanguages:c.subtitleLanguages,watchly:c.watchly,
    startPreset:c.startPreset,catalogGroups:c.catalogGroups,catalogOrder:c.catalogOrder};
  return profile;
}
function exportWizardProfile(){downloadJsonFile('Stremio-Wizard-perfil-sin-claves.json',buildWizardProfile());}
// Applies a keyless profile (imported from a file or restored from this browser's draft).
function applyWizardProfile(p){
  if(p.maxSizeGb!==undefined)p.maxSizeGb=String(p.maxSizeGb);
  ['language','resultFormat','instanceMode','tmdbMode','tvdbMode','rpdbMode','postersPlusStyle','maxSizeGb'].forEach(function(id){
    var el=document.getElementById(id);
    // instanceMode is a hidden fixed-value field: only the selectors are restored.
    if(el&&el.options&&p[id]&&Array.from(el.options).some(function(x){return x.value===p[id];}))el.value=p[id];
  });
  setLanguageOrder(p.audioLanguages,p.subtitleLanguages);
  if(p.catalogGroups&&typeof p.catalogGroups==='object')document.querySelectorAll('.catalogGroup').forEach(function(x){if(x.value in p.catalogGroups)x.checked=p.catalogGroups[x.value]===true;});
  if(typeof applyCatalogOrder==='function')applyCatalogOrder(Array.isArray(p.catalogOrder)?p.catalogOrder:null);
  if(['recommended','minimal','full','http','nostreams'].indexOf(p.startPreset)>=0)markPreset(p.startPreset);
  ['kids','anime','no4k','cachedOnly','removeWatchHub','trailers','subtitles','openSubtitles','subSync','subMaker','stores','watchly'].forEach(function(id){
    if(typeof p[id]==='boolean')document.getElementById(id).checked=p[id];
  });
  document.querySelectorAll('.standaloneAddon').forEach(function(x){x.checked=Array.isArray(p.standaloneAddons)&&p.standaloneAddons.includes(x.value);});
  document.getElementById('debridList').textContent='';
  var selected=Array.isArray(p.debridServices)?p.debridServices.filter(function(x){return !!serviceNames[x];}):[];
  if(p.noDebrid!==true)(selected.length?selected:['torbox']).forEach(addDebrid);
  document.getElementById('debridMode').value=p.noDebrid===true?'free':'debrid';
  syncDebridMode(false);
  syncMetadataModes();
  ['subtitles','subMaker'].forEach(function(id){document.getElementById(id).dispatchEvent(new Event('change'));});
  // The format preview is always in view now: redraw it for the restored format.
  if(typeof renderFormatPreview==='function')renderFormatPreview();
}
function isFreeMode(){return document.getElementById('debridMode').value==='free';}
function rememberCheckboxState(input,free){
  var card=input.closest('.check');
  if(free){
    if(input.dataset.freePrevious===undefined)input.dataset.freePrevious=input.checked?'1':'0';
    input.checked=false;input.disabled=true;
    if(card)card.classList.add('freeUnavailable');
  }else{
    input.disabled=false;
    if(input.dataset.freePrevious!==undefined){input.checked=input.dataset.freePrevious==='1';delete input.dataset.freePrevious;}
    if(card)card.classList.remove('freeUnavailable');
  }
}
function syncDebridMode(markChanged){
  var free=isFreeMode();
  document.getElementById('withDebridBtn').classList.toggle('active',!free);
  document.getElementById('noDebridBtn').classList.toggle('active',free);
  document.getElementById('debridFields').hidden=free;
  document.getElementById('freeModeNote').hidden=!free;
  document.getElementById('freeAddonNotice').hidden=!free;

  ['cachedOnly','stores'].forEach(function(id){
    var input=document.getElementById(id),card=input.closest('.check');
    if(free){
      if(input.dataset.freePrevious===undefined)input.dataset.freePrevious=input.checked?'1':'0';
      input.checked=false;input.disabled=true;if(card)card.classList.add('freeUnavailable');
    }else{
      input.disabled=false;
      if(input.dataset.freePrevious!==undefined){input.checked=input.dataset.freePrevious==='1';delete input.dataset.freePrevious;}
      if(card)card.classList.remove('freeUnavailable');
    }
  });

  document.querySelectorAll('.standaloneAddon').forEach(function(input){
    if(freeStandaloneAddons.has(input.value)){
      input.disabled=false;
      input.closest('.check')?.classList.remove('freeUnavailable');
      return;
    }
    rememberCheckboxState(input,free);
  });

  var debridio=document.getElementById('debridioKey');
  debridio.disabled=free;
  document.getElementById('debridioField').hidden=free;

  if(markChanged&&backupReady)clearReview('Cambiaste el modo de streaming: revisa nuevamente el plan.');
  // A service marked as down stays unselectable even if the mode changes.
  document.querySelectorAll('input[data-down]').forEach(function(input){input.checked=false;input.disabled=true;});
  syncFloatingNext();
}
function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g,function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}
function setBusy(btn,busy,label){
  if(!btn.dataset.original) btn.dataset.original=window.wizardOriginal?window.wizardOriginal(btn.textContent):btn.textContent;
  btn.disabled=busy;
  btn.innerHTML=busy?'<span class="spinner"></span>'+esc(label||'Procesando…'):btn.dataset.original;
}
function masterProfile(){return stremioProfilesList.find(function(p){return p.isMaster;})||{};}
function profileById(id){return stremioProfilesList.find(function(p){return p.id===id;});}
function profileAuthFields(id){
  var p=profileById(id);
  return p&&!p.isMaster?{stremioProfileId:p.id,stremioPin:profilePins[p.id]||''}:{};
}
function authPayload(){
  var isStremio=document.getElementById('platform').value!=='nuvio';
  var creds=connected&&sessionCreds?sessionCreds:{
    email:document.getElementById('email').value.trim(),
    password:document.getElementById('password').value,
    authKey:document.getElementById('authKey').value.trim()
  };
  return Object.assign(isStremio?profileAuthFields(currentProfileId):{},{
    nuvioToken:document.getElementById('platform').value==='nuvio'?nuvioToken:'',
    platform:document.getElementById('platform').value,
    profileId:Number(document.getElementById('profileId').value)||0,
    email:creds.email,password:creds.password,authKey:creds.authKey
  });
}
function renderProfilePick(){
  var box=document.getElementById('profilePick');
  if(document.getElementById('platform').value==='nuvio'||stremioProfilesList.length<2){box.hidden=true;return;}
  var sel=document.getElementById('stremioProfileSel');
  sel.innerHTML=stremioProfilesList.map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.name)+(p.isMaster&&!/^principal$/i.test(p.name)?' (principal)':'')+(p.hasPin?' 🔒':'')+(p.canManageAddons===false&&!p.isMaster?NO_ADDON_PERM:'')+'</option>';}).join('')+
    '<option value="__all">Todos los perfiles</option>';
  sel.value=profileMode==='all'?'__all':currentProfileId;
  box.hidden=false;
  syncProfilePick();
}
function syncProfilePick(){
  var sel=document.getElementById('stremioProfileSel'),v=sel.value,pins=document.getElementById('profilePins');
  var note=document.getElementById('profileNote'),btn=document.getElementById('profileApplyBtn');
  var needPin=v==='__all'?stremioProfilesList.filter(function(p){return p.hasPin&&!p.isMaster;}):(profileById(v)&&profileById(v).hasPin&&!profileById(v).isMaster?[profileById(v)]:[]);
  pins.innerHTML=needPin.map(function(p){return '<div class="field"><label for="pin_'+esc(p.id)+'">PIN de «'+esc(p.name)+'»</label><input id="pin_'+esc(p.id)+'" data-profile="'+esc(p.id)+'" class="profilePinInput" type="password" inputmode="numeric" autocomplete="off" value="'+esc(profilePins[p.id]||'')+'"></div>';}).join('');
  if(v==='__all'){
    note.textContent='Se configura el perfil principal y, al terminar, la misma configuración se copia a los demás perfiles (con respaldo de cada uno). Todos usan las mismas conexiones de Trakt, Simkl y MyAnimeList; cada perfil recibe su propio Watchly.';
    btn.hidden=profileMode==='all'&&currentProfileId===masterProfile().id;
    btn.textContent='Usar todos los perfiles';
  }else{
    note.textContent=v===currentProfileId&&profileMode!=='all'?'Los cambios se harán en este perfil. Al terminar podrás copiarlos a otro.':'';
    btn.hidden=v===currentProfileId&&profileMode!=='all';
    btn.textContent='Usar este perfil';
  }
  // The selection in the list isn't the connected profile yet: warn, and the actions below wait.
  var pending=profileChangePending();
  if(pending&&needPin.length){
    var now=profileById(currentProfileId);
    note.textContent='Aún estás en «'+(now?now.name:'')+'». Escribe el PIN y pulsa «'+btn.textContent+'» para cambiar.';
  }
  document.getElementById('connectedCard').classList.toggle('profilePending',pending);
}
function profileChangePending(){
  var box=document.getElementById('profilePick'),sel=document.getElementById('stremioProfileSel');
  if(!box||box.hidden||!sel.value)return false;
  return sel.value==='__all'?!(profileMode==='all'&&currentProfileId===masterProfile().id):!(sel.value===currentProfileId&&profileMode!=='all');
}
function hasAuth(a){
  return a.platform==='nuvio' ? !!a.email && !!a.password : !!a.authKey || (!!a.email && !!a.password);
}
function platformName(){return document.getElementById('platform').value==='nuvio'?'Nuvio':'Stremio';}
function syncPlatform(){
  var nuvio=platformName()==='Nuvio';
  document.getElementById('accountTitle').textContent='1 · Conecta tu cuenta '+platformName();
  document.getElementById('nuvioProfileField').hidden=!nuvio;
  document.getElementById('stremioAuthField').hidden=nuvio;
  document.getElementById('rememberAccountField').hidden=nuvio;
  document.getElementById('stremioLinkBox').hidden=nuvio;
  if(nuvio)stopStremioLink();
  syncPasswordLogin();
  var collectionsField=document.getElementById('nuvioCollectionsField');
  if(collectionsField)collectionsField.hidden=!nuvio;
  // The collection list is always in view on Nuvio, so it loads as soon as Nuvio is chosen.
  if(nuvio&&typeof loadCollectionCatalog==='function'&&typeof collectionLayout!=='undefined')loadCollectionCatalog();
  // Streailer and WatchHub are Stremio-only: they aren't installed on Nuvio, so they aren't shown.
  ['trailers','removeWatchHub'].forEach(function(id){
    var input=document.getElementById(id);
    if(input&&input.closest('.check'))input.closest('.check').hidden=nuvio;
  });
  syncForgetButton();
  ['stremio','nuvio'].forEach(function(choice){
    var button=document.getElementById('platform'+(choice==='nuvio'?'Nuvio':'Stremio'));
    var active=document.getElementById('platform').value===choice;
    button.classList.toggle('selected',active);
    button.setAttribute('aria-pressed',active?'true':'false');
  });
  document.getElementById('accountHint').textContent='Este paso no cambia tus complementos.';
  document.getElementById('applyIntro').textContent='Comprueba qué se añadirá, reemplazará o conservará antes de cambiar '+platformName()+'.';
  document.getElementById('confirmPlanHint').textContent='Se creará un AIOStreams nuevo y se reemplazará su entrada en '+(nuvio?'tu perfil de Nuvio':'Stremio')+'. En «Cambios automáticos» puedes revisar cada complemento; la URL anterior queda en el respaldo.';
  var applyButton=document.getElementById('configureBtn');
  applyButton.dataset.original='Aplicar en '+platformName();
  if(!applyButton.dataset.busy)applyButton.textContent=applyButton.dataset.original;
}
function collect(){
  var auth=authPayload();
  var free=isFreeMode();
  var debrids=free?[]:Array.from(document.querySelectorAll('.debrid')).map(function(row){
    var service=row.querySelector('.service').value;
    var entry={service:service,key:row.querySelector('.key').value.trim()};
    if(service==='easynews')entry.password=row.querySelector('.secret').value;
    return entry;
  }).filter(function(x){return x.key;});

  return Object.assign({},auth,{
    noDebrid:free,
    language:document.getElementById('language').value,
    audioLanguages:languageOrderCustomized?languageOrder.audio.slice():[],
    subtitleLanguages:languageOrderCustomized?languageOrder.subtitle.slice():[],
    watchly:document.getElementById('watchly').checked,
    startPreset:document.getElementById('startPreset').value,
    catalogGroups:catalogGroupsState(),
    catalogOrder:typeof catalogOrderState==='function'?catalogOrderState():null,
    keepCatalogs:typeof keepHomeOrder!=='undefined'&&keepHomeOrder===true,
    geminiKey:document.getElementById('geminiKey').value.trim(),
    traktTokenId:document.getElementById('traktTokenKey').value.trim(),
    traktUpNext:document.getElementById('traktUpNext').checked,
    traktWatchlist:document.getElementById('traktWatchlist').checked,
    simklTokenId:document.getElementById('simklTokenKey').value.trim(),
    simklWatching:document.getElementById('simklWatching').checked,simklPlan:document.getElementById('simklPlan').checked,simklUpNext:document.getElementById('simklUpNext').checked,
    malTokenId:document.getElementById('malTokenKey').value.trim(),
    malWatching:document.getElementById('malWatching').checked,malPlan:document.getElementById('malPlan').checked,
    simklTrack:document.getElementById('simklTrack').checked,malTrack:document.getElementById('malTrack').checked,libraryToWatchlist:document.getElementById('libraryToWatchlist').checked,
    nuvioCollectionLayout:collectionLayoutPayload(),
    resultFormat:document.getElementById('resultFormat').value,
    instanceMode:document.getElementById('instanceMode').value,
    aioInstallMode:document.getElementById('aioInstallMode').value,
    debrids:debrids,
    debridioKey:free?'':document.getElementById('debridioKey').value.trim(),
    tmdbMode:document.getElementById('tmdbMode').value,
    tvdbMode:document.getElementById('tvdbMode').value,
    rpdbMode:document.getElementById('rpdbMode').value,
    postersPlusStyle:document.getElementById('postersPlusStyle').value,
    posterPattern:document.getElementById('rpdbMode').value==='custom'?document.getElementById('posterPattern').value.trim():'',
    tmdbKey:document.getElementById('tmdbMode').value==='personal'?document.getElementById('tmdbKey').value.trim():'',
    tmdbToken:document.getElementById('tmdbMode').value==='personal'?document.getElementById('tmdbToken').value.trim():'',
    tvdbKey:document.getElementById('tvdbMode').value==='personal'?document.getElementById('tvdbKey').value.trim():'',
    rpdbKey:document.getElementById('rpdbMode').value==='personal'?document.getElementById('rpdbKey').value.trim():'',
    mdblistKey:document.getElementById('mdblistKey').value.trim(),
    subMaker:document.getElementById('subMaker').checked,
    subdlKey:document.getElementById('subtitles').checked?document.getElementById('subdlKey').value.trim():'',
    subsourceKey:document.getElementById('subtitles').checked?document.getElementById('subsourceKey').value.trim():'',
    kids:document.getElementById('kids').checked,
    anime:document.getElementById('anime').checked,
    nuvioCollections:!!(document.getElementById('nuvioCollections')&&document.getElementById('nuvioCollections').checked),
    nuvioPinCollections:!!(document.getElementById('nuvioPinCollections')&&document.getElementById('nuvioPinCollections').checked),
    nuvioSettings:!!(document.getElementById('nuvioSettings')&&document.getElementById('nuvioSettings').checked),
    nuvioInstantDebrid:!!(document.getElementById('nuvioInstantDebrid')&&document.getElementById('nuvioInstantDebrid').checked),
    no4k:document.getElementById('no4k').checked,
    maxSizeGb:Number(document.getElementById('maxSizeGb').value)||0,
    cachedOnly:free?false:document.getElementById('cachedOnly').checked,
    removeWatchHub:document.getElementById('removeWatchHub').checked,
    trailers:document.getElementById('trailers').checked,
    subtitles:document.getElementById('subtitles').checked,
    openSubtitles:document.getElementById('openSubtitles').checked,
    subSync:document.getElementById('subSync').checked,
    stores:free?false:document.getElementById('stores').checked,
    standaloneAddons:Array.from(document.querySelectorAll('.standaloneAddon:checked')).map(function(x){return x.value;}).filter(function(x){return !free||freeStandaloneAddons.has(x);}),
    customAddons:document.getElementById('customAddons').value.split(/\r?\n/).map(function(x){return x.trim();}).filter(Boolean),
    keepIndices:analysisDone
      ?Array.from(document.querySelectorAll('.keepExisting:checked')).map(function(x){return Number(x.value);})
      :null
  });
}
function backupVaultList(){
  try{var v=JSON.parse(localStorage.getItem(backupVaultKey)||'[]');return Array.isArray(v)?v.filter(function(x){return typeof x==='string'&&x.indexOf('b2.')===0;}):[];}
  catch(_){return [];}
}
function backupVaultAdd(token){
  if(typeof token!=='string'||token.indexOf('b2.')!==0)return;
  var list=[token].concat(backupVaultList().filter(function(x){return x!==token;}));
  for(var n=Math.min(list.length,8);n>0;n--){
    try{localStorage.setItem(backupVaultKey,JSON.stringify(list.slice(0,n)));return;}catch(_){}
  }
}
async function post(url,body){
  if(url==='/api/connect'||url==='/api/analyze')body=Object.assign({},body,{storedBackups:backupVaultList()});
  var data=await postRaw(url,body);
  if(data&&data.backupId)backupVaultAdd(data.backupId);
  if(data&&data.safetyBackupId)backupVaultAdd(data.safetyBackupId);
  if(data&&Array.isArray(data.results))data.results.forEach(function(r){if(r&&r.backupId)backupVaultAdd(r.backupId);});
  return data;
}
async function postRaw(url,body){
  var r=await fetch(url,{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body)
  });
  var data=await r.json();
  if(!r.ok) throw new Error(data.error||'Error');
  return data;
}
function setSetupLocked(locked){
  document.querySelectorAll('.setupCard').forEach(function(card){
    card.classList.toggle('locked',locked);
  });
}
function setBackupLocked(locked){
  document.getElementById('backupCard').classList.toggle('locked',locked);
  document.getElementById('backupBtn').disabled=locked;
  document.getElementById('restoreJsonBtn').disabled=locked;
}
function clearReview(message){
  analysisDone=false;
  document.getElementById('confirmPlanCheck').checked=false;
  document.getElementById('confirmPlanCheck').disabled=true;
  document.getElementById('confirmPlan').hidden=true;
  aioPushPlan=null;
  aioInstancePlan=null;
  document.getElementById('aioPushBtn').disabled=true;
  document.getElementById('configureBtn').disabled=true;
  var box=document.getElementById('analysisResult');
  box.className='result note';
  box.textContent='';
  var previous=document.getElementById('configureResult');
  if(previous.classList.contains('bad')){
    previous.className='result note';
    previous.textContent='';
  }
  if(message) document.getElementById('workHint').textContent=message;
}
// Connected-account card: replaces the sign-in options and holds the continue button.
function showConnectedCard(platform,account,notice){
  var section=document.querySelector('section[data-step="1"]'),card=document.getElementById('connectedCard');
  var name=platform==='nuvio'?'Nuvio':'Stremio';
  document.getElementById('connectedText').textContent='Conectado a '+name;
  document.getElementById('connectedWho').textContent=account?(account.indexOf('@')>0?'Cuenta: '+account:account.charAt(0).toUpperCase()+account.slice(1)):'';
  // Each button has its explanation below: what each path does and what «Revisar y actualizar» does.
  var choiceNext=document.getElementById('choiceNext'),choiceCheck=document.getElementById('choiceCheck');
  var choiceQuick=document.getElementById('choiceQuick');
  choiceQuick.insertBefore(document.getElementById('quickInstallBtn'),choiceQuick.firstChild);
  choiceNext.insertBefore(document.getElementById('nextAccount'),choiceNext.firstChild);
  choiceCheck.insertBefore(document.getElementById('checkSetupBtn'),choiceCheck.firstChild);
  document.getElementById('connectedForgetWrap').hidden=!(platform==='stremio'&&localStorage.getItem(rememberedStorageKey));
  document.getElementById('connectedNotice').textContent=notice||'';
  section.classList.add('isConnected');
  card.hidden=false;
  var stepNumber=document.querySelector('.steps button[data-goto="1"] span');if(stepNumber)stepNumber.textContent='✓';
}
function hideConnectedCard(){
  var section=document.querySelector('section[data-step="1"]');
  if(section)section.classList.remove('isConnected');
  document.getElementById('connectedCard').hidden=true;
  var stepNumber=document.querySelector('.steps button[data-goto="1"] span');if(stepNumber)stepNumber.textContent='1';
}
function disconnectState(message){
  authGeneration++;autoBackupPromise=null;var cb=document.getElementById('connectedBackup');if(cb)cb.textContent='';
  stremioProfilesList=[];currentProfileId='';profileMode='one';profilePins={};
  document.getElementById('profilePick').hidden=true;
  hideConnectedCard();
  nuvioToken='';
  latestSourceFingerprint='';
  document.getElementById('copyAccountsDialog').close();
  connected=false;sessionCreds=null;
  installationComplete=false;
  aioPushPlan=null;
  aioInstancePlan=null;
  document.getElementById('aioPushBtn').disabled=true;
  backupReady=false;
  preparedBackupId='';
  analysisDone=false;
  installedAddons=[];
  syncAioInstallMode(true);
  document.getElementById('organizer').hidden=true;document.getElementById('factoryFold').hidden=true;
  document.getElementById('installedAddons').className='result note';
  document.getElementById('installedAddons').textContent='';
  document.getElementById('nextAccount').hidden=true;
  document.getElementById('quickInstallBtn').hidden=true;
  setQuickMode(false);
  document.getElementById('checkSetupBtn').hidden=true;
  document.getElementById('checkSetupResult').className='result note';
  document.getElementById('checkSetupResult').textContent='';
  document.getElementById('nextBackup').hidden=true;
  document.getElementById('backupBtn').className='primary';
  document.getElementById('backupBtn').textContent='Crear respaldo seguro';
  document.getElementById('backupBtn').dataset.original='Crear respaldo seguro';
  document.querySelector('.backupCallout .section-kicker').textContent='PASO NECESARIO PARA CONTINUAR';
  document.querySelector('.backupCallout p').innerHTML='<b>Crea un respaldo antes de continuar.</b> El wizard verificará la lista actual de complementos. Al terminar, podrás pasar a preferencias.';
  setBackupLocked(true);
  setSetupLocked(true);
  resetWizardStep(1);
  document.getElementById('configureBtn').disabled=true;
  document.getElementById('restoreBtn').style.display='none';
  if(typeof setKnownBackups==='function')setKnownBackups([]);
  var b=document.getElementById('backupStatus');
  b.className='result note';
  b.textContent='';
  if(message) document.getElementById('accountHint').textContent=message;
}
async function validateKeyInput(input, service) {
  var key=input.value.trim(),status=input.parentElement.querySelector('.keyStatus');
  var secretInput=service==='easynews'&&input.closest('.debrid')?input.closest('.debrid').querySelector('.secret'):null;
  var secret=secretInput?secretInput.value:'';
  if(!status)return 'unknown';
  if(!key){
    status.textContent='';
    input.dataset.keyCheck='';
    return 'invalid';
  }
  if(input.dataset.checkedValue===service+':'+key+':'+secret && input.dataset.keyCheck && input.dataset.keyCheck!=='checking')
    return input.dataset.keyCheck;
  var request=String(Number(input.dataset.keyRequest||0)+1);
  input.dataset.keyRequest=request;
  input.dataset.keyCheck='checking';
  status.textContent='Comprobando clave…';
  status.style.color='';
  try{
    var result=await post('/api/validate-key',{service:service,key:key,secret:secret});
    if(input.dataset.keyRequest!==request||input.value.trim()!==key||(secretInput&&secretInput.value!==secret))return 'changed';
    input.dataset.keyCheck=result.status;
    if(result.expires)input.dataset.keyExpires=result.expires;else delete input.dataset.keyExpires;
    input.dataset.checkedValue=service+':'+key+':'+secret;
    status.textContent=(result.status==='valid'?'✓ ':result.status==='invalid'?'✗ ':'ⓘ ')+result.message;
    status.style.color=result.status==='invalid'?'var(--bad)':result.status==='valid'?'var(--good)':'var(--warn)';
    return result.status;
  }catch(_){
    if(input.dataset.keyRequest!==request)return 'changed';
    input.dataset.keyCheck='unknown';
    status.textContent='ⓘ No se pudo comprobar la clave ahora. Puedes continuar y revisar después.';
    status.style.color='var(--warn)';
    return 'unknown';
  }
}
async function checkEnteredKeys(step){
  if(step===3&&isFreeMode())return true;
  var entries=step===3
    ?Array.from(document.querySelectorAll('.debrid')).map(function(row){return {input:row.querySelector('.key'),service:row.querySelector('.service').value};})
      .concat(document.getElementById('debridioKey').value.trim()?[{input:document.getElementById('debridioKey'),service:'debridio'}]:[])
    :['tmdb','tvdb','rpdb'].filter(function(s){return document.getElementById(s+'Mode').value==='personal'&&!(s==='tmdb'&&!document.getElementById('tmdbKey').value.trim()&&document.getElementById('tmdbToken').value.trim());})
      .map(function(s){return {input:document.getElementById(s+'Key'),service:s};})
      .concat(document.getElementById('tmdbMode').value==='personal'&&document.getElementById('tmdbToken').value.trim()?[{input:document.getElementById('tmdbToken'),service:'tmdbtoken'}]:[])
      .concat(document.getElementById('mdblistKey').value.trim()?[{input:document.getElementById('mdblistKey'),service:'mdblist'}]:[])
      .concat(document.getElementById('geminiKey').value.trim()?[{input:document.getElementById('geminiKey'),service:'gemini'}]:[])
      .concat(['subdl','subsource'].filter(function(s){return document.getElementById('subtitles').checked&&document.getElementById(s+'Key').value.trim();}).map(function(s){return {input:document.getElementById(s+'Key'),service:s};}))
      .concat(['trakttoken','simkltoken','maltoken'].filter(function(s){return document.getElementById(TOKEN_INPUTS[s]).value.trim();})
        .map(function(s){return {input:document.getElementById(TOKEN_INPUTS[s]),service:s};}));
  if(step===4&&document.getElementById('rpdbMode').value==='custom'){
    var patternInput=document.getElementById('posterPattern'),problem=posterPatternProblem(patternInput.value.trim());
    if(problem){var ps=document.getElementById('posterPatternStatus');ps.textContent='✗ '+problem;ps.style.color='var(--bad)';patternInput.focus();return false;}
  }
  var results=await Promise.all(entries.map(function(item){return validateKeyInput(item.input,item.service);}));
  var index=results.findIndex(function(result){return result==='invalid'||result==='changed';});
  if(index>=0){revealField(entries[index].input);entries[index].input.focus();return false;}
  return true;
}
function addDebrid(service){
  var row=document.createElement('div');
  row.className='debrid';
  row.innerHTML=
    '<div><label>Servicio</label><select class="service">'+
    Object.keys(serviceNames).map(function(k){
      return '<option value="'+k+'"'+(k===service?' selected':'')+'>'+serviceNames[k]+'</option>';
    }).join('')+
    '</select></div>'+
    '<div><label class="keyLabel">API key</label><input class="key" type="password" autocomplete="off" placeholder="API key">'+
    '<div class="secretField" hidden><label>Contraseña de Easynews</label><input class="secret" type="password" autocomplete="off" placeholder="Contraseña"></div>'+
    '<div class="linkrow"><a class="link apiKeyLink" target="_blank" rel="noreferrer noopener">Obtener API key ↗</a></div><div class="small keyStatus" role="status"></div></div>'+
    '<button class="danger remove" type="button" title="Quitar"><span aria-hidden="true">×</span><span class="removeText"> Quitar</span></button>';
  document.getElementById('debridList').appendChild(row);

  function sync(){
    var s=row.querySelector('.service').value;
    var usenet=s==='easynews';
    row.querySelector('.keyLabel').textContent=usenet?'Usuario de Easynews':'API key';
    row.querySelector('.key').placeholder=usenet?'Usuario':'API key';
    row.querySelector('.key').type=usenet?'text':'password';
    row.querySelector('.secretField').hidden=!usenet;
    row.querySelector('.apiKeyLink').textContent=usenet?'Crear cuenta de Easynews ↗':'Obtener API key ↗';
    var link=row.querySelector('.apiKeyLink');
    link.href=serviceApiLinks[s]||'#';
    link.style.display=serviceApiLinks[s]?'inline':'none';
    var key=row.querySelector('.key');key.dataset.keyCheck='';key.dataset.checkedValue='';
    row.querySelector('.keyStatus').textContent='';
    if(key.value.trim())validateKeyInput(key,s);
    if(backupReady) clearReview('Cambiaste opciones: revisa nuevamente el plan.');
  }
  row.querySelector('.service').addEventListener('change',sync);
  row.querySelector('.key').addEventListener('input',function(){
    this.dataset.keyCheck='';this.dataset.checkedValue='';
    var input=this,service=row.querySelector('.service').value;
    clearTimeout(input.keyTimer);
    row.querySelector('.keyStatus').textContent=input.value.trim()?'Esperando para comprobar…':'';
    if(input.value.trim())input.keyTimer=setTimeout(function(){validateKeyInput(input,service);},650);
  });
  row.querySelector('.key').addEventListener('blur',function(){if(this.value.trim())validateKeyInput(this,row.querySelector('.service').value);});
  row.querySelector('.secret').addEventListener('input',function(){
    var input=row.querySelector('.key');
    input.dataset.keyCheck='';input.dataset.checkedValue='';clearTimeout(input.keyTimer);
    if(input.value.trim()&&this.value)input.keyTimer=setTimeout(function(){validateKeyInput(input,'easynews');},650);
  });
  row.querySelector('.remove').addEventListener('click',function(){
    row.remove();
    if(backupReady) clearReview('Cambiaste opciones: revisa nuevamente el plan.');
  });
  sync();
}
function initAccess(){
  var el=document.getElementById('accessStatus');
  el.textContent='Acceso directo ✓';
  el.className='pill good';
  setBackupLocked(true);
  setSetupLocked(true);
}
function syncMetadataModes(){
  ['tmdb','tvdb','rpdb'].forEach(function(service){
    var mode=document.getElementById(service+'Mode').value;
    document.getElementById(service+'Own').hidden=mode!=='personal';
  });
  var tmdbHint=document.getElementById('tmdbAioHint');
  if(tmdbHint)tmdbHint.hidden=!(aioInstanceHasTmdb===false&&document.getElementById('tmdbMode').value!=='personal');
  var postersPlus=document.getElementById('rpdbMode').value==='postersplus';
  document.getElementById('postersPlusOwn').hidden=!postersPlus;
  document.getElementById('posterPatternOwn').hidden=document.getElementById('rpdbMode').value!=='custom';
  if(postersPlus)syncPostersPlusPreview();
}
function posterPatternProblem(value){
  if(!value)return 'Pega el patrón de URL de tu servicio de pósteres.';
  if(!/^https:\/\//i.test(value))return 'El patrón debe empezar con https://.';
  if(!/\{(?:imdb_id|tmdb_id|tvdb_id|id)\??(?:\|[a-z_]+)*\??\}/.test(value))return 'Falta un identificador del título, como {imdb_id} o {tmdb_id}.';
  return '';
}
function syncPostersPlusPreview(){
  var style=document.getElementById('postersPlusStyle').value;
  // The Shawshank Redemption: same title to compare styles.
  document.getElementById('postersPlusPreview').src='https://postersplus.elfhosted.com/p/'+encodeURIComponent(style)+'/movie/tt0111161.jpg';
}
// In Simple mode there's no TMDB selector: the fields are visible and the mode is inferred from whether they're filled.
function syncSimpleTmdb(){
  if(!document.body.classList.contains('simpleMode'))return;
  var select=document.getElementById('tmdbMode');
  var want=(document.getElementById('tmdbKey').value.trim()||document.getElementById('tmdbToken').value.trim())?'personal':'instance';
  if(select.value!==want){select.value=want;select.dispatchEvent(new Event('change',{bubbles:true}));}
}
function syncTraktChoices(){
  document.getElementById('traktCatalogChoices').hidden=!document.getElementById('traktTokenKey').value.trim();
  ['simkl','mal'].forEach(function(p){document.getElementById(p+'TokenKeyChoices').hidden=!document.getElementById(p+'TokenKey').value.trim();});
  document.getElementById('trackerSyncChoices').hidden=!(document.getElementById('simklTokenKey').value.trim()||document.getElementById('malTokenKey').value.trim());
}
function syncServiceSummary(){
  var parts=['accessStatus','wizardStatus','aioStatus','tamStatus'].map(function(id){return document.getElementById(id);});
  var pill=document.getElementById('serviceStatus');
  if(!pill)return;
  var bad=parts.some(function(el){return el&&/\bbad\b/.test(el.className);});
  var pending=parts.some(function(el){return el&&!/\b(good|bad)\b/.test(el.className);});
  // Names the failing services (author's request, 2026-12-02: "how do I know which services are failing?").
  var labels={accessStatus:'inicio de sesión',wizardStatus:'servidor del wizard',aioStatus:'AIOStreams (servidor donde se crea)',tamStatus:'plantilla Tamtaro'};
  var failing=parts.filter(function(el){return el&&/\bbad\b/.test(el.className);}).map(function(el){return labels[el.id]||el.textContent;});
  pill.textContent=pending?'Comprobando…':bad?'⚠ No responde: '+failing.join(', ')+'. Puede que la instalación falle; inténtalo en unos minutos.':'✓ Servicios OK';
  pill.className='pill '+(pending?'':bad?'bad':'good');
  pill.title=parts.filter(Boolean).map(function(el){return el.textContent;}).join(' · ');
}
// Public counter: the exact number (maniac75's decision), with a dot as thousands separator.
function installCountText(n){
  if(!(n>=1))return '';
  return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g,'.')+' instalaciones exitosas';
}
async function showInstallCount(){
  var el=document.getElementById('installCount'),row=document.getElementById('installRow');if(!el||!row)return;
  try{
    var d=await (await fetch('/api/stats')).json();
    var text=installCountText(d&&d.installs);
    if(text){el.textContent='✓ '+text;row.hidden=false;}
  }catch(_){}
}
showInstallCount();
// Public stats panel (v0.55.20): installs per day, by app and by country. Redrawn when the page
// language changes (i18n.js calls renderStatsPanel), so dates and country names follow it.
var statsData=null;
function statsEl(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function statsFlag(cc){return String.fromCodePoint.apply(null,cc.split('').map(function(c){return 0x1F1E6+c.charCodeAt(0)-65;}));}
function renderStatsPanel(){
  var box=document.getElementById('statsContent');if(!box||!statsData)return;
  var d=statsData,en=document.documentElement.lang==='en',locale=en?'en':'es';
  var names=null;try{names=new Intl.DisplayNames([locale],{type:'region'});}catch(_){}
  var fmt=function(n){return Number(n).toLocaleString(en?'en-US':'es-CL');};
  box.replaceChildren();
  var top=statsEl('div','statsTotal');
  top.append(statsEl('b',null,fmt(d.installs||0)),statsEl('span',null,'instalaciones exitosas'));
  box.append(top);
  var stremio=d.apps&&d.apps.stremio||0,nuvio=d.apps&&d.apps.nuvio||0,both=stremio+nuvio;
  if(both){
    box.append(statsEl('h3',null,'Por aplicación'));
    var apps=statsEl('div','statsApps');
    [['Stremio',stremio,'/stremio-icon.svg'],['Nuvio',nuvio,'/nuvio-icon.png']].forEach(function(a){
      var pct=Math.round(a[1]*100/both),row=statsEl('div','statsApp');
      var img=document.createElement('img');img.src=a[2];img.alt='';img.width=22;img.height=22;
      var bar=statsEl('div','statsBar');var fill=statsEl('i');fill.style.width=pct+'%';bar.append(fill);
      row.append(img,statsEl('span','statsAppName',a[0]),bar,statsEl('span','statsPct',pct+' %'));
      apps.append(row);
    });
    box.append(apps);
  }
  var days=(d.days||[]).slice(-30);
  if(days.length){
    box.append(statsEl('h3',null,'Instalaciones por día'));
    var max=Math.max.apply(null,days.map(function(x){return x.installs;}).concat([1]));
    var chart=statsEl('div','statsChart');chart.setAttribute('role','img');
    var dateFmt=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:'UTC'});
    var label=function(day){return dateFmt.format(new Date(day+'T12:00:00Z'));};
    chart.setAttribute('aria-label',days.map(function(x){return label(x.day)+': '+x.installs;}).join(', '));
    days.forEach(function(x){
      var col=statsEl('div','statsCol');col.title=label(x.day)+': '+fmt(x.installs);
      var bar=statsEl('i');bar.style.height=Math.max(2,Math.round(x.installs*100/max))+'%';
      col.append(statsEl('span','statsVal',x.installs?fmt(x.installs):''),bar);
      chart.append(col);
    });
    box.append(chart);
    var axis=statsEl('div','statsAxis');axis.append(statsEl('span',null,label(days[0].day)),statsEl('span',null,label(days[days.length-1].day)));
    box.append(axis);
  }
  var countries=d.countries||[];
  if(countries.length){
    box.append(statsEl('h3',null,countries.length+' países'));
    var list=statsEl('ol','statsCountries');
    countries.forEach(function(c){
      var li=statsEl('li');var name=c[0];try{name=names?names.of(c[0])||c[0]:c[0];}catch(_){}
      var nameEl=statsEl('span','statsCountry',statsFlag(c[0])+' '+name);nameEl.setAttribute('translate','no');nameEl.classList.add('notranslate');
      li.append(nameEl,statsEl('b',null,fmt(c[1])));list.append(li);
    });
    box.append(list);
  }
}
async function openStats(){
  var dialog=document.getElementById('statsDialog'),box=document.getElementById('statsContent');if(!dialog||!box)return;
  if(!statsData){box.replaceChildren(statsEl('p','small','Cargando…'));}
  if(!dialog.open)dialog.showModal();
  try{
    var r=await fetch('/api/stats/detail');if(!r.ok)throw new Error(r.status);
    statsData=await r.json();renderStatsPanel();
  }catch(_){if(!statsData)box.replaceChildren(statsEl('p','small','No se pudieron cargar las estadísticas. Inténtalo en unos minutos.'));}
}
(function(){
  var btn=document.getElementById('statsButton'),dialog=document.getElementById('statsDialog'),close=document.getElementById('closeStats');
  if(btn)btn.addEventListener('click',openStats);
  if(close&&dialog)close.addEventListener('click',function(){dialog.close();});
  if(dialog)dialog.addEventListener('click',function(e){if(e.target===dialog)dialog.close();});
})();
async function health(){
  try{
    var r=await fetch('/api/health',{cache:'no-store'});
    var d=await r.json();
    document.getElementById('wizardStatus').textContent='Wizard v'+d.wizard;
    var sv=document.getElementById('siteVersion');if(sv&&d.wizard)sv.textContent='v'+d.wizard;
    document.getElementById('wizardStatus').className='pill good';
    var a=document.getElementById('aioStatus');
    a.textContent=d.aio&&d.aio.online?'AIOStreams destino '+d.aio.version+' · '+d.aio.channel:'AIOStreams destino offline';
    a.className=d.aio&&d.aio.online?'pill good':'pill bad';
    latestTamtaro=d.tamtaro||null;
    if(d.aio&&typeof d.aio.tmdb==='boolean'){aioInstanceHasTmdb=d.aio.tmdb;syncMetadataModes();}
    var t=document.getElementById('tamStatus');
    t.textContent=d.tamtaro?'Tamtaro '+d.tamtaro:'Tamtaro ?';
    t.className=d.tamtaro?'pill good':'pill bad';
    if(d.metadata){
      ['tmdb','tvdb'].forEach(function(service){
        var available=d.metadata[service]===true;
        var select=document.getElementById(service+'Mode');
        select.querySelector('option[value="instance"]').disabled=!available;
        if(!available&&select.value==='instance')select.value='personal';
      });
      syncMetadataModes();
      if(!d.metadata.tmdb||!d.metadata.tvdb)document.getElementById('metadataHint').textContent='La instancia no ofrece todas las claves compartidas ahora. Para los servicios no disponibles, usa una clave propia.';
    }
  }catch(e){
    document.getElementById('wizardStatus').textContent='Wizard sin conexión';
    document.getElementById('wizardStatus').className='pill bad';
  }
  syncServiceSummary();
}
function syncPasswordLogin(){
  var stremio=document.getElementById('platform').value==='stremio';
  var show=!stremio||passwordLoginMode;
  document.getElementById('passwordLoginRow').hidden=!show;
  document.getElementById('connectBtn').hidden=!show;
  document.getElementById('showPasswordLogin').textContent=passwordLoginMode?'ocultar correo y contraseña':'con correo y contraseña';
}
function consumeStremioReturn(){
  var hash=location.hash||'';
  if(hash.indexOf(STREMIO_RETURN)!==0)return;
  var match=hash.match(/[?&]key=([^&]+)/);
  history.replaceState(null,'',location.pathname+location.search);
  var state={};try{state=JSON.parse(sessionStorage.getItem('wizard-stremio-login')||'{}');sessionStorage.removeItem('wizard-stremio-login');}catch(_){}
  if(!match){document.getElementById('accountHint').textContent='Stremio no devolvió el acceso. Prueba de nuevo o usa correo y contraseña.';return;}
  if(document.getElementById('platform').value!=='stremio')document.getElementById('platformStremio').click();
  document.getElementById('email').value='';document.getElementById('password').value='';
  document.getElementById('authKey').value=decodeURIComponent(match[1]);
  if(state.remember)document.getElementById('rememberAccount').checked=true;
  document.getElementById('accountHint').textContent='✓ Stremio aprobó el acceso. Conectando…';
  viaStremioSite=true;
  document.getElementById('connectBtn').click();
}
function stopStremioLink(){clearInterval(stremioLinkTimer);stremioLinkTimer=null;stremioLinkCheckNow=null;}
