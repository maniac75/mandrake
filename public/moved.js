// Llegada desde una dirección anterior (wizard.stremio-nuvio.workers.dev o wizard.mandrake-setup.workers.dev): conserva el idioma elegido allá y limpia la URL.
(function(){
  try{
    var q=new URLSearchParams(location.search);
    if(q.get('mig')!=='1')return;
    var la=q.get('la');
    if(la==='es'||la==='en')localStorage.setItem('stremio-wizard-ui-language',la);
    ['mig','la'].forEach(function(k){q.delete(k);});
    var rest=q.toString();
    history.replaceState(null,'',location.pathname+(rest?'?'+rest:'')+location.hash);
  }catch(_){}
})();
