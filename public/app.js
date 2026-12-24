// Mandrake · page state and event wiring. Functions live in app-base.js, app-flows.js and app-extras.js,
// which index.html loads before this file.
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
// Backups this browser knows for the connected account, newest first: the user picks which one to restore.
var knownBackups = [];
function backupWhen(iso){
  var d=new Date(iso);if(isNaN(d))return String(iso||'');
  return d.toLocaleString(document.documentElement.lang||'es',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
}
function renderBackupPick(){
  var field=document.getElementById('restorePickField'),pick=document.getElementById('restorePick'),btn=document.getElementById('restoreBtn');
  var chosen=pick.value;
  pick.innerHTML='<option value="">Elige un respaldo…</option>'+knownBackups.map(function(b){
    return '<option value="'+esc(b.id)+'">'+esc(backupWhen(b.createdAt)+(b.count||b.count===0?' · '+b.count+' complementos':''))+'</option>';
  }).join('');
  if(knownBackups.some(function(b){return b.id===chosen;}))pick.value=chosen;
  field.hidden=!knownBackups.length;
  btn.disabled=!pick.value;
}
function setKnownBackups(list){knownBackups=Array.isArray(list)?list.slice():[];renderBackupPick();}
function noteBackup(id,count){
  if(!id||knownBackups.some(function(b){return b.id===id;}))return;
  knownBackups.unshift({id:id,createdAt:new Date().toISOString(),count:count});
  renderBackupPick();
}
var lastRecovery = null;
var latestTamtaro = null;
var installedAddons = [];
var organizerOrder = [];
var organizerCatalogs = {};
var rememberedStorageKey = 'stremio-wizard-account-v1';
var restoringRemembered = false;
var currentWizardStep = 1;
var currentPage=1,pendingPage=0,lastPagedStep=0;
// Declared here because showWizardStep is called at startup, before the end of the file is reached.
var viewedScreens={},SCREEN_NAMES={'1':'account','2':'backup','3.1':'preferences','3.2':'debrid','4.1':'subtitles','4.2':'metadata','4.3':'tracking','4.4':'extras','5':'review'};
var FINAL_STEP_LABEL={3:'Continuar a complementos →',4:'Continuar a revisión →'};
var maxWizardStep = 1;
var installationComplete = false;
var latestSourceFingerprint = '';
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
var freeStandaloneAddons = new Set(['torrentsdb','cometa','animes']);
var nuvioToken='';
// Stremio Pro profiles (2026-12-02): the chosen profile travels with each request; the PIN stays only in the page's memory.
var stremioProfilesList=[],currentProfileId='',profileMode='one',profilePins={},profileError='';
// While the account is connected, the credentials it connected with are used, not whatever is in the fields:
// they're hidden and browser autofill can change or clear them without the user doing anything.
var sessionCreds=null;
document.getElementById('stremioProfileSel').addEventListener('change',function(){
  syncProfilePick();
  // With no PIN to type there's nothing to confirm: switch profile immediately.
  if(profileChangePending()&&!document.querySelector('.profilePinInput'))document.getElementById('profileApplyBtn').click();
});
// While the chosen profile isn't the connected one, actions don't start: they'd act on the previous profile.
['quickInstallBtn','nextAccount','checkSetupBtn','profileCopyBtn'].forEach(function(id){
  document.getElementById(id).addEventListener('click',function(e){
    if(!profileChangePending())return;
    e.preventDefault();e.stopImmediatePropagation();
    var pin=Array.from(document.querySelectorAll('.profilePinInput')).filter(function(i){return !i.value.trim();})[0];
    if(pin)pin.focus();else document.getElementById('profileApplyBtn').focus();
    document.getElementById('profilePick').scrollIntoView({block:'center',behavior:'smooth'});
  },true);
});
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
var backupVaultKey='stremio-wizard-backups-v2';
document.getElementById('changeAccount').addEventListener('click',function(){
  disconnectState('Elige cómo conectar tu cuenta.');
  document.querySelector('section[data-step="1"]').scrollIntoView({behavior:'smooth',block:'start'});
});
document.getElementById('connectedForget').addEventListener('click',function(){document.getElementById('forgetAccount').click();});
var aioInstanceHasTmdb=null;
document.getElementById('posterPattern').addEventListener('input',function(){
  var problem=posterPatternProblem(this.value.trim()),status=document.getElementById('posterPatternStatus');
  status.textContent=this.value.trim()?(problem?'✗ '+problem:'✓ El patrón tiene el formato esperado.'):'';
  status.style.color=problem?'var(--bad)':'var(--good)';
  if(backupReady)clearReview('Cambiaste los pósteres: revisa nuevamente el plan.');
});
document.getElementById('postersPlusStyle').addEventListener('change',function(){
  syncPostersPlusPreview();
  if(backupReady)clearReview('Cambiaste el estilo de pósteres: revisa nuevamente el plan.');
});
document.querySelectorAll('.metadataMode').forEach(function(select){
  select.addEventListener('change',syncMetadataModes);
});
syncMetadataModes();
['tmdbKey','tmdbToken'].forEach(function(id){document.getElementById(id).addEventListener('input',syncSimpleTmdb);});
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
    input.dataset.keyCheck='';input.dataset.checkedValue='';clearTimeout(input.keyTimer);
    document.getElementById(input.id+'Status').textContent=input.value.trim()?'Esperando para comprobar…':'';
    if(TOKEN_INPUTS[service])syncTraktChoices();
    if(input.value.trim())input.keyTimer=setTimeout(function(){validateKeyInput(input,service);},650);
  });
  input.addEventListener('blur',function(){if(input.value.trim())validateKeyInput(input,service);});
});
// ---- Sign-in with Stremio's official link ----
// On Stremio the main method is «Entrar con Stremio»; email and password remain as an alternative.
var passwordLoginMode=false;
document.getElementById('showPasswordLogin').addEventListener('click',function(){
  passwordLoginMode=!passwordLoginMode;syncPasswordLogin();
  if(passwordLoginMode)document.getElementById('email').focus();
});
// Sign-in via Stremio's site: returns to this page with the AuthKey in the fragment (#…),
// which never reaches the server; it's removed from the address bar once read.
var STREMIO_RETURN='#stremio-login';
// Stremio doesn't always provide the email for sessions approved from its site.
var viaStremioSite=false;
document.getElementById('stremioLoginBtn').addEventListener('click',function(){
  try{sessionStorage.setItem('wizard-stremio-login',JSON.stringify({remember:document.getElementById('rememberAccount').checked}));}catch(_){}
  var callback=location.origin+location.pathname+STREMIO_RETURN;
  location.href='https://www.stremio.com/login?appName='+encodeURIComponent('Mandrake')+'&appCallback='+encodeURIComponent(callback);
});
var stremioLinkTimer=null;
// Safari pauses background timers: when returning to the tab, check immediately.
var stremioLinkCheckNow=null;
document.addEventListener('visibilitychange',function(){if(!document.hidden&&stremioLinkCheckNow)stremioLinkCheckNow();});
document.getElementById('stremioLinkBtn').addEventListener('click',async function(){
  var btn=this,panel=document.getElementById('stremioLinkPanel'),status=document.getElementById('stremioLinkStatus');
  stopStremioLink();
  setBusy(btn,true,'Creando enlace…');
  try{
    // Straight from the browser to Stremio's official service (CORS allowed); the wizard isn't involved.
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
    sessionCreds={email:auth.email,password:auth.password,authKey:auth.authKey};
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
    setKnownBackups(d.backups);
    if(d.backups&&d.backups.length){
      lastBackupId=d.backups[0].id;
      document.getElementById('restoreBtn').style.display='inline-block';
    }else{
      document.getElementById('restoreBtn').style.display='none';
    }
    box.className='result note';
    box.textContent='';
    // If the server couldn't read the account email, use the one typed or remembered.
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
      // Profile access failed (e.g. wrong PIN): go back to the main profile without losing the session.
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
// Automatic backup on connect (2026-11-29): a third of visits dropped off at step 2.
// The backup is created automatically; «Paso a paso» and «Instalación rápida» go straight to preferences. Step 2 remains for restore and advanced options.
var autoBackupPromise=null,authGeneration=0;
document.addEventListener('change',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('keepExisting'))syncKeepCount();});
document.addEventListener('click',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('selectGroup'))setTimeout(syncKeepCount,0);});
document.getElementById('backupBtn').addEventListener('click',function(){runBackup(this,false);});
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
    lastBackupId=d.safetyBackupId;noteBackup(d.safetyBackupId);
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
  var pick=document.getElementById('restorePick'),restoreId=pick.value;
  if(!connected||!restoreId)return;
  if(!confirm('¿Restaurar el respaldo «'+pick.options[pick.selectedIndex].textContent+'»? Reemplaza tus complementos actuales.'))return;
  var btn=this,box=document.getElementById('backupStatus');
  setBusy(btn,true,'Restaurando…');
  try{
    var payload=Object.assign({},authPayload(),{backupId:restoreId});
    var d=await post('/api/restore',payload);
    backupReady=false;
    preparedBackupId='';
    clearReview();
    setSetupLocked(true);
    resetWizardStep(2);
    document.getElementById('nextBackup').hidden=true;
    box.className='result note good show';
    box.textContent='✓ Colección '+platformName()+' restaurada ('+d.restored+' complementos). '+(d.homeOrderRestored?'También volvió el orden del inicio que tenías. ':'')+(d.aioConfig?'La configuración interna de AIOStreams está en la exportación descargable y debe importarse en AIOStreams. ':'El respaldo no contiene configuración interna de AIOStreams. ')+(d.collectionsRestored?'También se restauraron las colecciones de inicio de Nuvio. ':'')+'Crea un nuevo respaldo para continuar.';
    if(d.aioConfig){
      var a=document.createElement('button');a.className='secondary';a.textContent='Descargar configuración AIOStreams anterior';
      a.addEventListener('click',function(){downloadJsonFile('AIOStreams-config-restaurada.json',d.aioConfig);});
      box.appendChild(a);
    }
    try{var after=await post('/api/connect',authPayload());showInstalledAddons(after.addons);if(after.backups)setKnownBackups(after.backups);}catch(_){document.getElementById('installedAddons').className='result note';}
  }catch(e){
    box.className='result note bad show';
    box.textContent=e.message;
  }finally{setBusy(btn,false);renderBackupPick();}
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
    // When connected these fields are hidden: a change here comes from browser autofill, not the user.
    // To use another account there's «Cambiar de cuenta».
    if(connected)return;
    if(id!=='authKey')document.getElementById('authKey').value='';
  });
});
var healthUnchecked=[];
document.getElementById('reviewBtn').addEventListener('click',async function(){
  var btn=this,box=document.getElementById('analysisResult');
  if(catalogRowsBlocked())return;
  // Before building the plan, check which optional services respond; down ones are unchecked and the user is told.
  setBusy(btn,true,'Comprobando servicios…');
  healthUnchecked=healthUnchecked.concat(await refreshServiceHealth(9000)).filter(function(x,i,a){return a.indexOf(x)===i;});
  setBusy(btn,false);
  var c=collect();
  var previous=document.getElementById('configureResult');
  previous.className='result note';
  previous.textContent='';
  if(!backupReady||!preparedBackupId){
    // After applying a config the backup has been used: to apply again a new one is created right here,
    // instead of sending the user to find the backup step.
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
    var d;
    try{d=await post('/api/analyze',c);}
    catch(stale){
      // 2026-12-09: if the addon list changed since the backup (e.g. it was edited in the app
      // while the wizard was open), a new backup is created and it's reviewed again, only once.
      if(!/ya no corresponde a esta cuenta/.test(String(stale&&stale.message||'')))throw stale;
      setBusy(btn,false);
      box.className='result note show';
      box.textContent='Tus complementos cambiaron desde el respaldo. Creando uno nuevo antes de revisar…';
      var renewed=false;
      setBusy(btn,true,'Respaldando…');
      try{renewed=await runBackup(document.getElementById('backupBtn'),true);}catch(_){renewed=false;}
      setBusy(btn,false);
      if(!renewed||!backupReady||!preparedBackupId)throw stale;
      maxWizardStep=5;showWizardStep(5);
      box.className='result note';box.textContent='';
      setBusy(btn,true,'Revisando…');
      c=collect();c.preparedBackupId=preparedBackupId;
      d=await post('/api/analyze',c);
    }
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
      summary.push('Plantilla a aplicar: Tamtaro '+d.aioPreview.templateVersion+' · formato '+resultFormatLabel(d.aioPreview.resultFormat));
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
      (asks.length?'<li><span aria-hidden="true">✋ </span>Tienes <b>'+asks.length+'</b> '+(asks.length===1?'complemento que no es':'complementos que no son')+' parte de la configuración recomendada. <b>Los que marques abajo se conservan; los que no marques se quitan.</b> <span id="keepCount"></span></li>':'')+
      '<li><span aria-hidden="true">🛡 </span>Todo lo que tienes hoy quedó en el <b>respaldo verificado</b>: puedes volver atrás cuando quieras desde «Respaldo y restauración», en el paso 1.</li>'+
      '</ul></div>';
    html+='<details class="fold" id="planTech"><summary>Detalles técnicos</summary><pre>'+esc(summary.join('\n'))+'</pre></details>';
    setTimeout(function(){var tech=document.getElementById('planTech');if(tech)tech.addEventListener('toggle',function(){if(tech.open)trackView('plan-details');});},0);
    html+='<div class="optGroup" id="planDetails"><h3 class="optTitle">Cambios automáticos ('+(additions.length+fixed.length)+')</h3>';

    additions.forEach(function(p){
      html+='<div class="check" style="margin:7px 0;align-items:flex-start"><div style="min-width:25px">＋</div><div><b>'+esc(p.name)+'</b> <span class="badge">AGREGAR</span><div class="small">'+esc(p.reason)+'</div></div></div>';
    });

    fixed.forEach(function(p){
      var action=p.action==='replace'?'REEMPLAZAR':'ELIMINAR';
      var icon=p.action==='replace'?'↻':'✕';
      html+='<div class="check" style="margin:7px 0;align-items:flex-start"><div style="min-width:25px">'+icon+'</div><div><b>'+esc(p.name)+'</b> <span class="badge">'+action+'</span> '+(p.duplicate?'<span class="rec-tag tag-redundant">ID REPETIDO</span>':'')+'<div class="small">'+esc(p.reason)+'</div></div></div>';
    });

    html+='</div>';
    if(asks.length){
      html+='<h3>Tus otros complementos: marca los que quieres conservar</h3>';
      html+='<div class="small" style="margin-bottom:8px">Los marcados se vuelven a agregar con su misma configuración. Los que no marques se quitan, pero siguen en tu respaldo. Si hay variantes con el mismo ID, elige sólo una.</div>';
      html+='<div class="actions" style="margin:0 0 10px"><button class="secondary selectGroup" type="button" data-group="existingAddons" data-checked="true">Seleccionar todos</button><button class="secondary selectGroup" type="button" data-group="existingAddons" data-checked="false">Borrar selección</button></div><div id="existingAddons">';
      var seenAsk={};
      asks.forEach(function(p){
        var key=addonIdentity(p),duplicate=!!(key&&seenAsk[key]);
        if(key)seenAsk[key]=true;
        html+='<div class="check" style="margin:7px 0"><input class="keepExisting" type="checkbox" '+(p.keep?'checked ':'')+'value="'+(p.index-1)+'" data-addon-id="'+esc(key)+'"><label style="flex:1"><b>'+esc(p.name)+'</b> '+(duplicate?'<span class="rec-tag tag-redundant">ID REPETIDO · ELIGE UNO</span>':'<span class="rec-tag tag-rec">AGREGAR AL PERFIL</span>')+'<div class="small" title="'+esc(p.url||'')+'">'+esc(addonHost(p.url)||'Sin URL')+'</div><div class="small">'+esc(p.reason)+'</div></label></div>';
      });
      html+='</div>';
    }

    analysisDone=true;trackView('plan');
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
    if(d.backupId){lastBackupId=d.backupId;noteBackup(d.backupId);}
    box.className='result note good show';
    box.textContent=d.unchanged?'AIOStreams ya tiene este perfil; no hubo cambios.':
      'AIOStreams actualizado y verificado en '+d.host+'. La URL y la colección Stremio siguen iguales. '+
      (d.manifestChanged?'Cambió el manifiesto: actualiza o reinstala sólo AIOStreams en Stremio para que reconozca los nuevos catálogos o recursos.':'No cambió el manifiesto: no necesitas reinstalar.');
    clearReview('Push completado. Revisa nuevamente antes de enviar otros cambios.');
  }catch(e){box.className='result note bad show';box.textContent='No se pudo actualizar AIOStreams: '+e.message;}
  finally{setBusy(btn,false);}
});
var NO_ADDON_PERM=' (sin permiso de complementos en la app)';
document.getElementById('copyAccountsBtn').addEventListener('click',openCopyAccounts);
document.getElementById('closeCopyAccounts').addEventListener('click',function(){document.getElementById('copyAccountsDialog').close();});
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
    // Test switch (?prueba=reintento): simulates optional addons not responding, to see the automatic retry.
    var d=await post('/api/configure',/[?&]prueba=reintento\b/.test(location.search)?Object.assign({},c,{simulateSkipped:true}):c);
    // The draft (without keys) is kept so that, on return, the checkboxes stay as they were left.
    saveDraft();trackView('done');
    lastConfigureOptions=c;
    lastBackupId=d.backupId;noteBackup(d.backupId);
    lastRecovery=d.aio&&d.aio.recovery;
    showInstalledAddons(d.addons);
    document.getElementById('restoreBtn').style.display='inline-block';

    var details=[
      'Copia de seguridad: '+(localBackupLabel(d.backupLabel)||'guardada en este navegador'),
      d.collections?(d.collections.applied?'Colecciones de inicio de Nuvio: '+d.collections.count+' agregadas':'Colecciones de inicio de Nuvio: no se pudieron agregar'):'Colecciones de inicio de Nuvio: no aplica',
      d.nuvioSettings?(d.nuvioSettings.applied?'Ajustes de la app Nuvio: listos'+(d.nuvioSettings.instantDebrid&&d.nuvioSettings.instantDebrid.length?' (con Debrid instantáneo)':''):'Ajustes de la app Nuvio: no se pudieron aplicar ('+d.nuvioSettings.error+')'):null,
      d.aio?'AIOStreams: Tamtaro '+d.aio.templateVersion+' · formato '+resultFormatLabel(c.resultFormat):'AIOStreams: no se instaló (modo sin fuentes)',
      'Verificación '+platformName()+': '+(d.verification&&d.verification.collection?'correcta':'no confirmada'),
      d.aio?'AIOStreams: '+(d.verification&&d.verification.aioOnline?'en línea':'sin respuesta'):'',
      'AIOMetadata: '+(d.verification&&d.verification.metadataOnline?'en línea':'sin respuesta')].concat(
      d.skippedAddons&&d.skippedAddons.length?['Omitidos porque no respondieron: '+d.skippedAddons.join(', ')]:[]
    );
    var recoveryHtml='';
    if(lastRecovery){
      recoveryHtml='<div class="aioCredentialsCard" aria-label="Credenciales de AIOStreams">'+
        '<h3>Guarda esta clave para editar AIOStreams</h3>'+
        '<div class="credentialGrid">'+
          '<div class="credentialBox"><span class="small">UUID de AIOStreams</span><code class="credentialValue">'+esc(lastRecovery.uuid)+'</code></div>'+
          '<div class="credentialBox"><span class="small">Clave de edición / contraseña</span><code class="credentialValue">'+esc(lastRecovery.password)+'</code></div>'+
        '</div>'+
        '<div class="credentialActions linkrow">'+
          '<button class="linkButton" id="copyAioUuid" type="button">Copiar UUID</button>'+
          '<button class="linkButton" id="copyAioPassword" type="button">Copiar clave</button>'+
          '<button class="linkButton" id="copyAioCredentials" type="button">Copiar ambos</button>'+
          (window.PasswordCredential&&navigator.credentials?'<button class="linkButton" id="storeAioCredentials" type="button">Guardar en el navegador</button>':'')+
          '<button class="linkButton" id="exportAioCsv" type="button">Descargar para gestor de contraseñas</button>'+
          '<button class="linkButton" id="rememberAioBtn" type="button">Recordar en este navegador</button>'+
        '</div>'+
        '<p class="small" id="aioSaveHint" hidden></p>'+
        '<div class="credentialWarning"><b>Importante:</b> el wizard no guarda esta clave, ni en sus respaldos. Guárdala antes de cerrar esta página.</div>'+
      '</div>';
    }
    box.className='result note good show';
    box.innerHTML='<div class="successBanner" role="status"><div class="successIcon" aria-hidden="true">✓</div><div><h2>¡Lo lograste! '+platformName()+' está configurado</h2><p>Se instalaron <span id="installedTotal">'+d.total+'</span> complementos: '+d.managed+' configurados por el wizard y '+d.preserved+' conservados. La colección quedó verificada en tu cuenta.</p></div></div>'+
      (d.aio&&d.aio.backupServer?'<div class="note"><b>Tu AIOStreams quedó en el servidor de respaldo</b><div class="small">El servidor principal no respondía. El de respaldo usa el mismo programa y la misma configuración: no tienes que hacer nada.</div></div>':'')+
      recoveryHtml+
      (d.skippedAddons&&d.skippedAddons.length?'<div class="note skippedNote" id="skippedNote"><b id="skippedTitle">Terminando la instalación…</b><div class="small" id="skippedIntro">Algunos servicios tardaron en responder. El wizard los está instalando ahora; no tienes que hacer nada.</div><ul class="small" id="skippedList">'+d.skippedAddons.map(function(x){return '<li>'+esc(String(x).replace(/: .*$/,''))+'</li>';}).join('')+'</ul><div class="actions"><button class="primary" id="retrySkippedBtn" type="button" hidden>Reintentar lo que faltó</button></div><div class="small" id="retrySkippedStatus" role="status"></div></div>':'')+
      '<div class="note setupTest" id="setupTest"><div class="small" id="setupTestStatus" role="status"></div><button class="linkButton" id="setupTestBtn" type="button" hidden>Probar de nuevo</button></div>'+
      (d.collections&&d.collections.applied?'<div class="small" style="margin:10px 0">En Nuvio verás además nuevas filas en el inicio: Ver ahora, Géneros, Décadas y más.</div>':'')+
      (d.platform==='nuvio'&&Array.isArray(d.profiles)&&d.profiles.length>1?
        '<div class="note nuvioProfiles"><b>¿Tienes más perfiles en Nuvio?</b><div class="small">Copia esta misma configuración a otros perfiles de la cuenta. Antes de cambiar cada perfil, el wizard guarda su respaldo.</div>'+
        '<div class="checks">'+d.profiles.filter(function(p){return p.id!==d.profileId;}).map(function(p){
          return '<div class="check"><input class="nuvioProfileTarget" type="checkbox" value="'+Number(p.id)+'" id="np'+Number(p.id)+'"><label for="np'+Number(p.id)+'"><b>'+esc(p.name)+'</b></label></div>';
        }).join('')+'</div>'+
        '<div class="actions"><button class="primary" id="applyOtherProfiles" type="button">Aplicar a los perfiles marcados</button></div><div class="small" id="otherProfilesStatus"></div></div>':'')+
      watchlyResultHtml(d)+
      (d.platform==='nuvio'?fusionBadgesHtml():'')+
      '<div class="note subtitleSyncTip"><b>Extra opcional: Subtitle Sync</b><div class="small">Ajusta los subtítulos al archivo exacto que estás viendo. Se configura aparte, con una cuenta gratuita de OpenSubtitles. <a class="link" href="https://subtitlesync.stream" target="_blank" rel="noopener">Abrir subtitlesync.stream ↗</a></div></div>'+
      '<div class="actions" id="otherAppRow"><button class="primary" id="copyAfterSuccess" type="button">Usar esta configuración también en '+(d.platform==='nuvio'?'Stremio':'Nuvio')+'</button></div>'+
      '<div class="supportCard"><h3>☕ ¿Te ahorró tiempo?</h3><p>Mandrake es gratis y lo mantengo yo: arreglo los complementos que se caen y pruebo nuevos. Si te sirvió, un aporte ayuda a que siga así.</p>'+
        '<div class="supportButtons"><a class="kofi" href="https://ko-fi.com/maniac75" target="_blank" rel="noopener noreferrer">☕ Apoyar en Ko-fi</a>'+
        '<a class="ghs" href="https://github.com/sponsors/maniac75" target="_blank" rel="noopener noreferrer">♥ GitHub Sponsors</a></div></div>';

    var retryBtn=document.getElementById('retrySkippedBtn');
    if(retryBtn)retryBtn.addEventListener('click',retrySkipped);
    document.getElementById('setupTestBtn').addEventListener('click',runSetupTest);
    // If something didn't respond on apply, installation finishes automatically before the automatic test.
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
        // One profile per request: Cloudflare limits the outbound calls each request can make.
        var all=[];
        for(var ti=0;ti<targets.length;ti++){
          status.textContent='Aplicando perfil '+(ti+1)+' de '+targets.length+'…';
          var one=await post('/api/nuvio-apply-profiles',Object.assign({},authPayload(),{targetProfiles:[targets[ti]],includeCollections:true}));
          all=all.concat(one.results||[]);
        }
        var r={results:all};
        status.innerHTML=r.results.map(function(x){
          return x.ok?'✓ '+esc(x.name)+': '+x.total+' complementos'+(x.collections?' y colecciones':'')+(x.settings?', con los ajustes de la app':'')+'.':'✗ '+esc(x.name)+': '+esc(x.error);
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
          // Chrome/Edge: opens the browser's native "Save password?" prompt.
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
        // Chrome CSV format: importable by Apple Passwords, Chrome, Edge, 1Password and Bitwarden.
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


    latestSourceFingerprint=d.sourceFingerprint||'';
    startCustomizer(d.addons,d.platform);
    var copyAfter=document.getElementById('copyAfterSuccess');
    if(copyAfter)copyAfter.addEventListener('click',openCopyAccounts);
    afterInstallProfiles(box);
    if(d.keptCatalogs!=null){
      var kl=document.createElement('div');kl.className='small';kl.id='keptCatalogsResult';
      kl.textContent='✓ Catálogos conservados: '+d.keptCatalogs+'.'+(d.keptMissing&&d.keptMissing.length?' No se pudieron conservar (agregados a mano): '+d.keptMissing.join(', ')+'.':'');
      addResultLine(box,kl);
    }
    applyHomeOrder(profileById(currentProfileId)||{id:'',name:''}).then(function(text){if(text)addResultLine(box,homeOrderResultLine(text));});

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
// Quick install: language and Debrid on a single screen, then the plan; everything else uses the recommended
// values (Simple mode's, without asking for TMDB). «Paso a paso» is the usual full walkthrough.
var quickModeSaved=null;
document.getElementById('quickExit').addEventListener('click',function(){setQuickMode(false);goToPage(1);});
document.getElementById('quickInstallBtn').addEventListener('click',function(){setQuickMode(true);leaveAccountStep(this);});
document.getElementById('nextAccount').addEventListener('click',function(){setQuickMode(false);leaveAccountStep(this);});
document.getElementById('checkSetupBtn').addEventListener('click',async function(){
  var btn=this, box=document.getElementById('checkSetupResult');
  setBusy(btn,true,'Revisando…');
  box.className='result note show';box.textContent='Revisando cada complemento instalado…';
  try{
    var d=await post('/api/check-setup',authPayload());
    var problems=d.results.filter(function(r){return r.status==='down'||r.status==='retired';});
    var okCount=d.counts.ok||0;
    var updatesCount=d.results.filter(function(r){return r.update;}).length;
    var allParts=[updatesCount?(updatesCount===1?'1 complemento con versión nueva':updatesCount+' complementos con versión nueva'):'',d.aioManageable?'tu AIOStreams (plantilla Tamtaro vigente; conserva tus servicios, claves y formato)':''].filter(Boolean);
    var html=(allParts.length?'<div class="note" id="updateAllBox" style="margin-bottom:14px"><b>Poner todo al día</b>'+
      '<div class="small">Actualiza de una vez '+allParts.join(' y ')+'. Antes de cada cambio se guarda un respaldo. Si prefieres ir por partes, usa los bloques de más abajo.</div>'+
      '<div class="actions"><button class="primary" id="updateAllBtn" type="button">Poner todo al día</button></div>'+
      '<div id="updateAllResult" class="small" role="status" aria-live="polite"></div></div>':'')+
      reviewDiagnosticsHtml(d)+'<b>Revisión de '+d.total+' complementos:</b> '+okCount+' responden bien'+
      (problems.length?', '+problems.length+' con problemas.':'.')+
      (d.counts.system?' <span class="small">'+(d.counts.system===1?'1 es propio de Stremio y no se revisa.':d.counts.system+' son propios de Stremio y no se revisan.')+'</span>':'')+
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
        '<div id="aioTmdbFold" style="margin:12px 0"><div class="small"><b>Claves de TMDB (si AIOStreams te las pide)</b></div>'+
          '<div class="small">Déjalas en blanco para conservar las que ya tiene. Están en <a class="link" href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer noopener">tu página de API de TMDB ↗</a>.</div>'+
          '<div class="grid"><div><label for="aioUpdTmdbKey">Clave de API (la corta)</label><input id="aioUpdTmdbKey" type="password" autocomplete="off"><div class="small keyStatus" id="aioUpdTmdbKeyStatus" role="status"></div></div>'+
          '<div><label for="aioUpdTmdbToken">Token de lectura (el largo, «eyJ…»)</label><input id="aioUpdTmdbToken" type="password" autocomplete="off"><div class="small keyStatus" id="aioUpdTmdbTokenStatus" role="status"></div></div></div></div>'+
        '<div id="aioFormatFold" style="margin:12px 0"><div class="small"><b>Formato de los resultados</b></div>'+
          '<div class="small">Cómo se ve cada resultado en la lista de fuentes. Si no eliges nada, tu AIOStreams conserva el que ya tiene.</div>'+
          '<div class="field"><label for="aioUpdFormat">Formato</label><select id="aioUpdFormat"><option value="">Conservar el que tengo</option>'+document.getElementById('resultFormat').innerHTML+'</select></div>'+
          '<div class="formatPreview notranslate" id="aioUpdFormatPreview" translate="no" hidden></div></div>'+
        '<div class="check" id="aioRememberRow" hidden><input id="aioUpdRemember" type="checkbox" checked><label for="aioUpdRemember">Recordar en este navegador para la próxima vez (cifrado)</label></div>'+
        '<div class="actions"><button class="secondary" id="aioFromBrowser" type="button" hidden>Usar la guardada en el navegador</button><button class="secondary" id="aioPreviewBtn" type="button">Ver qué cambia</button><button class="primary" id="aioApplyBtn" type="button" hidden>Actualizar AIOStreams</button></div>'+
        '<div id="aioUpdateResult" class="small"></div></div>';
    }
    if(!d.hasAio)html+='<div class="small">Esta cuenta no tiene AIOStreams: el wizard te lo puede instalar.</div>';
    box.className='result note show '+(problems.length?'warn':'good');
    box.innerHTML=html;
    var refreshBtn=document.getElementById('refreshAddonsBtn');
    // Updates the checked addons. Returns how many were updated; throws on failure.
    var runRefresh=async function(){
      var urls=Array.from(box.querySelectorAll('.refreshAddon:checked')).map(function(x){return x.value;});
      if(!urls.length)return 0;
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
        return r.updated.length;
      }catch(e){setBusy(refreshBtn,false);throw e;}
    };
    if(refreshBtn)refreshBtn.addEventListener('click',function(){
      if(!box.querySelector('.refreshAddon:checked')){alert('Marca al menos un complemento.');return;}
      runRefresh().catch(function(e){alert('No se pudo actualizar: '+e.message);});
    });
    var aioUpdater=d.aioManageable?setupAioUpdate(d):null;
    var allBtn=document.getElementById('updateAllBtn');
    if(allBtn)allBtn.addEventListener('click',async function(){
      var out=document.getElementById('updateAllResult'),lines=[];
      var aio=aioUpdater?await aioUpdater:null;
      if(!confirm('¿Poner todo al día? Antes de cada cambio se guarda un respaldo para poder volver atrás.'))return;
      setBusy(allBtn,true,'Actualizando…');
      try{
        if(refreshBtn&&document.getElementById('refreshAddonsBtn')){
          out.textContent='Actualizando complementos…';
          try{var n=await runRefresh();lines.push(n?'✓ '+(n===1?'1 complemento actualizado':n+' complementos actualizados')+'.':'✓ Los complementos ya estaban al día.');}
          catch(e){lines.push('✗ Complementos: '+e.message);}
        }
        if(aio){
          if(!aio.hasKey()){lines.push('⚠ AIOStreams: falta su clave de edición. Escríbela abajo, en «AIOStreams: ponerlo al día», y pulsa de nuevo.');aio.askKey();}
          else{
            out.textContent=lines.concat('Actualizando AIOStreams…').join(' ');
            var done=await aio.apply();
            lines.push(done?'✓ AIOStreams actualizado.':'✗ AIOStreams: '+(document.getElementById('aioUpdateResult').textContent||'no se pudo actualizar.'));
          }
        }
        out.textContent=lines.join(' ')+(lines.some(function(l){return l.charAt(0)==='✓'&&!/ya estaban/.test(l);})?' Cierra y vuelve a abrir '+platformName()+' para verlo.':'');
        if(lines.every(function(l){return l.charAt(0)==='✓';}))allBtn.hidden=true;
      }finally{setBusy(allBtn,false);}
    });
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
  if(this.checked)trackView('plan-confirm');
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
document.getElementById('nextAddons').addEventListener('click',function(){
  if(!backupReady)return;
  saveRememberedKeys();
  advanceWizardStep(5);
  document.getElementById('reviewBtn').click();
});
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
    // Scrolls to the real button and the step's first visible empty field.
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
// ---- Audio and subtitle languages (advanced) ----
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
// Same as languageProfile() on the server.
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
  resetLanguageOrder();document.getElementById('languageOrderNotice').hidden=true;
  if(backupReady)clearReview('Cambiaste los idiomas: revisa nuevamente el plan.');
});
document.getElementById('language').addEventListener('change',function(){
  if(!languageOrderCustomized)resetLanguageOrder();
  // With a custom audio and subtitle order, the lists don't follow the language: warn and offer to change them.
  document.getElementById('languageOrderNotice').hidden=!languageOrderCustomized;
});
document.getElementById('languageOrderUseNew').addEventListener('click',function(e){
  e.preventDefault();document.getElementById('resetLanguageOrder').click();
});
document.getElementById('uiLanguage').addEventListener('change',function(){setTimeout(function(){if(languageOrderCustomized)renderLanguageOrder();else resetLanguageOrder();},0);});
// Language switcher as "ES · EN" text (2026-12-01): drives the hidden <select id="uiLanguage">.
(function(){
  var sel=document.getElementById('uiLanguage'),btns=document.querySelectorAll('[data-ui-lang]');
  function mark(){btns.forEach(function(b){var on=b.dataset.uiLang===sel.value;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false');});}
  btns.forEach(function(b){b.addEventListener('click',function(){if(sel.value===b.dataset.uiLang)return;sel.value=b.dataset.uiLang;sel.dispatchEvent(new Event('change'));mark();});});
  sel.addEventListener('change',mark);mark();setTimeout(mark,0);window.addEventListener('load',mark);
  try{new MutationObserver(mark).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});}catch(_){}
})();
document.getElementById('watchly').addEventListener('change',function(){if(backupReady)clearReview('Cambiaste las recomendaciones: revisa nuevamente el plan.');});
var customize={addons:[],order:[],catalogs:{},names:{},platform:'stremio'};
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
// Once the authorization is opened, the wizard checks on its own every 5 s for 3 minutes.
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
// ---- Starting point (ready-made configs) ----
var PRESET_HINTS={
  recommended:'Lo probado para la mayoría. Puedes ajustar cada opción después.',
  minimal:'Lo justo: AIOStreams, AIOMetadata y subtítulos, con pocas filas en el inicio.',
  full:'Todo lo recomendado más anime, fuentes adicionales y más filas en el inicio.',
  http:'Sin torrents: sólo fuentes HTTP gratuitas. No necesitas Debrid y nadie ve tu IP, pero hay menos resultados.',
  nostreams:'Sólo catálogos, fichas y subtítulos. No instala AIOStreams ni toca tus complementos de video: úsalo si ya tienes tus fuentes armadas.'
};
document.querySelectorAll('.presetBtn').forEach(function(b){b.addEventListener('click',function(){applyPreset(b.dataset.preset);});});
// If the user leaves free mode, «Solo HTTP» no longer applies.
document.getElementById('withDebridBtn').addEventListener('click',function(){if(['http','nostreams'].indexOf(document.getElementById('startPreset').value)>=0)markPreset('recommended');});
// ---- Order of the catalog groups: the DOM order of the checkboxes is the order of the home rows ----
var CATALOG_ORDER_DEFAULT=Array.from(document.querySelectorAll('#catalogGroups .catalogGroup')).map(function(x){return x.value;});
var catalogOrderTouched=false;
// «No ordenar catálogos…» switch: the catalog groups are locked and the wizard leaves Stremio's saved home order alone.
var keepHomeOrder=false;
function catalogOrderState(){
  return catalogOrderTouched?Array.from(document.querySelectorAll('#catalogGroups .catalogGroup')).map(function(x){return x.value;}):null;
}
function syncTrackerRow(){
  var any=['traktTokenKey','simklTokenKey','malTokenKey'].some(function(id){var el=document.getElementById(id);return el&&el.value.trim();});
  var row=document.getElementById('cgTrackerRow');
  if(row&&row.hidden===any){row.hidden=!any;syncCatalogOrderButtons();}
}
function syncCatalogOrderButtons(){
  var rows=document.querySelectorAll('#catalogGroups>.check:not([hidden])');
  rows.forEach(function(row,i){
    var up=row.querySelector('[data-cg-move="-1"]'),down=row.querySelector('[data-cg-move="1"]');
    if(up)up.disabled=keepHomeOrder||i===0;if(down)down.disabled=keepHomeOrder||i===rows.length-1;
  });
  document.getElementById('catalogOrderReset').hidden=keepHomeOrder||!catalogOrderTouched;
  var groups=document.getElementById('catalogGroups');
  document.getElementById('keepHomeOrder').checked=keepHomeOrder;
  groups.classList.toggle('locked',keepHomeOrder);
  if(keepHomeOrder)groups.setAttribute('inert','');else groups.removeAttribute('inert');
  document.getElementById('keepHomeOrderNote').hidden=!keepHomeOrder;
}
function applyCatalogOrder(order){
  var box=document.getElementById('catalogGroups');
  var list=Array.isArray(order)&&order.length?order:CATALOG_ORDER_DEFAULT;
  catalogOrderTouched=Array.isArray(order)&&order.length>0;
  list.concat(CATALOG_ORDER_DEFAULT).forEach(function(value){
    var input=box.querySelector('.catalogGroup[value="'+value+'"]'),row=input&&input.closest('.check');
    if(row&&!row.dataset.cgPlaced){row.dataset.cgPlaced='1';box.appendChild(row);}
  });
  box.querySelectorAll('.check').forEach(function(row){delete row.dataset.cgPlaced;});
  syncCatalogOrderButtons();
}
document.querySelectorAll('#catalogGroups>.check').forEach(function(row){
  var span=document.createElement('span');span.className='cgMove';
  span.innerHTML='<button class="secondary" type="button" data-cg-move="-1" aria-label="Subir">↑</button><button class="secondary" type="button" data-cg-move="1" aria-label="Bajar">↓</button>';
  row.appendChild(span);
});
document.getElementById('catalogGroups').addEventListener('click',function(e){
  var btn=e.target.closest('[data-cg-move]');if(!btn)return;
  var row=btn.closest('.check'),box=row.parentNode;
  var prev=row.previousElementSibling,next=row.nextElementSibling;
  while(prev&&prev.hidden)prev=prev.previousElementSibling; // skip «Tus listas» while it is not shown
  while(next&&next.hidden)next=next.nextElementSibling;
  if(btn.dataset.cgMove==='-1'&&prev)box.insertBefore(row,prev);
  else if(btn.dataset.cgMove==='1'&&next)box.insertBefore(row,next.nextElementSibling);
  else return;
  catalogOrderTouched=true;syncCatalogOrderButtons();
  var again=row.querySelector('[data-cg-move="'+btn.dataset.cgMove+'"]');if(again&&!again.disabled)again.focus();
  if(backupReady)clearReview('Cambiaste el orden de los catálogos: revisa nuevamente el plan.');
});
document.getElementById('catalogOrderReset').addEventListener('click',function(){
  applyCatalogOrder(null);
  if(backupReady)clearReview('Cambiaste el orden de los catálogos: revisa nuevamente el plan.');
});
function syncKeepCatalogs(){
  var has=document.getElementById('platform').value!=='nuvio'&&(typeof installedAddons!=='undefined'?installedAddons:[]).some(function(x){return /aiometadata/i.test(JSON.stringify(x||{}));});
  document.getElementById('keepHomeOrder').closest('.check').hidden=!has;
  if(!has&&keepHomeOrder){keepHomeOrder=false;syncCatalogOrderButtons();}
}
document.getElementById('keepHomeOrder').addEventListener('change',function(){
  keepHomeOrder=this.checked;
  if(keepHomeOrder)applyCatalogOrder(null);else syncCatalogOrderButtons();
  if(backupReady)clearReview('Cambiaste el orden de los catálogos: revisa nuevamente el plan.');
});
syncCatalogOrderButtons();
['traktTokenKey','simklTokenKey','malTokenKey'].forEach(function(id){var el=document.getElementById(id);if(el){el.addEventListener('input',syncTrackerRow);el.addEventListener('change',syncTrackerRow);}});
// ---- Catalog groups ----
var CATALOG_GROUP_SIZE={trending:4,top10:19,streaming:20,genres:30,decades:12,studios:15,countries:26,themes:14,anime:10,community:4};
document.getElementById('catalogGroups').addEventListener('change',function(){
  syncCatalogGroupsHint();
  if(backupReady)clearReview('Cambiaste los catálogos: revisa nuevamente el plan.');
});
document.getElementById('kids').addEventListener('change',syncCatalogGroupsHint);
document.getElementById('platform').addEventListener('change',syncCatalogGroupsHint);
// ---- Reset the account ----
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
// ---- Remember keys in this browser (optional) ----
// Same encryption as «Recordar cuenta»: AES-GCM with a non-exportable key stored in IndexedDB.
var rememberedKeysStorage='stremio-wizard-keys-v1';
// Remembered AIOStreams (2026-11-30): UUID, edit password and preferences, encrypted with the browser's
// non-exportable key, to update it later without typing anything. Never sent to the server except when updating.
var rememberedAioStorage='mandrake-aio-v1';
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
// i18n.js loads afterwards and may adjust the content language: recompute when it finishes.
setTimeout(function(){if(!languageOrderCustomized)resetLanguageOrder();},0);
showWizardStep(1);
addDebrid('torbox');
syncDebridMode(false);
syncForgetButton();
if((location.hash||'').indexOf(STREMIO_RETURN)===0)consumeStremioReturn();else restoreRememberedAccount();
restoreRememberedKeys();
health();
refreshServiceHealth();
// ---- Nuvio collections: choose and order ----
var collectionLayout=null,collectionLayoutTouched=false,collectionCatalogLang='';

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
document.getElementById('resultFormat').addEventListener('change',renderFormatPreview);
renderFormatPreview();
document.getElementById('collectionLayoutReset').addEventListener('click',function(){
  collectionLayout=null;collectionLayoutTouched=false;collectionCatalogLang='';loadCollectionCatalog();
});
document.getElementById('language').addEventListener('change',function(){
  if(collectionLayout){collectionCatalogLang='';loadCollectionCatalog();}
});
if(document.getElementById('tmdbMode'))document.getElementById('tmdbMode').addEventListener('change',renderCollectionLayout);
(function nameNews(){
  // Backups from before the move: they remain at the old address until 2026-12-28.
  var legacy=document.getElementById('legacyBackupNote');
  if(legacy&&location.hostname!=='wizard.stremio-nuvio.workers.dev'&&Date.now()<Date.parse('2026-12-29T03:00:00Z'))legacy.hidden=false;
})();
(function(){
  var sub=document.getElementById('subtitles'),fold=document.getElementById('subsenseKeysFold');
  if(!sub||!fold)return;
  var sync=function(){fold.hidden=!sub.checked;};
  sub.addEventListener('change',sync);sync();
  document.querySelectorAll('.selectGroup[data-group="subtitleAddons"]').forEach(function(b){b.addEventListener('click',function(){setTimeout(sync,0);});});
})();
// The Gemini key is requested next to SubMaker (which uses it to translate) and also in «Búsqueda con IA».
// It's a single value: the SubMaker field mirrors #geminiKey, which is the one validated and sent.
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
  // Also copies the field's text color and ✓/✗ (previously only the text: the mirror didn't show green).
  var copyStatus=function(){mirrorStatus.textContent=status.textContent;mirrorStatus.className=status.className;mirrorStatus.setAttribute('style',status.getAttribute('style')||'');
    if(main.dataset.keyCheck)mirror.dataset.keyCheck=main.dataset.keyCheck;else delete mirror.dataset.keyCheck;};
  if(window.MutationObserver){new MutationObserver(copyStatus).observe(status,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class','style']});
    new MutationObserver(copyStatus).observe(main,{attributes:true,attributeFilter:['data-key-check']});}
  copyStatus();
})();
// ---- Draft: choices (without keys) are saved in this browser so they survive a tab reload ----
var DRAFT_KEY='mandrake-draft',DRAFT_DAYS=7,draftTimer=0,draftLangTouched=false;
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
// Retry what was missing: re-requests only the services that didn't respond on apply. Uses that apply's
// options and keys, which stay in memory while the page is open (the server doesn't store them).
var lastConfigureOptions=null,serviceHealth=null;
// Optional services health: if one doesn't respond, warn beforehand and don't allow choosing it, instead of failing on apply.
var HEALTH_INPUTS={subsync:'#subSync',submaker:'#subMaker',watchly:'#watchly'};
['peerflix','cometa','animes','latinobrid','linkanol','castellanobrid','torrentsdb'].forEach(function(k){HEALTH_INPUTS[k]='.standaloneAddon[value="'+k+'"]';});
// Automatic test at the end: the server asks the AIOStreams and a subtitle addon on the account for a
// well-known film and returns only how many results there were. Changes nothing.
var setupTestRun=0;
document.addEventListener('click',function(e){
  var el=e.target&&e.target.closest?e.target:null;if(!el)return;
  if(el.closest('#nextPreferences,#nextAddons')){
    var fold=document.getElementById('catalogGroupsFold');
    if(fold&&fold.offsetParent&&catalogRowsBlocked()){e.stopPropagation();e.preventDefault();return;}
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
// Reveals a field that ended up hidden (Simple mode, another screen or step), e.g. a rejected key.
document.getElementById('openSubKeys').addEventListener('click',function(e){e.preventDefault();var el=document.getElementById('subdlKey');revealField(el);document.getElementById('subsenseKeysFold').open=true;try{el.focus();}catch(_){}});
document.getElementById('modeSimple').addEventListener('click',function(){setWizardMode('simple',true);});
document.getElementById('modeCustom').addEventListener('click',function(){setWizardMode('custom',true);});
document.getElementById('openBackupStep').addEventListener('click',function(){
  if(!connected)return;
  maxWizardStep=Math.max(maxWizardStep,2);showWizardStep(2);
});
(function(){var saved='simple';try{saved=localStorage.getItem('mandrake-mode')||'simple';}catch(_){}setWizardMode(saved,false);})();

document.getElementById('restorePick').addEventListener('change',renderBackupPick);
