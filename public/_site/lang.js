// Idioma: «/» es inglés (principal) y «/es/» español. En la primera visita a «/», un navegador en español pasa a «/es/».
(function(){
  var KEY='maniac75-lang',saved=null;
  try{saved=localStorage.getItem(KEY);}catch(_){}
  if(location.pathname==='/'&&!saved&&/^es\b/i.test(navigator.language||'')){location.replace('/es/'+location.hash);return;}
  document.addEventListener('click',function(ev){
    var a=ev.target&&ev.target.closest?ev.target.closest('a[data-lang]'):null;
    if(a){try{localStorage.setItem(KEY,a.getAttribute('data-lang'));}catch(_){}}
  });
})();
