(function(){
var lang=localStorage.getItem('1u-lang')||'ja';
var speaking=false;
var css='.rl-bar{position:sticky;top:0;z-index:999;display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:10px 8px;background:#5b3a8e}'
+'.rl-bar button,.rl-read{font-family:inherit;font-weight:bold;border:0;border-radius:999px;cursor:pointer}'
+'.rl-bar button{font-size:26px;min-width:64px;min-height:56px;padding:8px 16px;background:#ffd66e;color:#49306f;box-shadow:0 3px 0 #c79a1b}'
+'.rl-bar button:active,.rl-read:active{transform:scale(.95)}'
+'.rl-read{display:inline-flex;align-items:center;justify-content:center;width:60px;height:60px;font-size:28px;padding:0;margin:0 0 12px;border-radius:50%;background:#ff8fab;color:#fff;box-shadow:0 3px 0 #d65c7e}'
+'.panel .rl-read{margin:0 14px 16px;align-self:flex-start}'
+'.hero .rl-read{margin-top:16px}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
function cleanText(el){
  var c=el.cloneNode(true);
  c.querySelectorAll('button,script,style,.rl-bar').forEach(function(n){n.remove();});
  return (c.innerText||c.textContent||'').replace(/\s+/g,' ').trim();
}
function speak(text){
  if(!('speechSynthesis' in window)||!text)return;
  speechSynthesis.cancel();
  var parts=text.match(/[^。.!?！？]+[。.!?！？]?/g)||[text];
  parts.forEach(function(p){
    var u=new SpeechSynthesisUtterance(p.trim());
    u.lang=(lang==='en')?'en-US':'ja-JP';u.rate=0.9;
    speechSynthesis.speak(u);
  });
  speaking=true;updateStop();
  var iv=setInterval(function(){if(!speechSynthesis.speaking&&!speechSynthesis.pending){speaking=false;updateStop();clearInterval(iv);}},400);
}
function stop(){if('speechSynthesis' in window)speechSynthesis.cancel();speaking=false;updateStop();}
var stopBtn,allBtn,langBtn;
function updateStop(){if(stopBtn){stopBtn.textContent='⏹';stopBtn.setAttribute('aria-label',lang==='en'?'Stop':'とめる');}}
function applyLang(){
  document.documentElement.lang=(lang==='en')?'en':'ja';
  document.querySelectorAll('[data-en]').forEach(function(el){
    if(el.dataset.ja===undefined)el.dataset.ja=el.textContent;
    el.textContent=(lang==='en')?el.dataset.en:el.dataset.ja;
  });
  document.querySelectorAll('[data-en-html]').forEach(function(el){
    if(el.dataset.jaHtml===undefined)el.dataset.jaHtml=el.innerHTML;
    el.innerHTML=(lang==='en')?el.dataset.enHtml:el.dataset.jaHtml;
  });
  if(document.documentElement.dataset.titleEn){
    if(!document.documentElement.dataset.titleJa)document.documentElement.dataset.titleJa=document.title;
    document.title=(lang==='en')?document.documentElement.dataset.titleEn:document.documentElement.dataset.titleJa;
  }
  if(allBtn){allBtn.textContent='▶';allBtn.setAttribute('aria-label',lang==='en'?'Read all':'ぜんぶよんで');}
  if(langBtn){langBtn.textContent=(lang==='en')?'あ':'EN';langBtn.style.fontSize='22px';langBtn.setAttribute('aria-label',lang==='en'?'日本語':'English');}
  document.querySelectorAll('.rl-read').forEach(function(b){b.textContent='🔊';b.setAttribute('aria-label',lang==='en'?'Read':'よんで');});
  updateStop();
  localStorage.setItem('1u-lang',lang);
  document.dispatchEvent(new CustomEvent('1u-lang',{detail:lang}));
}
function init(){
  var bar=document.createElement('div');bar.className='rl-bar';
  allBtn=document.createElement('button');allBtn.type='button';
  allBtn.addEventListener('click',function(){speak(cleanText(document.body));});
  stopBtn=document.createElement('button');stopBtn.type='button';
  stopBtn.addEventListener('click',stop);
  langBtn=document.createElement('button');langBtn.type='button';
  langBtn.addEventListener('click',function(){stop();lang=(lang==='en')?'ja':'en';applyLang();});
  bar.appendChild(allBtn);bar.appendChild(stopBtn);bar.appendChild(langBtn);
  document.body.insertBefore(bar,document.body.firstChild);
  // per-section / hero / panel read buttons
  var targets=document.querySelectorAll('header.hero, section, .panel, main');
  var seen=[];
  targets.forEach(function(el){
    if(el.tagName==='MAIN'&&document.querySelector('section'))return;
    if(el.classList.contains('panel')||el.tagName==='SECTION'||el.tagName==='HEADER'||el.tagName==='MAIN'){
      // skip section that contains panels? still give section button (reads intro+all panels) - keep
      var b=document.createElement('button');b.type='button';b.className='rl-read';
      b.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();speak(cleanText(el));});
      if(el.classList.contains('panel'))el.appendChild(b);
      else el.insertBefore(b,el.firstChild);
    }
  });
  applyLang();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.__1uSpeak=speak;window.__1uLang=function(){return lang;};
})();
