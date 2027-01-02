// Mandrake · navigation, languages, customization, remembered keys, draft, retries and tests.
// Only declares functions: state and events live in app.js, which loads after these files.
function afterPreferences(){
  if(!isQuickMode()){advanceWizardStep(4);return;}
  advanceWizardStep(5);
  document.getElementById('reviewBtn').click();
}
function floatingAction(){
  var id;
  if(toolsOpen||document.getElementById('backupCard').dataset.tool)return null;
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
// The real button is already on screen: no need for a floating copy.
function targetOnScreen(target){
  var rects=target.getClientRects();if(!rects.length)return false;
  // visualViewport excludes Safari's bars; it's enough for part of the real button to show.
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
  var pos=progressPosition();
  floating.innerHTML=(pos?'<span class="fnStep">Paso '+(pos.index+1)+'/'+pos.list.length+'</span>':'')+'<span class="fnLabel">'+esc(label)+'</span>';
  floating.setAttribute('aria-label',label);
}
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
  // If the restored value equals its language's default, it isn't a custom order: it must follow
  // the main language when that changes (2026-12-05).
  var same=function(x,y){return x.length===y.length&&x.every(function(v,i){return v===y[i];});};
  languageOrderCustomized=!(same(languageOrder.audio,d.audio)&&same(languageOrder.subtitle,d.subtitle));
  renderLanguageOrder();
}
function languageOrderChanged(){
  languageOrderCustomized=true;
  renderLanguageOrder();
  if(backupReady)clearReview('Cambiaste los idiomas: revisa nuevamente el plan.');
}
// ---- After install: Watchly, Trakt and home customization ----
function watchlyResultHtml(d){
  if(!d.watchly)return '';
  if(d.watchly.installed)return ''; // it worked: nothing to say
  if(d.watchly.reused)return '<div class="note"><b>Watchly no respondió</b>, así que se conservó el Watchly que ya tenías. Puedes volver a intentarlo más tarde.</div>';
  return '<div class="note bad"><b>Watchly no respondió y no se instaló.</b> El resto quedó configurado. Puedes intentarlo más tarde repitiendo el wizard con Watchly marcado.</div>';
}
// Trakt for the app itself (not AIOMetadata's rows): a compact row on the «Seguimiento» page, filled once the account is connected.
async function loadAppTrakt(){
  var field=document.getElementById('appTraktField');if(!field)return;
  var nuvio=platformName()==='Nuvio',state=document.getElementById('traktState'),row=document.getElementById('appTraktRow');
  document.getElementById('appTraktLabel').textContent=nuvio?'Trakt en Nuvio':'Trakt en Stremio';
  if(nuvio){state.textContent='Se conecta dentro de la app: Ajustes › Integraciones › Trakt.';row.hidden=true;field.hidden=false;return;}
  field.hidden=true;
  try{
    var r=await post('/api/trakt-status',authPayload());
    state.textContent=r.connected?'✓ Trakt ya está conectado a tu cuenta de Stremio.':'Trakt todavía no está conectado a tu cuenta de Stremio.';
    var link=document.getElementById('traktConnect');
    if(link&&r.authUrl)link.href=r.authUrl;
    row.hidden=!!r.connected||!r.authUrl;field.hidden=false;
  }catch(_){}
}
function traktConnectedUi(){
  var state=document.getElementById('traktState');if(state)state.textContent='✓ Trakt ya está conectado a tu cuenta de Stremio.';
  var row=document.getElementById('appTraktRow');if(row)row.hidden=true;
  clearInterval(traktPoll);traktPoll=null;
}
function fusionBadgesHtml(){
  return '<div class="optGroup"><h3 class="optTitle">Sellos de calidad en la lista de fuentes (opcional)</h3>'+
    '<div class="small" style="margin:8px 0">Nuvio puede mostrar sellos (4K, Dolby Vision, Atmos, idioma) en cada fuente, con un paquete de la comunidad.</div>'+
    '<ol class="small"><li>Arma tu paquete en <a class="link" href="https://farizmohd70.github.io/FR-Badges/" target="_blank" rel="noopener noreferrer">FR-Badges ↗</a> y copia el enlace.</li>'+
    '<li>En Nuvio, abre Perfil › Diseño › Fuentes.</li>'+
    '<li>Pega el enlace en «Fusion badge URLs» y borra la caché.</li></ol></div>';
}
function markPreset(name){
  document.getElementById('startPreset').value=name;
  document.querySelectorAll('.presetBtn').forEach(function(b){b.classList.toggle('active',b.dataset.preset===name);b.setAttribute('aria-pressed',b.dataset.preset===name?'true':'false');});
  document.getElementById('presetHint').textContent=PRESET_HINTS[name]||'';
  // "No sources": the Debrid screen only explains that nothing is needed there.
  var none=name==='nostreams';
  document.body.classList.toggle('noStreamsMode',none);
  var note=document.getElementById('noStreamsNote');if(note)note.hidden=!none;
}
function setChecked(id,value){var el=document.getElementById(id);if(el&&!el.disabled)el.checked=value;}
function applyPreset(name){
  var groups={recommended:['trending','streaming','genres'],minimal:['trending','streaming'],
    full:['trending','streaming','genres','decades','studios','themes','anime'],http:['trending','streaming','genres'],nostreams:['trending','streaming','genres']}[name];
  if(name==='http'||name==='nostreams'){document.getElementById('debridMode').value='free';syncDebridMode(true);}
  else if(isFreeMode()&&['http','nostreams'].indexOf(document.getElementById('startPreset').value)>=0){document.getElementById('debridMode').value='debrid';syncDebridMode(true);}
  setChecked('kids',false);setChecked('no4k',false);document.getElementById('maxSizeGb').value='0';setChecked('cachedOnly',false);setChecked('removeWatchHub',true);
  setChecked('anime',name==='full');
  setChecked('trailers',name!=='minimal');setChecked('subtitles',true);document.getElementById('subtitles').dispatchEvent(new Event('change'));setChecked('openSubtitles',name!=='minimal');
  setChecked('stores',name!=='minimal'&&name!=='http'&&name!=='nostreams');
  document.querySelectorAll('.standaloneAddon').forEach(function(x){
    if(x.disabled)return;
    x.checked=name==='full'&&x.value==='torrentsdb';
  });
  document.querySelectorAll('.catalogGroup').forEach(function(x){x.checked=x.value==='tracker'||groups.indexOf(x.value)>=0;});
  markPreset(name);
  syncCatalogGroupsHint();
  if(backupReady)clearReview('Cambiaste el punto de partida: revisa nuevamente el plan.');
}
function catalogGroupsState(){
  var out={};document.querySelectorAll('.catalogGroup').forEach(function(x){out[x.value]=x.checked;});return out;
}
function syncCatalogGroupsHint(){
  if(typeof syncTrackerRow==='function')syncTrackerRow();
  var kids=document.getElementById('kids').checked;
  document.getElementById('catalogGroupsFold').hidden=kids;
  var total=0;document.querySelectorAll('.catalogGroup:checked').forEach(function(x){total+=CATALOG_GROUP_SIZE[x.value]||0;});
  var hint=document.getElementById('catalogGroupsHint');
  var many=total>CATALOG_ROWS_MAX&&platformName()==='Stremio';
  hint.textContent='Unas '+total+' filas.'+(many?' Son demasiadas para Stremio: desmarca grupos hasta dejar '+CATALOG_ROWS_MAX+' o menos para continuar.':'');
  hint.style.color=many?'var(--warn)':'';
}
// Stremio stops showing home rows past about 100 (and refuses to save the collection well above that),
// so the wizard does not go on with more.
var CATALOG_ROWS_MAX=100;
function catalogRowsOver(){
  if(platformName()!=='Stremio'||document.getElementById('kids').checked)return 0;
  var total=0;document.querySelectorAll('.catalogGroup:checked').forEach(function(x){total+=CATALOG_GROUP_SIZE[x.value]||0;});
  return total>CATALOG_ROWS_MAX?total:0;
}
function catalogRowsBlocked(){
  var over=catalogRowsOver();if(!over)return false;
  alert('Elegiste unas '+over+' filas de catálogos y Stremio muestra hasta '+CATALOG_ROWS_MAX+'. Desmarca algunos grupos en «Catálogos de inicio» para continuar.');
  var hint=document.getElementById('catalogGroupsHint');
  if(typeof revealField==='function')revealField(hint);else hint.scrollIntoView({block:'center'});
  return true;
}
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
  ['language','audioLanguages','subtitleLanguages','startPreset','resultFormat','anime','no4k','cachedOnly','maxSizeGb'].forEach(function(k){if(k in c)out[k]=c[k];});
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
// Keys restored from the browser are checked just like typed ones (they may have expired or changed),
// one at a time so as not to overload validation.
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
      // If the service or the rate limit prevented the check, retry once a bit later.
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
    if(typeof syncTrackerRow==='function')syncTrackerRow();
    syncTraktChoices();
    ['tmdb','tvdb','rpdb'].forEach(function(s){
      if(keys[s]){document.getElementById(s+'Mode').value='personal';document.getElementById(s+'Key').value=keys[s];}
    });
    if(keys.subdl)document.getElementById('subdlKey').value=keys.subdl;
    if(keys.subsource)document.getElementById('subsourceKey').value=keys.subsource;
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
async function loadCollectionCatalog(){
  var lang=document.getElementById('language').value;
  if(collectionLayout&&collectionCatalogLang===lang)return;
  var list=document.getElementById('collectionLayoutList');
  try{
    var r=await post('/api/nuvio-collections-catalog',{language:lang});
    var prev=collectionLayout;collectionCatalogLang=lang;
    var fresh=r.collections.map(function(c){return {id:c.id,title:c.title,requiresTmdb:c.requiresTmdb,on:true,
      folders:c.folders.map(function(f){return {id:f.id,title:f.title,on:true};})};});
    if(prev){ // keep selection and order when the language changes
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
  var formatSel=document.getElementById('aioUpdFormat');
  formatSel.querySelectorAll('option[selected]').forEach(function(o){o.removeAttribute('selected');});formatSel.value='';
  formatSel.addEventListener('change',function(){applyBtn.hidden=true;renderFormatPreview('aioUpdFormat','aioUpdFormatPreview');});
  var request=function(apply){
    var password=remembered?remembered.password:pass.value;
    if(!password){result.textContent='Escribe la clave de edición de AIOStreams.';pass.focus();return null;}
    var prefs=Object.assign({},remembered&&remembered.prefs?remembered.prefs:aioPrefsFromForm());
    // Results format: the one chosen here; if none, the server keeps what the AIOStreams already has.
    var format=document.getElementById('aioUpdFormat').value;
    if(format)prefs.resultFormat=format;else delete prefs.resultFormat;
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
        '<li>Formato de los resultados: '+(p.resultFormat?'cambia a <b>'+esc(resultFormatLabel(p.resultFormat))+'</b>':'se conserva el que tienes')+'</li>'+
        '<li>La misma dirección de AIOStreams: no hay que reinstalar nada. Antes se guarda un respaldo.</li></ul>';
      applyBtn.hidden=false;
    }catch(e){result.textContent=e.message;applyBtn.hidden=true;}
    finally{setBusy(previewBtn,false);}
  });
  // Applies the update. Used by this block's button and «Poner todo al día».
  var applyNow=async function(){
    setBusy(applyBtn,true,'Actualizando…');
    try{
      var x=await request(true);if(!x)return false;
      if(x.r.backupId)backupVaultAdd(x.r.backupId);
      if(!remembered&&document.getElementById('aioUpdRemember').checked){try{await saveRememberedAio(d.aioUuid,x.password,x.prefs);}catch(_){}}
      else if(remembered&&x.prefs.resultFormat){try{await saveRememberedAio(d.aioUuid,x.password,x.prefs);}catch(_){}}
      result.innerHTML='<div class="note good">✓ AIOStreams actualizado a Tamtaro '+esc(x.r.preview.toVersion)+'. Respaldo: '+esc(localBackupLabel(x.r.backupLabel)||'guardado')+'. Cierra y vuelve a abrir '+esc(platformName())+' para verlo.</div>';
      applyBtn.hidden=true;previewBtn.hidden=true;
      return true;
    }catch(e){result.textContent=e.message;return false;}
    finally{setBusy(applyBtn,false);}
  };
  applyBtn.addEventListener('click',function(){
    if(!confirm('¿Actualizar AIOStreams con la configuración más reciente? Tus servicios y claves se conservan, y antes se guarda un respaldo.'))return;
    applyNow();
  });
  return {hasKey:function(){return !!(remembered?remembered.password:pass.value);},apply:applyNow,
    askKey:function(){showManual();document.getElementById('aioUpdateBox').scrollIntoView({block:'center',behavior:'smooth'});pass.focus();}};
}
function saveDraft(){
  try{var p=buildWizardProfile();
    // During the quick install the draft keeps what was chosen in «Paso a paso», with the language and Debrid of now.
    if(quickChoicesSaved)p=Object.assign({},quickChoicesSaved.profile,{language:p.language,noDebrid:p.noDebrid,debridServices:p.debridServices});
    p.languageTouched=draftLangTouched;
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
// ---- Screens within each step and Simple / Custom mode ----
// Each step can have several screens (section[data-page]). Simple mode hides the advanced
// options ([data-adv]) and skips advanced screens ([data-adv-page]); their defaults still apply.
function stepPages(step){
  var simple=document.body.classList.contains('simpleMode'),platform=document.getElementById('platform').value;
  return Array.from(document.querySelectorAll('section[data-step="'+step+'"][data-page]')).filter(function(sec){
    return !(simple&&sec.hasAttribute('data-adv-page'))&&!(sec.dataset.platform&&sec.dataset.platform!==platform);
  });
}
function applyPages(){applyStepPages();renderProgress();}
function applyStepPages(){
  var step=currentWizardStep,pages=stepPages(step);
  if(!pages.length){lastPagedStep=step;trackCurrentScreen();return;}
  if(lastPagedStep!==step){currentPage=pendingPage==='last'?pages.length:1;lastPagedStep=step;}
  pendingPage=0;
  if(step===3&&document.body.classList.contains('quickMode')){
    // Quick install: the step's screens are shown together, with a single button to the plan.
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
    if(count)count.textContent='';
  }
  trackCurrentScreen();
}
// Asks the server to re-query only what was missing. Returns {added, missing, total}.
async function requestRetrySkipped(){
  var d=await post('/api/retry-skipped',Object.assign({},lastConfigureOptions,authPayload(),{simulateSkipped:false,keptPreviousUrls:lastKeptPrevious.map(function(x){return x.url;})}));
  lastKeptPrevious=lastKeptPrevious.filter(function(x){return (d.addons||[]).some(function(a){return a.url===x.url;});});
  keptPreviousNote();
  var total=document.getElementById('installedTotal');
  if(total&&d.total&&d.added&&d.added.length)total.textContent=d.total;
  var list=document.getElementById('skippedList');
  if(list)list.innerHTML=(d.missing||[]).map(function(x){return '<li>'+esc(x)+'</li>';}).join('');
  return d;
}
// Addons whose replacement did not answer: the working one stayed. The line goes away once the retry swaps them.
function keptPreviousText(){
  return lastKeptPrevious.length?'Se conservó el que ya tenías de: '+lastKeptPrevious.map(function(x){return x.name;}).join(', ')+'.':'';
}
function keptPreviousNote(){
  var el=document.getElementById('keptPreviousNote');if(!el)return;
  el.textContent=keptPreviousText();el.hidden=!lastKeptPrevious.length;
}
function skippedNoteDone(added){
  var note=document.getElementById('skippedNote');if(!note)return;
  note.className='note skippedNote isDone';
  document.getElementById('skippedTitle').textContent='✓ Instalación completa';
  document.getElementById('skippedIntro').textContent=added&&added.length?'Quedó instalado todo lo que elegiste.':'Todo lo que elegiste ya está instalado.';
  document.getElementById('retrySkippedBtn').hidden=true;
  document.getElementById('retrySkippedStatus').textContent='';
}
function skippedNoteFailed(){
  var note=document.getElementById('skippedNote');if(!note)return;
  note.className='note skippedNote isWarning';
  document.getElementById('skippedTitle').textContent='Faltó instalar';
  document.getElementById('skippedIntro').textContent='Estos servicios no están respondiendo ahora. Lo demás quedó instalado y funciona. Puedes reintentar más tarde sin cerrar esta página: sólo se agregan los que faltan, con respaldo previo.';
  document.getElementById('retrySkippedBtn').hidden=false;
}
// Automatic: up to two attempts (the second after a pause). The user only sees the install finish.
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
  skippedNoteFailed();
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
function applyServiceHealth(){
  var failing=(serviceHealth&&serviceHealth.failing)||[],unchecked=[];
  var unstable=(serviceHealth&&Array.isArray(serviceHealth.unstable)&&serviceHealth.unstable)||[];
  Object.keys(HEALTH_INPUTS).forEach(function(key){
    var input=document.querySelector(HEALTH_INPUTS[key]);if(!input)return;
    // Marked unstable by the watchdog: still installable, with a warning.
    var shaky=input.closest('.check'),shakyLabel=shaky&&shaky.querySelector('label'),shakyNote=shaky&&shaky.querySelector('.unstableNote');
    if(unstable.indexOf(key)>=0&&failing.indexOf(key)<0){
      if(shakyLabel&&!shakyNote){shakyNote=document.createElement('div');shakyNote.className='small downNote unstableNote';shakyNote.textContent='⚠ Inestable estos días: se ha caído varias veces. Puedes instalarlo, pero puede fallar.';shakyLabel.appendChild(shakyNote);}
    }else if(shakyNote)shakyNote.remove();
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
// Returns the names of what was checked and got unchecked for not responding.
async function refreshServiceHealth(maxMs){
  try{
    var load=fetch('/api/addon-health',{cache:'no-store'}).then(function(r){return r.json();});
    var d=await (maxMs?Promise.race([load,new Promise(function(r){setTimeout(function(){r(null);},maxMs);})]):load);
    if(d&&Array.isArray(d.failing))serviceHealth=d;
  }catch(_){}
  return applyServiceHealth();
}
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
    var html='',a=d.aio||{},s=d.subtitles||{},free=isFreeMode(),none=document.getElementById('startPreset').value==='nostreams';
    if(!a.found)html+=setupTestLine('ⓘ',document.getElementById('startPreset').value==='nostreams'?'Modo sin fuentes: el wizard no instaló AIOStreams, así que no se probaron fuentes de video.':'No se encontró AIOStreams entre tus complementos.');
    else if(!a.ok)html+=setupTestLine('⚠',a.reason==='timeout'?'AIOStreams tardó demasiado en responder. Suele pasar la primera vez: prueba de nuevo en un minuto.':'AIOStreams no respondió a la prueba. Prueba de nuevo en un minuto.');
    else if(a.count>0)html+=setupTestLine('✓','AIOStreams encontró '+a.count+' fuentes para «'+d.title+'» en '+Math.max(1,Math.round(a.ms/1000))+' s.')+
      (a.failed?setupTestLine('ⓘ',a.failed+' de sus fuentes internas no respondieron esta vez; es normal que alguna falle.'):'');
    else html+=setupTestLine('⚠',none?'Tu AIOStreams (el wizard no lo cambió) respondió sin fuentes para «'+d.title+'».':free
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
// Anonymous screen counter: once per screen per page load, with no account data.
function trackView(screen){
  if(!screen||viewedScreens[screen])return;
  viewedScreens[screen]=true;
  try{fetch('/api/view',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
    body:JSON.stringify({screen:screen,mode:document.body.classList.contains('quickMode')?'quick':document.body.classList.contains('simpleMode')?'simple':'custom',platform:document.getElementById('platform').value})}).catch(function(){});}catch(_){}
}
function trackCurrentScreen(){
  var sec=document.querySelector('section[data-step="'+currentWizardStep+'"][data-page]:not([hidden])');
  var name=currentWizardStep===3&&document.body.classList.contains('quickMode')?'quick':(sec?sec.dataset.screen:SCREEN_NAMES[String(currentWizardStep)]);
  // Deferred: on startup, Simple mode is applied after the first step is shown.
  setTimeout(function(){trackView(name);},0);
}
// ---- Progress: the real screens of the path the person chose, one dot each ----
function flowScreens(){
  var list=[];
  if(isQuickMode())list.push({step:3,page:1,name:'Idioma y Debrid'});
  else [3,4].forEach(function(step){stepPages(step).forEach(function(sec,i){
    var h=sec.querySelector('h2:not(.quickOnly h2)');
    list.push({step:step,page:i+1,name:sec.dataset.title||(h?h.textContent:'')});
  });});
  list.push({step:5,page:1,name:'Revisar y aplicar'});
  return list;
}
function progressPosition(){
  if(toolsOpen||!connected||currentWizardStep<3)return null;
  var list=flowScreens(),index=list.length-1;
  if(currentWizardStep<5&&!isQuickMode())index=list.findIndex(function(x){return x.step===currentWizardStep&&x.page===currentPage;});
  else if(currentWizardStep<5)index=0;
  return {list:list,index:Math.max(index,0)};
}
function renderProgress(){
  var nav=document.getElementById('progress'),pos=progressPosition();
  if(!nav)return;
  // Once installed, the final screen is the result alone: the plan and its buttons no longer apply.
  document.getElementById('applyCard').classList.toggle('isDone',installationComplete);
  nav.hidden=!pos;
  if(!pos)return;
  var done=installationComplete&&currentWizardStep===5;
  document.getElementById('progressCount').textContent=done?'':'Paso '+(pos.index+1)+' de '+pos.list.length;
  document.getElementById('progressName').textContent=done?'✓ Listo':pos.list[pos.index].name;
  document.getElementById('progressDots').innerHTML=pos.list.map(function(x,i){
    var state=done||i<pos.index?'done':i===pos.index?'now':'';
    return '<li class="'+state+'"><button type="button" data-screen="'+i+'" aria-label="'+esc(x.name)+'"'+(i===pos.index?' aria-current="step"':'')+(!done&&i<pos.index?'':' disabled')+'></button></li>';
  }).join('');
}
function goToScreen(i){
  var x=flowScreens()[i];if(!x)return;
  showWizardStep(x.step);
  if(x.step<5&&!isQuickMode())goToPage(x.page);
}
// ---- Tools: everything that isn't installing lives on one screen ----
function openTools(){
  if(!connected)return;
  toolsOpen=true;
  var backupCard=document.getElementById('backupCard');
  if(backupCard.dataset.tool){delete backupCard.dataset.tool;document.getElementById('backupTitle').textContent='Respaldo de tu cuenta';}
  document.querySelectorAll('[data-step]').forEach(function(el){el.hidden=el.id!=='toolsCard';});
  var nuvio=document.getElementById('platform').value==='nuvio';
  document.getElementById('toolProfile').hidden=(nuvio?nuvioProfilesList.length:stremioProfilesList.length)<2;
  document.getElementById('stremioWatchedRow').hidden=nuvio;
  var who=document.getElementById('connectedWho').textContent;
  document.getElementById('toolsWho').textContent=document.getElementById('connectedText').textContent+(who?' · '+who:'');
  renderProgress();
  window.scrollTo({top:0,behavior:'smooth'});
  syncFloatingNext();trackView('tools');
}
var BACKUP_TOOL_TITLES={backup:'Respaldos',order:'Ordenar complementos y catálogos',reset:'Restablecer la cuenta'};
function openBackupTool(tool){
  if(!connected)return;
  maxWizardStep=Math.max(maxWizardStep,2);
  showWizardStep(2);
  document.getElementById('backupCard').dataset.tool=tool;
  document.getElementById('backupTitle').textContent=BACKUP_TOOL_TITLES[tool];
  syncFloatingNext();
}
function goToPage(n){currentPage=n;applyPages();window.scrollTo({top:0,behavior:'smooth'});syncFloatingNext();}
function setWizardMode(mode,save){
  var simple=mode!=='custom';
  document.body.classList.toggle('simpleMode',simple);
  document.getElementById('modeSimple').classList.toggle('active',simple);
  document.getElementById('modeCustom').classList.toggle('active',!simple);
  document.getElementById('modeHint').textContent=simple
    ?'Sólo lo esencial: idioma, Debrid y tu clave gratuita de TMDB. Lo demás queda con los valores recomendados.'
    :'Verás todas las opciones, ordenadas por tema.';
  if(save){try{localStorage.setItem('mandrake-mode',simple?'simple':'custom');}catch(_){}}
  syncSimpleTmdb();
  applyPages();syncFloatingNext();
}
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
// Results format: display name and preview. Samples come from format-previews.json,
// generated with AIOStreams' formatting engine (scripts/build-format-previews.js).
var formatPreviews=null;
function resultFormatLabel(id){
  var option=document.querySelector('#resultFormat option[value="'+String(id||'lightgdrive').replace(/[^a-z-]/g,'')+'"]');
  return option?option.textContent.replace(/ \((recomendado|recommended)\)$/,''):'Light Google Drive';
}
function renderFormatPreview(selectId,boxId){
  var box=document.getElementById(typeof boxId==='string'?boxId:'formatPreview'),id=document.getElementById(typeof selectId==='string'?selectId:'resultFormat').value;
  var draw=function(){
    var rows=(formatPreviews.formats||{})[id]||[];
    box.innerHTML=rows.map(function(r){return '<div class="formatRow"><div class="formatName">'+esc(r.name)+'</div><div class="formatDesc">'+esc(r.description)+'</div></div>';}).join('');
    box.hidden=!rows.length;
  };
  if(formatPreviews){draw();return;}
  fetch('/format-previews.json').then(function(r){return r.json();}).then(function(d){formatPreviews=d||{};draw();}).catch(function(){formatPreviews={};draw();});
}
