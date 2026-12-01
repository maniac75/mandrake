// Tema: el sitio es solo claro; el wizard activa su hoja clara (#lightTheme).
(function(){
  // Llegada desde la dirección antigua (wizard.stremio-nuvio.workers.dev): trae tema e idioma.
  try{
    var q=new URLSearchParams(location.search);
    if(q.get('mig')==='1'){
      var th=q.get('th'),la=q.get('la');
      if(th==='light'||th==='dark')localStorage.setItem('wizard-theme',th);
      if(la==='es'||la==='en')localStorage.setItem('stremio-wizard-ui-language',la);
      sessionStorage.setItem('mandrake-moved','1');
      ['mig','th','la'].forEach(function(k){q.delete(k);});
      var rest=q.toString();
      history.replaceState(null,'',location.pathname+(rest?'?'+rest:'')+location.hash);
    }
  }catch(_){}
})();
// Solo tema claro (01-dic-2026: el autor pidió quitar el oscuro). Se borra cualquier elección antigua.
(function(){
  try{localStorage.removeItem('wizard-theme');}catch(_){}
  var light=document.getElementById('lightTheme');if(light)light.media='all';
  document.documentElement.dataset.theme='light';
  window.wizardTheme={get:function(){return 'light';},set:function(){}};
})();
