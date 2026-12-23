(function(){
var lang=localStorage.getItem('1u-lang')||'ja';
var speaking=false;
function setSpeaking(v){speaking=v;window.__1uSpeakingState=v;document.dispatchEvent(new CustomEvent('1u-speaking',{detail:v}));}
var css='.rl-lang{position:fixed;right:12px;bottom:12px;z-index:999;width:44px;height:44px;border-radius:50%;border:2px solid #c79a1b;background:rgba(255,214,110,.85);color:#49306f;font-family:inherit;font-weight:bold;font-size:15px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.18)}'
+'.rl-read{font-family:inherit;font-weight:bold;border:0;border-radius:999px;cursor:pointer}'
+'.rl-lang:active,.rl-read:active{transform:scale(.95)}'
+'.rl-read{display:inline-flex;align-items:center;justify-content:center;width:60px;height:60px;font-size:28px;padding:0;margin:0 0 12px;border-radius:50%;background:#ff8fab;color:#fff;box-shadow:0 3px 0 #d65c7e}'
+'.panel.rl-read{margin:0 14px 16px;align-self:flex-start}'
+'.rl-loading{animation:rlpulse .7s ease-in-out infinite alternate}'
+'@keyframes rlpulse{from{transform:scale(1);opacity:.65}to{transform:scale(1.12);opacity:1}}'
+'.hero.rl-read{margin-top:16px}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

/* ---------- 音声の自動選択（自然な声を優先） ---------- */
var voices=[];
function loadVoices(){ if('speechSynthesis' in window) voices=speechSynthesis.getVoices()||[];}
loadVoices();
if('speechSynthesis' in window) speechSynthesis.onvoiceschanged=loadVoices;
function pickVoice(target){
if(!voices.length) loadVoices();
var pref = target==='en'
? ['google us english','microsoft aria','microsoft jenny','microsoft guy','samantha','google uk english female','microsoft zira','karen','daniel']
: ['google 日本語','microsoft nanami','microsoft ayumi','microsoft haruka','kyoko','o-ren','hattori','google japanese'];
var best=null,bestScore=-1;
voices.forEach(function(v){
var l=(v.lang||'').toLowerCase().replace('_','-');
if(target==='en'? l.indexOf('en')!==0: l.indexOf('ja')!==0) return;
var name=(v.name||'').toLowerCase(), score=0;
if(l===(target==='en'?'en-us':'ja-jp')) score+=10;
if(/natural|neural|online/.test(name)) score+=40; // ニューラル系を最優先
if(name.indexOf('google')>=0) score+=25; // Googleの声は自然
if(name.indexOf('microsoft')>=0) score+=15;
pref.forEach(function(p,i){ if(name.indexOf(p)>=0) score+=30-i;});
if(v.default) score+=2;
if(score>bestScore){bestScore=score;best=v;}
});
return best;
}

/* ---------- 読み上げ用テキスト変換 ---------- */
// 固有名詞・読み間違いやすい漢字 → ひらがな（長い語から先に置換）
var JA_DICT=[
['COME PLAY WITH 1U','かむ、ぷれい、うぃず、いちゆう'],
['Yo soy ICHIYU','よーそい、いちゆう'],['我是一遊','わたしは、いちゆうです'],
['ICHIYU','いちゆう'],['Ichiyu','いちゆう'],['1U','いちゆう'],
['一遊','いちゆう'],['士喜','しき'],
['YouTube','ゆーちゅーぶ'],['TikTok','てぃっくとっく'],['Google','ぐーぐる'],
['NEWS','にゅーす'],['SNS','えすえぬえす'],['DM','でぃーえむ'],
['質問名人','しつもんめいじん'],['一日中','いちにちじゅう'],['大人同士','おとなどうし'],
['宇宙船','うちゅうせん'],['仕分け表','しわけひょう'],['大成功','だいせいこう'],
['興味','きょうみ'],['最近','さいきん'],['日常','にちじょう'],['明るさ','あかるさ'],
['明るい','あかるい'],['響き','ひびき'],['大好き','だいすき'],['眠っている','ねむっている'],
['眠る','ねむる'],['理由','りゆう'],['宇宙','うちゅう'],['家族','かぞく'],['睡眠','すいみん'],
['満点','まんてん'],['地球','ちきゅう'],['傾いて','かたむいて'],['傾き','かたむき'],
['太陽','たいよう'],['当たり方','あたりかた'],['季節','きせつ'],['北極','ほっきょく'],
['南極','なんきょく'],['白夜','びゃくや'],['極夜','きょくや'],['空気','くうき'],
['振動','しんどう'],['伝わって','つたわって'],['聞こえる','きこえる'],['硬い','かたい'],
['戻って','もどって'],['重なって','かさなって'],['結婚','けっこん'],['新しい','あたらしい'],
['約束','やくそく'],['一緒','いっしょ'],['過ごせる','すごせる'],['愛情','あいじょう'],
['掃除','そうじ'],['育って','そだって'],['疲れ','つかれ'],['回復','かいふく'],
['起きている','おきている'],['弱って','よわって'],['元気','げんき'],['充電','じゅうでん'],
['自立','じりつ'],['目指して','めざして'],['目指そう','めざそう'],['飛行機','ひこうき'],
['変身','へんしん'],['最速','さいそく'],['開けて','あけて'],['当てよう','あてよう'],
['動画','どうが'],['検査','けんさ'],['身長','しんちょう'],['体重','たいじゅう'],
['収支','しゅうし'],['登録','とうろく'],['動かして','うごかして'],['集めよう','あつめよう'],
['集めた','あつめた'],['左右','さゆう'],['私','わたし'],['今日','きょう'],['夏','なつ'],
['冬','ふゆ'],['音','おと'],['気','き'],['回り','まわり'],['声','こえ'],['壁','かべ'],
['形','かたち'],['間','あいだ'],['脳','のう'],['体','からだ'],['車','くるま'],['船','ふね'],
['箱','はこ'],['色','いろ'],['岩','いわ'],['星','ほし'],['丸','まる'],['同','おな'],
['作る','つくる'],['作った','つくった'],['記録','きろく'],['等','など'],
['今','いま'],['次々','つぎつぎ'],['聞いて','きいて'],['約','やく'],['暗い','くらい'],
['眠り','ねむり'],['大きく','おおきく'],['開く','ひらく'],['追加','ついか'],['新作','しんさく'],
['明日','あした'],['昨日','きのう'],['回っている','まわっている'],['できた日','できたひ'],['日の','ひの'],['日も','ひも']
];
var NUM_KANA=['れい','いち','に','さん','よん','ご','ろく','なな','はち','きゅう'];
function intKana(n){
if(n===0)return'れい';
var units=[['',''],['じゅう',''],['ひゃく',''],['せん','']];
var s=String(n),out='';
// 万の位まで対応（年号など）
if(n>=10000){ out+=intKana(Math.floor(n/10000))+'まん'; n%=10000; if(n===0)return out; s=String(n);}
var digits=s.split('').map(Number), len=digits.length;
for(var i=0;i<len;i++){
var d=digits[i], place=len-1-i;
if(d===0)continue;
if(place===0)out+=NUM_KANA[d];
else if(place===1)out+=(d===1?'':NUM_KANA[d])+'じゅう';
else if(place===2)out+=(d===1?'':d===3?'さんびゃく':d===6?'ろっぴゃく':d===8?'はっぴゃく':NUM_KANA[d]+'ひゃく');
else if(place===3)out+=(d===1?'':d===3?'さんぜん':d===8?'はっせん':NUM_KANA[d]+'せん');
}
return out;
}
function numKana(m){
var parts=m.split('.');
var out=intKana(parseInt(parts[0],10));
if(parts[1])out+='てん'+parts[1].split('').map(function(c){return NUM_KANA[+c];}).join('');
return out;
}
function toSayJa(text){
var t=' '+text+' ';
JA_DICT.forEach(function(pair){ t=t.split(pair[0]).join(pair[1]);});
// 数字＋助数詞の自然な読み
t=t.replace(/(\d+)\s*年/g,function(m,n){return intKana(+n)+'ねん';});
t=t.replace(/(\d+)\s*月/g,function(m,n){return intKana(+n)+'がつ';});
t=t.replace(/(\d+)\s*日/g,function(m,n){return intKana(+n)+'にち';});
t=t.replace(/(\d+)\s*歳/g,function(m,n){return intKana(+n)+'さい';});
t=t.replace(/(\d+)\s*秒/g,function(m,n){return intKana(+n)+'びょう';});
t=t.replace(/(\d+(?:\.\d+)?)\s*度/g,function(m,n){return numKana(n)+'ど';});
t=t.replace(/(\d+(?:\.\d+)?)/g,function(m){return numKana(m);});
t=t.replace(/コマ目/g,'こまめ');
t=t.replace(/\.(?=\s|$)/g,'。');
  t=t.replace(/\.(?=\s|$)/g,'。');
// 記号・絵文字を除去／間（ま）に変換
t=t.replace(/[・／/]/g,'、');
t=t.replace(/——|—|…|\.\.\./g,'、');
t=t.replace(/[「」『』（）()［］\[\]<>〈〉《》"'“”‘’]/g,'');
t=t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}]/gu,'');
t=t.replace(/[☆★♪♡♥→←↑↓▶⏹🔊]/g,'');
t=t.replace(/\s+/g,' ').replace(/、+/g,'、').replace(/^[\s、。]+/,'').trim();
return t;
}
function toSayEn(text){
var t=text.replace(/\b1U\b/g,'Ichiyu');
t=t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}]/gu,'');
t=t.replace(/[「」『』]/g,'');
return t.replace(/\s+/g,' ').trim();
}
// 文ごとに区切り、長い文は読点でも区切って間を作る
function splitSentences(t){
var raw=t.match(/[^。.!?！？]+[。.!?！？]?/g)||[t], out=[];
raw.forEach(function(s){
s=s.trim(); if(!s)return;
while(s.length>42){
var cut=s.lastIndexOf('、',42);
if(cut<12)break;
out.push(s.slice(0,cut+1)); s=s.slice(cut+1).trim();
}
if(s)out.push(s);
});
return out;
}

function cleanText(el){
var c=el.cloneNode(true);
c.querySelectorAll('button,script,style,svg,[aria-hidden="true"],.counter,.news-label').forEach(function(n){n.remove();});
return (c.innerText||c.textContent||'').replace(/\s+/g,' ').trim();
}
// 子ども向け言い換え文（data-say-ja / data-say-en）があれば逐語読みせずそれを読む。
// 全部読む（body）のときは、ページ内の言い換え文を順番に集める。
function sayText(el){
var attr=(lang==='en')?'data-say-en':'data-say-ja';
if(el===document.body){
var parts=[];
document.querySelectorAll('['+attr+']').forEach(function(n){parts.push(n.getAttribute(attr));});
if(parts.length)return parts.join(' ');
return cleanText(el);
}
if(el.getAttribute&&el.getAttribute(attr))return el.getAttribute(attr);
return cleanText(el);
}
/* ---------- 自然な声（ニューラルTTS）で読み上げ ----------
   サーバー側 /api/tts が Edge のニューラル音声（Nanami / Aria）を返す。
   失敗したときだけブラウザ標準の声にフォールバックする。 */
var playGen=0, audioEl=null, abortCtl=null, blobCache={};
function setLoading(btn,on){
if(!btn)return;
btn.classList.toggle('rl-loading',!!on);
btn.textContent=on?'⏳':'🔊';
}
function chunkText(say){
var parts=splitSentences(say), chunks=[], cur='';
parts.forEach(function(p){
if(cur&&cur.length+p.length>240){chunks.push(cur);cur=p;}
else cur+=p;
});
if(cur)chunks.push(cur);
return chunks;
}
function fetchAudio(text,signal){
var key=lang+':'+text;
if(blobCache[key])return Promise.resolve(blobCache[key]);
return fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},
body:JSON.stringify({text:text,lang:lang}),signal:signal})
.then(function(r){if(!r.ok)throw new Error('tts '+r.status);return r.blob();})
.then(function(b){var u=URL.createObjectURL(b);blobCache[key]=u;return u;});
}
// サーバー音声用：漢字や句読点はそのまま残した方が抑揚が自然になる。
// 読み間違いやすい名前だけ直し、細切れの読点はつないで間延びを防ぐ。
function toNaturalJa(text){
var t=text.replace(/COME PLAY WITH 1U/g,'カム・プレイ・ウィズ・いちゆう')
.replace(/1U/g,'いちゆう').replace(/一遊/g,'いちゆう').replace(/士喜/g,'しき')
.replace(/YouTube/g,'ユーチューブ').replace(/TikTok/g,'ティックトック');
t=t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}]/gu,'');
t=t.replace(/、(?=[ぁ-んァ-ヶ])/g,'');
return t.replace(/\s+/g,' ').trim();
}
function speakFallback(say){
if(!('speechSynthesis' in window))return;
speechSynthesis.cancel();
var voice=pickVoice(lang);
splitSentences(say).forEach(function(p){
var u=new SpeechSynthesisUtterance(p);
u.lang=(lang==='en')?'en-US':'ja-JP';
if(voice)u.voice=voice;
u.rate=1.05;
u.pitch=1.0;
speechSynthesis.speak(u);
});
setSpeaking(true);updateStop();
var iv=setInterval(function(){if(!speechSynthesis.speaking&&!speechSynthesis.pending){setSpeaking(false);updateStop();clearInterval(iv);}},400);
}
var currentBtn=null;
function speak(text,btn){
if(!text)return;
if(speaking&&btn&&btn===currentBtn){stop();return;}
stop();currentBtn=btn||null;
var gen=++playGen;
var say=(lang==='en')?toSayEn(text):toNaturalJa(text);
var chunks=chunkText(say);
if(!chunks.length)return;
setSpeaking(true);updateStop();setLoading(btn,true);
abortCtl=('AbortController' in window)?new AbortController():null;
var signal=abortCtl?abortCtl.signal:undefined;
var nextFetch=fetchAudio(chunks[0],signal);
function play(i){
if(gen!==playGen)return;
if(i>=chunks.length){setSpeaking(false);updateStop();setLoading(btn,false);return;}
nextFetch.then(function(url){
if(gen!==playGen)return;
setLoading(btn,false);
if(i+1<chunks.length)nextFetch=fetchAudio(chunks[i+1],signal);
audioEl=new Audio(url);audioEl.playbackRate=1.15;audioEl.preservesPitch=true;if('mozPreservesPitch' in audioEl)audioEl.mozPreservesPitch=true;if('webkitPreservesPitch' in audioEl)audioEl.webkitPreservesPitch=true;
audioEl.onended=function(){play(i+1);};
audioEl.onerror=function(){play(i+1);};
return audioEl.play();
}).catch(function(err){
if(gen!==playGen||(err&&err.name==='AbortError'))return;
setLoading(btn,false);
// サーバー音声が使えないときだけブラウザの声で読む
speakFallback((lang==='en')?say:toSayJa(text));
});
}
play(0);
}
function stop(){
playGen++;
if(abortCtl){try{abortCtl.abort();}catch(e){}abortCtl=null;}
if(audioEl){try{audioEl.pause();audioEl.src='';}catch(e){}audioEl=null;}
if('speechSynthesis' in window)speechSynthesis.cancel();
setSpeaking(false);currentBtn=null;updateStop();
document.querySelectorAll('.rl-loading').forEach(function(b){setLoading(b,false);});
}
var langBtn;
function updateStop(){}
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
if(langBtn){langBtn.textContent=(lang==='en')?'あ':'EN';langBtn.setAttribute('aria-label',lang==='en'?'日本語':'English');}
document.querySelectorAll('.rl-read').forEach(function(b){b.textContent='🔊';b.setAttribute('aria-label',lang==='en'?'Read':'よんで');});
updateStop();
localStorage.setItem('1u-lang',lang);
document.dispatchEvent(new CustomEvent('1u-lang',{detail:lang}));
}
function init(){
langBtn=document.createElement('button');langBtn.type='button';langBtn.className='rl-lang';
langBtn.addEventListener('click',function(){stop();lang=(lang==='en')?'ja':'en';applyLang();});
document.body.appendChild(langBtn);
var targets=document.querySelectorAll('header.hero, section,.panel, main');
targets.forEach(function(el){
if(el.tagName==='MAIN'&&document.querySelector('section'))return;
if(el.classList.contains('panel')||el.tagName==='SECTION'||el.tagName==='HEADER'||el.tagName==='MAIN'){
var b=document.createElement('button');b.type='button';b.className='rl-read';
b.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();speak(sayText(el),b);});
if(el.classList.contains('panel'))el.appendChild(b);
else el.insertBefore(b,el.firstChild);
}
});
applyLang();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.__1uSpeaking=function(){return speaking;};window.__1uSpeak=speak;window.__1uLang=function(){return lang;};
window.__1uSayJa=toSayJa;window.__1uSayEn=toSayEn;window.__1uPickVoice=pickVoice;
})();
