// Language: "/" is English (main) and "/es/" Spanish. On the first visit to "/", a Spanish-language browser goes to "/es/".
(function(){
  var KEY='maniac75-lang',saved=null;
  try{saved=localStorage.getItem(KEY);}catch(_){}
  if(location.pathname==='/'&&!saved&&/^es\b/i.test(navigator.language||'')){location.replace('/es/'+location.hash);return;}
  document.addEventListener('click',function(ev){
    var a=ev.target&&ev.target.closest?ev.target.closest('a[data-lang]'):null;
    if(a){try{localStorage.setItem(KEY,a.getAttribute('data-lang'));}catch(_){}}
  });
})();
