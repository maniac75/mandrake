function syncDocumentTitle(){document.title='Mandrake — Stremio & Nuvio';}
syncDocumentTitle();
window.addEventListener('pageshow',syncDocumentTitle);
document.addEventListener('visibilitychange',function(){if(!document.hidden)syncDocumentTitle();});

var connected = false;
var backupReady = false;
var preparedBackupId = '';
var analysisDone = false;
var aioPushPlan = null;
var aioInstancePlan = null;
var lastBackupId = '';
var lastRecovery = null;
var latestTamtaro = null;
var installedAddons = [];
var organizerOrder = [];
var organizerCatalogs = {};
var rememberedStorageKey = 'stremio-wizard-account-v1';
var restoringRemembered = false;
var currentWizardStep = 1;
var currentPage=1,pendingPage=0,lastPagedStep=0;
// Declarado aquí porque showWizardStep se llama al iniciar, antes de llegar al final del archivo.
var viewedScreens={},SCREEN_NAMES={'1':'account','2':'backup','3.1':'preferences','3.2':'debrid','4.1':'subtitles','4.2':'metadata','4.3':'tracking','4.4':'extras','5':'review'};
var FINAL_STEP_LABEL={3:'Continuar a complementos →',4:'Continuar a revisión →'};
var maxWizardStep = 1;
var installationComplete = false;
var latestSourceFingerprint = '';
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
    // Clave no exportable: el navegador la usa, pero ningún script puede leerla ni copiarla.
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
  syncAioInstallMode(true);
  var box=document.getElementById('installedAddons');
  var counts={};
  installedAddons.forEach(function(a){var key=addonIdentity(a);if(key)counts[key]=(counts[key]||0)+1;});
  var repeated=Object.keys(counts).filter(function(key){return counts[key]>1;});
  var html='<h3>Complementos instalados ('+installedAddons.length+')</h3>'+
    '<div class="small">Puedes guardar nombres y URL para reinstalarlos manualmente. Las URL pueden incluir claves privadas.</div>'+
    '<div class="actions"><button class="secondary" id="downloadInstalled">Descargar lista de complementos y URL</button></div>';
  if(repeated.length)html+='<p class="small" style="color:var(--warn)">⚠ '+repeated.length+' ID de complemento repetido'+(repeated.length===1?'':'s')+'. Revisa las variantes antes de conservarlas.</p>';
  html+='<details class="installedDisclosure"><summary>Ver complementos instalados ('+installedAddons.length+')</summary>';
  installedAddons.forEach(function(a){
    var key=addonIdentity(a),dup=key&&counts[key]>1;
    html+='<div class="check" style="margin-top:8px;display:block"><b>'+esc(a.index+'. '+a.name)+'</b>'+
      (dup?' <span class="rec-tag tag-redundant">ID REPETIDO</span>':'')+
      '<div class="small">ID: '+esc(a.id||'Sin ID')+'</div><div class="small" style="overflow-wrap:anywhere">URL: '+esc(a.url||'No disponible')+'</div>'+
      (a.url?'<button class="secondary copyAddonUrl" type="button" data-index="'+(a.index-1)+'" style="margin-top:8px;padding:7px 11px">Copiar URL</button>':'')+'</div>';
  });
  html+='</details>';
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
  var profile={format:'stremio-wizard-profile-v1',language:c.language,profileMode:c.profileMode,instanceMode:c.instanceMode,
    noDebrid:c.noDebrid,
    debridServices:c.noDebrid?[]:Array.from(document.querySelectorAll('.debrid .service')).map(function(x){return x.value;}),
    tmdbMode:c.tmdbMode,tvdbMode:c.tvdbMode,rpdbMode:c.rpdbMode,postersPlusStyle:c.postersPlusStyle,
    kids:c.kids,anime:c.anime,no4k:c.no4k,
    cachedOnly:c.cachedOnly,removeWatchHub:c.removeWatchHub,
    trailers:c.trailers,subtitles:c.subtitles,openSubtitles:c.openSubtitles,subSync:c.subSync,subMaker:c.subMaker,
    stores:c.stores,standaloneAddons:c.standaloneAddons,
    audioLanguages:c.audioLanguages,subtitleLanguages:c.subtitleLanguages,watchly:c.watchly,
    startPreset:c.startPreset,catalogGroups:c.catalogGroups};
  return profile;
}
function exportWizardProfile(){downloadJsonFile('Stremio-Wizard-perfil-sin-claves.json',buildWizardProfile());}
// Aplica un perfil sin claves (importado de un archivo o recuperado del borrador de este navegador).
function applyWizardProfile(p){
  ['language','profileMode','instanceMode','tmdbMode','tvdbMode','rpdbMode','postersPlusStyle'].forEach(function(id){
    var el=document.getElementById(id);
    // instanceMode es un campo oculto de valor fijo: sólo se restauran los selectores.
    if(el&&el.options&&p[id]&&Array.from(el.options).some(function(x){return x.value===p[id];}))el.value=p[id];
  });
  setLanguageOrder(p.audioLanguages,p.subtitleLanguages);
  if(p.catalogGroups&&typeof p.catalogGroups==='object')document.querySelectorAll('.catalogGroup').forEach(function(x){if(x.value in p.catalogGroups)x.checked=p.catalogGroups[x.value]===true;});
  if(['recommended','minimal','full','http'].indexOf(p.startPreset)>=0)markPreset(p.startPreset);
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
}
var serviceNames = {
  torbox:'TorBox',
  realdebrid:'Real-Debrid',
  premiumize:'Premiumize',
  alldebrid:'AllDebrid',
  debridlink:'Debrid-Link',
  easydebrid:'EasyDebrid',
  offcloud:'Offcloud',
  debrider:'Debrider',
  easynews:'Easynews (Usenet)'
};

var serviceApiLinks = {
  torbox:'https://torbox.app/settings',
  realdebrid:'https://real-debrid.com/apitoken',
  premiumize:'https://www.premiumize.me/account',
  alldebrid:'https://alldebrid.com/apikeys',
  debridlink:'https://debrid-link.com/webapp/apikey',
  easydebrid:'https://paradise-cloud.com/dashboard/',
  offcloud:'https://offcloud.com/',
  debrider:'https://debrider.app/',
  easynews:'https://www.easynews.com/'
};

var freeStandaloneAddons = new Set(['comet','webstreamr','sootiohttp','torrentsdb','stremthru','mediafusion','cometa','animes']);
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
  // Un servicio marcado como caído sigue sin poder elegirse aunque cambie el modo.
  document.querySelectorAll('input[data-down]').forEach(function(input){input.checked=false;input.disabled=true;});
  syncPelisAvailability();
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

var nuvioToken='';
// Perfiles de Stremio Pro (02-dic-2026): el perfil elegido viaja en cada solicitud; el PIN sólo queda en la memoria de la página.
var stremioProfilesList=[],currentProfileId='',profileMode='one',profilePins={},profileError='';
function masterProfile(){return stremioProfilesList.find(function(p){return p.isMaster;})||{};}
function profileById(id){return stremioProfilesList.find(function(p){return p.id===id;});}
function profileAuthFields(id){
  var p=profileById(id);
  return p&&!p.isMaster?{stremioProfileId:p.id,stremioPin:profilePins[p.id]||''}:{};
}
function authPayload(){
  var isStremio=document.getElementById('platform').value!=='nuvio';
  return Object.assign(isStremio?profileAuthFields(currentProfileId):{},{
    nuvioToken:document.getElementById('platform').value==='nuvio'?nuvioToken:'',
    platform:document.getElementById('platform').value,
    profileId:Number(document.getElementById('profileId').value)||0,
    email:document.getElementById('email').value.trim(),
    password:document.getElementById('password').value,
    authKey:document.getElementById('authKey').value.trim()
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
}
document.getElementById('stremioProfileSel').addEventListener('change',syncProfilePick);
document.getElementById('profileCopyBtn').addEventListener('click',function(){openProfileCopy();});
document.getElementById('profilePins').addEventListener('input',function(e){if(e.target.dataset.profile)profilePins[e.target.dataset.profile]=e.target.value.trim();});
document.getElementById('profileApplyBtn').addEventListener('click',function(){
  var v=document.getElementById('stremioProfileSel').value;
  var missing=Array.from(document.querySelectorAll('.profilePinInput')).filter(function(i){return !i.value.trim();});
  if(missing.length){missing[0].focus();document.getElementById('profileNote').textContent='Escribe el PIN del perfil.';return;}
  profileMode=v==='__all'?'all':'one';
  var target=v==='__all'?masterProfile().id:v;
  if(target===currentProfileId){syncProfilePick();return;}
  currentProfileId=target;
  document.getElementById('connectBtn').click();
});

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
  // Streailer y WatchHub son propios de Stremio: en Nuvio no se instalan, así que no se muestran.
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
  document.getElementById('confirmPlanHint').textContent='Se creará un AIOStreams nuevo y se reemplazará su entrada en '+(nuvio?'tu perfil de Nuvio':'Stremio')+'. Puedes abrir «Ver cambios automáticos» para revisar cada complemento; la URL anterior queda en el respaldo.';
  var applyButton=document.getElementById('configureBtn');
  applyButton.dataset.original='Aplicar en '+platformName();
  if(!applyButton.dataset.busy)applyButton.textContent=applyButton.dataset.original;
}
['stremio','nuvio'].forEach(function(choice){
  document.getElementById('platform'+(choice==='nuvio'?'Nuvio':'Stremio')).addEventListener('click',function(){
    var input=document.getElementById('platform');
    if(input.value===choice)return;
    input.value=choice;
    input.dispatchEvent(new Event('change'));
  });
});
document.getElementById('platform').addEventListener('change',function(){
  document.getElementById('password').value='';
  document.getElementById('authKey').value='';
  document.getElementById('profileId').innerHTML='<option value="1">Se detectará al conectar</option>';
  disconnectState('Elige la cuenta de '+platformName()+' y vuelve a conectar.');
  syncPlatform();
});
document.getElementById('profileId').addEventListener('change',function(){
  disconnectState('Conecta el perfil de Nuvio seleccionado para crear su respaldo.');
  if(hasAuth(authPayload()))document.getElementById('connectBtn').click();
});
syncPlatform();

function collect(){
  syncPelisAvailability();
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
    profileMode:document.getElementById('profileMode').value,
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
    no4k:document.getElementById('no4k').checked,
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

var backupVaultKey='stremio-wizard-backups-v2';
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

// Tarjeta de cuenta conectada: reemplaza las formas de entrar y lleva el botón para continuar.
function showConnectedCard(platform,account,notice){
  var section=document.querySelector('section[data-step="1"]'),card=document.getElementById('connectedCard');
  var name=platform==='nuvio'?'Nuvio':'Stremio';
  document.getElementById('connectedText').textContent='Conectado a '+name;
  document.getElementById('connectedWho').textContent=account?(account.indexOf('@')>0?'Cuenta: '+account:account.charAt(0).toUpperCase()+account.slice(1)):'';
  // Cada botón va con su explicación debajo: qué hace «Continuar» y qué hace «Revisar y actualizar».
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
document.getElementById('changeAccount').addEventListener('click',function(){
  disconnectState('Elige cómo conectar tu cuenta.');
  document.querySelector('section[data-step="1"]').scrollIntoView({behavior:'smooth',block:'start'});
});
document.getElementById('connectedForget').addEventListener('click',function(){document.getElementById('forgetAccount').click();});
function disconnectState(message){
  authGeneration++;autoBackupPromise=null;var cb=document.getElementById('connectedBackup');if(cb)cb.textContent='';
  stremioProfilesList=[];currentProfileId='';profileMode='one';profilePins={};
  document.getElementById('profilePick').hidden=true;
  hideConnectedCard();
  nuvioToken='';
  latestSourceFingerprint='';
  document.getElementById('copyAccountsDialog').close();
  connected=false;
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

function syncPelisAvailability(){
  var input=document.getElementById('esPelis');
  if(!input)return;
  var available=document.getElementById('tmdbMode').value==='personal'&&!!document.getElementById('tmdbKey').value.trim();
  input.disabled=isFreeMode()||!available;
  if(input.disabled){input.checked=false;delete input.dataset.freePrevious;}
  input.closest('.check').classList.toggle('freeUnavailable',input.disabled);
}

var aioInstanceHasTmdb=null;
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
  syncPelisAvailability();
}
function posterPatternProblem(value){
  if(!value)return 'Pega el patrón de URL de tu servicio de pósteres.';
  if(!/^https:\/\//i.test(value))return 'El patrón debe empezar con https://.';
  if(!/\{(?:imdb_id|tmdb_id|tvdb_id|id)\??(?:\|[a-z_]+)*\??\}/.test(value))return 'Falta un identificador del título, como {imdb_id} o {tmdb_id}.';
  return '';
}
document.getElementById('posterPattern').addEventListener('input',function(){
  var problem=posterPatternProblem(this.value.trim()),status=document.getElementById('posterPatternStatus');
  status.textContent=this.value.trim()?(problem?'✗ '+problem:'✓ El patrón tiene el formato esperado.'):'';
  status.style.color=problem?'var(--bad)':'var(--good)';
  if(backupReady)clearReview('Cambiaste los pósteres: revisa nuevamente el plan.');
});
function syncPostersPlusPreview(){
  var style=document.getElementById('postersPlusStyle').value;
  // The Shawshank Redemption: mismo título para comparar estilos.
  document.getElementById('postersPlusPreview').src='https://postersplus.elfhosted.com/p/'+encodeURIComponent(style)+'/movie/tt0111161.jpg';
}
document.getElementById('postersPlusStyle').addEventListener('change',function(){
  syncPostersPlusPreview();
  if(backupReady)clearReview('Cambiaste el estilo de pósteres: revisa nuevamente el plan.');
});
document.querySelectorAll('.metadataMode').forEach(function(select){
  select.addEventListener('change',syncMetadataModes);
});
syncMetadataModes();
// En modo Simple no hay selector de TMDB: los campos están a la vista y el modo se deduce de si tienen algo.
function syncSimpleTmdb(){
  if(!document.body.classList.contains('simpleMode'))return;
  var select=document.getElementById('tmdbMode');
  var want=(document.getElementById('tmdbKey').value.trim()||document.getElementById('tmdbToken').value.trim())?'personal':'instance';
  if(select.value!==want){select.value=want;select.dispatchEvent(new Event('change',{bubbles:true}));}
}
['tmdbKey','tmdbToken'].forEach(function(id){document.getElementById(id).addEventListener('input',syncSimpleTmdb);});
function syncTraktChoices(){
  document.getElementById('traktCatalogChoices').hidden=!document.getElementById('traktTokenKey').value.trim();
  ['simkl','mal'].forEach(function(p){document.getElementById(p+'TokenKeyChoices').hidden=!document.getElementById(p+'TokenKey').value.trim();});
  document.getElementById('trackerSyncChoices').hidden=!(document.getElementById('simklTokenKey').value.trim()||document.getElementById('malTokenKey').value.trim());
}
document.querySelectorAll('.tokenPaste').forEach(function(button){
  button.addEventListener('click',async function(){
    var input=document.getElementById(button.dataset.target);
    try{var text=(await navigator.clipboard.readText()||'').trim();
      if(text){input.value=text;input.dispatchEvent(new Event('input'));return;}}catch(_){}
    input.focus();document.getElementById(input.id+'Status').textContent='Pega el Token ID en el campo (mantén presionado o Ctrl/Cmd+V).';
  });
});
document.getElementById('traktTokenPaste').addEventListener('click',async function(){
  var input=document.getElementById('traktTokenKey');
  try{var text=(await navigator.clipboard.readText()||'').trim();
    if(text){input.value=text;input.dispatchEvent(new Event('input'));return;}}catch(_){}
  input.focus();document.getElementById('traktTokenKeyStatus').textContent='Pega el Token ID en el campo (mantén presionado o Ctrl/Cmd+V).';
});
var TOKEN_INPUTS={trakttoken:'traktTokenKey',simkltoken:'simklTokenKey',maltoken:'malTokenKey'};
['tmdb','tmdbtoken','tvdb','rpdb','mdblist','debridio','gemini','trakttoken','simkltoken','maltoken','subdl','subsource'].forEach(function(service){
  var input=document.getElementById(TOKEN_INPUTS[service]||(service==='tmdbtoken'?'tmdbToken':service+'Key'));
  input.addEventListener('input',function(){
    if(service==='tmdb')syncPelisAvailability();
    input.dataset.keyCheck='';input.dataset.checkedValue='';clearTimeout(input.keyTimer);
    document.getElementById(input.id+'Status').textContent=input.value.trim()?'Esperando para comprobar…':'';
    if(TOKEN_INPUTS[service])syncTraktChoices();
    if(input.value.trim())input.keyTimer=setTimeout(function(){validateKeyInput(input,service);},650);
  });
  input.addEventListener('blur',function(){if(input.value.trim())validateKeyInput(input,service);});
});

function syncServiceSummary(){
  var parts=['accessStatus','wizardStatus','aioStatus','tamStatus'].map(function(id){return document.getElementById(id);});
  var pill=document.getElementById('serviceStatus');
  if(!pill)return;
  var bad=parts.some(function(el){return el&&/\bbad\b/.test(el.className);});
  var pending=parts.some(function(el){return el&&!/\b(good|bad)\b/.test(el.className);});
  // Nombra los servicios que fallan (pedido del autor, 02-dic-2026: «¿cómo sé qué servicios están fallando?»).
  var labels={accessStatus:'inicio de sesión',wizardStatus:'servidor del wizard',aioStatus:'AIOStreams (servidor donde se crea)',tamStatus:'plantilla Tamtaro'};
  var failing=parts.filter(function(el){return el&&/\bbad\b/.test(el.className);}).map(function(el){return labels[el.id]||el.textContent;});
  pill.textContent=pending?'Comprobando…':bad?'⚠ No responde: '+failing.join(', ')+'. Puede que la instalación falle; inténtalo en unos minutos.':'✓ Servicios OK';
  pill.className='pill '+(pending?'':bad?'bad':'good');
  pill.title=parts.filter(Boolean).map(function(el){return el.textContent;}).join(' · ');
}

async function health(){
  try{
    var r=await fetch('/api/health',{cache:'no-store'});
    var d=await r.json();
    document.getElementById('wizardStatus').textContent='Wizard v'+d.wizard;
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

// ---- Inicio de sesión con el enlace oficial de Stremio ----
// En Stremio el método principal es «Entrar con Stremio»; correo y contraseña quedan como alternativa.
var passwordLoginMode=false;
function syncPasswordLogin(){
  var stremio=document.getElementById('platform').value==='stremio';
  var show=!stremio||passwordLoginMode;
  document.getElementById('passwordLoginRow').hidden=!show;
  document.getElementById('connectBtn').hidden=!show;
  document.getElementById('showPasswordLogin').textContent=passwordLoginMode?'ocultar correo y contraseña':'con correo y contraseña';
}
document.getElementById('showPasswordLogin').addEventListener('click',function(){
  passwordLoginMode=!passwordLoginMode;syncPasswordLogin();
  if(passwordLoginMode)document.getElementById('email').focus();
});
// Inicio con el sitio de Stremio: vuelve a esta página con la AuthKey en el fragmento (#…),
// que nunca llega al servidor; se borra de la barra de direcciones al leerla.
var STREMIO_RETURN='#stremio-login';
// Stremio no siempre entrega el correo en las sesiones aprobadas desde su sitio.
var viaStremioSite=false;
document.getElementById('stremioLoginBtn').addEventListener('click',function(){
  try{sessionStorage.setItem('wizard-stremio-login',JSON.stringify({remember:document.getElementById('rememberAccount').checked}));}catch(_){}
  var callback=location.origin+location.pathname+STREMIO_RETURN;
  location.href='https://www.stremio.com/login?appName='+encodeURIComponent('Mandrake')+'&appCallback='+encodeURIComponent(callback);
});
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
var stremioLinkTimer=null;
// Safari pausa los temporizadores en segundo plano: al volver a la pestaña, revisar de inmediato.
var stremioLinkCheckNow=null;
document.addEventListener('visibilitychange',function(){if(!document.hidden&&stremioLinkCheckNow)stremioLinkCheckNow();});
function stopStremioLink(){clearInterval(stremioLinkTimer);stremioLinkTimer=null;stremioLinkCheckNow=null;}
document.getElementById('stremioLinkBtn').addEventListener('click',async function(){
  var btn=this,panel=document.getElementById('stremioLinkPanel'),status=document.getElementById('stremioLinkStatus');
  stopStremioLink();
  setBusy(btn,true,'Creando enlace…');
  try{
    // Directo desde el navegador al servicio oficial de Stremio (permite CORS); el wizard no interviene.
    var created=await (await fetch('https://link.stremio.com/api/v2/create?type=Create',{referrerPolicy:'no-referrer'})).json();
    var cr=created&&created.result;
    if(!cr||!cr.success||!/^[A-Za-z0-9]{3,12}$/.test(String(cr.code||'')))throw new Error('Stremio no entregó un enlace. Prueba con correo y contraseña.');
    var link={code:cr.code,link:'https://link.stremio.com/'+cr.code,qrcode:'https://link.stremio.com/qr?data='+encodeURIComponent('https://link.stremio.com/'+cr.code)};
    document.getElementById('stremioLinkOpen').href=link.link;
    document.getElementById('stremioLinkQr').src=link.qrcode;
    document.getElementById('stremioLinkUrl').textContent=link.link.replace('https://','');
    panel.hidden=false;
    status.textContent='Esperando que apruebes en Stremio…';
    var until=Date.now()+5*60*1000,busy=false;
    stremioLinkCheckNow=async function(){
      if(Date.now()>until){stopStremioLink();status.textContent='El enlace venció. Pulsa el botón otra vez para crear uno nuevo.';return;}
      if(busy)return;busy=true;
      try{
        var res=await fetch('https://link.stremio.com/api/v2/read?type=Read&code='+encodeURIComponent(link.code),{referrerPolicy:'no-referrer'});
        var rd=res.status===404||res.status===410?null:await res.json().catch(function(){return {};});
        var r=!rd?{status:'expired'}:(rd.result&&rd.result.authKey)?{status:'approved',authKey:String(rd.result.authKey)}
          :(rd.error&&rd.error.code!==101&&/expired/i.test(String(rd.error.message||'')))?{status:'expired'}:{status:'pending'};
        if(r.status==='approved'){
          stopStremioLink();
          status.textContent='✓ Aprobado. Conectando…';
          document.getElementById('email').value='';document.getElementById('password').value='';
          document.getElementById('authKey').value=r.authKey;
          viaStremioSite=true;
          document.getElementById('connectBtn').click();
          panel.hidden=true;
        }else if(r.status==='expired'){stopStremioLink();status.textContent='El enlace venció. Pulsa el botón otra vez para crear uno nuevo.';}
      }catch(_){}finally{busy=false;}
    };
    stremioLinkTimer=setInterval(stremioLinkCheckNow,3000);
  }catch(err){panel.hidden=false;status.textContent='No se pudo crear el enlace: '+err.message;}
  finally{setBusy(btn,false);}
});

document.getElementById('connectBtn').addEventListener('click',async function(){
  var btn=this,box=document.getElementById('accountResult'),auth=authPayload();
  if(!hasAuth(auth)){
    box.className='result note bad show';
    box.textContent='Ingresa tu correo y contraseña de '+platformName()+'.';
    return;
  }
  setBusy(btn,true,'Conectando…');
  try{
    var remember=auth.platform==='stremio'&&document.getElementById('rememberAccount').checked;
    var d=await post('/api/connect',Object.assign({},auth,{rememberOnDevice:remember}));
    var rememberNotice='';
    if(remember){
      try{await saveRememberedAccount(d.authKey,auth.email);}catch(_){rememberNotice='No se pudo guardar la cuenta en este navegador.';}
    }else if(auth.platform==='stremio')forgetRememberedAccount();
    connected=true;
    nuvioToken=d.nuvioToken||'';
    stremioProfilesList=auth.platform==='nuvio'?[]:(d.stremioProfiles||[]);
    currentProfileId=d.stremioProfileId||'';
    if(auth.platform==='nuvio'){
      var profileSelect=document.getElementById('profileId');
      profileSelect.innerHTML=(d.profiles||[]).map(function(p){
        return '<option value="'+Number(p.profile_index)+'">'+esc(p.name||p.profile_name||'Perfil '+p.profile_index)+'</option>';
      }).join('');
      profileSelect.value=String(d.profileId);
    }
    aioPushPlan=null;
    aioInstancePlan=null;
    document.getElementById('aioPushBtn').disabled=true;
    backupReady=false;
    preparedBackupId='';
    analysisDone=false;
    document.getElementById('nextBackup').hidden=true;
    setBackupLocked(false);
    setSetupLocked(true);
    document.getElementById('configureBtn').disabled=true;
    if(d.backups&&d.backups.length){
      lastBackupId=d.backups[0].id;
      document.getElementById('restoreBtn').style.display='inline-block';
    }else{
      document.getElementById('restoreBtn').style.display='none';
    }
    box.className='result note';
    box.textContent='';
    // Si el servidor no pudo leer el correo de la cuenta, usa el que se escribió o se recordó.
    var typed=(document.getElementById('email').value||'').trim(),shown=d.account||'';
    if(!shown&&/^[^@\s]+@[^@\s]+$/.test(typed)){var at=typed.indexOf('@');shown=typed.slice(0,Math.min(2,Math.max(1,at-1)))+'•••'+typed.slice(at);}
    if(!shown&&viaStremioSite)shown='sesión iniciada en el sitio de Stremio';
    viaStremioSite=false;
    var curProfile=profileById(currentProfileId);
    if(curProfile&&stremioProfilesList.length>1)shown=(shown?shown+' · ':'')+'perfil «'+curProfile.name+'»';
    showConnectedCard(auth.platform,shown,rememberNotice);
    renderProfilePick();
    if(profileError){var pn=document.getElementById('profileNote');pn.textContent=profileError;pn.style.color='var(--bad)';profileError='';}
    else document.getElementById('profileNote').style.color='';
    showInstalledAddons(d.addons);
    latestSourceFingerprint=d.sourceFingerprint||'';
    document.getElementById('nextAccount').hidden=false;
    document.getElementById('quickInstallBtn').hidden=false;
    document.getElementById('checkSetupBtn').hidden=!(d.addons&&d.addons.length);
    document.getElementById('accountHint').textContent=rememberNotice||'';
    restoringRemembered=false;
    startAutoBackup().then(function(){if(rememberNotice)document.getElementById('accountHint').textContent+=' '+rememberNotice;});
    maxWizardStep=2;
    showWizardStep(1);
  }catch(e){
    if(restoringRemembered){
      forgetRememberedAccount();
      document.getElementById('authKey').value='';
      restoringRemembered=false;
    }
    if(currentProfileId&&stremioProfilesList.length>1&&!(profileById(currentProfileId)||{}).isMaster){
      // Falló el acceso al perfil (por ejemplo, PIN incorrecto): se vuelve al principal sin perder la sesión.
      var failedId=currentProfileId,failedName=(profileById(currentProfileId)||{}).name||'';
      currentProfileId=masterProfile().id;profileMode='one';delete profilePins[failedId];
      profileError='No se pudo usar el perfil «'+failedName+'»: '+e.message+' Se volvió al perfil principal.';
      setTimeout(function(){document.getElementById('connectBtn').click();},50);
      return;
    }
    disconnectState('');
    box.className='result note bad show';
    box.textContent=e.message+' Si la sesión guardada venció, vuelve a conectar la cuenta.';
  }finally{setBusy(btn,false);}
});

// Respaldo automático al conectar (29-nov-2026): un tercio de las visitas se iba en el paso 2.
// El respaldo se crea solo; «Continuar» lleva directo a preferencias. El paso 2 queda para restaurar y opciones avanzadas.
var autoBackupPromise=null,authGeneration=0;
function addonHost(u){try{return new URL(String(u).replace(/^stremio:\/\//,'https://')).host;}catch(_){return '';}}
function syncKeepCount(){
  var el=document.getElementById('keepCount');if(!el)return;
  var all=document.querySelectorAll('.keepExisting').length,kept=document.querySelectorAll('.keepExisting:checked').length;
  el.textContent='Ahora: conservas '+kept+' de '+all+'.';
}
document.addEventListener('change',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('keepExisting'))syncKeepCount();});
document.addEventListener('click',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('selectGroup'))setTimeout(syncKeepCount,0);});
function startAutoBackup(){
  var hint=document.getElementById('accountHint');
  var cardLine=document.getElementById('connectedBackup');
  var say=function(t){hint.textContent=t;cardLine.textContent=t;};
  var gen=authGeneration;
  say('Creando el respaldo de seguridad de tus complementos…');
  autoBackupPromise=runBackup(document.getElementById('backupBtn'),true).then(function(ok){
    if(gen!==authGeneration)return false; // la cuenta cambió: no pisar el estado de la cuenta nueva
    if(ok){
      say('✓ Respaldo de seguridad creado y verificado. Pulsa «Continuar».');
      // Copia propia opcional: el botón original queda en el paso 2, que ahora casi nadie ve.
      var dl=document.createElement('button');
      dl.type='button';dl.className='linkButton';dl.textContent='Descargar copia JSON';
      dl.addEventListener('click',function(){var j=document.getElementById('downloadJsonBackup');if(j)j.click();});
      cardLine.appendChild(document.createTextNode(' '));cardLine.appendChild(dl);
    }
    else say('✗ No se pudo crear el respaldo automático. Pulsa «Continuar» para reintentarlo.');
    return ok;
  });
  return autoBackupPromise;
}
document.getElementById('backupBtn').addEventListener('click',function(){runBackup(this,false);});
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
    var mode=document.getElementById('aioInstallMode').value;
    var gen=authGeneration;
    var d=await post('/api/backup',Object.assign({},authPayload(),{aioConfig:aioConfig}));
    if(gen!==authGeneration)return false; // la cuenta o el perfil cambió mientras se respaldaba
    if(!d.verified)throw new Error('El servidor no confirmó la verificación');
    var partial=false;
    preparedBackupId=partial?'':d.backupId;
    lastBackupId=d.backupId;
    backupReady=!partial;
    installationComplete=false;
    analysisDone=false;
    aioInstancePlan=null;
    aioPushPlan=null;
    document.getElementById('aioPushBtn').disabled=true;
    document.getElementById('organizer').hidden=partial;
    document.getElementById('factoryFold').hidden=partial;
    if(!partial)renderOrganizer(true);
    setSetupLocked(partial);
    maxWizardStep=partial?2:3;
    if(!auto)showWizardStep(2);
    document.getElementById('nextBackup').hidden=partial;
    if(!partial){
      document.getElementById('backupBtn').className='secondary';
      document.getElementById('backupBtn').dataset.original='Rehacer respaldo';
      document.getElementById('backupBtn').textContent='Rehacer respaldo';
      document.querySelector('.backupCallout .section-kicker').textContent='RESPALDO VERIFICADO ✓';
      document.querySelector('.backupCallout p').textContent='Ya puedes pulsar «Continuar a preferencias» aquí mismo.';
      document.getElementById('backupIntro').textContent='Tus complementos y sus URL quedaron guardados y verificados. El AIOStreams anterior no se modificó.';
    }
    var notice=document.getElementById('backupNotice');
    notice.className='note'+(partial?' bad':' good');
    notice.textContent=partial?'Tu lista de complementos está respaldada. Para actualizar el AIOStreams existente, adjunta su exportación JSON y crea otra copia.':'Respaldo verificado. '+(mode==='new'?'Se instalará un AIOStreams nuevo y el anterior permanecerá intacto.':'Puedes continuar con tus preferencias.');
    document.getElementById('configureBtn').disabled=true;
    document.getElementById('restoreBtn').style.display='inline-block';
    var lines=[
      '✓ COPIA CREADA Y VERIFICADA',
      'Complementos protegidos: '+d.count,
      'AIOStreams anterior: '+(d.aio.needed?(d.aio.protected?'ajustes respaldados ('+(d.aio.source==='imported'?'exportación adjunta':'lectura de la instancia')+')':mode==='new'?'URL respaldada; ajustes internos no disponibles':'ajustes internos pendientes de respaldo'):'no hay AIOStreams instalado'),
      'Creado: '+new Date(d.createdAt).toLocaleString(),
      'Huella: '+d.fingerprint,
      '',
      'Se instalará un AIOStreams nuevo; el anterior no se modificará.'
    ];
    box.className='result note'+(partial?' bad':' good')+' show';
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
    document.getElementById('accountHint').textContent=partial?'El AIOStreams actual requiere la contraseña original o su exportación JSON para actualizarlo.':'Copia verificada ✓. Ya puedes configurar.';
    return !partial;
  }catch(e){
    backupReady=false;
    preparedBackupId='';
    document.getElementById('nextBackup').hidden=true;
    document.getElementById('backupBtn').className='primary';
    document.getElementById('backupBtn').dataset.original='Crear respaldo seguro';
    document.querySelector('.backupCallout .section-kicker').textContent='RESPALDO PENDIENTE';
    document.querySelector('.backupCallout p').textContent='No se pudo crear el respaldo. Revisa el mensaje de error y vuelve a pulsar «Crear respaldo seguro».';
    syncAioInstallMode();
    setSetupLocked(true);
    box.className='result note bad show';
    box.textContent='No se habilitó la configuración: '+e.message;
    return false;
  }finally{setBusy(btn,false);}
}

document.getElementById('restoreJsonBtn').addEventListener('click',function(){
  if(connected) document.getElementById('restoreJsonInput').click();
});

document.getElementById('restoreJsonInput').addEventListener('change',async function(){
  var file=this.files&&this.files[0];
  if(!file)return;
  var box=document.getElementById('backupStatus');
  try{
    var parsed=JSON.parse(await file.text());
    var addons=parsed&&parsed.result&&Array.isArray(parsed.result.addons)
      ?parsed.result.addons
      :(Array.isArray(parsed)?parsed:null);
    if(!addons)throw new Error('El archivo no tiene el formato de respaldo de Stremio/Bootstrapper.');
    if(!confirm('Esto reemplazará la colección actual por '+addons.length+' complementos del JSON. Antes se creará un respaldo de seguridad. ¿Continuar?'))return;
    var payload=Object.assign({},authPayload(),{addons:addons});
    var d=await post('/api/restore-json',payload);
    lastBackupId=d.safetyBackupId;
    document.getElementById('restoreBtn').style.display='inline-block';
    backupReady=false;
    preparedBackupId='';
    clearReview();
    setSetupLocked(true);
    resetWizardStep(2);
    document.getElementById('nextBackup').hidden=true;
    box.className='result note good show';
    box.textContent='✓ JSON restaurado ('+d.restored+' complementos). Se guardó un respaldo de seguridad del estado anterior. Crea ahora un respaldo seguro del estado restaurado para continuar.';
    try{showInstalledAddons((await post('/api/connect',authPayload())).addons);}catch(_){document.getElementById('installedAddons').className='result note';}
  }catch(e){
    box.className='result note bad show';
    box.textContent=e.message;
  }finally{
    this.value='';
  }
});

document.getElementById('restoreBtn').addEventListener('click',async function(){
  if(!connected||!lastBackupId)return;
  if(!confirm('¿Restaurar exactamente el respaldo anterior?'))return;
  var btn=this,box=document.getElementById('backupStatus');
  setBusy(btn,true,'Restaurando…');
  try{
    var payload=Object.assign({},authPayload(),{backupId:lastBackupId});
    var d=await post('/api/restore',payload);
    backupReady=false;
    preparedBackupId='';
    clearReview();
    setSetupLocked(true);
    resetWizardStep(2);
    document.getElementById('nextBackup').hidden=true;
    box.className='result note good show';
    box.textContent='✓ Colección '+platformName()+' restaurada ('+d.restored+' complementos). '+(d.aioConfig?'La configuración interna de AIOStreams está en la exportación descargable y debe importarse en AIOStreams. ':'El respaldo no contiene configuración interna de AIOStreams. ')+(d.collectionsRestored?'También se restauraron las colecciones de inicio de Nuvio. ':'')+'Crea un nuevo respaldo para continuar.';
    if(d.aioConfig){
      var a=document.createElement('button');a.className='secondary';a.textContent='Descargar configuración AIOStreams anterior';
      a.addEventListener('click',function(){downloadJsonFile('AIOStreams-config-restaurada.json',d.aioConfig);});
      box.appendChild(a);
    }
    try{showInstalledAddons((await post('/api/connect',authPayload())).addons);}catch(_){document.getElementById('installedAddons').className='result note';}
  }catch(e){
    box.className='result note bad show';
    box.textContent=e.message;
  }finally{setBusy(btn,false);}
});

document.getElementById('addDebridBtn').addEventListener('click',function(){
  addDebrid('premiumize');
  if(backupReady)clearReview('Cambiaste opciones: revisa nuevamente el plan.');
});
document.getElementById('withDebridBtn').addEventListener('click',function(){
  if(!isFreeMode())return;
  document.getElementById('debridMode').value='debrid';
  if(!document.querySelector('.debrid'))addDebrid('torbox');
  syncDebridMode(true);
});
document.getElementById('noDebridBtn').addEventListener('click',function(){
  if(isFreeMode())return;
  document.getElementById('debridMode').value='free';
  syncDebridMode(true);
});

document.addEventListener('click',function(e){
  var button=e.target.closest('button.selectGroup');
  if(!button)return;
  var group=document.getElementById(button.dataset.group);
  if(!group)return;
  var checked=button.dataset.checked==='true',seen=new Set(),changed=false;
  group.querySelectorAll('input[type="checkbox"]').forEach(function(input){
    if(input.disabled)return;
    var key=input.dataset.addonId;
    var next=checked&&(!key||!seen.has(key));
    if(key)seen.add(key);
    if(input.checked!==next){input.checked=next;changed=true;}
  });
  if(changed&&backupReady&&button.dataset.group!=='existingAddons')clearReview('Cambiaste opciones: revisa nuevamente el plan.');
});

document.querySelectorAll('.setupCard[data-step="3"], .setupCard[data-step="4"]').forEach(function(card){
  card.addEventListener('input',function(e){
    if(!backupReady||e.target.classList.contains('keepExisting'))return;
    clearReview('Cambiaste opciones: revisa nuevamente el plan.');
  });
  card.addEventListener('change',function(e){
    if(!backupReady||e.target.classList.contains('keepExisting'))return;
    clearReview('Cambiaste opciones: revisa nuevamente el plan.');
  });
});

['email','password','authKey'].forEach(function(id){
  document.getElementById(id).addEventListener('input',function(){
    if(id!=='authKey')document.getElementById('authKey').value='';
    if(connected)disconnectState('Cambiaste la autenticación. Conecta nuevamente la cuenta.');
  });
});

var healthUnchecked=[];
document.getElementById('reviewBtn').addEventListener('click',async function(){
  var btn=this,box=document.getElementById('analysisResult');
  // Antes de armar el plan se comprueba qué servicios opcionales responden; los caídos se desmarcan y se avisa.
  setBusy(btn,true,'Comprobando servicios…');
  healthUnchecked=healthUnchecked.concat(await refreshServiceHealth(9000)).filter(function(x,i,a){return a.indexOf(x)===i;});
  setBusy(btn,false);
  var c=collect();
  var previous=document.getElementById('configureResult');
  previous.className='result note';
  previous.textContent='';
  if(!backupReady||!preparedBackupId){
    // Tras aplicar una configuración el respaldo ya se usó: para volver a aplicar se crea uno nuevo aquí mismo,
    // en vez de mandar al usuario a buscar el paso de respaldo.
    if(installationComplete&&lastRecovery&&!confirm('Vas a preparar una nueva aplicación y esta pantalla, con las credenciales de AIOStreams, se cerrará. ¿Ya las guardaste?'))return;
    box.className='result note show';
    box.textContent='Creando un respaldo nuevo antes de revisar…';
    setBusy(btn,true,'Respaldando…');
    var backedUp=false;
    try{backedUp=await runBackup(document.getElementById('backupBtn'),true);}catch(_){backedUp=false;}
    setBusy(btn,false);
    if(!backedUp||!backupReady||!preparedBackupId){
      box.className='result note bad show';
      box.textContent='No se pudo crear el respaldo. Ábrelo desde «Respaldo y restauración», en el paso 1, y vuelve a intentar.';
      return;
    }
    maxWizardStep=5;showWizardStep(5);
    box.className='result note';box.textContent='';
    c=collect();
  }
  if(!c.noDebrid&&!c.debrids.length){
    box.className='result note bad show';
    box.textContent='Agrega al menos un Debrid con su API key o elige «No tengo Debrid».';
    return;
  }
  setBusy(btn,true,'Revisando…');
  try{
    if(!await checkEnteredKeys(3)||!await checkEnteredKeys(4))throw new Error('Corrige las claves marcadas antes de revisar el plan.');
    c.preparedBackupId=preparedBackupId;
    var d=await post('/api/analyze',c);
    var summary=['Complementos actuales: '+d.count];
    var downNow=Array.from(document.querySelectorAll('input[data-down]')).map(function(i){var b=i.closest('.check').querySelector('label b');return b?b.textContent:i.value;});
    healthUnchecked=healthUnchecked.filter(function(x){return downNow.indexOf(x)>=0;});
    if(healthUnchecked.length)summary.push('⚠ No responden en este momento y no se instalarán ahora: '+healthUnchecked.join(', ')+'. Puedes aplicar igual y volver más tarde por ellos.');
    if(c.noDebrid)summary.push('Modo gratuito: AIOStreams usará fuentes HTTP/P2P compatibles y no configurará ningún servicio Debrid.');

    if(d.aio){
      if(d.aio.compatibleInstance){
        summary.push('AIOStreams detectado en '+(d.aio.host||'fortheweak.cloud'));
        if(d.aio.services&&d.aio.services.length)summary.push('Servicios AIOStreams actuales: '+d.aio.services.join(', '));
        if(d.aio.appliedTemplates&&d.aio.appliedTemplates.length){
          var tam=d.aio.appliedTemplates.find(function(x){return x.id==='tamtaro.complete';});
          if(tam&&latestTamtaro&&tam.version!==latestTamtaro)summary.push('⚠ Tamtaro '+tam.version+' → '+latestTamtaro);
          else if(tam&&latestTamtaro)summary.push('✓ Tamtaro '+tam.version+' actualizado');
        }
      }else{
        summary.push('AIOStreams detectado en otra instancia ('+(d.aio.host||'desconocida')+')');
        summary.push(c.aioInstallMode==='new'?'→ Se instalará otro AIOStreams en el servidor recomendado y la URL anterior quedará en el respaldo.':c.instanceMode==='keep'?'→ No se puede actualizar esta instancia desde el wizard. Elige cambiar.':'→ Se instalará en la instancia recomendada; la URL anterior quedará en el respaldo.');
      }
    }else{
      summary.push('AIOStreams no detectado → se creará uno nuevo.');
    }

    var fixed=d.plans.filter(function(p){return p.action!=='ask';});
    var asks=d.plans.filter(function(p){return p.action==='ask';});
    var additions=d.additions||[];
    if(d.aioPreview){
      aioInstancePlan=d.aioPreview.instance||null;
      if(d.aioPreview.instance){
        var ins=d.aioPreview.instance;
        summary.push(ins.changing?'Instancia AIOStreams: '+ins.from+' → '+ins.to+' (AIOStreams nuevo; el anterior no se modifica y su URL queda respaldada).':
          'Instancia AIOStreams: '+(ins.from||'sin AIOStreams instalado')+' → '+ins.to+(ins.from?' (se actualiza la instalación existente).':' (nueva instalación).'));
      }
      aioPushPlan=null;
      document.getElementById('aioPushBtn').disabled=true;
      summary.push('Perfil a aplicar: '+d.aioPreview.profile+' · Tamtaro '+d.aioPreview.templateVersion);
      summary.push('AIOStreams anterior: '+(d.aioPreview.previousProtected?'configuración interna respaldada':d.aioPreview.newInstallation?'queda intacto; su URL está respaldada, pero sus ajustes internos no están disponibles':'sin configuración interna respaldada'));
      if(d.aioPreview.changedFields)summary.push((d.aioPreview.newInstallation?'Diferencias con el AIOStreams anterior':'Campos AIOStreams que cambiarán')+' ('+d.aioPreview.changedFields.length+' mostrados): '+d.aioPreview.changedFields.join(', '));
      else if(d.aioPreview.newInstallation)summary.push('AIOStreams nuevo: se aplicará el perfil seleccionado desde cero.');
      else summary.push('Comparación detallada AIOStreams no disponible: adjunta su exportación en el respaldo.');
    }
    var willAdd=additions.length+fixed.filter(function(p){return p.action==='replace';}).length;
    var willRemove=fixed.filter(function(p){return p.action!=='replace';}).length;
    var html='<div class="planOverview"><h3>Así quedará tu '+esc(platformName())+'</h3><ul>'+
      '<li><span aria-hidden="true">＋ </span>Se instalarán <b>'+willAdd+'</b> '+(c.noDebrid?'complementos configurados por el wizard (modo gratuito, sin Debrid).':'complementos configurados por el wizard.')+'</li>'+
      (willRemove?'<li><span aria-hidden="true">✕ </span>Se quitarán <b>'+willRemove+'</b> complementos repetidos, caídos o reemplazados.</li>':'')+
      (asks.length?'<li><span aria-hidden="true">✋ </span>Tienes <b>'+asks.length+'</b> complementos que no son parte de la configuración recomendada. <b>Los que marques abajo se conservan; los que no marques se quitan.</b> <span id="keepCount"></span></li>':'')+
      '<li><span aria-hidden="true">🛡 </span>Todo lo que tienes hoy quedó en el <b>respaldo verificado</b>: puedes volver atrás cuando quieras desde «Respaldo y restauración», en el paso 1.</li>'+
      '</ul></div>';
    html+='<details class="fold" id="planTech"><summary>Detalles técnicos</summary><pre>'+esc(summary.join('\n'))+'</pre></details>';
    html+='<details class="fold" id="planDetails"><summary>Ver cambios automáticos ('+(additions.length+fixed.length)+')</summary>';

    additions.forEach(function(p){
      html+='<div class="check" style="margin:7px 0;align-items:flex-start"><div style="min-width:25px">＋</div><div><b>'+esc(p.name)+'</b> <span class="badge">AGREGAR</span><div class="small">'+esc(p.reason)+'</div></div></div>';
    });

    fixed.forEach(function(p){
      var action=p.action==='replace'?'REEMPLAZAR':'ELIMINAR';
      var icon=p.action==='replace'?'↻':'✕';
      html+='<div class="check" style="margin:7px 0;align-items:flex-start"><div style="min-width:25px">'+icon+'</div><div><b>'+esc(p.name)+'</b> <span class="badge">'+action+'</span> '+(p.duplicate?'<span class="rec-tag tag-redundant">ID REPETIDO</span>':'')+'<div class="small">'+esc(p.reason)+'</div></div></div>';
    });

    html+='</details>';
    if(asks.length){
      html+='<h3>Tus otros complementos: marca los que quieres conservar</h3>';
      html+='<div class="small" style="margin-bottom:8px">Los marcados se vuelven a agregar con su misma configuración. Los que no marques se quitan, pero siguen en tu respaldo. Si hay variantes con el mismo ID, elige sólo una.</div>';
      html+='<div class="actions" style="margin:0 0 10px"><button class="secondary selectGroup" type="button" data-group="existingAddons" data-checked="true">Seleccionar todos</button><button class="secondary selectGroup" type="button" data-group="existingAddons" data-checked="false">Borrar selección</button></div><div id="existingAddons">';
      var seenAsk={};
      asks.forEach(function(p){
        var key=addonIdentity(p),duplicate=!!(key&&seenAsk[key]);
        if(key)seenAsk[key]=true;
        html+='<div class="check" style="margin:7px 0"><input class="keepExisting" type="checkbox" '+'value="'+(p.index-1)+'" data-addon-id="'+esc(key)+'"><label style="flex:1"><b>'+esc(p.name)+'</b> '+(duplicate?'<span class="rec-tag tag-redundant">ID REPETIDO · ELIGE UNO</span>':'<span class="rec-tag tag-rec">AGREGAR AL PERFIL</span>')+'<div class="small" title="'+esc(p.url||'')+'">'+esc(addonHost(p.url)||'Sin URL')+'</div><div class="small">'+esc(p.reason)+'</div></label></div>';
      });
      html+='</div>';
    }

    analysisDone=true;
    document.getElementById('confirmPlanCheck').checked=false;
    document.getElementById('confirmPlanCheck').disabled=false;
    document.getElementById('confirmPlan').hidden=false;
    document.getElementById('configureBtn').disabled=true;
    box.className='result note good show';
    box.innerHTML=html;
    syncKeepCount();
    document.getElementById('workHint').textContent='Plan revisado. Puedes configurar cuando estés conforme.';
  }catch(e){
    analysisDone=false;
    document.getElementById('confirmPlan').hidden=true;
    document.getElementById('confirmPlanCheck').checked=false;
    aioPushPlan=null;
    aioInstancePlan=null;
    document.getElementById('aioPushBtn').disabled=true;
    document.getElementById('configureBtn').disabled=true;
    box.className='result note bad show';
    box.textContent=e.message;
  }finally{setBusy(btn,false);}
});

document.getElementById('analysisResult').addEventListener('change',function(e){
  if(!e.target.classList.contains('keepExisting')||!e.target.checked)return;
  var key=e.target.dataset.addonId;
  if(!key)return;
  this.querySelectorAll('.keepExisting').forEach(function(other){
    if(other!==e.target&&other.dataset.addonId===key)other.checked=false;
  });
});

document.getElementById('validateBtn').addEventListener('click',async function(){
  var urls=collect().customAddons,hint=document.getElementById('validateHint'),btn=this;
  if(!urls.length){hint.textContent='No hay URLs para validar.';return;}
  setBusy(btn,true,'Validando…');
  var out=[];
  for(var i=0;i<urls.length;i++){
    try{
      var d=await post('/api/validate-addon',{url:urls[i]});
      out.push('✓ '+d.name+' ('+d.id+')');
    }catch(e){out.push('✗ '+urls[i]+' — '+e.message);}
  }
  hint.textContent=out.join(' · ');
  setBusy(btn,false);
});

document.getElementById('aioPushBtn').addEventListener('click',async function(){
  var btn=this,box=document.getElementById('configureResult');
  if(!analysisDone||!backupReady||!preparedBackupId||!aioPushPlan||!document.getElementById('confirmPlanCheck').checked)return;
  var c=collect();
  c.preparedBackupId=preparedBackupId;
  c.expectedHash=aioPushPlan.expectedHash;
  c.proposedHash=aioPushPlan.proposedHash;
  if(!confirm('¿Actualizar la configuración completa de AIOStreams en '+aioPushPlan.host+'? Se guardará una copia antes del cambio. La URL y los demás complementos se conservarán.'))return;
  setBusy(btn,true,'Enviando configuración…');
  try{
    var d=await post('/api/aio-push',c);
    if(d.backupId)lastBackupId=d.backupId;
    box.className='result note good show';
    box.textContent=d.unchanged?'AIOStreams ya tiene este perfil; no hubo cambios.':
      'AIOStreams actualizado y verificado en '+d.host+'. La URL y la colección Stremio siguen iguales. '+
      (d.manifestChanged?'Cambió el manifiesto: actualiza o reinstala sólo AIOStreams en Stremio para que reconozca los nuevos catálogos o recursos.':'No cambió el manifiesto: no necesitas reinstalar.');
    clearReview('Push completado. Revisa nuevamente antes de enviar otros cambios.');
  }catch(e){box.className='result note bad show';box.textContent='No se pudo actualizar AIOStreams: '+e.message;}
  finally{setBusy(btn,false);}
});

// ---- Copiar a otros perfiles de Stremio ----
function otherProfiles(){return stremioProfilesList.filter(function(p){return p.id!==currentProfileId;});}
var NO_ADDON_PERM=' (sin permiso de complementos en la app)';
function lockedHint(p){return p&&p.canManageAddons===false?' En Stremio, «'+p.name+'» no tiene permiso para administrar complementos: si el problema sigue, actívalo en los perfiles de Stremio (desde la cuenta principal) y vuelve a intentarlo.':'';}
function afterInstallProfiles(box){
  if(document.getElementById('platform').value==='nuvio'||stremioProfilesList.length<2)return;
  var wrap=document.createElement('div');wrap.className='note';wrap.id='profilesAfter';wrap.style.marginTop='14px';
  box.appendChild(wrap);
  if(profileMode==='all'){
    wrap.innerHTML='<b>Otros perfiles</b><div class="small" id="profilesAfterState">Copiando la configuración a los demás perfiles…</div>';
    copyToAllProfiles(wrap.querySelector('#profilesAfterState'));
  }else{
    wrap.innerHTML='<b>¿Usas otros perfiles de Stremio?</b><div class="small">Copia esta configuración, completa o solo algunos complementos, a otro perfil. Antes se respalda ese perfil.</div>'+
      '<div class="actions"><button class="primary" type="button" id="copyProfileAfter">Copiar a otro perfil</button></div>';
    wrap.querySelector('#copyProfileAfter').addEventListener('click',function(){openProfileCopy();});
  }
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
      lines.push(reviewLine('✓','«'+esc(p.name)+'»: '+r.total+' complementos'+(r.watchly==='own'?', con su propio Watchly':'')+'.'));
    }catch(e){lines.push(reviewLine('✗','«'+esc(p.name)+'»: no se pudo copiar ('+esc(e.message)+'). Ese perfil quedó como estaba.'+esc(lockedHint(p))));}
    state.innerHTML=lines.join('');
  }
  state.innerHTML=lines.join('')+'<div class="small">Lo que ya tenían esos perfiles y no es parte de esta configuración se conservó. Cierra y vuelve a abrir Stremio en cada perfil.</div>';
}
function openProfileCopy(){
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
document.getElementById('copyAccountsBtn').addEventListener('click',openCopyAccounts);
document.getElementById('closeCopyAccounts').addEventListener('click',function(){document.getElementById('copyAccountsDialog').close();});

function offerSecondPlatform(sourceAuth, sourceFingerprint, container) {
  var sourceName=sourceAuth.platform==='nuvio'?'Nuvio':'Stremio';
  var targetPlatform=sourceAuth.platform==='nuvio'?'stremio':'nuvio';
  var targetName=targetPlatform==='nuvio'?'Nuvio':'Stremio';
  var box=container||document.getElementById('copyAccountsContent');
  var panel=document.createElement('div');
  panel.className='note';
  panel.style.marginTop='18px';
  // Rediseño 02-dic-2026 (pedido del autor: no se entendía qué hacer ni qué botón apretar): tres pasos numerados,
  // un solo botón principal a la vez y, al terminar, «Listo» con botón para cerrar.
  panel.className='copyFlow';
  panel.innerHTML='<h3>Copiar a '+targetName+'</h3>'+
    '<p class="small">'+sourceName+' no se modifica. Antes de cambiar '+targetName+', el wizard la respalda.'+
      (targetPlatform==='nuvio'?' Cinemeta y Streailer no se copian porque Nuvio no los usa; AIOStreams y el resto quedan iguales.':' Se conservan Cinemeta y Streailer si ya estaban en Stremio.')+'</p>'+
    '<button class="secondary" type="button" id="transferOpen" hidden>Configurar mi '+targetName+'</button>'+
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
      '<div id="transferStatus" class="small" role="status" style="margin-top:12px"></div></div>';
  box.appendChild(panel);
  panel.querySelector('#transferOpen').hidden=true;
  panel.querySelector('#transferForm').hidden=false;
  var form=panel.querySelector('#transferForm'),status=panel.querySelector('#transferStatus');
  var connect=panel.querySelector('#transferConnect'),preview=panel.querySelector('#transferPreview'),check=panel.querySelector('#transferCheck');
  var plan=panel.querySelector('#transferPlan'), connectedTarget=null, transferBackup='';
  function stepState(n,state){var el=panel.querySelector('#copyStep'+n);if(!el)return;el.classList.toggle('done',state==='done');el.setAttribute('aria-disabled',state==='off'?'true':'false');}
  function reveal(el){try{el.scrollIntoView({behavior:'smooth',block:'nearest'});}catch(_){}}
  panel.querySelector('#transferOpen').addEventListener('click',function(){
    form.hidden=false;this.hidden=true;
  });
  function targetAuth(){
    return {platform:targetPlatform,
      email:panel.querySelector('#transferEmail').value.trim(),
      password:panel.querySelector('#transferPassword').value,
      authKey:'',
      profileId:targetPlatform==='nuvio'?Number(panel.querySelector('#transferProfile')?.value||0):0};
  }
  form.addEventListener('input',function(e){if(plan.contains(e.target))return;connectedTarget=null;transferBackup='';preview.disabled=true;check.disabled=true;plan.hidden=true;stepState(1,'on');stepState(2,'off');stepState(3,'off');connect.className='primary';});
  form.addEventListener('change',function(e){if(plan.contains(e.target))return;transferBackup='';plan.hidden=true;});
  connect.addEventListener('click',async function(){
    var auth=targetAuth();
    if(!hasAuth(auth)){status.textContent='Ingresa el acceso de '+targetName+'.';return;}
    setBusy(connect,true,'Conectando⬦');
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
      }
      connectedTarget=targetAuth();
      preview.disabled=false;check.disabled=false;
      stepState(1,'done');stepState(2,'on');connect.className='secondary';
      status.textContent='✓ Entraste a '+targetName+'. Sigue con el paso 2: «Ver qué se copiará».';
      reveal(panel.querySelector('#copyStep2'));
    }catch(error){status.textContent='No se pudo conectar: '+error.message;}
    finally{setBusy(connect,false);}
  });
  check.addEventListener('click',async function(){
    if(!connectedTarget)return;
    setBusy(check,true,'Comprobando…');
    try {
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
    setBusy(preview,true,'Respaldando⬦');
    try{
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
        setBusy(button,true,'Instalando⬦');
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
          if(applied.collections&&applied.collections.applied){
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
document.getElementById('configureBtn').addEventListener('click',async function(){
  var btn=this,box=document.getElementById('configureResult'),c=collect();
  if(!backupReady||!preparedBackupId){
    box.className='result note bad show';
    box.textContent='Respaldo no válido. Crea uno nuevo antes de configurar.';
    return;
  }
  if(!analysisDone||!document.getElementById('confirmPlanCheck').checked){
    box.className='result note bad show';
    box.textContent='Primero revisa el plan final.';
    return;
  }
  c.preparedBackupId=preparedBackupId;
  if(!confirm(aioInstancePlan&&aioInstancePlan.changing
    ?'¿Cambiar AIOStreams de '+aioInstancePlan.from+' a '+aioInstancePlan.to+' y aplicar el plan? El respaldo conservará la instalación anterior.'
    :'Respaldo verificado y plan revisado. ¿Aplicar la configuración a '+platformName()+'?'))return;
  box.className='result note';
  box.textContent='';
  setBusy(btn,true,'Configurando…');
  document.getElementById('workHint').textContent='Aplicando cambios. No cierres esta pestaña.';
  try{
    // Interruptor de prueba (?prueba=reintento): simula que los opcionales no respondieron, para ver el reintento automático.
    var d=await post('/api/configure',/[?&]prueba=reintento\b/.test(location.search)?Object.assign({},c,{simulateSkipped:true}):c);
    // El borrador (sin claves) se conserva para que, al volver, las casillas sigan como se dejaron.
    saveDraft();trackView('done');
    lastConfigureOptions=c;
    lastBackupId=d.backupId;
    lastRecovery=d.aio&&d.aio.recovery;
    showInstalledAddons(d.addons);
    document.getElementById('restoreBtn').style.display='inline-block';

    var details=[
      'Copia de seguridad: '+(localBackupLabel(d.backupLabel)||'guardada en este navegador'),
      d.collections?(d.collections.applied?'Colecciones de inicio de Nuvio: '+d.collections.count+' agregadas':'Colecciones de inicio de Nuvio: no se pudieron agregar'):'Colecciones de inicio de Nuvio: no aplica',
      'AIOStreams: '+(c.profileMode==='tamtaro'?'configuración predeterminada de Tamtaro':'configuración recomendada')+' · Tamtaro '+d.aio.templateVersion,
      'Verificación '+platformName()+': '+(d.verification&&d.verification.collection?'correcta':'no confirmada'),
      'AIOStreams: '+(d.verification&&d.verification.aioOnline?'en línea':'sin respuesta'),
      'AIOMetadata: '+(d.verification&&d.verification.metadataOnline?'en línea':'sin respuesta')].concat(
      d.skippedAddons&&d.skippedAddons.length?['Omitidos porque no respondieron: '+d.skippedAddons.join(', ')]:[]
    );
    var recoveryHtml='';
    if(lastRecovery){
      recoveryHtml='<div class="aioCredentialsCard" aria-label="Credenciales de AIOStreams">'+
        '<h3>Guarda esta clave para editar AIOStreams</h3>'+
        '<p>Estas son las credenciales de administración del AIOStreams que acaba de crear el wizard. Las necesitarás para volver a entrar y cambiar su configuración más adelante.</p>'+
        '<div class="credentialGrid">'+
          '<div class="credentialBox"><span class="small">UUID de AIOStreams</span><code class="credentialValue">'+esc(lastRecovery.uuid)+'</code></div>'+
          '<div class="credentialBox"><span class="small">Clave de edición / contraseña</span><code class="credentialValue">'+esc(lastRecovery.password)+'</code></div>'+
        '</div>'+
        '<div class="credentialActions">'+
          '<button class="secondary" id="copyAioUuid" type="button">Copiar UUID</button>'+
          '<button class="secondary" id="copyAioPassword" type="button">Copiar clave</button>'+
          '<button class="secondary" id="copyAioCredentials" type="button">Copiar ambos</button>'+
          (window.PasswordCredential&&navigator.credentials?'<button class="primary" id="storeAioCredentials" type="button">Guardar en el navegador</button>':'')+
          '<button class="secondary" id="exportAioCsv" type="button">Descargar para gestor de contraseñas</button>'+
          '<button class="secondary" id="rememberAioBtn" type="button">Recordar en este navegador para actualizarlo después</button>'+
        '</div>'+
        '<p class="small" id="aioSaveHint" hidden></p>'+
        '<div class="credentialWarning"><b>Importante:</b> el wizard no guarda esta contraseña en el servidor ni en sus respaldos. Se mantiene sólo durante esta sesión y en el JSON que descargues. <b>Antes de cerrar o recargar esta página, guárdala en un gestor de contraseñas o en otro lugar seguro.</b></div>'+
      '</div>';
    }
    box.className='result note good show';
    box.innerHTML='<div class="successBanner" role="status"><div class="successIcon" aria-hidden="true">✓</div><div><h2>¡Lo lograste! '+platformName()+' está configurado</h2><p>Se instalaron <span id="installedTotal">'+d.total+'</span> complementos: '+d.managed+' configurados por el wizard y '+d.preserved+' conservados. La colección quedó verificada en tu cuenta.</p></div></div>'+
      recoveryHtml+
      (d.skippedAddons&&d.skippedAddons.length?'<div class="note skippedNote" id="skippedNote"><b id="skippedTitle">Terminando la instalación…</b><div class="small" id="skippedIntro">Algunos servicios tardaron en responder. El wizard los está instalando ahora; no tienes que hacer nada.</div><ul class="small" id="skippedList">'+d.skippedAddons.map(function(x){return '<li>'+esc(String(x).replace(/: .*$/,''))+'</li>';}).join('')+'</ul><div class="actions"><button class="primary" id="retrySkippedBtn" type="button" hidden>Reintentar lo que faltó</button></div><div class="small" id="retrySkippedStatus" role="status"></div></div>':'')+
      '<div class="note setupTest" id="setupTest"><b>Prueba automática</b><div class="small" id="setupTestStatus" role="status"></div><div class="actions"><button class="secondary" id="setupTestBtn" type="button" hidden>Probar de nuevo</button></div></div>'+
      '<div class="note howToCheck"><b>Cómo comprobar que funciona:</b> abre '+platformName()+' (si ya estaba abierto, ciérralo y vuelve a abrirlo), busca una película conocida y entra a su ficha. Deberían aparecer enlaces de AIOStreams en la lista de fuentes. Si no aparece nada, espera un minuto y vuelve a intentar.'+
        (d.collections&&d.collections.applied?' En Nuvio verás además nuevas filas en el inicio: Ver ahora, Géneros, Décadas y más.':'')+'</div>'+
      '<div class="note subtitleSyncTip"><b>↗ Extra opcional: Subtitle Sync</b><div class="small">Busca subtítulos en tus idiomas y los ajusta al archivo exacto que estás viendo. Funciona mejor con TorBox. El wizard no lo instala: se configura en su propia página con una cuenta gratuita de OpenSubtitles. <a class="link" href="https://subtitlesync.stream" target="_blank" rel="noopener">Abrir subtitlesync.stream</a></div></div>'+
      '<div class="supportCard"><h3>☕ ¿Te ahorró tiempo?</h3><p>Mandrake es gratis y lo mantengo yo: arreglo los complementos que se caen y pruebo nuevos. Si te sirvió, un aporte ayuda a que siga así.</p>'+
        '<div class="supportButtons"><a class="kofi" href="https://ko-fi.com/supermaniac" target="_blank" rel="noopener noreferrer">☕ Apoyar en Ko-fi</a>'+
        '<a class="ghs" href="https://github.com/sponsors/maniac75" target="_blank" rel="noopener noreferrer">♥ GitHub Sponsors</a></div></div>'+
      (d.platform==='nuvio'&&Array.isArray(d.profiles)&&d.profiles.length>1?
        '<div class="note nuvioProfiles"><b>¿Tienes más perfiles en Nuvio?</b><div class="small">Copia esta misma configuración a otros perfiles de la cuenta. Antes de cambiar cada perfil, el wizard guarda su respaldo.</div>'+
        '<div class="checks">'+d.profiles.filter(function(p){return p.id!==d.profileId;}).map(function(p){
          return '<div class="check"><input class="nuvioProfileTarget" type="checkbox" value="'+Number(p.id)+'" id="np'+Number(p.id)+'"><label for="np'+Number(p.id)+'"><b>'+esc(p.name)+'</b></label></div>';
        }).join('')+'</div>'+
        '<div class="actions"><button class="primary" id="applyOtherProfiles" type="button">Aplicar a los perfiles marcados</button></div><div class="small" id="otherProfilesStatus"></div></div>':'')+
      watchlyResultHtml(d)+
      '<details class="fold customize" id="customizeFold"><summary>Cambiar el orden de las filas del inicio (opcional)</summary>'+
        '<div class="small" style="margin:8px 0">'+(d.platform==='nuvio'
          ?'Sube o baja complementos: el orden define qué filas y fuentes aparecen primero. En Nuvio, los catálogos de cada complemento se eligen dentro de la app.'
          :'El wizard ya dejó un orden recomendado: no necesitas cambiar nada.')+
        ' Antes de guardar se crea un respaldo de seguridad.</div>'+
        (d.platform==='nuvio'?'':'<ul class="small customizeHow"><li>En Stremio, las filas del inicio salen agrupadas por complemento, en el orden de esta lista. «Subir» o «Bajar» mueve juntas todas las filas de ese complemento.</li><li>«Ver sus filas» muestra las filas de cada complemento: desmarca las que no quieras ver o cámbiales el nombre.</li><li>El orden de las filas dentro de un mismo complemento no se cambia aquí: lo define ese complemento.</li></ul>')+
        '<div id="customizeList"></div>'+
        '<div class="actions"><button class="primary" id="customizeSave" type="button">Guardar orden y catálogos</button></div>'+
        '<div class="small" id="customizeResult"></div></details>'+
      traktGuideHtml(d.platform,!!(d.watchly&&(d.watchly.installed||d.watchly.reused)),d.trakt)+
      (d.platform==='nuvio'?fusionBadgesHtml():'')+
      '<details class="fold"><summary>Ver detalles de la instalación</summary><pre>'+esc(details.join('\n'))+'</pre></details>'+
      '<div class="actions">'+(lastRecovery?'<button class="secondary" id="downloadRecovery" type="button">Descargar JSON con credenciales AIOStreams</button>':'')+
      '<button class="secondary" id="downloadInstalledAfter" type="button">Descargar lista y URL de complementos</button>'+
      '<button class="secondary" id="showInstalledAfter" type="button">Ver complementos instalados</button>'+
       '<button class="primary" id="copyAfterSuccess" type="button">Usar esta configuración también en '+(d.platform==='nuvio'?'Stremio':'Nuvio')+'</button></div>'+
      (lastRecovery?'<p class="small">El JSON contiene otra copia del UUID, la clave de edición y la URL de instalación de AIOStreams. Guárdalo también en privado. El respaldo de '+platformName()+' permite restaurar la colección anterior, pero <b>no guarda esta clave de AIOStreams</b>.</p>':'<p class="small">Guarda la lista de URL para reinstalar los complementos más adelante. El respaldo de '+platformName()+' permite restaurar la colección anterior.</p>');

    var retryBtn=document.getElementById('retrySkippedBtn');
    if(retryBtn)retryBtn.addEventListener('click',retrySkipped);
    document.getElementById('setupTestBtn').addEventListener('click',runSetupTest);
    // Si algo no respondió al aplicar, se termina de instalar solo antes de la prueba automática.
    if(d.skippedAddons&&d.skippedAddons.length)autoRetrySkipped().then(runSetupTest,runSetupTest);
    else runSetupTest();

    var otherProfilesButton=document.getElementById('applyOtherProfiles');
    if(otherProfilesButton)otherProfilesButton.addEventListener('click',async function(){
      var targets=Array.from(document.querySelectorAll('.nuvioProfileTarget:checked')).map(function(x){return Number(x.value);});
      var status=document.getElementById('otherProfilesStatus');
      if(!targets.length){status.textContent='Marca al menos un perfil.';return;}
      if(!confirm('¿Copiar la configuración de este perfil a '+targets.length+' perfil(es)? Sus complementos actuales se reemplazarán; cada uno queda respaldado antes del cambio.'))return;
      setBusy(otherProfilesButton,true,'Aplicando…');
      try{
        // Un perfil por solicitud: Cloudflare limita las llamadas externas que puede hacer cada solicitud.
        var all=[];
        for(var ti=0;ti<targets.length;ti++){
          status.textContent='Aplicando perfil '+(ti+1)+' de '+targets.length+'…';
          var one=await post('/api/nuvio-apply-profiles',Object.assign({},authPayload(),{targetProfiles:[targets[ti]],includeCollections:true}));
          all=all.concat(one.results||[]);
        }
        var r={results:all};
        status.innerHTML=r.results.map(function(x){
          return x.ok?'✓ '+esc(x.name)+': '+x.total+' complementos'+(x.collections?' y colecciones':'')+'.':'✗ '+esc(x.name)+': '+esc(x.error);
        }).join('<br>');
      }catch(e){status.textContent='No se pudo aplicar: '+e.message;}
      finally{setBusy(otherProfilesButton,false);}
    });

    if(lastRecovery){
      var uuidButton=document.getElementById('copyAioUuid');
      var passwordButton=document.getElementById('copyAioPassword');
      var bothButton=document.getElementById('copyAioCredentials');
      if(uuidButton)uuidButton.addEventListener('click',function(){copyTextValue(lastRecovery.uuid,uuidButton,'UUID copiado ✓');});
      if(passwordButton)passwordButton.addEventListener('click',function(){copyTextValue(lastRecovery.password,passwordButton,'Clave copiada ✓');});
      if(bothButton)bothButton.addEventListener('click',function(){
        copyTextValue('AIOStreams\nUUID: '+lastRecovery.uuid+'\nClave de edición: '+lastRecovery.password,bothButton,'Credenciales copiadas ✓');
      });
      var aioOrigin='';
      try{aioOrigin=new URL(lastRecovery.manifestUrl).origin;}catch(_){}
      var saveHint=document.getElementById('aioSaveHint');
      var storeButton=document.getElementById('storeAioCredentials');
      if(storeButton)storeButton.addEventListener('click',async function(){
        try{
          // Chrome/Edge: abre el aviso nativo "¿Guardar contraseña?" del navegador.
          await navigator.credentials.store(new PasswordCredential({id:lastRecovery.uuid,password:lastRecovery.password,
            name:'AIOStreams'+(aioOrigin?' ('+new URL(aioOrigin).hostname+')':'')}));
          storeButton.textContent='Guardado en el navegador ✓';
          saveHint.hidden=false;
          saveHint.textContent='Queda guardado para este sitio. Búscalo como «AIOStreams» en el gestor de contraseñas del navegador.';
        }catch(_){
          saveHint.hidden=false;
          saveHint.textContent='El navegador no permitió guardarlo. Usa «Descargar para gestor de contraseñas» o cópialo a mano.';
        }
      });
      var rememberAioBtn=document.getElementById('rememberAioBtn');
      if(rememberAioBtn)rememberAioBtn.addEventListener('click',async function(){
        try{
          await saveRememberedAio(lastRecovery.uuid,lastRecovery.password,aioPrefsFromForm());
          rememberAioBtn.textContent='Recordado en este navegador ✓';rememberAioBtn.disabled=true;
          saveHint.hidden=false;saveHint.textContent='Quedó cifrado en este navegador. Para actualizar AIOStreams después, conecta tu cuenta y pulsa «Revisar y actualizar».';
        }catch(_){saveHint.hidden=false;saveHint.textContent='Este navegador no permitió guardarlo cifrado.';}
      });
      var csvButton=document.getElementById('exportAioCsv');
      if(csvButton)csvButton.addEventListener('click',function(){
        // Formato CSV de Chrome: lo importan Contraseñas de Apple, Chrome, Edge, 1Password y Bitwarden.
        var cell=function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"';};
        var csv='name,url,username,password,note\r\n'+[
          'AIOStreams',aioOrigin||'',lastRecovery.uuid,lastRecovery.password,
          'Creado con Mandrake el '+new Date().toISOString().slice(0,10)
        ].map(cell).join(',')+'\r\n';
        var blob=new Blob([csv],{type:'text/csv'});
        var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='AIOStreams-para-importar.csv';a.click();
        setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
        saveHint.hidden=false;
        saveHint.innerHTML='<b>Importa el archivo en tu gestor y luego bórralo</b>: contiene la clave sin cifrar. En Mac: app Contraseñas › Archivo › Importar contraseñas.';
      });
    }

    var dl=document.getElementById('downloadRecovery');
    if(dl)dl.addEventListener('click',function(){
      var blob=new Blob([JSON.stringify(lastRecovery,null,2)],{type:'application/json'});
      var a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download='AIOStreams-recovery.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });

    document.getElementById('downloadInstalledAfter').addEventListener('click',downloadInstalledList);
    latestSourceFingerprint=d.sourceFingerprint||'';
    startCustomizer(d.addons,d.platform);
    var copyAfter=document.getElementById('copyAfterSuccess');
    if(copyAfter)copyAfter.addEventListener('click',openCopyAccounts);
    afterInstallProfiles(box);
    document.getElementById('showInstalledAfter').addEventListener('click',function(){showWizardStep(2);});
    backupReady=false;
    preparedBackupId='';
    clearReview();
    document.getElementById('organizer').hidden=true;document.getElementById('factoryFold').hidden=true;
    setSetupLocked(true);
    installationComplete=true;
    document.getElementById('applyCard').classList.remove('locked');
    showWizardStep(5);
    document.getElementById('accountHint').textContent='Configuración aplicada. Tu respaldo anterior sigue disponible para restaurar.';
    box.scrollIntoView({behavior:'smooth',block:'start'});
  }catch(e){
    document.getElementById('configureBtn').disabled=true;
    analysisDone=false;
    box.className='result note bad show';
    box.textContent='No se aplicó completamente: '+e.message+'. El respaldo verificado sigue disponible.';
  }finally{
    setBusy(btn,false);
    document.getElementById('workHint').textContent='';
  }
});

document.getElementById('forgetAccount').addEventListener('click',function(){
  forgetRememberedAccount();
  ['email','password','authKey'].forEach(function(id){document.getElementById(id).value='';});
  disconnectState('Cuenta olvidada en este navegador. Puedes conectarte con otra cuenta.');
  document.getElementById('accountResult').className='result note';
  document.getElementById('accountResult').textContent='';
});
document.getElementById('rememberAccount').addEventListener('change',function(){
  if(!this.checked)forgetRememberedAccount();
});
document.getElementById('organizerList').addEventListener('change',function(e){
  if(!e.target.classList.contains('organizerCatalog'))return;
  var index=Number(e.target.dataset.index),key=e.target.dataset.key;
  var selected=new Set(organizerCatalogs[index]||[]);
  if(e.target.checked)selected.add(key);else selected.delete(key);
  organizerCatalogs[index]=Array.from(selected);
});
document.getElementById('organizerList').addEventListener('click',function(e){
  var btn=e.target.closest('.orderMove');if(!btn)return;
  var from=Number(btn.dataset.position),to=from+Number(btn.dataset.dir);
  if(to<0||to>=organizerOrder.length)return;
  var moved=organizerOrder.splice(from,1)[0];organizerOrder.splice(to,0,moved);
  renderOrganizer(false);
});
document.getElementById('organizeBtn').addEventListener('click',async function(){
  if(!backupReady||!preparedBackupId)return;
  if(!confirm('¿Guardar el nuevo orden y los catálogos seleccionados en '+platformName()+'? El respaldo permite deshacerlo.'))return;
  var btn=this,box=document.getElementById('organizeResult');
  setBusy(btn,true,'Guardando…');
  try{
    var d=await post('/api/organize',Object.assign({},authPayload(),{
      preparedBackupId:preparedBackupId,order:organizerOrder,catalogChoices:organizerCatalogs
    }));
    showInstalledAddons(d.addons);
    backupReady=false;preparedBackupId='';clearReview('El orden cambió. Crea un nuevo respaldo antes de configurar.');
    setSetupLocked(true);
    resetWizardStep(2);
    document.getElementById('nextBackup').hidden=true;
    document.getElementById('organizer').hidden=true;document.getElementById('factoryFold').hidden=true;
    box.className='result note good show';
    box.textContent='Orden y catálogos verificados. Crea un respaldo nuevo para seguir.';
    document.getElementById('backupStatus').className='result note';
  }catch(e){box.className='result note bad show';box.textContent=e.message;}
  finally{setBusy(btn,false);}
});
document.getElementById('exportProfile').addEventListener('click',exportWizardProfile);
document.getElementById('importProfile').addEventListener('click',function(){document.getElementById('profileInput').click();});
document.getElementById('profileInput').addEventListener('change',async function(){
  var file=this.files&&this.files[0];if(!file)return;
  try{
    if(file.size>100000)throw new Error('El archivo de perfil es demasiado grande.');
    var p=JSON.parse(await file.text());
    if(p.format!=='stremio-wizard-profile-v1')throw new Error('Formato de perfil no reconocido.');
    applyWizardProfile(p);
    if(backupReady)clearReview('Perfil importado. Revisa nuevamente el plan.');
    alert(isFreeMode()?'Perfil importado en modo gratuito. Revisa tus opciones y URLs personales antes de continuar.':'Perfil importado. Ingresa tus claves Debrid y URLs personales antes de revisar.');
  }catch(e){alert('No se pudo importar: '+e.message);}
  finally{this.value='';}
});
// Instalación rápida: idioma y Debrid en una sola pantalla y luego el plan; lo demás queda con lo recomendado
// (los valores del modo Simple, sin pedir TMDB). «Paso a paso» es el recorrido completo de siempre.
var quickModeSaved=null;
function isQuickMode(){return document.body.classList.contains('quickMode');}
function setQuickMode(on){
  if(on===isQuickMode())return;
  document.body.classList.toggle('quickMode',on);
  if(on){quickModeSaved=document.body.classList.contains('simpleMode')?'simple':'custom';setWizardMode('simple',false);}
  else{if(quickModeSaved)setWizardMode(quickModeSaved,false);quickModeSaved=null;}
  applyPages();syncFloatingNext();
}
document.getElementById('quickExit').addEventListener('click',function(){setQuickMode(false);goToPage(1);});
document.getElementById('quickInstallBtn').addEventListener('click',function(){setQuickMode(true);leaveAccountStep(this);});
document.getElementById('nextAccount').addEventListener('click',function(){setQuickMode(false);leaveAccountStep(this);});
async function leaveAccountStep(btn){
  if(!connected)return;
  if(!backupReady&&autoBackupPromise){setBusy(btn,true,'Terminando el respaldo…');try{await autoBackupPromise;}finally{setBusy(btn,false);}}
  if(backupReady){advanceWizardStep(3);return;}
  // Si el respaldo automático falló, el paso 2 muestra el motivo y el botón para reintentar.
  advanceWizardStep(2);
}

// Revisar mi configuración: detecta complementos caídos o retirados y permite quitarlos con respaldo.
// ---- «Revisar y actualizar» ampliado (02-dic-2026): ¿está todo funcionando? ----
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

document.getElementById('checkSetupBtn').addEventListener('click',async function(){
  var btn=this, box=document.getElementById('checkSetupResult');
  setBusy(btn,true,'Revisando…');
  box.className='result note show';box.textContent='Revisando cada complemento instalado…';
  try{
    var d=await post('/api/check-setup',authPayload());
    var problems=d.results.filter(function(r){return r.status==='down'||r.status==='retired';});
    var okCount=d.counts.ok||0;
    var html=reviewDiagnosticsHtml(d)+'<b>Revisión de '+d.total+' complementos:</b> '+okCount+' responden bien'+
      (problems.length?', '+problems.length+' con problemas.':'.')+
      (d.checked<d.total?'<div class="small">Se revisaron los primeros '+d.checked+'.</div>':'');
    if(problems.length){
      html+='<div class="checks" style="margin-top:10px">'+problems.map(function(r,i){
        var why=r.status==='retired'?'Retirado: ya no se mantiene.':'No responde'+(r.detail?' ('+esc(r.detail)+')':'')+'.';
        return '<div class="check"><input class="removeAddon" type="checkbox" checked id="rmA'+i+'" value="'+esc(r.url)+'"><label for="rmA'+i+'"><b>'+esc(r.name)+'</b><div class="small">'+why+'</div></label></div>';
      }).join('')+'</div>'+
      '<div class="actions"><button class="primary" id="removeAddonsBtn" type="button">Quitar los marcados (con respaldo)</button></div>'+
      '<div class="small">Si un complemento no responde, puede ser una caída temporal. Si es uno que instaló el wizard, al terminar el wizard se vuelve a instalar con la configuración actual.</div>';
    }else{
      html+='<div class="small">✓ No hay complementos caídos ni retirados.</div>';
    }
    var updates=d.results.filter(function(r){return r.update;});
    if(updates.length){
      html+='<div id="updatesSection"><h3 style="margin-top:14px">Hay versiones nuevas de '+updates.length+' complemento(s)</h3>'+
        '<div class="small">Se actualizan desde su misma dirección: tus claves y ajustes no cambian. Antes se guarda un respaldo.</div>'+
        '<div class="checks" style="margin-top:8px">'+updates.map(function(r,i){
          var what=r.update.contentOnly?'Catálogos o funciones nuevas':(r.update.from||'?')+' → '+(r.update.to||'?');
          return '<div class="check"><input class="refreshAddon" type="checkbox" checked id="upA'+i+'" value="'+esc(r.url)+'"><label for="upA'+i+'"><b>'+esc(r.name)+'</b><div class="small">'+esc(what)+'</div></label></div>';
        }).join('')+'</div>'+
        '<div class="actions"><button class="primary" id="refreshAddonsBtn" type="button">Actualizar los marcados (con respaldo)</button></div></div>';
    }else if(d.platform!=='nuvio'){
      html+='<div class="small" style="margin-top:8px">✓ Todos tus complementos están en su versión más reciente.</div>';
    }else{
      html+='<div class="small" style="margin-top:8px">Nuvio lee la versión al día de cada complemento por sí solo.</div>';
    }
    if(d.aioManageable){
      html+='<div class="note" id="aioUpdateBox" style="margin-top:14px"><b>AIOStreams: ponerlo al día</b>'+
        '<div class="small">Aplica la configuración más reciente del wizard (plantilla Tamtaro y ajustes) conservando tus servicios Debrid y sus claves. Necesita la clave de edición de tu AIOStreams; el wizard no la guarda.</div>'+
        '<div id="aioCredState" class="small" style="margin:8px 0"></div>'+
        '<div id="aioCredFields" class="grid" hidden>'+
          '<div><label for="aioUpdUuid">UUID de AIOStreams</label><input id="aioUpdUuid" autocomplete="username" spellcheck="false" value="'+esc(d.aioUuid||'')+'" readonly></div>'+
          '<div><label for="aioUpdPass">Clave de edición / contraseña</label><input id="aioUpdPass" type="password" autocomplete="current-password"></div>'+
        '</div>'+
        '<details class="fold" id="aioTmdbFold" style="margin:8px 0"><summary>Claves de TMDB (si AIOStreams te las pide)</summary>'+
          '<div class="small">Déjalas en blanco para conservar las que ya tiene. Están en <a class="link" href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer noopener">tu página de API de TMDB ↗</a>.</div>'+
          '<div class="grid"><div><label for="aioUpdTmdbKey">Clave de API (la corta)</label><input id="aioUpdTmdbKey" type="password" autocomplete="off"><div class="small keyStatus" id="aioUpdTmdbKeyStatus" role="status"></div></div>'+
          '<div><label for="aioUpdTmdbToken">Token de lectura (el largo, «eyJ…»)</label><input id="aioUpdTmdbToken" type="password" autocomplete="off"><div class="small keyStatus" id="aioUpdTmdbTokenStatus" role="status"></div></div></div></details>'+
        '<div class="check" id="aioRememberRow" hidden><input id="aioUpdRemember" type="checkbox" checked><label for="aioUpdRemember">Recordar en este navegador para la próxima vez (cifrado)</label></div>'+
        '<div class="actions"><button class="secondary" id="aioFromBrowser" type="button" hidden>Usar la guardada en el navegador</button><button class="secondary" id="aioPreviewBtn" type="button">Ver qué cambia</button><button class="primary" id="aioApplyBtn" type="button" hidden>Actualizar AIOStreams</button></div>'+
        '<div id="aioUpdateResult" class="small"></div></div>';
    }
    if(!d.hasAio)html+='<div class="small">Esta cuenta no tiene AIOStreams: el wizard te lo puede instalar.</div>';
    box.className='result note show '+(problems.length?'warn':'good');
    box.innerHTML=html;
    var refreshBtn=document.getElementById('refreshAddonsBtn');
    if(refreshBtn)refreshBtn.addEventListener('click',async function(){
      var urls=Array.from(box.querySelectorAll('.refreshAddon:checked')).map(function(x){return x.value;});
      if(!urls.length){alert('Marca al menos un complemento.');return;}
      setBusy(refreshBtn,true,'Actualizando…');
      try{
        var r=await post('/api/refresh-addons',Object.assign({},authPayload(),{urls:urls,sourceFingerprint:d.sourceFingerprint}));
        if(r.backupId)backupVaultAdd(r.backupId);
        var sec=document.getElementById('updatesSection');
        if(r.updated.length){
          sec.innerHTML='<div class="note good" style="margin-top:14px"><b>✓ '+(r.updated.length===1?'1 complemento actualizado':r.updated.length+' complementos actualizados')+'</b>'+
            '<div class="small">Respaldo: '+esc(localBackupLabel(r.backupLabel)||'guardado en este navegador')+'. Cierra y vuelve a abrir Stremio para verlos.</div>'+
            '<details style="margin-top:6px"><summary class="small">Ver detalle</summary><ul class="small" style="margin:6px 0;padding-left:18px">'+
            r.updated.map(function(u){return '<li>'+esc(u.name)+(u.contentOnly||!u.to?'':' → '+esc(u.to))+'</li>';}).join('')+'</ul></details></div>';
        }else{
          sec.innerHTML='<div class="note good" style="margin-top:14px">✓ '+esc(r.message||'Ya estaban al día.')+'</div>';
        }
      }catch(e){alert('No se pudo actualizar: '+e.message);setBusy(refreshBtn,false);}
    });
    if(d.aioManageable)setupAioUpdate(d);
    setupReviewDiagnostics(d);
    var rm=document.getElementById('removeAddonsBtn');
    if(rm)rm.addEventListener('click',async function(){
      var urls=Array.from(box.querySelectorAll('.removeAddon:checked')).map(function(x){return x.value;});
      if(!urls.length){alert('Marca al menos un complemento.');return;}
      if(!confirm('¿Quitar '+urls.length+' complemento(s) de tu cuenta? Antes se guarda un respaldo para poder volver atrás.'))return;
      setBusy(rm,true,'Quitando…');
      try{
        var r=await post('/api/remove-addons',Object.assign({},authPayload(),{removeUrls:urls,sourceFingerprint:d.sourceFingerprint}));
        box.className='result note show good';
        box.innerHTML='✓ Se quitaron: '+r.removed.map(esc).join(', ')+'. Tu cuenta queda con '+r.total+' complementos. Respaldo: '+esc(localBackupLabel(r.backupLabel)||'guardado en este navegador')+'.';
      }catch(e){box.className='result note show bad';box.textContent='No se pudieron quitar: '+e.message;}
      finally{setBusy(rm,false);}
    });
  }catch(e){box.className='result note show bad';box.textContent='No se pudo revisar: '+e.message;}
  finally{setBusy(btn,false);}
});
document.getElementById('nextBackup').addEventListener('click',function(){if(backupReady)advanceWizardStep(3);});
document.getElementById('confirmPlanCheck').addEventListener('change',function(){
  document.getElementById('configureBtn').disabled=!(analysisDone&&this.checked);
  document.getElementById('aioPushBtn').disabled=!(analysisDone&&this.checked&&aioPushPlan);
});
document.querySelectorAll('[data-goto]').forEach(function(btn){
  btn.addEventListener('click',function(){var n=Number(btn.dataset.goto);if(n===4&&isQuickMode()&&btn.closest('#applyCard'))n=3;if(n<=currentWizardStep||installationComplete&&n===5)showWizardStep(n);});
});
document.getElementById('nextPreferences').addEventListener('click',async function(){
  var hint=document.getElementById('preferencesHint');
  if(isFreeMode()){
    hint.textContent='Modo gratuito activo: se usarán fuentes HTTP/P2P compatibles.';
    afterPreferences();
    return;
  }
  var entries=Array.from(document.querySelectorAll('.debrid')).map(function(row){
    return {service:row.querySelector('.service').value,key:row.querySelector('.key').value.trim()};
  });
  var filled=entries.filter(function(entry){return !!entry.key;});
  if(!filled.length){hint.textContent='Ingresa la API key de tu servicio Debrid o elige «No tengo Debrid».';document.querySelector('.debrid .key')?.focus();return;}
  if(filled.length!==entries.length){hint.textContent='Completa o elimina las filas Debrid sin API key.';return;}
  if(new Set(filled.map(function(entry){return entry.service;})).size!==filled.length){hint.textContent='Hay servicios Debrid repetidos. Conserva una sola fila por servicio.';return;}
  var usenetRow=Array.from(document.querySelectorAll('.debrid')).find(function(row){return row.querySelector('.service').value==='easynews';});
  if(usenetRow&&!usenetRow.querySelector('.secret').value){hint.textContent='Ingresa la contraseña de Easynews.';usenetRow.querySelector('.secret').focus();return;}
  if(usenetRow&&filled.length<2){hint.textContent='Easynews se suma a un servicio Debrid de torrents: agrega uno, o usa el modo gratuito.';return;}
  hint.textContent='Comprobando las claves Debrid…';
  if(!await checkEnteredKeys(3)){hint.textContent='Corrige la clave indicada antes de continuar.';return;}
  hint.textContent='';saveRememberedKeys();afterPreferences();
});
function afterPreferences(){
  if(!isQuickMode()){advanceWizardStep(4);return;}
  advanceWizardStep(5);
  document.getElementById('reviewBtn').click();
}
document.getElementById('nextAddons').addEventListener('click',function(){
  if(!backupReady)return;
  saveRememberedKeys();
  advanceWizardStep(5);
  document.getElementById('reviewBtn').click();
});
function floatingAction(){
  var id;
  if(currentWizardStep===1)id=connected?'quickInstallBtn':(document.getElementById('platform').value==='stremio'&&!passwordLoginMode?'stremioLoginBtn':'connectBtn');
  else if(currentWizardStep===2)id=backupReady?'nextBackup':'backupBtn';
  else if(currentWizardStep===3)id='nextPreferences';
  else if(currentWizardStep===4)id='nextAddons';
  else if(currentWizardStep===5){
    if(installationComplete)id='';
    else if(!analysisDone)id='reviewBtn';
    else if(!document.getElementById('confirmPlanCheck').checked)id='confirmPlanCheck';
    else id='configureBtn';
  }
  return id?document.getElementById(id):null;
}
// El botón real ya se ve en pantalla: no hace falta repetirlo flotando.
function targetOnScreen(target){
  var rects=target.getClientRects();if(!rects.length)return false;
  // visualViewport descuenta las barras de Safari; basta con que asome parte del botón real.
  var r=rects[0],vh=window.visualViewport?window.visualViewport.height:window.innerHeight;
  return r.bottom>0&&r.top<vh-40;
}
function syncFloatingNext(){
  var floating=document.getElementById('floatingNext'),target=floatingAction();
  if(!target||targetOnScreen(target)){floating.hidden=true;return;}
  floating.hidden=false;
  var busy=target.disabled&&!!target.querySelector('.spinner');
  floating.disabled=busy;
  floating.classList.toggle('isDisabled',target.disabled&&!busy);
  floating.setAttribute('aria-disabled',target.disabled?'true':'false');
  var label=target.id==='confirmPlanCheck'?'Confirmar plan para aplicar':target.textContent.trim();
  floating.innerHTML='<span class="fnStep">Paso '+({1:1,2:1,3:2,4:3,5:4})[currentWizardStep]+'/4</span><span class="fnLabel">'+esc(label)+'</span>';
  floating.setAttribute('aria-label',label);
}
var floatScrollQueued=false;
window.addEventListener('scroll',function(){
  if(floatScrollQueued)return;floatScrollQueued=true;
  requestAnimationFrame(function(){floatScrollQueued=false;syncFloatingNext();});
},{passive:true});
window.addEventListener('resize',syncFloatingNext);
if(window.visualViewport){window.visualViewport.addEventListener('resize',syncFloatingNext);window.visualViewport.addEventListener('scroll',syncFloatingNext);}
document.getElementById('floatingNext').addEventListener('click',function(){
  var target=floatingAction();
  if(!target)return;
  if(target.disabled){
    // Lleva al botón real y al primer campo vacío visible del paso.
    var card=target.closest('[data-step]');
    var empty=card&&Array.from(card.querySelectorAll('input:not([type=checkbox]):not([type=hidden]),select')).find(function(i){return i.getClientRects().length&&!i.value&&i.required;});
    (empty||target).scrollIntoView({behavior:'smooth',block:'center'});
    if(empty)empty.focus();
    return;
  }
  if(target.id==='confirmPlanCheck'){
    target.scrollIntoView({behavior:'smooth',block:'center'});
    target.focus();
  }else target.click();
});
document.addEventListener('input',syncFloatingNext);
document.addEventListener('change',function(){setTimeout(syncFloatingNext,0);});
new MutationObserver(syncFloatingNext).observe(document.querySelector('.grid'),{
  subtree:true,attributes:true,attributeFilter:['hidden','disabled']
});

// ---- Idiomas de audio y subtítulos (avanzado) ----
var LANGUAGE_LABELS={
  'Latino':['Español latino','Latin American Spanish'],'Spanish':['Español (España)','Spanish (Spain)'],
  'English':['Inglés','English'],'Portuguese (Brazil)':['Portugués (Brasil)','Portuguese (Brazil)'],
  'Portuguese':['Portugués (Portugal)','Portuguese (Portugal)'],'French':['Francés','French'],'Italian':['Italiano','Italian'],
  'German':['Alemán','German'],'Dutch':['Neerlandés','Dutch'],'Japanese':['Japonés','Japanese'],'Korean':['Coreano','Korean'],
  'Chinese':['Chino','Chinese'],'Russian':['Ruso','Russian'],'Arabic':['Árabe','Arabic'],'Hindi':['Hindi','Hindi'],
  'Turkish':['Turco','Turkish'],'Polish':['Polaco','Polish'],'Swedish':['Sueco','Swedish'],'Norwegian':['Noruego','Norwegian'],
  'Danish':['Danés','Danish'],'Finnish':['Finés','Finnish'],'Greek':['Griego','Greek'],'Hebrew':['Hebreo','Hebrew'],
  'Czech':['Checo','Czech'],'Hungarian':['Húngaro','Hungarian'],'Romanian':['Rumano','Romanian'],'Ukrainian':['Ucraniano','Ukrainian'],
  'Vietnamese':['Vietnamita','Vietnamese'],'Thai':['Tailandés','Thai'],'Indonesian':['Indonesio','Indonesian'],'Malay':['Malayo','Malay'],
  'Persian':['Persa','Persian'],'Bulgarian':['Búlgaro','Bulgarian'],'Croatian':['Croata','Croatian'],'Serbian':['Serbio','Serbian'],
  'Slovak':['Eslovaco','Slovak'],'Slovenian':['Esloveno','Slovenian'],'Bengali':['Bengalí','Bengali'],'Tamil':['Tamil','Tamil'],
  'Telugu':['Telugu','Telugu'],'Malayalam':['Malayalam','Malayalam'],'Kannada':['Canarés','Kannada'],'Marathi':['Maratí','Marathi'],
  'Lithuanian':['Lituano','Lithuanian'],'Latvian':['Letón','Latvian'],'Estonian':['Estonio','Estonian']
};
// Igual que languageProfile() en el servidor.
var LANGUAGE_DEFAULTS={
  'es-MX':{audio:['English','Latino','Spanish'],subtitle:['Latino','Spanish','English']},
  'es-ES':{audio:['English','Spanish'],subtitle:['Spanish','English']},
  'en':{audio:['English'],subtitle:['English']},
  'pt-BR':{audio:['Portuguese (Brazil)','Portuguese'],subtitle:['Portuguese (Brazil)','Portuguese','English']},
  'pt-PT':{audio:['Portuguese','Portuguese (Brazil)'],subtitle:['Portuguese','Portuguese (Brazil)','English']},
  'fr':{audio:['French'],subtitle:['French','English']},
  'it':{audio:['Italian'],subtitle:['Italian','English']},
  'de':{audio:['German'],subtitle:['German','English']},
  'nl':{audio:['Dutch'],subtitle:['Dutch','English']}
};
var languageOrder={audio:[],subtitle:[]};
var languageOrderCustomized=false;
function languageLabel(name){var l=LANGUAGE_LABELS[name];return l?l[document.documentElement.lang==='en'?1:0]:name;}
function languageDefaults(){return LANGUAGE_DEFAULTS[document.getElementById('language').value]||LANGUAGE_DEFAULTS['es-MX'];}
function renderLanguageOrder(){
  ['audio','subtitle'].forEach(function(kind){
    var list=document.getElementById(kind+'LanguageList'),items=languageOrder[kind];
    list.innerHTML=items.map(function(name,i){
      return '<li><b>'+(i+1)+'</b><span>'+esc(languageLabel(name))+'</span>'+
        '<button class="secondary" type="button" data-lang-move="'+kind+'" data-index="'+i+'" data-dir="-1" '+(i===0?'disabled':'')+' aria-label="Subir">↑</button>'+
        '<button class="secondary" type="button" data-lang-move="'+kind+'" data-index="'+i+'" data-dir="1" '+(i===items.length-1?'disabled':'')+' aria-label="Bajar">↓</button>'+
        '<button class="secondary" type="button" data-lang-remove="'+kind+'" data-index="'+i+'" '+(items.length===1?'disabled':'')+' aria-label="Quitar">✕</button></li>';
    }).join('');
    var add=document.getElementById(kind+'LanguageAdd');
    var options=Object.keys(LANGUAGE_LABELS).filter(function(name){return items.indexOf(name)<0;})
      .sort(function(a,b){return languageLabel(a).localeCompare(languageLabel(b));});
    add.innerHTML=options.map(function(name){return '<option value="'+esc(name)+'">'+esc(languageLabel(name))+'</option>';}).join('');
    var addButton=document.querySelector('[data-lang-add="'+kind+'"]');
    if(addButton)addButton.disabled=!options.length||items.length>=8;
  });
}
function resetLanguageOrder(){
  var d=languageDefaults();
  languageOrder={audio:d.audio.slice(),subtitle:d.subtitle.slice()};
  languageOrderCustomized=false;
  renderLanguageOrder();
}
function setLanguageOrder(audio,subtitle){
  var valid=function(list){return Array.isArray(list)?list.filter(function(x){return !!LANGUAGE_LABELS[x];}).slice(0,8):[];};
  var a=valid(audio),s=valid(subtitle);
  if(!a.length&&!s.length){resetLanguageOrder();return;}
  var d=languageDefaults();
  languageOrder={audio:a.length?a:d.audio.slice(),subtitle:s.length?s:d.subtitle.slice()};
  languageOrderCustomized=true;
  renderLanguageOrder();
}
function languageOrderChanged(){
  languageOrderCustomized=true;
  renderLanguageOrder();
  if(backupReady)clearReview('Cambiaste los idiomas: revisa nuevamente el plan.');
}
document.getElementById('languageOrderFold').addEventListener('click',function(e){
  var move=e.target.closest('[data-lang-move]'),remove=e.target.closest('[data-lang-remove]'),add=e.target.closest('[data-lang-add]');
  if(move){
    var list=languageOrder[move.dataset.langMove],from=Number(move.dataset.index),to=from+Number(move.dataset.dir);
    if(to<0||to>=list.length)return;
    list.splice(to,0,list.splice(from,1)[0]);languageOrderChanged();
  }else if(remove){
    var items=languageOrder[remove.dataset.langRemove];
    if(items.length>1){items.splice(Number(remove.dataset.index),1);languageOrderChanged();}
  }else if(add){
    var kind=add.dataset.langAdd,value=document.getElementById(kind+'LanguageAdd').value;
    if(value&&languageOrder[kind].indexOf(value)<0&&languageOrder[kind].length<8){languageOrder[kind].push(value);languageOrderChanged();}
  }
});
document.getElementById('resetLanguageOrder').addEventListener('click',function(){
  resetLanguageOrder();
  if(backupReady)clearReview('Cambiaste los idiomas: revisa nuevamente el plan.');
});
document.getElementById('language').addEventListener('change',function(){if(!languageOrderCustomized)resetLanguageOrder();});
(function(){var sel=document.getElementById('uiTheme');if(!sel||!window.wizardTheme)return;
  sel.value=window.wizardTheme.get();sel.addEventListener('change',function(){window.wizardTheme.set(sel.value);});})();
document.getElementById('uiLanguage').addEventListener('change',function(){setTimeout(function(){if(languageOrderCustomized)renderLanguageOrder();else resetLanguageOrder();},0);});
// Selector de idioma como texto «ES · EN» (01-dic-2026): maneja el <select id="uiLanguage">, que queda oculto.
(function(){
  var sel=document.getElementById('uiLanguage'),btns=document.querySelectorAll('[data-ui-lang]');
  function mark(){btns.forEach(function(b){var on=b.dataset.uiLang===sel.value;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false');});}
  btns.forEach(function(b){b.addEventListener('click',function(){if(sel.value===b.dataset.uiLang)return;sel.value=b.dataset.uiLang;sel.dispatchEvent(new Event('change'));mark();});});
  sel.addEventListener('change',mark);mark();setTimeout(mark,0);window.addEventListener('load',mark);
  try{new MutationObserver(mark).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});}catch(_){}
})();
document.getElementById('watchly').addEventListener('change',function(){if(backupReady)clearReview('Cambiaste las recomendaciones: revisa nuevamente el plan.');});

// ---- Después de instalar: Watchly, Trakt y personalización del inicio ----
function watchlyResultHtml(d){
  if(!d.watchly)return '';
  if(d.watchly.installed)return '<div class="note good"><b>Watchly instalado.</b> Tus filas de recomendaciones aparecerán en el inicio a medida que '+platformName()+' tenga historial. La primera carga puede tardar un par de minutos.</div>';
  if(d.watchly.reused)return '<div class="note"><b>Watchly no respondió</b>, así que se conservó el Watchly que ya tenías. Puedes volver a intentarlo más tarde.</div>';
  return '<div class="note bad"><b>Watchly no respondió y no se instaló.</b> El resto quedó configurado. Puedes intentarlo más tarde repitiendo el wizard con Watchly marcado.</div>';
}
function traktGuideHtml(platform,watchly,trakt){
  var watchlyStep=watchly?'<li>Watchly no necesita Trakt: arma sus recomendaciones con tu historial de '+(platform==='nuvio'?'Nuvio':'Stremio')+', que ya quedó conectado.</li>':'';
  if(platform==='nuvio'){
    return '<details class="fold"><summary>Conectar Trakt (opcional)</summary>'+
      '<div class="small" style="margin:8px 0">Trakt guarda lo que ves y lo sincroniza entre apps y dispositivos. La autorización la das tú directamente en Trakt; el wizard nunca ve esa cuenta.</div>'+
      '<ol class="small"><li>En Nuvio, abre Ajustes › Integraciones, elige Trakt e inicia sesión.</li>'+watchlyStep+'</ol></details>';
  }
  var connected=trakt&&trakt.connected;
  return '<details class="fold" id="traktFold"'+(connected?'':' open')+'><summary>Conectar Trakt (opcional)</summary>'+
    '<div class="small" style="margin:8px 0">Trakt guarda lo que ves y lo sincroniza entre apps y dispositivos. La autorización la das tú directamente en Trakt; el wizard nunca ve esa cuenta.</div>'+
    '<div class="small" id="traktState">'+(connected?'✓ Trakt ya está conectado a tu cuenta de Stremio.':'Trakt todavía no está conectado a tu cuenta de Stremio.')+'</div>'+
    (connected?'':(trakt&&trakt.authUrl?'<div class="actions"><a class="button primary" id="traktConnect" href="'+esc(trakt.authUrl)+'" target="_blank" rel="noopener noreferrer">Conectar Trakt</a><button class="secondary" id="traktCheck" type="button">Ya lo autoricé, comprobar</button></div>':''))+
    (watchlyStep?'<ol class="small">'+watchlyStep+'</ol>':'')+'</details>';
}
function fusionBadgesHtml(){
  return '<details class="fold"><summary>Sellos de calidad en la lista de fuentes (opcional)</summary>'+
    '<div class="small" style="margin:8px 0">Nuvio puede mostrar sellos de imagen, como 4K, Dolby Vision, Atmos o el idioma, en cada fuente. Se activan dentro de la app con un paquete de sellos de la comunidad.</div>'+
    '<ol class="small"><li>Arma tu paquete en <a class="link" href="https://farizmohd70.github.io/FR-Badges/" target="_blank" rel="noopener noreferrer">FR-Badges ↗</a> y copia el enlace.</li>'+
    '<li>En Nuvio, abre Perfil › Diseño › Fuentes.</li>'+
    '<li>Pega el enlace en «Fusion badge URLs» y borra la caché.</li></ol></details>';
}
var customize={addons:[],order:[],catalogs:{},names:{},platform:'stremio'};
function startCustomizer(addons,platform){
  customize={addons:Array.isArray(addons)?addons:[],order:[],catalogs:{},names:{},platform:platform==='nuvio'?'nuvio':'stremio'};
  customize.order=customize.addons.map(function(_,i){return i;});
  customize.addons.forEach(function(a,i){customize.catalogs[i]=(a.catalogs||[]).map(catalogKey);});
  renderCustomizer();
}
function renderCustomizer(){
  var box=document.getElementById('customizeList');if(!box)return;
  var open={};box.querySelectorAll('details[data-index]').forEach(function(d){if(d.open)open[d.dataset.index]=true;});
  var html='';
  customize.order.forEach(function(index,position){
    var a=customize.addons[index];
    html+='<div class="check orderRow"><b>'+(position+1)+'. '+esc(a.name)+'</b>'+
      '<div class="actions"><button class="secondary customizeMove" type="button" data-position="'+position+'" data-dir="-1" '+(position===0?'disabled':'')+'>↑ Subir</button>'+
      '<button class="secondary customizeMove" type="button" data-position="'+position+'" data-dir="1" '+(position===customize.order.length-1?'disabled':'')+'>↓ Bajar</button></div>';
    if(customize.platform!=='nuvio'&&a.catalogs&&a.catalogs.length){
      html+='<details data-index="'+index+'"'+(open[index]?' open':'')+'><summary class="small">Ver sus filas ('+a.catalogs.length+'): ocultar o renombrar</summary>';
      a.catalogs.forEach(function(c){
        var key=catalogKey(c),checked=(customize.catalogs[index]||[]).indexOf(key)>=0;
        var name=(customize.names[index]&&customize.names[index][key]!==undefined)?customize.names[index][key]:c.name;
        html+='<div class="catalogRow"><input class="customizeCatalog" type="checkbox" aria-label="Mostrar catálogo" data-index="'+index+'" data-key="'+esc(key)+'" '+(checked?'checked':'')+'>'+
          '<input class="customizeName" type="text" maxlength="60" aria-label="Nombre del catálogo" data-index="'+index+'" data-key="'+esc(key)+'" value="'+esc(name)+'">'+
          '<span class="small">'+esc(c.type==='movie'?'Películas':c.type==='series'?'Series':c.type)+'</span></div>';
      });
      html+='</details>';
    }else if(customize.platform!=='nuvio'){
      html+='<div class="small">No agrega filas al inicio.</div>';
    }
    html+='</div>';
  });
  box.innerHTML=html;
}
document.addEventListener('click',function(e){
  var btn=e.target.closest('.customizeMove');if(!btn)return;
  var from=Number(btn.dataset.position),to=from+Number(btn.dataset.dir);
  if(to<0||to>=customize.order.length)return;
  customize.order.splice(to,0,customize.order.splice(from,1)[0]);
  renderCustomizer();
});
document.addEventListener('change',function(e){
  if(e.target.classList.contains('customizeCatalog')){
    var index=Number(e.target.dataset.index),key=e.target.dataset.key,set=new Set(customize.catalogs[index]||[]);
    if(e.target.checked)set.add(key);else set.delete(key);
    customize.catalogs[index]=Array.from(set);
  }
});
document.addEventListener('input',function(e){
  if(!e.target.classList.contains('customizeName'))return;
  var index=Number(e.target.dataset.index);
  customize.names[index]=customize.names[index]||{};
  customize.names[index][e.target.dataset.key]=e.target.value;
});
var traktPoll=null;
function traktConnectedUi(){
  var state=document.getElementById('traktState');if(state)state.textContent='✓ Trakt ya está conectado a tu cuenta de Stremio.';
  ['traktConnect','traktCheck'].forEach(function(id){var el=document.getElementById(id);if(el)el.remove();});
  clearInterval(traktPoll);traktPoll=null;
}
// Al abrir la autorización, el wizard revisa solo cada 5 s durante 3 minutos.
document.addEventListener('click',function(e){
  if(!e.target.closest('#traktConnect'))return;
  var state=document.getElementById('traktState');
  if(state)state.textContent='Esperando que autorices en la pestaña de Trakt… se detecta solo.';
  clearInterval(traktPoll);
  var until=Date.now()+180000,busy=false;
  traktPoll=setInterval(async function(){
    if(Date.now()>until){clearInterval(traktPoll);traktPoll=null;
      if(state&&document.body.contains(state))state.textContent='No detecté la autorización. Si ya la diste, aprieta «Ya lo autoricé, comprobar».';return;}
    if(busy)return;busy=true;
    try{var r=await post('/api/trakt-status',authPayload());if(r.connected)traktConnectedUi();}catch(_){}
    finally{busy=false;}
  },5000);
});
document.addEventListener('click',async function(e){
  var check=e.target.closest('#traktCheck');if(!check)return;
  var state=document.getElementById('traktState');
  setBusy(check,true,'Comprobando…');
  try{
    var r=await post('/api/trakt-status',authPayload());
    state.textContent=r.connected?'✓ Trakt ya está conectado a tu cuenta de Stremio.':'Todavía no aparece conectado. Termina la autorización en la pestaña de Trakt y vuelve a comprobar.';
    if(r.connected){traktConnectedUi();return;}
  }catch(err){state.textContent='No se pudo comprobar: '+err.message;}
  finally{if(document.body.contains(check))setBusy(check,false);}
});
document.addEventListener('click',async function(e){
  var btn=e.target.closest('#customizeSave');if(!btn)return;
  var result=document.getElementById('customizeResult');
  if(!latestSourceFingerprint){result.textContent='Vuelve a conectar la cuenta para personalizar.';return;}
  var empty=Object.keys(customize.catalogs).some(function(i){
    return (customize.addons[i].catalogs||[]).length&&!(customize.catalogs[i]||[]).length;
  });
  if(empty){result.textContent='Deja al menos un catálogo marcado en cada complemento.';return;}
  var choices={},names={};
  customize.addons.forEach(function(a,i){
    var all=(a.catalogs||[]).map(catalogKey);
    if(customize.platform!=='nuvio'&&(customize.catalogs[i]||[]).length!==all.length)choices[i]=customize.catalogs[i];
    var changed={};
    Object.keys(customize.names[i]||{}).forEach(function(key){
      var original=(a.catalogs||[]).find(function(c){return catalogKey(c)===key;});
      var value=String(customize.names[i][key]||'').trim();
      if(original&&value&&value!==original.name)changed[key]=value;
    });
    if(customize.platform!=='nuvio'&&Object.keys(changed).length)names[i]=changed;
  });
  if(!confirm('¿Guardar el nuevo orden y los catálogos en '+platformName()+'? Antes se guarda un respaldo para poder volver atrás.'))return;
  setBusy(btn,true,'Guardando…');
  try{
    var r=await post('/api/organize',Object.assign({},authPayload(),{
      expectedFingerprint:latestSourceFingerprint,order:customize.order,catalogChoices:choices,catalogNames:names
    }));
    latestSourceFingerprint=r.sourceFingerprint||'';
    showInstalledAddons(r.addons);
    startCustomizer(r.addons,customize.platform);
    result.textContent='✓ Guardado. Cierra y vuelve a abrir '+platformName()+' para ver el nuevo orden. El respaldo previo quedó guardado en este navegador.';
  }catch(err){result.textContent='No se pudo guardar: '+err.message;}
  finally{setBusy(btn,false);}
});

// ---- Punto de partida (configuraciones listas) ----
var PRESET_HINTS={
  recommended:'Lo probado para la mayoría. Puedes ajustar cada opción después.',
  minimal:'Lo justo: AIOStreams, AIOMetadata y subtítulos, con pocas filas en el inicio.',
  full:'Todo lo recomendado más anime, fuentes adicionales y más filas en el inicio.',
  http:'Sin torrents: sólo fuentes HTTP gratuitas. No necesitas Debrid y nadie ve tu IP, pero hay menos resultados.'
};
function markPreset(name){
  document.getElementById('startPreset').value=name;
  document.querySelectorAll('.presetBtn').forEach(function(b){b.classList.toggle('active',b.dataset.preset===name);b.setAttribute('aria-pressed',b.dataset.preset===name?'true':'false');});
  document.getElementById('presetHint').textContent=PRESET_HINTS[name]||'';
}
function setChecked(id,value){var el=document.getElementById(id);if(el&&!el.disabled)el.checked=value;}
function applyPreset(name){
  var groups={recommended:['trending','streaming','genres'],minimal:['trending','streaming'],
    full:['trending','streaming','genres','decades','studios','themes','anime'],http:['trending','streaming','genres']}[name];
  if(name==='http'){document.getElementById('debridMode').value='free';syncDebridMode(true);}
  else if(isFreeMode()&&document.getElementById('startPreset').value==='http'){document.getElementById('debridMode').value='debrid';syncDebridMode(true);}
  setChecked('kids',false);setChecked('no4k',false);setChecked('cachedOnly',false);setChecked('removeWatchHub',true);
  setChecked('anime',name==='full');
  setChecked('trailers',name!=='minimal');setChecked('subtitles',true);setChecked('openSubtitles',name!=='minimal');
  setChecked('stores',name!=='minimal'&&name!=='http');
  document.querySelectorAll('.standaloneAddon').forEach(function(x){
    if(x.disabled)return;
    x.checked=name==='full'&&(x.value==='jackettio'||x.value==='torrentsdb');
  });
  document.querySelectorAll('.catalogGroup').forEach(function(x){x.checked=groups.indexOf(x.value)>=0;});
  markPreset(name);
  syncCatalogGroupsHint();
  if(backupReady)clearReview('Cambiaste el punto de partida: revisa nuevamente el plan.');
}
document.querySelectorAll('.presetBtn').forEach(function(b){b.addEventListener('click',function(){applyPreset(b.dataset.preset);});});
// Si el usuario sale del modo gratuito, «Solo HTTP» deja de aplicar.
document.getElementById('withDebridBtn').addEventListener('click',function(){if(document.getElementById('startPreset').value==='http')markPreset('recommended');});

// ---- Grupos de catálogos ----
var CATALOG_GROUP_SIZE={trending:4,top10:19,streaming:20,genres:30,decades:12,studios:15,countries:26,themes:14,anime:10};
function catalogGroupsState(){
  var out={};document.querySelectorAll('.catalogGroup').forEach(function(x){out[x.value]=x.checked;});return out;
}
function syncCatalogGroupsHint(){
  var kids=document.getElementById('kids').checked;
  document.getElementById('catalogGroupsFold').hidden=kids;
  var total=0;document.querySelectorAll('.catalogGroup:checked').forEach(function(x){total+=CATALOG_GROUP_SIZE[x.value]||0;});
  var hint=document.getElementById('catalogGroupsHint');
  hint.textContent='Unas '+total+' filas.'+(total>110&&platformName()==='Stremio'?' Stremio puede ocultar filas si hay demasiadas; conviene dejar menos de 110.':'');
  hint.style.color=total>110&&platformName()==='Stremio'?'var(--warn)':'';
}
document.getElementById('catalogGroups').addEventListener('change',function(){
  syncCatalogGroupsHint();
  if(backupReady)clearReview('Cambiaste los catálogos: revisa nuevamente el plan.');
});
document.getElementById('kids').addEventListener('change',syncCatalogGroupsHint);
document.getElementById('platform').addEventListener('change',syncCatalogGroupsHint);

// ---- Restablecer la cuenta ----
document.getElementById('factoryBtn').addEventListener('click',async function(){
  if(!backupReady||!preparedBackupId)return;
  if(!confirm('¿Restablecer '+platformName()+' a los complementos oficiales? Se quitarán todos los demás, incluido AIOStreams. Tu respaldo permite volver atrás.'))return;
  var btn=this,box=document.getElementById('factoryResult');
  setBusy(btn,true,'Restableciendo…');
  try{
    var d=await post('/api/factory-reset',Object.assign({},authPayload(),{preparedBackupId:preparedBackupId}));
    showInstalledAddons(d.addons);
    backupReady=false;preparedBackupId='';clearReview('La cuenta cambió. Crea un nuevo respaldo antes de configurar.');
    setSetupLocked(true);resetWizardStep(2);
    document.getElementById('nextBackup').hidden=true;
    document.getElementById('organizer').hidden=true;document.getElementById('factoryFold').hidden=true;
    box.className='result note good show';
    box.textContent='✓ '+platformName()+' quedó con '+d.count+' complementos oficiales. Para volver atrás, usa «Restaurar respaldo anterior». Para configurar de nuevo, crea otro respaldo.';
  }catch(e){box.className='result note bad show';box.textContent='No se pudo restablecer: '+e.message;}
  finally{setBusy(btn,false);}
});

// ---- Recordar claves en este navegador (opcional) ----
// Mismo cifrado que «Recordar cuenta»: AES-GCM con una llave no exportable guardada en IndexedDB.
var rememberedKeysStorage='stremio-wizard-keys-v1';
// AIOStreams recordado (30-nov-2026): UUID, clave de edición y preferencias, cifrados con la clave no exportable
// del navegador, para actualizarlo después sin escribir nada. Nunca se envían al servidor salvo al actualizar.
var rememberedAioStorage='mandrake-aio-v1';
async function readRememberedAioMap(){
  var saved=localStorage.getItem(rememberedAioStorage);if(!saved)return {};
  try{
    var r=JSON.parse(saved);if(r.v!==1)return {};
    var plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:base64ToBytes(r.iv)},await rememberedCryptoKey(),base64ToBytes(r.data));
    return JSON.parse(new TextDecoder().decode(plain))||{};
  }catch(_){return {};}
}
async function writeRememberedAioMap(map){
  var iv=crypto.getRandomValues(new Uint8Array(12));
  var enc=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},await rememberedCryptoKey(),new TextEncoder().encode(JSON.stringify(map)));
  localStorage.setItem(rememberedAioStorage,JSON.stringify({v:1,iv:bytesToBase64(iv),data:bytesToBase64(new Uint8Array(enc))}));
}
async function saveRememberedAio(uuid,password,prefs){
  var map=await readRememberedAioMap();
  map[uuid]={password:password,prefs:prefs||null,savedAt:new Date().toISOString()};
  await writeRememberedAioMap(map);
}
async function getRememberedAio(uuid){var map=await readRememberedAioMap();return uuid&&map[uuid]?map[uuid]:null;}
async function forgetRememberedAio(uuid){var map=await readRememberedAioMap();delete map[uuid];await writeRememberedAioMap(map);}
function aioPrefsFromForm(){
  var c=collect(),out={};
  ['language','audioLanguages','subtitleLanguages','startPreset','profileMode','anime','no4k','cachedOnly'].forEach(function(k){if(k in c)out[k]=c[k];});
  return out;
}
async function aioPasswordFromBrowser(uuid){
  if(!window.PasswordCredential||!navigator.credentials)return '';
  try{
    var cred=await navigator.credentials.get({password:true,mediation:'optional'});
    if(cred&&cred.password&&(!uuid||cred.id===uuid))return cred.password;
  }catch(_){}
  return '';
}
function collectKeysForStorage(){
  var debrids=Array.from(document.querySelectorAll('.debrid')).map(function(row){
    var service=row.querySelector('.service').value,entry={service:service,key:row.querySelector('.key').value.trim()};
    if(service==='easynews')entry.password=row.querySelector('.secret').value;
    return entry;
  }).filter(function(x){return x.key;});
  var keys={debrids:debrids,debridio:document.getElementById('debridioKey').value.trim(),
    mdblist:document.getElementById('mdblistKey').value.trim(),gemini:document.getElementById('geminiKey').value.trim(),
    subdl:document.getElementById('subdlKey').value.trim(),subsource:document.getElementById('subsourceKey').value.trim(),
    trakt:document.getElementById('traktTokenKey').value.trim(),
    simkl:document.getElementById('simklTokenKey').value.trim(),mal:document.getElementById('malTokenKey').value.trim()};
  ['tmdb','tvdb','rpdb'].forEach(function(s){
    if(document.getElementById(s+'Mode').value==='personal'){var v=document.getElementById(s+'Key').value.trim();if(v)keys[s]=v;}
  });
  if(document.getElementById('tmdbMode').value==='personal'){var tk=document.getElementById('tmdbToken').value.trim();if(tk)keys.tmdbToken=tk;}
  return keys;
}
function hasStoredKeys(){return !!localStorage.getItem(rememberedKeysStorage);}
function syncForgetKeys(){document.getElementById('forgetKeys').hidden=!hasStoredKeys();}
async function saveRememberedKeys(){
  if(!document.getElementById('rememberKeys').checked)return;
  try{
    var keys=collectKeysForStorage();
    var empty=!keys.debrids.length&&!keys.debridio&&!keys.mdblist&&!keys.gemini&&!keys.trakt&&!keys.simkl&&!keys.mal&&!keys.tmdb&&!keys.tmdbToken&&!keys.tvdb&&!keys.rpdb&&!keys.subdl&&!keys.subsource;
    if(empty)return;
    var iv=crypto.getRandomValues(new Uint8Array(12));
    var data=new TextEncoder().encode(JSON.stringify(keys));
    var encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},await rememberedCryptoKey(),data);
    localStorage.setItem(rememberedKeysStorage,JSON.stringify({v:1,iv:bytesToBase64(iv),data:bytesToBase64(new Uint8Array(encrypted))}));
    document.getElementById('rememberKeysHint').textContent='Claves guardadas en este navegador.';
  }catch(_){document.getElementById('rememberKeysHint').textContent='Este navegador no permitió guardar las claves cifradas.';}
  syncForgetKeys();
}
function forgetRememberedKeys(){
  localStorage.removeItem(rememberedKeysStorage);
  document.getElementById('rememberKeys').checked=false;
  document.getElementById('rememberKeysHint').textContent='Claves olvidadas en este navegador.';
  syncForgetKeys();
}
// Las claves recuperadas del navegador se comprueban igual que las escritas (pueden haber vencido o cambiado),
// de a una para no saturar la validación.
async function validateRestoredKeys(){
  var list=Array.from(document.querySelectorAll('.debrid')).map(function(row){return [row.querySelector('.key'),row.querySelector('.service').value];});
  [['debridioKey','debridio'],['mdblistKey','mdblist'],['geminiKey','gemini'],['traktTokenKey','trakttoken'],['simklTokenKey','simkltoken'],['malTokenKey','maltoken'],['subdlKey','subdl'],['subsourceKey','subsource'],['tvdbKey','tvdb'],['rpdbKey','rpdb'],['tmdbKey','tmdb'],['tmdbToken','tmdbtoken']]
    .forEach(function(x){list.push([document.getElementById(x[0]),x[1]]);});
  for(var i=0;i<list.length;i++){
    var input=list[i][0],service=list[i][1];
    if(!input||!input.value.trim())continue;
    if(['tvdb','rpdb'].indexOf(service)>=0&&document.getElementById(service+'Mode').value!=='personal')continue;
    if(service==='easynews'&&!input.closest('.debrid').querySelector('.secret').value)continue;
    try{
      var r=await validateKeyInput(input,service);
      // Si el servicio o el límite de solicitudes no dejó comprobarla, se reintenta una vez un poco después.
      if(r==='unknown'){await new Promise(function(ok){setTimeout(ok,4000);});input.dataset.checkedValue='';await validateKeyInput(input,service);}
    }catch(_){}
    await new Promise(function(ok){setTimeout(ok,250);});
  }
}
async function restoreRememberedKeys(){
  var saved=localStorage.getItem(rememberedKeysStorage);
  if(!saved)return;
  try{
    var record=JSON.parse(saved);
    if(record.v!==1)throw new Error('formato');
    var plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:base64ToBytes(record.iv)},await rememberedCryptoKey(),base64ToBytes(record.data));
    var keys=JSON.parse(new TextDecoder().decode(plain));
    var debrids=Array.isArray(keys.debrids)?keys.debrids.filter(function(d){return d&&serviceNames[d.service]&&d.key;}):[];
    if(debrids.length){
      document.getElementById('debridList').textContent='';
      debrids.forEach(function(d){
        addDebrid(d.service);
        var row=Array.from(document.querySelectorAll('.debrid')).pop();
        row.querySelector('.key').value=d.key;
        if(d.service==='easynews')row.querySelector('.secret').value=d.password||'';
      });
    }
    if(keys.debridio)document.getElementById('debridioKey').value=keys.debridio;
    if(keys.mdblist)document.getElementById('mdblistKey').value=keys.mdblist;
    if(keys.gemini){document.getElementById('geminiKey').value=keys.gemini;document.getElementById('geminiKeySub').value=keys.gemini;}
    if(keys.trakt){document.getElementById('traktTokenKey').value=keys.trakt;}
    if(keys.simkl)document.getElementById('simklTokenKey').value=keys.simkl;
    if(keys.mal)document.getElementById('malTokenKey').value=keys.mal;
    if(keys.simkl||keys.mal)document.getElementById('otherTrackers').open=true;
    syncTraktChoices();
    ['tmdb','tvdb','rpdb'].forEach(function(s){
      if(keys[s]){document.getElementById(s+'Mode').value='personal';document.getElementById(s+'Key').value=keys[s];}
    });
    if(keys.subdl)document.getElementById('subdlKey').value=keys.subdl;
    if(keys.subsource)document.getElementById('subsourceKey').value=keys.subsource;
    if(keys.subdl||keys.subsource)document.getElementById('subsenseKeysFold').open=true;
    if(keys.tmdbToken){document.getElementById('tmdbMode').value='personal';document.getElementById('tmdbToken').value=keys.tmdbToken;}
    syncMetadataModes();
    document.getElementById('rememberKeys').checked=true;
    document.getElementById('rememberKeysHint').textContent='Se cargaron tus claves guardadas en este navegador.';
    validateRestoredKeys();
  }catch(_){
    localStorage.removeItem(rememberedKeysStorage);
    document.getElementById('rememberKeysHint').textContent='No se pudieron recuperar las claves guardadas. Ingrésalas de nuevo.';
  }
  syncForgetKeys();
}
document.getElementById('rememberKeys').addEventListener('change',function(){
  if(this.checked)saveRememberedKeys();
  else if(hasStoredKeys())forgetRememberedKeys();
});
document.getElementById('forgetKeys').addEventListener('click',function(){
  if(confirm('¿Olvidar las claves guardadas en este navegador?'))forgetRememberedKeys();
});
initAccess();
resetLanguageOrder();
syncCatalogGroupsHint();
// i18n.js se carga después y puede ajustar el idioma del contenido: se recalcula al terminar.
setTimeout(function(){if(!languageOrderCustomized)resetLanguageOrder();},0);
showWizardStep(1);
addDebrid('torbox');
syncDebridMode(false);
syncForgetButton();
if((location.hash||'').indexOf(STREMIO_RETURN)===0)consumeStremioReturn();else restoreRememberedAccount();
restoreRememberedKeys();
health();
refreshServiceHealth();

// ---- Colecciones de Nuvio: elegir y ordenar ----
var collectionLayout=null,collectionLayoutTouched=false,collectionCatalogLang='';
async function loadCollectionCatalog(){
  var lang=document.getElementById('language').value;
  if(collectionLayout&&collectionCatalogLang===lang)return;
  var list=document.getElementById('collectionLayoutList');
  try{
    var r=await post('/api/nuvio-collections-catalog',{language:lang});
    var prev=collectionLayout;collectionCatalogLang=lang;
    var fresh=r.collections.map(function(c){return {id:c.id,title:c.title,requiresTmdb:c.requiresTmdb,on:true,
      folders:c.folders.map(function(f){return {id:f.id,title:f.title,on:true};})};});
    if(prev){ // conservar selección y orden al cambiar de idioma
      var byId={};fresh.forEach(function(c){byId[c.id]=c;});
      fresh=prev.map(function(p){var c=byId[p.id];if(!c)return null;c.on=p.on;
        var fon={};p.folders.forEach(function(f){fon[f.id]=f.on;});c.folders.forEach(function(f){if(f.id in fon)f.on=fon[f.id];});return c;}).filter(Boolean)
        .concat(fresh.filter(function(c){return !prev.some(function(p){return p.id===c.id;});}));
    }
    collectionLayout=fresh;renderCollectionLayout();
  }catch(e){list.innerHTML='<li class="small">No se pudo cargar la lista: '+esc(e.message)+'</li>';}
}
function renderCollectionLayout(){
  var list=document.getElementById('collectionLayoutList');if(!collectionLayout)return;
  var personalTmdb=document.getElementById('tmdbMode')&&document.getElementById('tmdbMode').value==='personal';
  list.innerHTML=collectionLayout.map(function(c,i){
    var onCount=c.folders.filter(function(f){return f.on;}).length;
    return '<li class="'+(c.on?'':'off')+'"><div class="colHead"><label><input type="checkbox" data-col="'+i+'" '+(c.on?'checked':'')+'> '+esc(c.title)+
      ' <span class="colCount">'+onCount+'/'+c.folders.length+'</span></label>'+
      '<button class="secondary" type="button" data-col-move="'+i+'" data-dir="-1" '+(i===0?'disabled':'')+' aria-label="Subir">↑</button>'+
      '<button class="secondary" type="button" data-col-move="'+i+'" data-dir="1" '+(i===collectionLayout.length-1?'disabled':'')+' aria-label="Bajar">↓</button></div>'+
      (c.requiresTmdb&&!personalTmdb?'<div class="small">Solo se instala con tu propia clave de TMDB (en «Fichas y pósteres»).</div>':'')+
      '<details><summary class="small">Carpetas</summary><div class="folderGrid">'+c.folders.map(function(f,j){
        return '<label><input type="checkbox" data-col="'+i+'" data-folder="'+j+'" '+(f.on?'checked':'')+'> '+esc(f.title)+'</label>';}).join('')+'</div></details></li>';
  }).join('');
}
function collectionLayoutPayload(){
  if(!collectionLayout||!collectionLayoutTouched)return null;
  return collectionLayout.filter(function(c){return c.on;}).map(function(c){
    return {id:c.id,folders:c.folders.filter(function(f){return f.on;}).map(function(f){return f.id;})};});
}
document.getElementById('collectionLayoutFold').addEventListener('toggle',function(){if(this.open)loadCollectionCatalog();});
document.getElementById('collectionLayoutList').addEventListener('change',function(e){
  var t=e.target;if(!t.matches('input[data-col]'))return;
  var c=collectionLayout[Number(t.dataset.col)];collectionLayoutTouched=true;
  if(t.dataset.folder!==undefined){c.folders[Number(t.dataset.folder)].on=t.checked;if(t.checked)c.on=true;}
  else{c.on=t.checked;if(t.checked&&!c.folders.some(function(f){return f.on;}))c.folders.forEach(function(f){f.on=true;});}
  var openIdx=Array.from(document.querySelectorAll('#collectionLayoutList details')).map(function(d){return d.open;});
  renderCollectionLayout();
  document.querySelectorAll('#collectionLayoutList details').forEach(function(d,k){d.open=!!openIdx[k];});
});
document.getElementById('collectionLayoutList').addEventListener('click',function(e){
  var b=e.target.closest('[data-col-move]');if(!b)return;
  var i=Number(b.dataset.colMove),j=i+Number(b.dataset.dir);if(j<0||j>=collectionLayout.length)return;
  var tmp=collectionLayout[i];collectionLayout[i]=collectionLayout[j];collectionLayout[j]=tmp;collectionLayoutTouched=true;renderCollectionLayout();
});
document.getElementById('collectionLayoutReset').addEventListener('click',function(){
  collectionLayout=null;collectionLayoutTouched=false;collectionCatalogLang='';loadCollectionCatalog();
});
document.getElementById('language').addEventListener('change',function(){
  if(document.getElementById('collectionLayoutFold').open||collectionLayout){collectionCatalogLang='';loadCollectionCatalog();}
});
if(document.getElementById('tmdbMode'))document.getElementById('tmdbMode').addEventListener('change',renderCollectionLayout);

(function movedToMandrake(){
  try{
    sessionStorage.removeItem('mandrake-moved');
  }catch(_){}
  // Novedad del nombre Mandrake: visible para todos hasta el 31-dic-2026; la ✕ la oculta en este navegador.
  var news=document.getElementById('newsCard'),NEWS_KEY='mandrake-news-name-v1';
  var dismissed=false;try{dismissed=localStorage.getItem(NEWS_KEY)==='1';}catch(_){}
  if(news&&!dismissed&&location.hostname!=='wizard.stremio-nuvio.workers.dev'&&Date.now()<Date.parse('2027-01-01T03:00:00Z')){
    news.hidden=false;
    document.getElementById('newsClose').addEventListener('click',function(){news.hidden=true;try{localStorage.setItem(NEWS_KEY,'1');}catch(_){}});
  }
  // Respaldos anteriores a la mudanza: siguen en la dirección antigua hasta el 28-dic-2026.
  var legacy=document.getElementById('legacyBackupNote');
  if(legacy&&location.hostname!=='wizard.stremio-nuvio.workers.dev'&&Date.now()<Date.parse('2026-12-29T03:00:00Z'))legacy.hidden=false;
})();

function localBackupLabel(label){
  var m=String(label||'').match(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d) UTC$/);
  if(!m)return label;
  var t=new Date(m[1]+'T'+m[2]+':00Z');
  if(isNaN(t))return label;
  try{return t.toLocaleString(document.documentElement.lang==='en'?'en':'es-CL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false});}catch(_){return label;}
}
async function setupAioUpdate(d){
  var state=document.getElementById('aioCredState'),fields=document.getElementById('aioCredFields'),
      remRow=document.getElementById('aioRememberRow'),fromBrowser=document.getElementById('aioFromBrowser'),
      previewBtn=document.getElementById('aioPreviewBtn'),applyBtn=document.getElementById('aioApplyBtn'),
      result=document.getElementById('aioUpdateResult'),pass=document.getElementById('aioUpdPass');
  var remembered=null;
  try{remembered=await getRememberedAio(d.aioUuid);}catch(_){}
  var showManual=function(){fields.hidden=false;remRow.hidden=false;if(window.PasswordCredential&&navigator.credentials)fromBrowser.hidden=false;};
  if(remembered){
    state.innerHTML='✓ Clave recordada en este navegador. <button class="linkButton" type="button" id="aioForget">Olvidarla</button>';
    document.getElementById('aioForget').addEventListener('click',async function(){await forgetRememberedAio(d.aioUuid);remembered=null;state.textContent='Clave olvidada en este navegador.';showManual();});
  }else{
    state.textContent='Escribe la clave de edición que Mandrake te mostró al crear tu AIOStreams (o usa la guardada en el navegador).';
    showManual();
  }
  fromBrowser.addEventListener('click',async function(){
    var p=await aioPasswordFromBrowser(d.aioUuid);
    if(p){pass.value=p;result.textContent='✓ Clave tomada del navegador.';}
    else result.textContent='El navegador no tiene una clave guardada para este AIOStreams.';
  });
  [['aioUpdTmdbKey','tmdb'],['aioUpdTmdbToken','tmdbtoken']].forEach(function(x){
    var inp=document.getElementById(x[0]);
    inp.addEventListener('input',function(){applyBtn.hidden=true;clearTimeout(inp.keyTimer);inp.dataset.keyCheck='';
      document.getElementById(x[0]+'Status').textContent=inp.value.trim()?'Esperando para comprobar…':'';
      if(inp.value.trim())inp.keyTimer=setTimeout(function(){validateKeyInput(inp,x[1]);},650);});
  });
  var request=function(apply){
    var password=remembered?remembered.password:pass.value;
    if(!password){result.textContent='Escribe la clave de edición de AIOStreams.';pass.focus();return null;}
    var prefs=remembered&&remembered.prefs?remembered.prefs:aioPrefsFromForm();
    return post('/api/aio-update',Object.assign({},authPayload(),{aioUuid:d.aioUuid,aioPassword:password,prefs:prefs,apply:apply,
      tmdbKey:document.getElementById('aioUpdTmdbKey').value.trim(),tmdbToken:document.getElementById('aioUpdTmdbToken').value.trim()}))
      .then(function(r){return {r:r,password:password,prefs:prefs};});
  };
  previewBtn.addEventListener('click',async function(){
    setBusy(previewBtn,true,'Revisando…');
    try{
      var x=await request(false);if(!x)return;
      var p=x.r.preview;
      result.innerHTML='<ul style="margin:6px 0;padding-left:18px">'+
        '<li>Configuración: '+(p.fromVersion?'Tamtaro '+esc(p.fromVersion):'versión actual')+' → <b>Tamtaro '+esc(p.toVersion)+'</b></li>'+
        '<li>Se conservan: '+(p.services.length?esc(p.services.join(', ')):'modo gratuito (sin Debrid)')+(p.keptKeys.debridio?', Debridio':'')+(p.keptKeys.tmdb?', clave TMDB':'')+(p.keptKeys.tvdb?', clave TVDB':'')+'</li>'+
        '<li>'+(p.tmdb&&(p.tmdb.apiKey||p.tmdb.token)?'TMDB: '+(p.tmdb.added?'se agregan tus claves':'se conservan tus claves')+' ('+[p.tmdb.apiKey?'clave':'',p.tmdb.token?'token':''].filter(Boolean).join(' y ')+')':'TMDB: falta. Sin TMDB, AIOStreams no comprueba que cada resultado sea el título correcto; agrégalas arriba en «Claves de TMDB»')+'</li>'+
        '<li>Idioma: '+esc(p.language)+(remembered&&remembered.prefs?' (el que elegiste al crearlo)':' (el elegido en Preferencias; cámbialo ahí si quieres otro)')+'</li>'+
        '<li>La misma dirección de AIOStreams: no hay que reinstalar nada. Antes se guarda un respaldo.</li></ul>';
      applyBtn.hidden=false;
      if(p.tmdb&&!p.tmdb.apiKey&&!p.tmdb.token)document.getElementById('aioTmdbFold').open=true;
    }catch(e){result.textContent=e.message;applyBtn.hidden=true;}
    finally{setBusy(previewBtn,false);}
  });
  applyBtn.addEventListener('click',async function(){
    if(!confirm('¿Actualizar AIOStreams con la configuración más reciente? Tus servicios y claves se conservan, y antes se guarda un respaldo.'))return;
    setBusy(applyBtn,true,'Actualizando…');
    try{
      var x=await request(true);if(!x)return;
      if(x.r.backupId)backupVaultAdd(x.r.backupId);
      if(!remembered&&document.getElementById('aioUpdRemember').checked){try{await saveRememberedAio(d.aioUuid,x.password,x.prefs);}catch(_){}}
      result.innerHTML='<div class="note good">✓ AIOStreams actualizado a Tamtaro '+esc(x.r.preview.toVersion)+'. Respaldo: '+esc(localBackupLabel(x.r.backupLabel)||'guardado')+'. Cierra y vuelve a abrir '+esc(platformName())+' para verlo.</div>';
      applyBtn.hidden=true;previewBtn.hidden=true;
    }catch(e){result.textContent=e.message;}
    finally{setBusy(applyBtn,false);}
  });
}
(function(){
  var sub=document.getElementById('subtitles'),fold=document.getElementById('subsenseKeysFold');
  if(!sub||!fold)return;
  var sync=function(){fold.hidden=!sub.checked;};
  sub.addEventListener('change',sync);sync();
  document.querySelectorAll('.selectGroup[data-group="subtitleAddons"]').forEach(function(b){b.addEventListener('click',function(){setTimeout(sync,0);});});
})();

// La clave de Gemini se pide junto a SubMaker (que la usa para traducir) y también en «Búsqueda con IA».
// Es un solo dato: el campo de SubMaker es un espejo de #geminiKey, que es el que se valida y se envía.
(function(){
  var box=document.getElementById('subMaker'),wrap=document.getElementById('subMakerGemini');
  var mirror=document.getElementById('geminiKeySub'),main=document.getElementById('geminiKey');
  var status=document.getElementById('geminiKeyStatus'),mirrorStatus=document.getElementById('geminiKeySubStatus');
  if(!box||!wrap||!mirror||!main)return;
  var sync=function(){wrap.hidden=!box.checked;if(box.checked)mirror.value=main.value;};
  box.addEventListener('change',sync);sync();
  document.querySelectorAll('.selectGroup[data-group="subtitleAddons"]').forEach(function(b){b.addEventListener('click',function(){setTimeout(sync,0);});});
  mirror.addEventListener('input',function(){main.value=mirror.value;main.dispatchEvent(new Event('input'));});
  mirror.addEventListener('blur',function(){main.dispatchEvent(new Event('blur'));});
  main.addEventListener('input',function(){if(mirror.value!==main.value)mirror.value=main.value;});
  // Copia también el color del texto y el ✓/✗ del campo (antes sólo el texto: en el espejo no se veía en verde).
  var copyStatus=function(){mirrorStatus.textContent=status.textContent;mirrorStatus.className=status.className;mirrorStatus.setAttribute('style',status.getAttribute('style')||'');
    if(main.dataset.keyCheck)mirror.dataset.keyCheck=main.dataset.keyCheck;else delete mirror.dataset.keyCheck;};
  if(window.MutationObserver){new MutationObserver(copyStatus).observe(status,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class','style']});
    new MutationObserver(copyStatus).observe(main,{attributes:true,attributeFilter:['data-key-check']});}
  copyStatus();
})();

// ---- Borrador: lo elegido (sin claves) se guarda en este navegador para no perderlo si la pestaña se recarga ----
var DRAFT_KEY='mandrake-draft',DRAFT_DAYS=7,draftTimer=0,draftLangTouched=false;
function saveDraft(){
  try{var p=buildWizardProfile();p.languageTouched=draftLangTouched;
    localStorage.setItem(DRAFT_KEY,JSON.stringify({t:Date.now(),profile:p}));}catch(_){}
}
function clearDraft(){clearTimeout(draftTimer);try{localStorage.removeItem(DRAFT_KEY);}catch(_){}}
function restoreDraft(){
  try{
    var raw=localStorage.getItem(DRAFT_KEY);if(!raw)return;
    var d=JSON.parse(raw);
    if(!d||!d.profile||d.profile.format!=='stremio-wizard-profile-v1'||!(Date.now()-Number(d.t)<DRAFT_DAYS*864e5)){clearDraft();return;}
    var p=d.profile;
    if(p.languageTouched===true){draftLangTouched=true;window.contentLanguageRestored=true;}else delete p.language;
    applyWizardProfile(p);
    var note=document.getElementById('draftNotice');if(note)note.hidden=false;
  }catch(_){clearDraft();}
}
['change','click'].forEach(function(type){
  document.addEventListener(type,function(e){
    if(!e.isTrusted||!e.target||!e.target.closest)return;
    if(!e.target.closest('section[data-step="3"],section[data-step="4"]'))return;
    if(type==='change'&&e.target.id==='language')draftLangTouched=true;
    if(type==='click'&&!e.target.closest('button'))return;
    clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,400);
  },true);
});
document.getElementById('draftReset').addEventListener('click',function(e){e.preventDefault();clearDraft();location.reload();});
restoreDraft();

// ---- Pantallas dentro de cada paso y modo Simple / Personalizado ----
// Cada paso puede tener varias pantallas (section[data-page]). En modo Simple se ocultan las opciones
// avanzadas ([data-adv]) y se saltan las pantallas avanzadas ([data-adv-page]); sus valores por defecto se aplican igual.
function stepPages(step){
  var simple=document.body.classList.contains('simpleMode');
  return Array.from(document.querySelectorAll('section[data-step="'+step+'"][data-page]')).filter(function(sec){return !(simple&&sec.hasAttribute('data-adv-page'));});
}
function applyPages(){
  var step=currentWizardStep,pages=stepPages(step);
  if(!pages.length){lastPagedStep=step;trackCurrentScreen();return;}
  if(lastPagedStep!==step){currentPage=pendingPage==='last'?pages.length:1;lastPagedStep=step;}
  pendingPage=0;
  if(step===3&&document.body.classList.contains('quickMode')){
    // Instalación rápida: las pantallas del paso se muestran juntas, con un solo botón hacia el plan.
    currentPage=pages.length;
    document.querySelectorAll('section[data-step="3"][data-page]').forEach(function(sec){sec.hidden=pages.indexOf(sec)<0;});
    var qnav=document.querySelector('.step-actions[data-step="3"]');
    if(qnav){qnav.querySelector('button.primary').textContent='Ver el plan →';var qc=qnav.querySelector('.pageCount');if(qc)qc.textContent='';}
    trackCurrentScreen();return;
  }
  currentPage=Math.min(Math.max(currentPage,1),pages.length);
  document.querySelectorAll('section[data-step="'+step+'"][data-page]').forEach(function(sec){sec.hidden=sec!==pages[currentPage-1];});
  var nav=document.querySelector('.step-actions[data-step="'+step+'"]');
  if(nav){
    var next=nav.querySelector('button.primary'),count=nav.querySelector('.pageCount');
    next.textContent=currentPage===pages.length?FINAL_STEP_LABEL[step]:'Continuar →';
    if(count)count.textContent=pages.length>1?'Parte '+currentPage+' de '+pages.length:'';
  }
  trackCurrentScreen();
}
// Reintentar lo que faltó: vuelve a pedir sólo los servicios que no respondieron al aplicar. Usa las opciones
// y claves de esa aplicación, que siguen en memoria mientras la página esté abierta (el servidor no las guarda).
var lastConfigureOptions=null,serviceHealth=null;
// Pide al servidor que vuelva a consultar sólo lo que faltó. Devuelve {added, missing, total}.
async function requestRetrySkipped(){
  var d=await post('/api/retry-skipped',Object.assign({},lastConfigureOptions,authPayload(),{simulateSkipped:false}));
  var total=document.getElementById('installedTotal');
  if(total&&d.total&&d.added&&d.added.length)total.textContent=d.total;
  var list=document.getElementById('skippedList');
  if(list)list.innerHTML=(d.missing||[]).map(function(x){return '<li>'+esc(x)+'</li>';}).join('');
  return d;
}
function skippedNoteDone(added){
  var note=document.getElementById('skippedNote');if(!note)return;
  note.className='note skippedNote isDone';
  document.getElementById('skippedTitle').textContent='✓ Instalación completa';
  document.getElementById('skippedIntro').textContent=added&&added.length?'Quedó instalado todo lo que elegiste.':'Todo lo que elegiste ya está instalado.';
  document.getElementById('retrySkippedBtn').hidden=true;
  document.getElementById('retrySkippedStatus').textContent='';
}
function skippedNoteFailed(missing){
  var note=document.getElementById('skippedNote');if(!note)return;
  note.className='note skippedNote isWarning';
  document.getElementById('skippedTitle').textContent='Faltó instalar';
  document.getElementById('skippedIntro').textContent='Estos servicios no están respondiendo ahora. Lo demás quedó instalado y funciona. Puedes reintentar más tarde sin cerrar esta página: sólo se agregan los que faltan, con respaldo previo.';
  document.getElementById('retrySkippedBtn').hidden=false;
}
// Automático: hasta dos intentos (el segundo tras una pausa). El usuario sólo ve que la instalación termina.
async function autoRetrySkipped(){
  if(!lastConfigureOptions||!document.getElementById('skippedNote'))return;
  var status=document.getElementById('retrySkippedStatus'),missing=null;
  for(var attempt=0;attempt<2;attempt++){
    if(attempt){
      status.textContent='Esperando unos segundos para volver a intentar…';
      await new Promise(function(r){setTimeout(r,15000);});
      if(!document.getElementById('skippedNote'))return;
    }
    status.textContent='Instalando lo que faltaba…';
    try{
      var d=await requestRetrySkipped();
      missing=d.missing||[];
      if(!missing.length){skippedNoteDone(d.added);return;}
    }catch(_){missing=missing||[];}
  }
  status.textContent='';
  skippedNoteFailed(missing);
}
async function retrySkipped(){
  var btn=document.getElementById('retrySkippedBtn'),status=document.getElementById('retrySkippedStatus');
  if(!btn||!lastConfigureOptions)return;
  setBusy(btn,true,'Reintentando…');
  status.textContent='Consultando otra vez los servicios que faltaron…';
  try{
    var d=await requestRetrySkipped();
    if(!(d.missing&&d.missing.length)){skippedNoteDone(d.added);return;}
    var html='';
    if(d.added&&d.added.length)html+='<div>✓ Se agregaron: '+esc(d.added.join(', '))+'.</div>';
    html+='<div>✗ Siguen sin responder: '+esc(d.missing.join(', '))+'. Prueba de nuevo en unos minutos.</div>';
    status.innerHTML=html;
  }catch(e){status.textContent='No se pudo reintentar: '+e.message;}
  finally{setBusy(btn,false);}
}

// Salud de los servicios opcionales: si uno no responde, se avisa antes y no se deja elegir, en vez de fallar al aplicar.
var HEALTH_INPUTS={subsync:'#subSync',submaker:'#subMaker',watchly:'#watchly'};
['peerflix','cometa','animes','latinobrid','linkanol','jackettio','torrentsdb'].forEach(function(k){HEALTH_INPUTS[k]='.standaloneAddon[value="'+k+'"]';});
function applyServiceHealth(){
  var failing=(serviceHealth&&serviceHealth.failing)||[],unchecked=[];
  Object.keys(HEALTH_INPUTS).forEach(function(key){
    var input=document.querySelector(HEALTH_INPUTS[key]);if(!input)return;
    var card=input.closest('.check'),label=card&&card.querySelector('label'),note=card&&card.querySelector('.downNote');
    if(failing.indexOf(key)>=0){
      if(input.checked){input.checked=false;unchecked.push(label&&label.querySelector('b')?label.querySelector('b').textContent:key);input.dispatchEvent(new Event('change',{bubbles:true}));}
      input.disabled=true;input.dataset.down='1';
      if(card)card.classList.add('serviceDown');
      if(label&&!note){note=document.createElement('div');note.className='small downNote';note.textContent='⚠ No responde en este momento, así que no se puede instalar ahora. Prueba más tarde.';label.appendChild(note);}
    }else if(input.dataset.down){
      delete input.dataset.down;input.disabled=false;
      if(card)card.classList.remove('serviceDown');
      if(note)note.remove();
      syncDebridMode(false);
    }
  });
  return unchecked;
}
// Devuelve los nombres de lo que estaba marcado y se desmarcó por no responder.
async function refreshServiceHealth(maxMs){
  try{
    var load=fetch('/api/addon-health',{cache:'no-store'}).then(function(r){return r.json();});
    var d=await (maxMs?Promise.race([load,new Promise(function(r){setTimeout(function(){r(null);},maxMs);})]):load);
    if(d&&Array.isArray(d.failing))serviceHealth=d;
  }catch(_){}
  return applyServiceHealth();
}
// Prueba automática al terminar: el servidor pide una película conocida al AIOStreams y a un complemento de
// subtítulos de la cuenta y devuelve sólo cuántos resultados hubo. No cambia nada.
var setupTestRun=0;
function setupTestLine(mark,text){return '<div>'+mark+' '+esc(text)+'</div>';}
async function runSetupTest(){
  var status=document.getElementById('setupTestStatus'),btn=document.getElementById('setupTestBtn');
  if(!status)return;
  var run=++setupTestRun;
  btn.hidden=true;
  status.textContent='Buscando una película conocida en tu configuración nueva… (puede tardar hasta medio minuto)';
  try{
    var d=await postRaw('/api/test-setup',authPayload());
    if(run!==setupTestRun||!document.getElementById('setupTestStatus'))return;
    var html='',a=d.aio||{},s=d.subtitles||{},free=isFreeMode();
    if(!a.found)html+=setupTestLine('ⓘ','No se encontró AIOStreams entre tus complementos.');
    else if(!a.ok)html+=setupTestLine('⚠',a.reason==='timeout'?'AIOStreams tardó demasiado en responder. Suele pasar la primera vez: prueba de nuevo en un minuto.':'AIOStreams no respondió a la prueba. Prueba de nuevo en un minuto.');
    else if(a.count>0)html+=setupTestLine('✓','AIOStreams encontró '+a.count+' fuentes para «'+d.title+'» en '+Math.max(1,Math.round(a.ms/1000))+' s.')+
      (a.failed?setupTestLine('ⓘ',a.failed+' de sus fuentes internas no respondieron esta vez; es normal que alguna falle.'):'');
    else html+=setupTestLine('⚠',free
      ?'AIOStreams respondió, pero sin fuentes para «'+d.title+'». En modo gratuito puede pasar: prueba con otra película en '+platformName()+'.'
      :'AIOStreams respondió, pero sin fuentes para «'+d.title+'». Lo más probable es una clave Debrid mal copiada o una cuenta Debrid vencida: revísala y vuelve a aplicar.')+
      (a.failed?setupTestLine('ⓘ',a.failed+' de sus fuentes internas devolvieron error.'):'');
    if(s.found){
      if(!s.ok)html+=setupTestLine('ⓘ','Subtítulos: '+s.name+' no respondió a la prueba.');
      else if(s.count>0)html+=setupTestLine('✓','Subtítulos: '+s.name+' encontró '+s.count+(s.langs&&s.langs.length?' ('+s.langs.join(', ')+')':'')+'.');
      else html+=setupTestLine('ⓘ','Subtítulos: '+s.name+' respondió sin resultados para esta película.');
    }
    status.innerHTML=html;
  }catch(e){
    if(run!==setupTestRun||!document.getElementById('setupTestStatus'))return;
    status.textContent='No se pudo hacer la prueba ahora. Tu configuración ya quedó aplicada; puedes probarla abriendo '+platformName()+'.';
  }
  btn.hidden=false;
}
// Contador anónimo de pantallas: una vez por pantalla y por carga de la página, sin datos de la cuenta.
function trackView(screen){
  if(!screen||viewedScreens[screen])return;
  viewedScreens[screen]=true;
  try{fetch('/api/view',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
    body:JSON.stringify({screen:screen,mode:document.body.classList.contains('quickMode')?'quick':document.body.classList.contains('simpleMode')?'simple':'custom',platform:document.getElementById('platform').value})}).catch(function(){});}catch(_){}
}
function trackCurrentScreen(){
  var sec=document.querySelector('section[data-step="'+currentWizardStep+'"][data-page]:not([hidden])');
  var name=currentWizardStep===3&&document.body.classList.contains('quickMode')?'quick':SCREEN_NAMES[sec?currentWizardStep+'.'+sec.dataset.page:String(currentWizardStep)];
  // Diferido: al iniciar, el modo Simple se aplica después de mostrar el primer paso.
  setTimeout(function(){trackView(name);},0);
}
function goToPage(n){currentPage=n;applyPages();window.scrollTo({top:0,behavior:'smooth'});syncFloatingNext();}
document.addEventListener('click',function(e){
  var el=e.target&&e.target.closest?e.target:null;if(!el)return;
  if(el.closest('#nextPreferences,#nextAddons')){
    if(currentPage<stepPages(currentWizardStep).length){e.stopPropagation();e.preventDefault();goToPage(currentPage+1);}
    return;
  }
  if(el.closest('.pagePrev')){
    if(currentWizardStep===3&&isQuickMode()){showWizardStep(1);return;}
    if(currentPage>1)goToPage(currentPage-1);
    else if(currentWizardStep===3)showWizardStep(1);
    else if(currentWizardStep===4){pendingPage='last';showWizardStep(3);}
  }
},true);
function setWizardMode(mode,save){
  var simple=mode!=='custom';
  document.body.classList.toggle('simpleMode',simple);
  document.getElementById('modeSimple').classList.toggle('active',simple);
  document.getElementById('modeCustom').classList.toggle('active',!simple);
  document.getElementById('modeHint').textContent=simple
    ?'Sólo lo esencial: idioma, Debrid y tu clave gratuita de TMDB. Lo demás queda con los valores recomendados.'
    :'Verás todas las opciones, ordenadas por tema.';
  if(save){try{localStorage.setItem('mandrake-mode',simple?'simple':'custom');}catch(_){}}
  document.getElementById('tmdbHowTo').open=simple&&!document.getElementById('tmdbKey').value.trim();
  syncSimpleTmdb();
  applyPages();syncFloatingNext();
}
// Muestra un campo que quedó oculto (modo Simple, otra pantalla u otro paso), por ejemplo una clave rechazada.
document.getElementById('openSubKeys').addEventListener('click',function(e){e.preventDefault();var el=document.getElementById('subdlKey');revealField(el);document.getElementById('subsenseKeysFold').open=true;try{el.focus();}catch(_){}});
function revealField(el){
  if(!el||!el.closest)return;
  if(document.body.classList.contains('simpleMode')&&el.closest('[data-adv],[data-adv-page]'))setWizardMode('custom',false);
  var sec=el.closest('section[data-page]');
  if(sec){
    var step=Number(sec.dataset.step);
    if(step!==currentWizardStep)showWizardStep(step);
    var i=stepPages(step).indexOf(sec);
    if(step===currentWizardStep&&i>=0){currentPage=i+1;applyPages();}
  }
  for(var d=el.closest('details');d;d=d.parentElement&&d.parentElement.closest('details'))d.open=true;
}
document.getElementById('modeSimple').addEventListener('click',function(){setWizardMode('simple',true);});
document.getElementById('modeCustom').addEventListener('click',function(){setWizardMode('custom',true);});
document.getElementById('openBackupStep').addEventListener('click',function(){
  if(!connected)return;
  maxWizardStep=Math.max(maxWizardStep,2);showWizardStep(2);
});
(function(){var saved='simple';try{saved=localStorage.getItem('mandrake-mode')||'simple';}catch(_){}setWizardMode(saved,false);})();
