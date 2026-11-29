/* NEON FIST — 80s anime arcade fighter prototype
   Single-file-ish Canvas game. No external libraries. */
(() => {
'use strict';

const cvs = document.getElementById('game');
const ctx = cvs.getContext('2d');
const W = 1600, H = 900, GROUND = 760;
const FPS = 60;
const CHAR_SCALE = 1.28;

// ---------- utils ----------
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
function boundX(x){ const b=G.bounds||{left:120,right:1480}; return clamp(x,b.left,b.right); }
const lerp = (a,b,t)=>a+(b-a)*t;
const rand = (a,b)=>a+Math.random()*(b-a);
const chance = p=>Math.random()<p;
const sign = v=>v<0?-1:1;
const easeOut = t=>1-Math.pow(1-t,3);
const TAU = Math.PI*2;

function rr(x,y,w,h,r){
  r=Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();
}
function poly(points){
  ctx.beginPath();
  ctx.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++) ctx.lineTo(points[i][0],points[i][1]);
  ctx.closePath();
}
function txt(s,x,y,size,color,align='left',stroke='#1b0510',strokeW=0,font='Impact'){
  ctx.font = `${size}px ${font}, "Arial Black", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if(strokeW>0){ ctx.lineWidth=strokeW; ctx.strokeStyle=stroke; ctx.lineJoin='round'; ctx.strokeText(s,x,y); }
  ctx.fillStyle=color;
  ctx.fillText(s,x,y);
}
function chromeText(s,x,y,size,align='left'){
  ctx.save();
  ctx.font = `italic 900 ${size}px Impact, "Arial Black", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const g = ctx.createLinearGradient(0,y-size*.55,0,y+size*.45);
  g.addColorStop(0,'#ffffff'); g.addColorStop(.18,'#e8eef9'); g.addColorStop(.46,'#7b879c');
  g.addColorStop(.51,'#ffffff'); g.addColorStop(.66,'#a7b3c7'); g.addColorStop(.84,'#3f4859'); g.addColorStop(1,'#eef4ff');
  ctx.lineWidth = size*.09; ctx.strokeStyle='#170611'; ctx.lineJoin='round'; ctx.strokeText(s,x,y);
  ctx.fillStyle = g; ctx.fillText(s,x,y);
  ctx.restore();
}
function redChromeText(s,x,y,size,align='left'){
  ctx.save();
  ctx.font = `italic 900 ${size}px Impact, "Arial Black", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline='middle';
  const g = ctx.createLinearGradient(0,y-size*.5,0,y+size*.4);
  g.addColorStop(0,'#fff6c9'); g.addColorStop(.2,'#ffd05a'); g.addColorStop(.52,'#ff6a1d'); g.addColorStop(.76,'#b30f16'); g.addColorStop(1,'#ff9f2e');
  ctx.lineWidth = size*.09; ctx.strokeStyle='#25040a'; ctx.lineJoin='round'; ctx.strokeText(s,x,y);
  ctx.fillStyle=g; ctx.fillText(s,x,y);
  ctx.restore();
}
function glowText(s,x,y,size,color,glow,align='center'){
  ctx.save();
  ctx.shadowColor=glow; ctx.shadowBlur=28;
  txt(s,x,y,size,color,align,'#1b0510',Math.max(4,size*.08));
  ctx.restore();
}

// ---------- audio ----------
let AC=null, MASTER=null, MUSIC_MASTER=null, MUSIC_DUCK=null, musicTimer=null, musicStep=0, muted=false;
function audioInit(){
  if(AC){ if(AC.state==='suspended') AC.resume().catch(()=>{}); return; }
  try { AC = new (window.AudioContext||window.webkitAudioContext)(); } catch(e){ return; }
  if(AC.state==='suspended') AC.resume();
  MASTER = AC.createGain(); MASTER.gain.value=.22; MASTER.connect(AC.destination);
  MUSIC_DUCK = AC.createGain(); MUSIC_DUCK.gain.value=1; MUSIC_DUCK.connect(AC.destination);
  MUSIC_MASTER = AC.createGain(); MUSIC_MASTER.gain.value=1; MUSIC_MASTER.connect(MUSIC_DUCK);
}
function env(g,t0,a,d,peak){
  g.gain.setValueAtTime(0.0001,t0);
  g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),t0+a);
  g.gain.exponentialRampToValueAtTime(.0001,t0+a+d);
}
function tone(freq,dur,type='sine',vol=.18,slide=0,when=0){
  if(!AC) return;
  const t0=AC.currentTime+when;
  const o=AC.createOscillator(), g=AC.createGain();
  o.type=type; o.frequency.setValueAtTime(freq,t0);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(20,freq+slide),t0+dur);
  env(g,t0,.005,dur,vol); o.connect(g); g.connect(MASTER);
  o.start(t0); o.stop(t0+dur+.05);
}
function noise(dur,vol=.2,freq=1200,type='bandpass',when=0){
  if(!AC) return;
  const t0=AC.currentTime+when;
  const len=Math.floor(AC.sampleRate*dur), buf=AC.createBuffer(1,len,AC.sampleRate);
  const d=buf.getChannelData(0);
  for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
  const src=AC.createBufferSource(); src.buffer=buf;
  const f=AC.createBiquadFilter(); f.type=type; f.frequency.setValueAtTime(freq,t0); f.Q.value=.8;
  const g=AC.createGain(); env(g,t0,.003,dur,vol);
  src.connect(f); f.connect(g); g.connect(MASTER); src.start(t0);
}
function sfxWhoosh(heavy=false){ noise(heavy?.16:.1, heavy?.18:.1, heavy?700:1500, 'bandpass'); }
function sfxHit(heavy=false){
  tone(heavy?70:95, heavy?.22:.13, 'sine', heavy?.5:.28, -40);
  tone(heavy?140:210, .08, 'square', .08, -80);
  noise(heavy?.18:.1, heavy?.32:.2, heavy?900:1800, 'lowpass');
}
function sfxImpactBoom(){
  tone(38,.55,'sine',.72,-28);
  tone(72,.22,'triangle',.28,-60);
  noise(.22,.38,620,'lowpass');
}
function sfxBlock(){ tone(1200,.06,'square',.08,-500); noise(.06,.12,3000,'highpass'); }
function sfxSpecial(){ tone(110,.45,'sawtooth',.16,600); noise(.5,.18,500,'bandpass'); tone(880,.3,'square',.08,-500); }
function sfxKO(){ tone(55,.8,'sine',.55,-20); noise(.6,.4,300,'lowpass'); tone(110,.5,'sawtooth',.12,-60); }
function sfxSuperCutin(){ tone(70,.9,'sawtooth',.22,520); noise(.8,.26,650,'bandpass'); tone(1400,.35,'square',.09,-1000,.12); }
function sfxSuperFinal(){ tone(48,1.0,'sine',.6,-20); noise(.9,.5,400,'lowpass'); tone(220,.7,'sawtooth',.15,-100); }
function rumble(strong=.5,weak=.3,duration=80){
  try{
    if(!navigator.getGamepads) return;
    for(const p of navigator.getGamepads()){
      if(p && p.vibrationActuator && p.vibrationActuator.playEffect){
        p.vibrationActuator.playEffect('dual-rumble',{startDelay:0,duration,strongMagnitude:strong,weakMagnitude:weak}).catch(()=>{});
      }
    }
  }catch(e){}
}
function sfxUI(){ tone(660,.06,'square',.08,120); }
let aiMusic=null, menuMusic=null, musicSource=null, menuSource=null, musicKey=null, musicToken=0, musicLoading=false, menuLoading=false;
const AI_TRACKS={harbor:'music/harbor.mp3',neon:'music/neon.mp3',factory:'music/factory.mp3'};
function fadeElement(a,target,ms=600){
  if(!a) return;
  try{ a.volume=0; }catch(e){ return; }
  const t0=performance.now();
  const iv=setInterval(()=>{
    const k=Math.min(1,(performance.now()-t0)/ms);
    try{ a.volume=target*k; }catch(e){}
    if(k>=1) clearInterval(iv);
  },30);
  a._fadeIv=iv;
}
function stopMusicNodes(){
  if(musicSource){ try{ musicSource.src.stop(); musicSource.src.disconnect(); musicSource.g.disconnect(); }catch(e){} musicSource=null; }
  if(menuSource){ try{ menuSource.src.stop(); menuSource.src.disconnect(); menuSource.g.disconnect(); }catch(e){} menuSource=null; }
  if(aiMusic){ try{ if(aiMusic._fadeIv) clearInterval(aiMusic._fadeIv); aiMusic.pause(); aiMusic.currentTime=0; }catch(e){} aiMusic=null; }
  if(menuMusic){ try{ if(menuMusic._fadeIv) clearInterval(menuMusic._fadeIv); menuMusic.pause(); menuMusic.currentTime=0; }catch(e){} menuMusic=null; }
}
async function decodeTrack(url,vol,isMenu,token){
  try{
    if(!AC || !MUSIC_MASTER) return false;
    const res=await fetch(url);
    if(!res.ok) return false;
    const ab=await res.arrayBuffer();
    const buf=await AC.decodeAudioData(ab);
    if(token!==musicToken) return true;
    const src=AC.createBufferSource(); src.buffer=buf; src.loop=true;
    const g=AC.createGain();
    g.gain.setValueAtTime(.0001,AC.currentTime);
    g.gain.linearRampToValueAtTime(vol,AC.currentTime+.7);
    src.connect(g).connect(MUSIC_MASTER);
    src.start();
    if(isMenu) menuSource={src,g}; else musicSource={src,g};
    return true;
  }catch(e){ return false; }
}
function startElementTrack(url,vol,isMenu,key){
  try{
    const a=new Audio(url); a.loop=true; a.dataset.vol=vol; a.dataset.track=key||'menu';
    if(!muted) fadeElement(a,vol,700);
    a.play().catch(()=>{ if(!isMenu) startSynthMusic(); });
    if(isMenu) menuMusic=a; else aiMusic=a;
  }catch(e){ if(!isMenu) startSynthMusic(); }
}
function startMenuMusic(){
  if(menuSource || menuMusic || menuLoading || !G.settings.sound) return;
  const token=++musicToken;
  if(location.protocol==='file:' || !AC){
    startElementTrack('music/menu.mp3',.24,true,'menu'); return;
  }
  menuLoading=true;
  decodeTrack('music/menu.mp3',.24,true,token).then(ok=>{
    menuLoading=false;
    if(!ok && token===musicToken) startElementTrack('music/menu.mp3',.24,true,'menu');
  });
}
function startMusic(){
  const key=G.stageDef?.key||'harbor';
  if(musicKey===key && (musicSource || aiMusic || musicLoading)){
    if(aiMusic && aiMusic.paused && G.settings.sound) aiMusic.play().catch(()=>{});
    return;
  }
  stopMusic();
  musicKey=key;
  if(G.settings.sound && AI_TRACKS[key]){
    const token=++musicToken;
    if(location.protocol==='file:' || !AC){
      startElementTrack(AI_TRACKS[key],.30,false,key); return;
    }
    musicLoading=true;
    decodeTrack(AI_TRACKS[key],.30,false,token).then(ok=>{
      musicLoading=false;
      if(!ok && token===musicToken) startElementTrack(AI_TRACKS[key],.30,false,key);
    });
    return;
  }
  startSynthMusic();
}
function startSynthMusic(){
  if(!AC || musicTimer) return;
  musicStep=0;
  musicTimer=setInterval(()=>{
    if(!AC) return;
    const s=musicStep++%16;
    if(!muted){
      const bass=[55,55,65.41,55,49,49,58.27,49,55,55,65.41,73.42,49,49,43.65,49];
      if(s%2===0) tone(bass[s],.22,'sawtooth',.045,0);
      if(s%4===0) tone(45,.16,'sine',.18,-15);
      if(s%4===2) noise(.07,.055,2800,'highpass');
      if(s%2===1) noise(.025,.018,6000,'highpass');
      if(s===0||s===8) tone(220,.5,'triangle',.03,0);
    }
  },250);
}
function stopMusic(){
  musicToken++;
  musicLoading=false; menuLoading=false;
  if(musicTimer){ clearInterval(musicTimer); musicTimer=null; }
  stopMusicNodes();
  musicKey=null;
}
function duckMusic(level=.4,dur=1.4){
  if(MUSIC_DUCK && AC){
    const t=AC.currentTime;
    MUSIC_DUCK.gain.cancelScheduledValues(t);
    MUSIC_DUCK.gain.setValueAtTime(MUSIC_DUCK.gain.value,t);
    MUSIC_DUCK.gain.linearRampToValueAtTime(level,t+.10);
    MUSIC_DUCK.gain.setValueAtTime(level,t+dur);
    MUSIC_DUCK.gain.linearRampToValueAtTime(1,t+dur+.35);
  }
  const el=aiMusic||menuMusic;
  if(el && !el.dataset.ducking){
    const base=parseFloat(el.dataset.vol||'.3');
    el.dataset.ducking='1'; el.volume=base*level;
    setTimeout(()=>{ if(!muted){ el.volume=base; } delete el.dataset.ducking; }, dur*1000+350);
  }
}

// ---------- data ----------
const REACH={p1:1.00,p2:1.06,p3:.92,p4:1.15};
const THROW_REACH={p1:200,p2:205,p3:178,p4:222};
const AIR_THROW_REACH={p1:220,p2:225,p3:200,p4:240};
const CHARS = [
  {
    key:'p1', name:'REKKA', jp:'烈火', color:'#e33b2e', accent:'#ffd36b',
    hp:100, speed:5.6, jump:-17.2, power:1.0, defense:1.0,
    stats:{power:3,speed:3,range:3},
    special:'dash', specialName:'炎獄・烈火拳', superName:'烈火奥義・天焦',
    superKanji:'炎', superColor:'#ff5a1e', superDesc:'烈焰突进 → 三连炎拳 → 炎柱爆发',
    winQuote:'火焰还没熄。下一个。',
    introQuote:'火，还没烧完。',
    bio:'白高领、红围巾的烈焰拳士。均衡型，近身压制与爆发都不弱。',
    ending:'烈火拳击碎了港口的最后一盏灯。\n他转身走进夜色，只留下被夕阳烧红的拳印。\n—— 烈拳传说，仍在继续。'
  },
  {
    key:'p2', name:'KAGE', jp:'影', color:'#8b2bd6', accent:'#c8a2ff',
    hp:105, speed:4.8, jump:-16.5, power:1.06, defense:1.0,
    stats:{power:4,speed:3,range:4},
    special:'projectile', specialName:'月蝕・影刃', superName:'月蝕奥義・黑天',
    superKanji:'月', superColor:'#8b2bd6', superDesc:'瞬移背后 → 双月斩 → 巨大月牙',
    winQuote:'月蚀之下，影子无处可逃。',
    introQuote:'影子已经记住你了。',
    bio:'黑外套、紫内衬的宿敌。中远距离强，靠影刃控制空间。',
    ending:'影子没有名字，也没有归处。\n当霓虹熄灭，他已在下一座城市的天台。\n—— 影，从不回头。'
  },
  {
    key:'p3', name:'AKANE', jp:'茜', color:'#e02e86', accent:'#ffb3d9',
    hp:92, speed:6.4, jump:-18.2, power:0.92, defense:0.95,
    stats:{power:2,speed:5,range:3},
    special:'projectile', specialName:'飛燕・苦無', superName:'緋之奥義・千鳥',
    superKanji:'緋', superColor:'#e02e86', superDesc:'残影后跳 → 苦无风暴 → 巨型手里剑',
    winQuote:'太慢了，连我的残影都追不上。',
    introQuote:'别眨眼。',
    bio:'红发女忍者。速度最快、血量最低，用苦无和机动性牵着对手走。',
    ending:'茜把苦无收回袖中，红发被夜风吹散。\n她留下一句“下次再打”，便消失在雨里。\n—— 飞燕，从不被抓住。'
  },
  {
    key:'p4', name:'GORO', jp:'豪炉', color:'#f2b21b', accent:'#ffe08a',
    hp:115, speed:4.2, jump:-15.2, power:1.12, defense:1.10,
    stats:{power:5,speed:2,range:3},
    special:'quake', specialName:'豪拳・地裂', superName:'豪爐奥義・鐵山',
    superKanji:'鐵', superColor:'#f2b21b', superDesc:'蓄力跃起 → 鐵山坠击 → 全屏地裂',
    winQuote:'山，是不会退的。',
    introQuote:'来吧。',
    bio:'黄黑武术服的巨汉。速度慢，但血厚、拳重，一次读对就能翻盘。',
    ending:'豪炉把对手从废墟里拉起，拍了拍他的肩。\n“再来。” 熔炉的火光照亮他大笑的脸。\n—— 钢铁，是不会倒下的。'
  },
];
const STAGES = [
  {key:'harbor', name:'BURNING DOCKS', jp:'燃える波止場', image:'stage_harbor', thumb:'stage_harbor_thumb', tint:'rgba(255,120,50,.06)', bounds:{left:120,right:1480}},
  {key:'neon', name:'NEON RAIN', jp:'霓虹の雨', image:'stage_neon', thumb:'stage_neon_thumb', tint:'rgba(80,70,255,.10)', bounds:{left:90,right:1510}},
  {key:'factory', name:'STEEL FURNACE', jp:'鋼鉄炉', image:'stage_factory', thumb:'stage_factory_thumb', tint:'rgba(255,90,30,.10)', bounds:{left:165,right:1435}},
];
const TITLE_ITEMS = ['ARCADE','VS CPU','VS 2P','TRAINING','OPTIONS','HOW TO PLAY','CREDITS'];
const SAVE_KEY = 'neonfist_save_v2';
function loadSave(){
  const def={settings:{difficulty:1,rounds:2,timer:99,sound:true,scanlines:true},clears:[]};
  try{
    const raw=localStorage.getItem(SAVE_KEY);
    if(!raw) return def;
    const s=JSON.parse(raw);
    return {settings:Object.assign(def.settings,s.settings||{}),clears:Array.isArray(s.clears)?s.clears:[]};
  }catch(e){ return def; }
}
const SAVE=loadSave();
function persistSave(){
  try{ localStorage.setItem(SAVE_KEY, JSON.stringify({settings:G.settings,clears:SAVE.clears})); }catch(e){}
}
function getChar(key){ return CHARS.find(c=>c.key===key)||CHARS[0]; }
function getStage(key){ return STAGES.find(s=>s.key===key)||STAGES[0]; }

// ---------- assets ----------
const IMG = {};
const VOICE={};
const VOICE_LINES=['intro','win','special','super','punch','kick','hit','ko','taunt','throw'];
const ANN_LINES=['round1','round2','round3','final','fight','ko','timeup','superfinish','winner'];
function initVoices(){
  for(const c of CHARS){
    for(const line of VOICE_LINES){
      try{
        const a=new Audio(`voice/${c.key}_${line}.wav`);
        a.preload='auto'; a.onerror=()=>{}; VOICE[`${c.key}_${line}`]=a;
      }catch(e){}
    }
  }
  for(const line of ANN_LINES){
    try{
      const a=new Audio(`voice/announcer_${line}.wav`);
      a.preload='auto'; a.onerror=()=>{}; VOICE[`announcer_${line}`]=a;
    }catch(e){}
  }
}
initVoices();
function playVoice(key,line,vol=.85,rate=1){
  if(!G.settings.sound) return;
  const src=VOICE[`${key}_${line}`];
  if(!src) return;
  try{
    const a=src.cloneNode();
    a.volume=clamp(vol,0,1); a.playbackRate=clamp(rate,.6,2);
    a.play().catch(()=>{});
  }catch(e){}
}
let pending=0, loaded=0, failed=0, total=0;
function loadImage(key,src){
  pending++; total++;
  const im=new Image();
  im.onload=()=>{ IMG[key]=im; loaded++; checkLoaded(); };
  im.onerror=()=>{ IMG[key]=null; failed++; checkLoaded(); };
  im.src=src;
  IMG[key]=im;
}
function checkLoaded(){
  pending--;
  const sub=document.getElementById('loadsub');
  if(sub) sub.textContent=`加载素材 ${loaded}/${total}${failed?` · ${failed} 个失败`:''}`;
  if(pending<=0){
    const el=document.getElementById('loading');
    if(el){
      el.style.display='none';
      if(failed) setTimeout(()=>{ if(sub) sub.textContent='部分素材加载失败，游戏将以简化画面运行'; },0);
    }
  }
}
loadImage('title','assets/title_bg.webp');
for(const c of CHARS) loadImage(`portrait_${c.key}`, `assets/portrait_${c.key}.webp`);
for(const s of STAGES){
  loadImage(s.image, `assets/${s.image}.webp`);
  loadImage(s.thumb, `assets/${s.thumb}.webp`);
}
loadImage('stage','assets/stage_harbor.webp');
for(const who of ['p1','p2','p3','p4']){
  for(const pose of ['idle','punch','kick','hit']){
    loadImage(`${who}_${pose}`, `assets/${who}_${pose}.webp`);
  }
  for(const pose of ['walk','punch','kick']){
    for(let i=1;i<=4;i++) loadImage(`${who}_${pose}${i}`, `assets/${who}_${pose}${i}.webp`);
  }
  for(let i=1;i<=2;i++) loadImage(`${who}_hit${i}`, `assets/${who}_hit${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_special${i}`, `assets/${who}_special${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_jump${i}`, `assets/${who}_jump${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_block${i}`, `assets/${who}_block${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_win${i}`, `assets/${who}_win${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_airpunch${i}`, `assets/${who}_airpunch${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_airkick${i}`, `assets/${who}_airkick${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_ko${i}`, `assets/${who}_ko${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_getup${i}`, `assets/${who}_getup${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_taunt${i}`, `assets/${who}_taunt${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_dash${i}`, `assets/${who}_dash${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_crouchblock${i}`, `assets/${who}_crouchblock${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_down${i}`, `assets/${who}_down${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_throw${i}`, `assets/${who}_throw${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_airspecial${i}`, `assets/${who}_airspecial${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_backdash${i}`, `assets/${who}_backdash${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_backthrow${i}`, `assets/${who}_backthrow${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_airthrow${i}`, `assets/${who}_airthrow${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_crouchpunch${i}`, `assets/${who}_crouchpunch${i}.webp`);
  for(let i=1;i<=2;i++) loadImage(`${who}_crouchkick${i}`, `assets/${who}_crouchkick${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_commandthrow${i}`, `assets/${who}_commandthrow${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_wallthrowR${i}`, `assets/${who}_wallthrowR${i}.webp`);
  for(let i=1;i<=4;i++) loadImage(`${who}_wallthrowL${i}`, `assets/${who}_wallthrowL${i}.webp`);
}
setTimeout(()=>{
  if(pending<=0) return;
  const el=document.getElementById('loading'), sub=document.getElementById('loadsub');
  if(sub) sub.textContent='素材加载较慢，点击屏幕继续';
  if(el){ el.style.cursor='pointer'; el.addEventListener('click',()=>{ el.style.display='none'; },{once:true}); }
},12000);

// ---------- game state ----------
const G = {
  screen:'title',
  mode:'arcade', // arcade / vscpu / vs2p / training
  menu:0,
  cs:{cursor:[0,1],locked:[false,false],step:0},
  stageMenu:0,
  selected:{p1:'p1',p2:'p2',stage:'harbor'},
  stageDef:getStage('harbor'),
  bounds:{left:120,right:1480},
  settings:SAVE.settings,
  arcade:null,
  result:null,
  pauseMenu:0,
  optionRow:0,
  endingChar:null,
  training:{dummyBlock:false,hitboxes:false},
  phase:'intro', // intro / fight / ko / over
  round:1,
  wins:[0,0],
  roundWinner:-1,
  timer:99*60,
  freeTimer:0,
  announce:'',
  announceSub:'',
  announceT:0,
  shake:0,
  flash:0,
  hitFlash:0,
  freeze:0,
  paused:false,
  showBoxes:false,
  wallFx:null,
  introVoicePlayed:false,
  time:0,
  bgT:0,
  combo:[0,0],
  comboT:[0,0],
  maxCombo:0,
  particles:[],
  rings:[],
  texts:[],
  ambient:[],
  after:[],
  impact:null,
  projectiles:[],
  superMove:null,
  koCinema:null,
  zoom:1,
  zoomFocusX:800,
  zoomFocusY:450,
  camX:0,
  camY:0,
  trauma:0,
  rush:null,
  cracks:null,
  winner:-1,
  stats:{},
  startedAt:0,
};

function makeFighter(side,x,facing,charKey){
  const c=getChar(charKey);
  return {
    id:side, char:c, key:c.key, name:c.name, jp:c.jp,
    x, y:GROUND, vx:0, vy:0, facing,
    hp:c.hp, maxHp:c.hp, lagHp:c.hp, meter:0,
    speed:c.speed, jumpV:c.jump, power:c.power, defense:c.defense,
    state:'idle', anim:0, walk:0, walkAnim:0,
    atk:null, hasHit:false,
    hitstun:0, blockstun:0, invuln:0, flash:0,
    onGround:true, jumpLatch:false, ko:false, winPose:0, landT:0, airAtkUsed:false,
    koT:0, getupT:0, tauntT:0,
    tapDir:0, tapTime:0, dashT:0, dashDir:1, dashKind:'fwd',
    throwT:0, throwTarget:null, throwHit:false, throwHeld:false, throwTechT:0, thrower:-1, throwBack:false, throwKind:'front', wallThrow:false, wallSide:'R',
    downT:0, otgUsed:false, otgCount:0,
    ctrl:{left:false,right:false,jump:false,block:false,crouch:false},
    ai:{t:0, mode:0, aggression:.55},
    trail:[],
  };
}
let fighters=[];

function resetFighter(f,side,x){
  const c=f.char;
  f.id=side; f.name=c.name; f.jp=c.jp;
  f.x=x; f.y=GROUND; f.vx=0; f.vy=0; f.facing=side===0?1:-1;
  f.hp=c.hp; f.maxHp=c.hp; f.lagHp=c.hp; f.meter=0;
  f.speed=c.speed; f.jumpV=c.jump; f.power=c.power; f.defense=c.defense;
  f.state='idle'; f.anim=Math.random()*100; f.walk=0; f.walkAnim=0;
  f.atk=null; f.hasHit=false; f.hitstun=0; f.blockstun=0; f.invuln=0; f.flash=0;
  f.onGround=true; f.jumpLatch=false; f.ko=false; f.winPose=0; f.landT=0; f.airAtkUsed=false;
  f.koT=0; f.getupT=0; f.tauntT=0;
  f.tapDir=0; f.tapTime=0; f.dashT=0; f.dashDir=1; f.dashKind='fwd';
  f.throwT=0; f.throwTarget=null; f.throwHit=false; f.throwHeld=false; f.throwTechT=0; f.thrower=-1; f.throwBack=false; f.throwKind='front'; f.wallThrow=false; f.wallSide='R';
  f.downT=0; f.otgUsed=false; f.otgCount=0;
  f.ctrl={left:false,right:false,jump:false,block:false,crouch:false};
  f.ai.t=0; f.trail=[];
}

function startMatch(){
  audioInit();
  G.stageDef=getStage(G.selected.stage);
  G.bounds={...(G.stageDef.bounds||{left:120,right:1480})};
  fighters=[
    makeFighter(0,450,1,G.selected.p1),
    makeFighter(1,1150,-1,G.selected.p2),
  ];
  const newMatch=G.phase!=='intro';
  G.screen='fight'; G.round=1; G.wins=[0,0]; G.winner=-1; G.lastLoser=null;
  if(newMatch) G.introVoicePlayed=false;
  G.particles=[]; G.rings=[]; G.texts=[]; G.after=[]; G.impact=null; G.projectiles=[]; G.superMove=null; G.koCinema=null; G.zoom=1;
  G.maxCombo=0; G.stats={p1:0,p2:0}; G.paused=false; G.pauseMenu=0;
  G.startedAt=G.time; G.result=null;
  startRound();
  startMusic();
}
function startRound(){
  resetFighter(fighters[0],0,450);
  resetFighter(fighters[1],1,1150);
  if(G.round>1 && G.lastLoser!=null){
    const lf=fighters[G.lastLoser];
    if(lf){ lf.getupT=28; lf.state='getup'; }
  }
  G.phase='intro'; G.roundWinner=-1;
  G.introQuote=(G.mode!=='training' && G.round===1 && fighters[0])?{t:0,dur:96,key:fighters[0].char.key}:null;
  if(G.introQuote && !G.introVoicePlayed){ playVoice(fighters[0].char.key,'intro',.9); G.introVoicePlayed=true; }
  if(G.mode!=='training' && G.round>1){
    const line=G.round>=G.settings.rounds?'final':('round'+Math.min(3,G.round));
    playVoice('announcer',line,.75,.95);
  }
  G.timer=(G.mode==='training'||G.settings.timer===0)?Infinity:G.settings.timer*60;
  G.combo=[0,0]; G.comboT=[0,0]; G.particles=[]; G.rings=[]; G.texts=[]; G.after=[]; G.projectiles=[]; G.superMove=null; G.koCinema=null;
  G.freeze=0; G.shake=0; G.flash=0; G.impact=null; G.zoom=1;
  G.zoomFocusX=800; G.zoomFocusY=450; G.camX=0; G.camY=0; G.trauma=0; G.rush=null; G.cracks=null;
  if(G.mode==='training'){
    G.phase='fight'; G.announce='TRAINING'; G.announceT=70;
  } else {
    G.announce='ROUND '+G.round; G.announceSub=''; G.announceT=100;
  }
}
function goTitle(){
  G.screen='title'; G.paused=false; G.announceT=0; G.menu=0;
  stopMusic(); startMenuMusic();
}

function setSelection(mode){
  stopMusic();
  G.mode=mode;
  G.cs={cursor:[0,1],locked:[false,false],step:0};
  G.selected.p1='p1'; G.selected.p2='p2';
  G.screen='charselect';
  G.arcade=null; G.result=null; G.paused=false;
}
function setupArcade(){
  const player=G.selected.p1;
  const others=CHARS.filter(c=>c.key!==player).map(c=>c.key);
  G.arcade={player,ladder:others,index:0,stages:['harbor','neon','factory'],continues:3};
}
function startArcadeFight(){
  const a=G.arcade;
  G.selected.p2=a.ladder[a.index];
  G.selected.stage=a.stages[a.index];
  startMatch();
}
function confirmChar(side){
  const cur=G.cs.cursor[side];
  if(G.mode==='arcade'){
    G.selected.p1=CHARS[cur].key;
    setupArcade();
    startArcadeFight();
    return;
  }
  if(G.mode==='training'){
    if(side===0){
      G.selected.p1=CHARS[cur].key;
      G.selected.p2='p2';
      G.screen='stageselect'; G.stageMenu=0;
    }
    return;
  }
  if(G.mode==='vscpu'){
    if(G.cs.step===0){
      G.selected.p1=CHARS[cur].key;
      G.cs.step=1; G.cs.locked=[true,false];
      G.cs.cursor[1]=(cur+1)%CHARS.length;
      sfxUI();
    } else {
      G.selected.p2=CHARS[cur].key;
      G.cs.locked[1]=true;
      G.screen='stageselect'; G.stageMenu=0;
      sfxUI();
    }
    return;
  }
  if(G.mode==='vs2p'){
    if(G.cs.locked[side]) return;
    G.cs.locked[side]=true;
    if(side===0) G.selected.p1=CHARS[cur].key;
    else G.selected.p2=CHARS[cur].key;
    sfxUI();
    if(G.cs.locked[0]&&G.cs.locked[1]){ G.screen='stageselect'; G.stageMenu=0; }
  }
}
function confirmStage(){
  G.selected.stage=STAGES[G.stageMenu].key;
  startMatch();
}

// ---------- input ----------
const keys={};
async function toggleFullscreen(){
  try{
    if(!document.fullscreenElement){
      const el=document.documentElement;
      const fn=el.requestFullscreen||el.webkitRequestFullscreen;
      if(fn) await fn.call(el);
      if(screen.orientation&&screen.orientation.lock) screen.orientation.lock('landscape').catch(()=>{});
    } else {
      const fn=document.exitFullscreen||document.webkitExitFullscreen;
      if(fn) await fn.call(document);
    }
  }catch(e){}
}
function applySettings(){
  muted=!G.settings.sound;
  if(MASTER) MASTER.gain.value=muted?0:.22;
  if(MUSIC_MASTER) MUSIC_MASTER.gain.value=muted?0:1;
  if(aiMusic){
    aiMusic.volume=muted?0:.30;
    if(!muted && aiMusic.paused) aiMusic.play().catch(()=>{});
    if(muted && !aiMusic.paused) aiMusic.pause();
  }
  if(menuMusic){
    menuMusic.volume=muted?0:.24;
    if(!muted && menuMusic.paused) menuMusic.play().catch(()=>{});
    if(muted && !menuMusic.paused) menuMusic.pause();
  }
  document.documentElement.style.setProperty('--scan-opacity', G.settings.scanlines?'.55':'0');
  const mb=document.querySelector('#util [data-key="KeyM"]');
  if(mb) mb.textContent=muted?'🔇':'🔊';
}
function toggleSound(){
  G.settings.sound=!G.settings.sound;
  applySettings(); persistSave(); sfxUI();
}
function titleConfirm(){
  audioInit();
  if(G.menu===0) setSelection('arcade');
  else if(G.menu===1) setSelection('vscpu');
  else if(G.menu===2) setSelection('vs2p');
  else if(G.menu===3) setSelection('training');
  else if(G.menu===4){ G.screen='options'; G.optionRow=0; }
  else if(G.menu===5){ G.screen='howto'; }
  else if(G.menu===6){ G.screen='credits'; }
  sfxUI();
}
function backFromCharSelect(){
  if(G.mode==='vscpu' && G.cs.step===1){
    G.cs.step=0; G.cs.locked=[false,false];
    return;
  }
  goTitle();
}
function resultsAction(){
  if(!G.result) return;
  const r=G.result;
  if(r.kind==='arcade_win'){
    if(G.arcade.index+1 < G.arcade.ladder.length){
      G.arcade.index++;
      startArcadeFight();
    } else {
      G.endingChar=G.arcade.player;
      if(!SAVE.clears.includes(G.endingChar)){ SAVE.clears.push(G.endingChar); persistSave(); }
      G.screen='ending'; stopMusic();
    }
  } else if(r.kind==='arcade_lose'){
    if(G.arcade.continues>0){
      G.arcade.continues--;
      startArcadeFight();
    } else {
      goTitle();
    }
  } else if(r.kind==='versus'){
    startMatch();
  } else {
    goTitle();
  }
}
function handlePauseKey(code,first){
  if(!first) return;
  if(code==='Escape'){ G.paused=false; return; }
  if(['ArrowUp','KeyW'].includes(code)){ G.pauseMenu=(G.pauseMenu+3)%4; sfxUI(); return; }
  if(['ArrowDown','KeyS'].includes(code)){ G.pauseMenu=(G.pauseMenu+1)%4; sfxUI(); return; }
  if(code==='Enter'||code==='KeyJ'){
    if(G.pauseMenu===0) G.paused=false;
    else if(G.pauseMenu===1) startMatch();
    else if(G.pauseMenu===2) setSelection(G.mode);
    else goTitle();
  }
}
window.addEventListener('keydown', e=>{
  const code=e.code;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Numpad1','Numpad2','Numpad3'].includes(code)) e.preventDefault();
  audioInit();
  if(G.screen==='title') startMenuMusic();
  const first=!keys[code];
  keys[code]=true;
  if(code==='KeyM'&&first){ toggleSound(); return; }
  if(code==='KeyF'&&first){ toggleFullscreen(); return; }

  if(G.screen==='title'){
    if(!first) return;
    if(['ArrowUp','KeyW'].includes(code)){ G.menu=(G.menu+TITLE_ITEMS.length-1)%TITLE_ITEMS.length; sfxUI(); }
    else if(['ArrowDown','KeyS'].includes(code)){ G.menu=(G.menu+1)%TITLE_ITEMS.length; sfxUI(); }
    else if(code==='Enter'||code==='Space') titleConfirm();
    return;
  }
  if(G.screen==='charselect'){
    if(!first) return;
    if(G.mode==='vs2p'){
      if(!G.cs.locked[0]){
        if(code==='KeyA') G.cs.cursor[0]=(G.cs.cursor[0]+CHARS.length-1)%CHARS.length;
        if(code==='KeyD') G.cs.cursor[0]=(G.cs.cursor[0]+1)%CHARS.length;
        if(code==='KeyJ'||code==='Enter') confirmChar(0);
      }
      if(!G.cs.locked[1]){
        if(code==='ArrowLeft') G.cs.cursor[1]=(G.cs.cursor[1]+CHARS.length-1)%CHARS.length;
        if(code==='ArrowRight') G.cs.cursor[1]=(G.cs.cursor[1]+1)%CHARS.length;
        if(code==='Numpad1'||code==='Digit1') confirmChar(1);
      }
      if(code==='Escape'||code==='KeyK') goTitle();
    } else {
      const step=G.mode==='vscpu'?G.cs.step:0;
      let moved=false;
      if(code==='KeyA'||code==='ArrowLeft'){ G.cs.cursor[step]=(G.cs.cursor[step]+CHARS.length-1)%CHARS.length; moved=true; }
      if(code==='KeyD'||code==='ArrowRight'){ G.cs.cursor[step]=(G.cs.cursor[step]+1)%CHARS.length; moved=true; }
      if(code==='KeyJ'||code==='Enter') confirmChar(step);
      if(code==='Escape'||code==='KeyK') backFromCharSelect();
      if(moved) sfxUI();
    }
    return;
  }
  if(G.screen==='stageselect'){
    if(!first) return;
    if(code==='KeyA'||code==='ArrowLeft'){ G.stageMenu=(G.stageMenu+STAGES.length-1)%STAGES.length; sfxUI(); }
    if(code==='KeyD'||code==='ArrowRight'){ G.stageMenu=(G.stageMenu+1)%STAGES.length; sfxUI(); }
    if(code==='KeyJ'||code==='Enter') confirmStage();
    if(code==='KeyK'||code==='Escape'){ G.screen='charselect'; G.cs.locked=[false,false]; G.cs.step=0; }
    return;
  }
  if(G.screen==='options'){
    if(!first) return;
    const rows=6;
    if(['ArrowUp','KeyW'].includes(code)){ G.optionRow=(G.optionRow+rows-1)%rows; sfxUI(); }
    if(['ArrowDown','KeyS'].includes(code)){ G.optionRow=(G.optionRow+1)%rows; sfxUI(); }
    if(['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(code)){
      const d=(code==='ArrowRight'||code==='KeyD')?1:-1;
      if(G.optionRow===0) G.settings.difficulty=clamp(G.settings.difficulty+d,0,2);
      if(G.optionRow===1) G.settings.rounds=clamp(G.settings.rounds+d,1,3);
      if(G.optionRow===2){ const vals=[0,60,99]; let i=vals.indexOf(G.settings.timer); i=(i+d+3)%3; G.settings.timer=vals[i]; }
      if(G.optionRow===3) G.settings.sound=!G.settings.sound;
      if(G.optionRow===4) G.settings.scanlines=!G.settings.scanlines;
      applySettings(); persistSave(); sfxUI();
    }
    if(code==='Enter'||code==='Space'||code==='Escape'||code==='KeyK'){
      G.screen='title';
    }
    return;
  }
  if(G.screen==='howto'||G.screen==='credits'||G.screen==='ending'){
    if(!first) return;
    if(code==='Enter'||code==='Space'){
      if(G.screen==='ending') G.screen='credits';
      else G.screen='title';
    }
    if(code==='Escape') G.screen='title';
    return;
  }
  if(G.screen==='results'){
    if(!first) return;
    if(code==='Enter'||code==='Space') resultsAction();
    if(code==='KeyC' && G.result && G.result.kind==='versus') setSelection(G.result.mode==='vs2p'?'vs2p':'vscpu');
    if(code==='Escape') goTitle();
    return;
  }
  if(G.screen==='fight'){
    if(code==='Escape'&&first){ G.paused=!G.paused; G.pauseMenu=0; sfxUI(); return; }
    if(G.paused){ handlePauseKey(code,first); return; }
    if(code==='KeyR'&&first){ startMatch(); return; }
    if(!first) return;
    if(G.mode==='training'){
      if(code==='KeyT'){ G.training.dummyBlock=!G.training.dummyBlock; addText(800,300,G.training.dummyBlock?'DUMMY: BLOCK':'DUMMY: STAND','#8fe7ff',28,50); }
      if(code==='KeyY'){ startRound(); }
      if(code==='KeyB'){ G.showBoxes=!G.showBoxes; addText(800,300,G.showBoxes?'HITBOX: ON':'HITBOX: OFF','#8fe7ff',26,45); sfxUI(); }
      if(code==='KeyU' && !G.superMove){ fighters[0].meter=100; addText(800,260,'METER 100  ·  PRESS L','#ffd36b',28,50); sfxUI(); }
    }
    onKeyDownFight(code);
    return;
  }
});
window.addEventListener('keyup', e=>{ keys[e.code]=false; });
function pauseForFocusLoss(){
  for(const k in keys) keys[k]=false;
  if(G.screen==='fight' && G.phase==='fight' && !G.paused){ G.paused=true; G.pauseMenu=0; }
}
window.addEventListener('blur', pauseForFocusLoss);
document.addEventListener('visibilitychange', ()=>{ if(document.hidden) pauseForFocusLoss(); });
window.addEventListener('orientationchange', ()=>pauseForFocusLoss());

// ---------- touch controls ----------
function sendVirtualKey(code,down){
  const e=new KeyboardEvent(down?'keydown':'keyup',{code,key:code,bubbles:true,cancelable:true});
  window.dispatchEvent(e);
}
function touchDirCode(dir){
  const g=window.__game&&window.__game.G;
  const inFight=g && g.screen==='fight' && !g.paused && g.phase==='fight';
  if(inFight) return {left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS'}[dir];
  return {left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'}[dir];
}
function setupTouchControls(){
  if(!window.__isTouch) return;
  const root=document.getElementById('touch');
  if(!root) return;
  root.setAttribute('aria-hidden','false');
  const bind=(el,getCode)=>{
    let active=null;
    const release=()=>{
      if(active){ sendVirtualKey(active,false); active=null; }
      el.classList.remove('on');
    };
    el.addEventListener('pointerdown', e=>{
      e.preventDefault();
      audioInit();
      if(active) return;
      active=getCode();
      if(active){
        sendVirtualKey(active,true);
        el.classList.add('on');
        if(navigator.vibrate) navigator.vibrate(8);
        try{ el.setPointerCapture(e.pointerId); }catch(err){}
      }
    }, {passive:false});
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  };
  root.querySelectorAll('[data-dir]').forEach(el=>bind(el,()=>touchDirCode(el.dataset.dir)));
  root.querySelectorAll('[data-key]').forEach(el=>bind(el,()=>el.dataset.key));
  const fs=root.querySelector('[data-act="fullscreen"]');
  if(fs){ fs.addEventListener('click', toggleFullscreen); }
  const mute=root.querySelector('[data-key="KeyM"]');
  if(mute){
    mute.addEventListener('pointerup', ()=>{ setTimeout(()=>{ if(window.__game) mute.textContent=window.__game.G.settings.sound?'🔊':'🔇'; },60); });
  }
  document.addEventListener('gesturestart', e=>e.preventDefault(), {passive:false});
}
setupTouchControls();
function updateTouchUI(){
  if(!window.__isTouch) return;
  const root=document.getElementById('touch'); if(!root) return;
  const full=G.screen==='fight' && G.phase==='fight' && !G.paused && !G.superMove && !G.koCinema;
  const paused=G.screen==='fight' && G.paused;
  const cinematic=G.screen==='fight' && (!!G.superMove || !!G.koCinema) && !G.paused;
  const mode=(full?'live':paused?'paused':cinematic?'cinematic':'menu')+(G.mode==='training'?':training':'');
  if(root.dataset.uiMode===mode) return;
  root.dataset.uiMode=mode;
  root.classList.toggle('fight', full||paused);
  root.classList.toggle('menu', !(full||paused||cinematic));
  root.classList.toggle('cinematic', cinematic);
  root.classList.toggle('live', full);
  root.classList.toggle('training', G.mode==='training');
  const hint=document.getElementById('mobilehint');
  if(hint){
    hint.textContent = full ? '方向移动 · 拳 / 腿 / 必杀 · B 暂停'
      : paused ? '方向选择 · A 确认 · B 返回'
      : '点选项 · A 确认 · B 返回';
  }
  const bBtn=root.querySelector('#acts .b');
  if(bBtn){ bBtn.textContent=full?'Ⅱ':'B'; bBtn.setAttribute('aria-label',full?'暂停':'返回 B'); }
}
function touchMenuTap(x,y){
  if(G.screen==='title'){
    if(x>=90 && x<=700 && y>=430 && y<=810){
      const i=clamp(Math.floor((y-436)/49),0,TITLE_ITEMS.length-1);
      G.menu=i; titleConfirm();
    }
    return;
  }
  if(G.screen==='charselect'){
    if(y<162 || y>500) return;
    let step=0;
    if(G.mode==='vscpu') step=G.cs.step;
    else if(G.mode==='vs2p') step=G.cs.locked[0]?1:0;
    if(G.cs.locked[step]) return;
    const i=Math.floor((x-64)/238);
    if(i<0||i>=CHARS.length) return;
    if(G.cs.cursor[step]===i) confirmChar(step);
    else { G.cs.cursor[step]=i; sfxUI(); }
    return;
  }
  if(G.screen==='stageselect'){
    if(y<220 || y>550) return;
    const i=Math.floor((x-80)/480);
    if(i<0||i>=STAGES.length) return;
    if(G.stageMenu===i) confirmStage();
    else { G.stageMenu=i; sfxUI(); }
    return;
  }
  if(G.screen==='options'){
    const i=Math.floor((y-260)/62);
    if(i<0||i>=6) return;
    if(G.optionRow===i || x>1000){
      if(i===5){ G.screen='title'; return; }
      if(i===0) G.settings.difficulty=(G.settings.difficulty+1)%3;
      if(i===1) G.settings.rounds=clamp(G.settings.rounds+1,1,3);
      if(i===2){ const vals=[0,60,99]; G.settings.timer=vals[(vals.indexOf(G.settings.timer)+1)%3]; }
      if(i===3) G.settings.sound=!G.settings.sound;
      if(i===4) G.settings.scanlines=!G.settings.scanlines;
      applySettings(); persistSave(); sfxUI();
    } else { G.optionRow=i; sfxUI(); }
    return;
  }
  if(G.screen==='howto'||G.screen==='credits'||G.screen==='ending'){
    if(G.screen==='ending') G.screen='credits'; else G.screen='title';
    return;
  }
  if(G.screen==='results'){ resultsAction(); }
}
(function bindCanvasTap(){
  if(!window.__isTouch) return;
  const c=document.getElementById('game'); if(!c) return;
  c.addEventListener('pointerup', e=>{
    if(e.pointerType==='mouse') return;
    const r=c.getBoundingClientRect();
    const x=(e.clientX-r.left)/r.width*W;
    const y=(e.clientY-r.top)/r.height*H;
    touchMenuTap(x,y);
  }, {passive:true});
})();

// ---------- gamepad ----------
const pad={left:false,right:false,jump:false,block:false,punch:false,kick:false,special:false,up:false,down:false,start:false,back:false};
const pad2={left:false,right:false,jump:false,block:false,punch:false,kick:false,special:false,up:false,down:false,start:false,back:false};
let padPrev={},pad2Prev={};
function readPadState(p){
  if(!p) return null;
  const b=i=>!!(p.buttons[i]&&p.buttons[i].pressed);
  const ax=p.axes[0]||0, ay=p.axes[1]||0;
  return {
    left:ax<-.4||b(14), right:ax>.4||b(15), up:ay<-.5||b(12), down:ay>.5||b(13),
    jump:b(0), punch:b(2), kick:b(3), special:b(1), start:b(9), back:b(8)
  };
}
function edgeOf(st,prev,k){ return !!(st&&st[k]&&!(prev&&prev[k])); }
function pollGamepad(){
  const pads=navigator.getGamepads?navigator.getGamepads():[];
  const s1=readPadState(pads&&pads[0]), s2=readPadState(pads&&pads[1]);
  if(s1) Object.assign(pad,s1); else Object.assign(pad,{left:false,right:false,jump:false,block:false,punch:false,kick:false,special:false,up:false,down:false,start:false,back:false});
  if(s2) Object.assign(pad2,s2); else Object.assign(pad2,{left:false,right:false,jump:false,block:false,punch:false,kick:false,special:false,up:false,down:false,start:false,back:false});

  const e1=k=>edgeOf(pad,padPrev,k), e2=k=>edgeOf(pad2,pad2Prev,k);

  if(G.screen==='title'){
    if(e1('up')){ G.menu=(G.menu+TITLE_ITEMS.length-1)%TITLE_ITEMS.length; sfxUI(); }
    if(e1('down')){ G.menu=(G.menu+1)%TITLE_ITEMS.length; sfxUI(); }
    if(e1('jump')||e1('start')) titleConfirm();
  } else if(G.screen==='charselect'){
    if(G.mode==='vs2p' && s2){
      if(e2('left')) G.cs.cursor[1]=(G.cs.cursor[1]+CHARS.length-1)%CHARS.length;
      if(e2('right')) G.cs.cursor[1]=(G.cs.cursor[1]+1)%CHARS.length;
      if(e2('jump')||e2('start')) confirmChar(1);
    }
    if(e1('left')){ const st=G.mode==='vscpu'?G.cs.step:0; G.cs.cursor[st]=(G.cs.cursor[st]+CHARS.length-1)%CHARS.length; sfxUI(); }
    if(e1('right')){ const st=G.mode==='vscpu'?G.cs.step:0; G.cs.cursor[st]=(G.cs.cursor[st]+1)%CHARS.length; sfxUI(); }
    if(e1('jump')||e1('start')) confirmChar(G.mode==='vscpu'?G.cs.step:(G.mode==='vs2p'?0:0));
    if(e1('back')) backFromCharSelect();
  } else if(G.screen==='stageselect'){
    if(e1('left')){ G.stageMenu=(G.stageMenu+STAGES.length-1)%STAGES.length; sfxUI(); }
    if(e1('right')){ G.stageMenu=(G.stageMenu+1)%STAGES.length; sfxUI(); }
    if(e1('jump')||e1('start')) confirmStage();
    if(e1('back')){ G.screen='charselect'; G.cs.locked=[false,false]; G.cs.step=0; }
  } else if(G.screen==='options'){
    if(e1('up')){ G.optionRow=(G.optionRow+5)%6; sfxUI(); }
    if(e1('down')){ G.optionRow=(G.optionRow+1)%6; sfxUI(); }
    if(e1('left')||e1('right')){
      const d=e1('right')?1:-1;
      if(G.optionRow===0) G.settings.difficulty=clamp(G.settings.difficulty+d,0,2);
      if(G.optionRow===1) G.settings.rounds=clamp(G.settings.rounds+d,1,3);
      if(G.optionRow===2){ const vals=[0,60,99]; let i=vals.indexOf(G.settings.timer); G.settings.timer=vals[(i+d+3)%3]; }
      if(G.optionRow===3) G.settings.sound=!G.settings.sound;
      if(G.optionRow===4) G.settings.scanlines=!G.settings.scanlines;
      applySettings(); persistSave(); sfxUI();
    }
    if(e1('jump')||e1('start')||e1('back')) G.screen='title';
  } else if(G.screen==='results'){
    if(e1('jump')||e1('start')) resultsAction();
    if(e1('back')) goTitle();
  } else if(G.screen==='howto'||G.screen==='credits'||G.screen==='ending'){
    if(e1('jump')||e1('start')){ G.screen=G.screen==='ending'?'credits':'title'; }
    if(e1('back')) G.screen='title';
  } else if(G.screen==='fight'){
    if(e1('start')){ G.paused=!G.paused; G.pauseMenu=0; sfxUI(); }
    if(G.paused){
      if(e1('up')) G.pauseMenu=(G.pauseMenu+3)%4;
      if(e1('down')) G.pauseMenu=(G.pauseMenu+1)%4;
      if(e1('jump')) handlePauseKey('Enter',true);
      if(e1('back')) G.paused=false;
    } else if(G.phase==='fight'){
      if(e1('punch')) tryAttack(fighters[0],'punch');
      if(e1('kick')) tryAttack(fighters[0],'kick');
      if(e1('special')) tryAttack(fighters[0],'special');
      if(G.mode==='vs2p'&&s2){
        if(e2('punch')) tryAttack(fighters[1],'punch');
        if(e2('kick')) tryAttack(fighters[1],'kick');
        if(e2('special')) tryAttack(fighters[1],'special');
      }
    }
  }
  padPrev={...pad}; pad2Prev={...pad2};
}

function onKeyDownFight(code){
  if(G.screen!=='fight'||G.phase!=='fight'||!fighters.length) return;
  const p1=fighters[0], p2=fighters[1];
  if(['KeyJ','KeyK','KeyL'].includes(code)){
    if(code==='KeyJ') tryAttack(p1,'punch');
    if(code==='KeyK') tryAttack(p1,'kick');
    if(code==='KeyL') tryAttack(p1,'special');
  }
  if(code==='KeyT') tryTaunt(p1);
  if(code==='KeyA'||code==='KeyD'){
    const dir=code==='KeyD'?1:-1, now=performance.now();
    if(p1.tapDir===dir && now-p1.tapTime<260) tryDash(p1,dir);
    p1.tapDir=dir; p1.tapTime=now;
  }
  if(code==='KeyH'){
    if(p1.throwHeld) tryThrowTech(p1);
    else if(p1.state==='down') tryUkemi(p1);
    else if(!p1.onGround) tryAirThrow(p1,p2);
    else if(p1.ctrl.crouch) tryCommandThrow(p1,p2);
    else tryThrow(p1,p2);
  }
  if(G.mode==='vs2p' && ['Numpad1','Numpad2','Numpad3','Digit1','Digit2','Digit3','Numpad4','Digit4'].includes(code)){
    if(code==='Numpad1'||code==='Digit1') tryAttack(p2,'punch');
    if(code==='Numpad4'||code==='Digit4'){ if(p2.throwHeld) tryThrowTech(p2); }
    if(code==='Numpad2'||code==='Digit2') tryAttack(p2,'kick');
    if(code==='Numpad3'||code==='Digit3') tryAttack(p2,'special');
  }
}

function readHuman(f){
  if(f.id===0){
    f.ctrl.left=!!keys.KeyA||pad.left; f.ctrl.right=!!keys.KeyD||pad.right;
    f.ctrl.jump=!!keys.KeyW||pad.jump; f.ctrl.block=!!keys.KeyS||pad.down; f.ctrl.crouch=!!keys.KeyC;
  } else {
    f.ctrl.left=!!keys.ArrowLeft||pad2.left; f.ctrl.right=!!keys.ArrowRight||pad2.right;
    f.ctrl.jump=!!keys.ArrowUp||pad2.jump; f.ctrl.block=!!keys.ArrowDown||pad2.down;
  }
}

// ---------- attack data ----------
const ATK = {
  punch:{type:'punch',startup:4,active:3,recovery:9,dmg:8,range:176,hitstun:17,kb:7,meter:7,hitstop:5,shake:5,heavy:false},
  kick:{type:'kick',startup:8,active:4,recovery:15,dmg:13,range:218,hitstun:24,kb:11,meter:9,hitstop:7,shake:8,heavy:true,low:true},
  special:{type:'special',startup:13,active:8,recovery:26,dmg:28,range:292,hitstun:40,kb:24,meter:-50,hitstop:15,shake:20,heavy:true,super:true},
  super:{type:'special',startup:18,active:10,recovery:32,dmg:44,range:440,hitstun:48,kb:30,meter:-100,hitstop:22,shake:28,heavy:true,super:true,superMove:true},
  airPunch:{type:'punch',startup:4,active:4,recovery:10,dmg:9,range:182,hitstun:18,kb:8,meter:7,hitstop:5,shake:6,heavy:false,air:true,overhead:true},
  airKick:{type:'kick',startup:7,active:5,recovery:14,dmg:14,range:228,hitstun:24,kb:12,meter:9,hitstop:7,shake:9,heavy:true,air:true,overhead:true,knockdown:true},
  airSpecial:{type:'special',startup:6,active:6,recovery:14,dmg:18,range:300,hitstun:26,kb:12,meter:10,hitstop:8,shake:9,heavy:true,air:true},
  crouchPunch:{type:'punch',startup:3,active:2,recovery:8,dmg:5,range:145,hitstun:14,kb:5,meter:5,hitstop:4,shake:4,low:true,crouch:true},
  crouchKick:{type:'kick',startup:4,active:3,recovery:10,dmg:7,range:178,hitstun:18,kb:7,meter:6,hitstop:5,shake:5,low:true,crouch:true},
};

function canAct(f){
  return f && !f.ko && f.hitstun<=0 && f.blockstun<=0 && !f.atk && G.phase==='fight';
}
function tryAttack(f,type){
  if(!f || G.paused || G.superMove || G.screen!=='fight' || G.phase!=='fight') return false;
  if(f.ko || f.hitstun>0 || f.blockstun>0 || f.atk) return false;
  if(['down','getup','throw','throwheld','dash'].includes(f.state)) return false;
  if(f.ctrl.block) return false;
  let data=ATK[type];
  if(f.onGround && f.ctrl.crouch && type==='punch') data=ATK.crouchPunch;
  if(f.onGround && f.ctrl.crouch && type==='kick') data=ATK.crouchKick;
  let superMove=false;
  if(type==='special'){
    if(f.meter>=100 && f.onGround){
      return startSuper(f, fighters[1-f.id]);
    }
    superMove=false;
    if(!superMove && f.meter<50){ addText(f.x, f.y-245, 'NEED 50', '#ffcf6b', 24, 40); sfxUI(); return false; }
    f.meter-=superMove?100:50;
    sfxSpecial();
    G.flash=Math.max(G.flash,superMove?.6:.35);
    G.shake=Math.max(G.shake,superMove?16:8);
    data=superMove?{...ATK.super}:{...ATK.special};
    data.kind=f.char.special;
    data.superMove=superMove;
    data.color=f.char.color;
    playVoice(f.char.key,'special',.9);
  } else {
    sfxWhoosh(type==='kick');
    if(chance(.22)) playVoice(f.char.key,type,.55);
  }
  if(!f.onGround){
    if(f.airAtkUsed) return false;
    if(type==='punch') data=ATK.airPunch;
    if(type==='kick') data=ATK.airKick;
    if(type==='special') data={...ATK.airSpecial,kind:f.char.special};
    f.airAtkUsed=true;
  }
  data={...data};
  data.range=Math.round((data.range||180)*(REACH[f.char.key]||1));
  data.kind=data.kind||f.char.special;
  f.atk={...data, frame:0};
  f.hasHit=false; f.state='attack';
  f.vx=f.onGround?0:f.vx*.55;
  if(type==='special'){ f.invuln=superMove?24:16; f.superFx=superMove?34:24; }
  return true;
}

function tryTaunt(f){
  if(!f || G.mode==='training' || G.paused || G.superMove || G.screen!=='fight' || G.phase!=='fight') return false;
  if(f.ko || !f.onGround || f.hitstun>0 || f.blockstun>0 || f.atk || f.state==='taunt') return false;
  f.state='taunt'; f.tauntT=55; f.vx=0;
  sfxWhoosh(false); playVoice(f.char.key,'taunt',.85);
  return true;
}

function tryDash(f,dir){
  if(!f || G.paused || G.superMove || G.screen!=='fight' || G.phase!=='fight') return false;
  if(f.ko || !f.onGround || f.hitstun>0 || f.blockstun>0 || f.atk) return false;
  if(['down','getup','throw','throwheld','taunt','dash'].includes(f.state)) return false;
  f.dashKind=(dir===f.facing)?'fwd':'back';
  f.state='dash'; f.dashT=14; f.dashDir=dir; f.vx=0;
  if(f.dashKind==='back') f.invuln=Math.max(f.invuln,10);
  sfxWhoosh(true);
  return true;
}

function tryThrow(f,opp){
  if(!f || !opp || G.paused || G.superMove || G.screen!=='fight' || G.phase!=='fight') return false;
  if(f.ko || opp.ko || !f.onGround || !opp.onGround || f.hitstun>0 || f.blockstun>0 || f.atk) return false;
  if(['down','getup','throw','throwheld','dash'].includes(f.state)) return false;
  if(opp.throwHeld || opp.state==='down') return false;
  if(Math.abs(opp.x-f.x)>(THROW_REACH[f.char.key]||200)) return false;
  const holdDir=(f.ctrl.right?1:0)-(f.ctrl.left?1:0);
  f.throwBack=holdDir!==0 && holdDir!==f.facing;
  const wallL=G.bounds.left+135, wallR=G.bounds.right-135;
  const ws=opp.x<wallL?'L':(opp.x>wallR?'R':null);
  f.wallThrow=!!ws; f.wallSide=ws||'R';
  f.throwKind=f.throwBack?'back':'front';
  f.state='throw'; f.throwT=32; f.throwTarget=opp.id; f.throwHit=false; f.vx=0;
  opp.throwHeld=true; opp.throwTechT=10; opp.thrower=f.id; opp.state='throwheld'; opp.vx=0;
  playVoice(f.char.key,'throw',.85);
  return true;
}

function tryCommandThrow(f,opp){
  if(!f || !opp || G.paused || G.superMove || G.screen!=='fight' || G.phase!=='fight') return false;
  if(f.ko || opp.ko || !f.onGround || !opp.onGround || f.hitstun>0 || f.blockstun>0 || f.atk) return false;
  if(['down','getup','throw','throwheld','dash'].includes(f.state)) return false;
  if(opp.throwHeld || opp.state==='down' || Math.abs(opp.x-f.x)>(THROW_REACH[f.char.key]||200)) return false;
  const wallL=G.bounds.left+135, wallR=G.bounds.right-135;
  const ws=opp.x<wallL?'L':(opp.x>wallR?'R':null);
  f.wallThrow=!!ws; f.wallSide=ws||'R';
  f.throwKind='command'; f.throwBack=false;
  f.state='commandthrow'; f.throwT=34; f.throwTarget=opp.id; f.throwHit=false; f.vx=0;
  opp.throwHeld=true; opp.throwTechT=0; opp.thrower=f.id; opp.state='throwheld'; opp.vx=0;
  playVoice(f.char.key,'throw',.9);
  return true;
}

function tryAirThrow(f,opp){
  if(!f || !opp || G.paused || G.superMove || G.screen!=='fight' || G.phase!=='fight') return false;
  if(f.ko || opp.ko || f.onGround || opp.onGround || f.hitstun>0 || f.blockstun>0 || f.atk) return false;
  if(f.airAtkUsed || opp.throwHeld || Math.abs(opp.x-f.x)>(AIR_THROW_REACH[f.char.key]||220) || Math.abs(opp.y-f.y)>180) return false;
  f.airAtkUsed=true; f.throwKind='air'; f.throwBack=false; f.wallThrow=false;
  f.state='airthrow'; f.throwT=30; f.throwTarget=opp.id; f.throwHit=false; f.vy=0; f.vx=0;
  opp.throwHeld=true; opp.throwTechT=8; opp.thrower=f.id; opp.state='throwheld'; opp.vx=0; opp.vy=0;
  playVoice(f.char.key,'throw',.9,.96);
  return true;
}

function tryThrowTech(f){
  if(!f || !f.throwHeld || f.throwTechT<=0) return false;
  const t=fighters[f.thrower];
  if(!t || !['throw','airthrow'].includes(t.state)) return false;
  const wasAir=t.state==='airthrow';
  f.throwHeld=false; f.throwTechT=0; f.state=f.onGround?'idle':'jump'; f.vx=(f.x>=t.x?1:-1)*2.4;
  t.state=wasAir?'jump':'idle'; t.throwT=0; t.throwTarget=null; t.vx=(t.x>=f.x?-1:1)*2.4;
  spawnSpark((f.x+t.x)/2,(f.y+t.y)/2-150,0,-3,26,'#9fe8ff',4);
  addText((f.x+t.x)/2,f.y-260,'THROW TECH','#9fe8ff',24,45);
  sfxUI();
  return true;
}

function tryUkemi(f){
  if(!f || f.state!=='down' || !f.onGround || f.downT<=0) return false;
  f.state='getup'; f.getupT=20; f.downT=0; f.invuln=Math.max(f.invuln,20);
  addText(f.x,f.y-250,'UKEMI','#9fe8ff',22,40);
  sfxWhoosh(false);
  return true;
}

// ---------- super arts ----------
function startSuper(f,opp){
  if(!f||!opp||G.superMove||G.screen!=='fight'||G.phase!=='fight'||f.ko||opp.ko) return false;
  if(f.meter<100) return false;
  const c=f.char;
  f.meter=0; f.atk=null; f.hasHit=true; f.state='attack'; f.vx=0; f.vy=0; f.y=GROUND; f.onGround=true; f.invuln=999;
  f.facing=opp.x>=f.x?1:-1;
  f.atk={type:c.key==='p3'?'kick':'punch',frame:1,startup:0,active:1,recovery:999,super:true,kind:'super'};
  opp.atk=null; opp.ctrl={left:false,right:false,jump:false,block:false}; opp.state='idle'; opp.hitstun=0; opp.blockstun=0; opp.invuln=0; opp.vx=0;
  G.projectiles=[];
  G.superMove={
    key:c.key,owner:f.id,target:opp.id,t:0,phase:'cutin',cutin:74,
    duration:c.key==='p3'?94:88,startX:f.x,fx:{pillar:null,crescents:[],shurikens:[],rocks:[],quake:null}
  };
  G.announce=''; G.announceT=0; G.freeze=0; G.flash=1; G.shake=14; G.zoom=1.03;
  playVoice(c.key,'super',1,1.05); duckMusic(.35,1.7);
  sfxSuperCutin();
  if(c.key==='p1'){ for(let i=0;i<20;i++) spawnSpark(f.x+rand(-70,70),f.y-rand(30,230),rand(-3,3),rand(-4,1),rand(20,40),'#ffb347',rand(2,5)); }
  if(c.key==='p2'){ for(let i=0;i<18;i++) spawnSpark(f.x+rand(-50,50),f.y-rand(40,220),rand(-5,5),rand(-4,2),rand(16,32),'#b06bff',rand(2,4)); }
  if(c.key==='p3'){ for(let i=0;i<18;i++) spawnSpark(f.x+rand(-50,50),f.y-rand(30,210),rand(-6,6),rand(-3,3),rand(16,30),'#ff6bb5',rand(2,4)); }
  if(c.key==='p4'){ for(let i=0;i<26;i++) spawnDust(f.x+rand(-70,70),f.y,1); }
  return true;
}
function triggerRush(s,hx,hy){
  const c=getChar(s.key);
  G.rush={t:0,max:32,key:s.key,x:800,y:450,color:c.superColor,accent:c.accent};
  G.cracks={t:0,max:28,seed:(Math.random()*1e9)|0};
  G.trauma=1;
  G.zoom=Math.max(G.zoom,1.2);
  G.zoomFocusX=clamp(hx,300,1300); G.zoomFocusY=clamp(hy,220,700);
  G.camX=clamp((hx-800)*.08,-60,60); G.camY=clamp((hy-450)*.05,-30,30);
  G.shake=Math.max(G.shake,34);
  G.flash=1;
  const el=document.getElementById('rushfx');
  if(el){
    el.style.setProperty('--rush-c',c.superColor);
    const k=el.querySelector('.kanji'); if(k) k.textContent=c.superKanji;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(G.rushTimer);
    G.rushTimer=setTimeout(()=>el.classList.remove('on'),700);
  }
}
function superHit(s,dmg,hx,hy,opt={}){
  const f=fighters[s.owner], opp=fighters[s.target];
  if(!f||!opp||opp.ko) return;
  const a={dmg,hitstun:30,kb:0,meter:0,hitstop:opt.hitstop||2,shake:opt.shake||5,heavy:true,super:!!opt.big,superMove:!!opt.big,small:!opt.big,noName:true,unblockable:true,noScale:true};
  applyHit(f,opp,a,hx,hy);
  opp.hitstun=Math.max(opp.hitstun,26);
  s.hits++;
}
function updateSuper(){
  const s=G.superMove; if(!s) return;
  const f=fighters[s.owner], opp=fighters[s.target];
  if(!f||!opp){ G.superMove=null; return; }
  f.anim++; opp.anim++;
  if(s.phase==='cutin'){
    s.t++;
    if(s.t>=s.cutin){
      s.phase='action'; s.t=0;
      f.state='attack'; f.atk={...f.atk,frame:1};
      f.facing=opp.x>=f.x?1:-1;
      sfxWhoosh(true); G.flash=.5;
    }
    updateEffects();
    return;
  }
  s.t++;
  const t=s.t;
  if(s.key==='p1'){
    if(t<=24){ const k=easeOut(Math.min(1,t/24)); f.x=clamp(lerp(s.startX, opp.x-155*f.facing, k),90,1510); }
    if(t===24) superHit(s,8,opp.x-25*f.facing,opp.y-185,{shake:6});
    if(t===34) superHit(s,9,opp.x-20*f.facing,opp.y-175,{shake:7});
    if(t===44) superHit(s,10,opp.x,opp.y-165,{shake:8});
    if(t===54){ s.fx.pillar={x:opp.x,y:GROUND,t:0}; superHit(s,20,opp.x,opp.y-180,{shake:24,hitstop:4,big:true}); G.flash=1; G.shake=34; G.zoom=1.08; triggerRush(s,opp.x,opp.y-160); sfxSuperFinal(); }
    if(t<54 && t%2===0){ spawnSpark(f.x+rand(-60,20),f.y-rand(30,230),rand(-2,2),rand(-4,1),rand(14,26),chance(.5)?'#ffd36b':'#ff5a1e',rand(2,5)); }
  } else if(s.key==='p2'){
    if(t===10){
      f.x=boundX(opp.x+125*opp.facing); f.facing=opp.x>=f.x?1:-1;
      for(let i=0;i<16;i++) spawnSpark(f.x+rand(-40,40),f.y-rand(40,220),rand(-4,4),rand(-3,2),rand(18,34),'#8b2bd6',rand(2,5));
      G.flash=.5;
    }
    if(t===18){ superHit(s,11,opp.x-20*f.facing,opp.y-180,{shake:7}); s.fx.crescents.push({x:opp.x,y:opp.y-170,r:90,ang:-.7,life:24,max:24,big:false}); }
    if(t===30){ superHit(s,12,opp.x,opp.y-165,{shake:8}); s.fx.crescents.push({x:opp.x,y:opp.y-160,r:110,ang:.7,life:24,max:24,big:false}); }
    if(t===44){ superHit(s,18,opp.x,opp.y-175,{shake:22,hitstop:4,big:true}); s.fx.crescents.push({x:opp.x,y:opp.y-170,r:240,ang:-.2,life:34,max:34,big:true}); G.flash=.9; G.shake=28; G.zoom=1.07; triggerRush(s,opp.x,opp.y-160); sfxSuperFinal(); }
    if(t<10 || t>10) { if(t%3===0) spawnSpark(opp.x+rand(-100,100),opp.y-rand(20,220),rand(-2,2),rand(-3,1),rand(14,28),'#b06bff',rand(1.5,4)); }
  } else if(s.key==='p3'){
    if(t<12){ f.x=clamp(s.startX-(t/12)*45*f.facing,80,1520); f.y=GROUND-Math.sin((t/12)*Math.PI)*40; }
    if(t>=14 && t<=44 && (t-14)%5===0){
      superHit(s,3,opp.x+rand(-25,25),opp.y-rand(90,220),{hitstop:1,shake:3});
      const dir=((t-14)/5)%2===0?1:-1;
      s.fx.shurikens.push({x:opp.x+dir*260,y:opp.y-rand(80,220),vx:-dir*13,vy:rand(-.5,.5),rot:rand(0,6),life:20,max:20,big:false});
    }
    if(t===56){
      superHit(s,16,opp.x,opp.y-175,{shake:20,hitstop:4,big:true});
      s.fx.shurikens.push({x:opp.x-210*f.facing,y:opp.y-170,vx:14*f.facing,vy:0,rot:0,life:40,max:40,big:true});
      s.fx.shurikens.push({x:opp.x+210*f.facing,y:opp.y-120,vx:-14*f.facing,vy:0,rot:2.2,life:40,max:40,big:true});
      G.flash=.55; G.shake=26; G.zoom=1.06; triggerRush(s,opp.x,opp.y-160); sfxSuperFinal();
    }
    if(t%4===0) spawnSpark(opp.x+rand(-80,80),opp.y-rand(60,220),rand(-2,2),rand(-2,2),rand(12,24),'#ff6bb5',rand(1.5,3.5));
  } else if(s.key==='p4'){
    if(t<14){ f.state='idle'; }
    if(t>=14 && t<36){ f.y=GROUND-Math.sin(((t-14)/22)*Math.PI)*250; f.onGround=false; f.state='jump'; }
    if(t===36){
      f.y=GROUND; f.onGround=true; f.state='attack';
      s.fx.quake={x:opp.x,t:0};
      superHit(s,30,opp.x,GROUND-30,{shake:34,hitstop:4,big:true});
      G.shake=42; G.flash=1; G.zoom=1.08; triggerRush(s,opp.x,GROUND-120); sfxSuperFinal();
      for(let i=0;i<26;i++) spawnSpark(opp.x+rand(-180,180),GROUND-rand(0,40),rand(-8,8),rand(-12,-3),rand(20,44),'#ffcf6b',rand(2,5));
      s.fx.rocks=[];
      for(let i=0;i<12;i++) s.fx.rocks.push({x:opp.x+rand(-160,160),y:GROUND-rand(0,20),vx:rand(-4,4),vy:rand(-11,-4),rot:rand(0,6),life:rand(30,60),size:rand(5,16)});
    }
    if(t===42) superHit(s,16,opp.x+30,GROUND-20,{shake:18,hitstop:3});
    if(t<14 && t%3===0) spawnDust(f.x+rand(-50,50),f.y,1);
  }
  updateSuperFx(s);
  if(opp.ko){ endSuper(true); return; }
  if(t>=s.duration){ endSuper(false); return; }
  updateEffects();
}
function updateSuperFx(s){
  if(s.fx.pillar) s.fx.pillar.t++;
  for(const c of s.fx.crescents) c.life--;
  s.fx.crescents=s.fx.crescents.filter(c=>c.life>0);
  for(const sh of s.fx.shurikens){ sh.x+=sh.vx; sh.y+=sh.vy; sh.rot+=.35; sh.life--; }
  s.fx.shurikens=s.fx.shurikens.filter(sh=>sh.life>0);
  for(const r of s.fx.rocks){ r.x+=r.vx; r.y+=r.vy; r.vy+=.55; r.rot+=.12; r.life--; }
  s.fx.rocks=s.fx.rocks.filter(r=>r.life>0);
  if(s.fx.quake) s.fx.quake.t++;
}
function endSuper(ko){
  const s=G.superMove; if(!s) return;
  const f=fighters[s.owner], opp=fighters[s.target];
  if(f){ f.state='idle'; f.atk=null; f.y=GROUND; f.onGround=true; f.vx=0; f.vy=0; f.invuln=45; }
  if(!ko && opp && !opp.ko){
    opp.state='hit'; opp.hitstun=Math.max(opp.hitstun,35); opp.vx=(f?f.facing:1)*7; opp.vy=-7; opp.onGround=false;
  }
  G.superMove=null; G.zoom=ko&&G.koCinema?1.12:1; G.shake=Math.max(G.shake,10); G.flash=Math.max(G.flash,.35);
}

function updateAttack(f,opp){
  const a=f.atk; if(!a) return;
  a.frame++;
  if(a.air && !f.onGround){
    f.vy+=.9; f.y+=f.vy; f.x+=f.vx; f.vx*=.985;
    f.x=boundX(f.x);
    if(f.y>=GROUND){
      f.y=GROUND; f.vy=0; f.onGround=true; f.atk=null; f.state='idle';
      f.landT=10; f.airAtkUsed=false; spawnDust(f.x,f.y,7);
      return;
    }
  }
  if(a.type==='special' && a.frame<=a.startup+a.active){
    if(a.kind==='dash' || a.superMove){
      f.x += f.facing*(a.superMove?2.6:1.8);
      if(a.frame%2===0) f.trail.push({x:f.x,y:f.y,facing:f.facing,state:f.state,atk: {...a}, anim:f.anim, life:14});
    }
  }
  if(a.frame>a.startup && a.frame<=a.startup+a.active && !f.hasHit){
    if(a.kind==='dash' || a.type!=='special') checkHit(f,opp,a);
  }
  if(!a.spawned && a.type==='special' && (a.kind==='projectile'||a.kind==='quake') && a.frame===a.startup+2){
    spawnProjectile(f,a); a.spawned=true; f.hasHit=true;
  }
  if(a.frame>=a.startup+a.active+a.recovery){
    f.atk=null; f.state=f.onGround?'idle':'jump';
  }
}

const SPRITE_SCALE={p1:1.13,p2:1.11,p3:.96,p4:1.21};
const HURT_BASE={p1:380,p2:400,p3:345,p4:435};
const HURT_W={p1:78,p2:80,p3:70,p4:92};
function hurtHeight(f){
  const base=HURT_BASE[f.char.key]||250;
  if(f.state==='down') return base*.28;
  if(f.state==='crouchblock') return base*.60;
  if(f.state==='getup') return base*.66;
  if(f.state==='jump'||f.state==='airthrow') return base*(f.vy<0?.76:.70);
  if(f.state==='attack' && f.atk){
    const a=f.atk;
    if(a.crouch) return base*.58;
    if(a.air) return base*.74;
    const ph=a.frame<=a.startup?0:a.frame<=a.startup+a.active?1:2;
    return base*(ph===1?.90:ph===0?.96:.98);
  }
  if(f.state==='hit') return base*(f.hitstun>9?.92:.84);
  if(f.state==='block') return base*.98;
  if(f.state==='throw'||f.state==='commandthrow'||f.state==='airthrow') return base*.95;
  if(f.state==='taunt') return base*.97;
  return base;
}
function hurtBoxes(f){
  const h=hurtHeight(f), w=HURT_W[f.char.key]||70;
  const simple = f.ko||f.state==='down'||f.state==='crouchblock'||f.state==='getup'||f.state==='jump'||f.state==='airthrow'||
    (f.state==='attack' && f.atk && (f.atk.crouch||f.atk.air));
  if(simple) return [{x1:f.x-w,x2:f.x+w,y1:f.y-h,y2:f.y,part:'body'}];
  const key=spriteFrame(f).key;
  const raw=window.SPRITE_BOXES&&window.SPRITE_BOXES[key];
  if(raw && raw.length>=2){
    const scl=SPRITE_SCALE[f.char.key]||1;
    const dw=430*scl, dh=430*scl;
    const top=f.y+14-dh;
    const facing=f.facing;
    return raw.map(([nx1,ny1,nx2,ny2])=>{
      let x1,x2;
      if(facing>0){ x1=f.x-dw/2+nx1*dw; x2=f.x-dw/2+nx2*dw; }
      else { x1=f.x+dw/2-nx2*dw; x2=f.x+dw/2-nx1*dw; }
      return {x1,x2,y1:top+ny1*dh,y2:top+ny2*dh,part:'sil'};
    });
  }
  return [
    {x1:f.x-w*.55,x2:f.x+w*.55,y1:f.y-h*.99,y2:f.y-h*.76,part:'head'},
    {x1:f.x-w,x2:f.x+w,y1:f.y-h*.78,y2:f.y-h*.20,part:'torso'},
    {x1:f.x-w*.82,x2:f.x+w*.82,y1:f.y-h*.52,y2:f.y,part:'legs'}
  ];
}
function hurtBox(f){
  const ps=hurtPolys(f);
  return polyBBox(ps[0]);
}
function polyBBox(p){
  let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
  for(const [x,y] of p){ if(x<x1)x1=x; if(x>x2)x2=x; if(y<y1)y1=y; if(y>y2)y2=y; }
  return {x1,x2,y1,y2};
}
function pointInPoly(x,y,p){
  let inside=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [xi,yi]=p[i], [xj,yj]=p[j];
    if(((yi>y)!==(yj>y)) && (x < (xj-xi)*(y-yi)/((yj-yi)||1e-9)+xi)) inside=!inside;
  }
  return inside;
}
function segIntersect(a,b,c,d){
  const o=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));
  const on=(p,q,r)=>q[0]>=Math.min(p[0],r[0])&&q[0]<=Math.max(p[0],r[0])&&q[1]>=Math.min(p[1],r[1])&&q[1]<=Math.max(p[1],r[1]);
  const o1=o(a,b,c),o2=o(a,b,d),o3=o(c,d,a),o4=o(c,d,b);
  if(o1!==o2&&o3!==o4) return true;
  return (o1===0&&on(a,c,b))||(o2===0&&on(a,d,b))||(o3===0&&on(c,a,d))||(o4===0&&on(c,b,d));
}
function polyRectOverlap(poly,r){
  const corners=[[r.x1,r.y1],[r.x2,r.y1],[r.x2,r.y2],[r.x1,r.y2]];
  for(const [x,y] of corners) if(pointInPoly(x,y,poly)) return true;
  for(const [x,y] of poly) if(x>=r.x1&&x<=r.x2&&y>=r.y1&&y<=r.y2) return true;
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    for(let j=0;j<4;j++){
      if(segIntersect(a,b,corners[j],corners[(j+1)%4])) return true;
    }
  }
  return false;
}
function hurtPolys(f){
  const boxes=hurtBoxes(f);
  const simple = f.ko||f.state==='down'||f.state==='crouchblock'||f.state==='getup'||f.state==='jump'||f.state==='airthrow'||
    (f.state==='attack' && f.atk && (f.atk.crouch||f.atk.air));
  const key=spriteFrame(f).key;
  const raw=!simple && window.SPRITE_POLYS && window.SPRITE_POLYS[key];
  if(raw && raw.length>=3){
    const scl=SPRITE_SCALE[f.char.key]||1;
    const dw=430*scl, dh=430*scl, top=f.y+14-dh;
    return [raw.map(([nx,ny])=>{
      const x=f.facing>0 ? f.x-dw/2+nx*dw : f.x+dw/2-nx*dw;
      return [x,top+ny*dh];
    })];
  }
  return boxes.map(b=>[[b.x1,b.y1],[b.x2,b.y1],[b.x2,b.y2],[b.x1,b.y2]]);
}
function attackBox(f,a){
  const ph=a.frame<=a.startup?0:a.frame<=a.startup+a.active?1:2;
  const base=HURT_BASE[f.char.key]||250;
  const r=(a.range||180)*(ph===1?1:ph===0?.85:.9);
  const x1=f.facing>0?f.x:f.x-r;
  const x2=f.facing>0?f.x+r:f.x;
  let y1,y2;
  if(a.air){ y1=f.y-base*.95; y2=f.y-base*.10; }
  else if(a.low){ y1=f.y-base*.34; y2=f.y-base*.03; }
  else if(a.type==='special'){ y1=f.y-base*1.04; y2=f.y-base*.16; }
  else { y1=f.y-base*.98; y2=f.y-base*.66; }
  if(ph===0){ y1+=base*.03; y2-=base*.03; }
  if(ph===2){ y1+=base*.025; y2-=base*.025; }
  return {x1,x2,y1,y2};
}
function boxesOverlap(a,b){ return !(a.x2<b.x1||a.x1>b.x2||a.y2<b.y1||a.y1>b.y2); }

function checkHit(f,opp,a){
  if(!opp || opp.ko || opp.invuln>0) return;
  const dx=(opp.x-f.x)*f.facing;
  if(dx < -42 || dx > a.range+20) return;
  if(opp.state==='down'){
    f.hasHit=true;
    applyHit(f,opp,a,opp.x,opp.y-35);
    return;
  }
  const ab=attackBox(f,a);
  const hp=hurtPolys(opp).find(p=>polyRectOverlap(p,ab));
  if(!hp) return;
  f.hasHit=true;
  const hb=polyBBox(hp);
  const hx=clamp((Math.max(hb.x1,ab.x1)+Math.min(hb.x2,ab.x2))*.5,hb.x1,hb.x2);
  const hy=clamp((Math.max(hb.y1,ab.y1)+Math.min(hb.y2,ab.y2))*.5,hb.y1,hb.y2);
  applyHit(f,opp,a,hx,hy);
}

function applyHit(f,opp,a,hx,hy){
  if(G.mode==='training' && opp.hp<=0) opp.hp=1;
  if(opp.state==='down'){
    if(opp.invuln>0) return;
    opp.otgCount=(opp.otgCount||0)+1;
    opp.otgUsed=true;
    const scale=Math.max(.10,.55*Math.pow(.62,opp.otgCount-1));
    const od=Math.max(2,a.dmg*scale/(opp.defense||1));
    opp.hp=G.mode==='training'?Math.max(1,opp.hp-od):Math.max(0,opp.hp-od);
    opp.downT=Math.max(opp.downT,18);
    f.meter=Math.min(100,f.meter+5);
    G.freeze=Math.max(G.freeze,4); G.shake=Math.max(G.shake,5);
    spawnHit(hx,hy,1.1,false);
    addText(hx,hy-44,opp.otgCount>1?'OTG x'+opp.otgCount:'OTG','#ffcf6b',22,36);
    if(opp.hp<=0 && G.mode!=='training') koFighter(f,opp);
    return;
  }
  const crouching=opp.onGround && (opp.ctrl.crouch || opp.state==='crouchblock');
  const standGuard=opp.onGround && (opp.ctrl.block || opp.state==='block');
  const guard=standGuard||crouching;
  const heightOK=a.low?crouching:(a.overhead?standGuard:true);
  const blocking = !a.unblockable && guard && heightOK && !opp.atk && opp.hitstun<=0 && opp.facing === -f.facing;
  if(blocking){
    const chip=Math.max(1,a.dmg*.12/(opp.defense||1));
    if(G.mode==='training') opp.hp=Math.max(1,opp.hp-chip);
    else opp.hp=Math.max(0,opp.hp-chip);
    opp.blockstun=10;
    opp.vx=f.facing*2.2;
    f.meter=Math.min(100,f.meter+3);
    opp.meter=Math.min(100,opp.meter+2);
    G.freeze=3; G.shake=Math.max(G.shake,3); G.flash=Math.max(G.flash,.08);
    sfxBlock();
    spawnBlock(hx,hy,f.facing);
    addText(hx,hy-30,'BLOCK','#8fe7ff',22,34);
    if(opp.hp<=0 && G.mode!=='training') koFighter(f,opp);
    return;
  }

  let combo=f.combo;
  if(f.comboT>0) combo++;
  else combo=1;
  const scale=a.noScale?1:Math.max(.48,1-(combo-1)*.075);
  const dmg=Math.max(2,a.dmg*(f.power||1)/(opp.defense||1)*scale);
  opp.hp=Math.max(0,opp.hp-dmg);
  if(G.mode==='training' && opp.hp<=0) opp.hp=1;
  opp.tauntT=0;
  opp.hitstun=Math.round(a.hitstun*(a.super?1.15:1));
  opp.vx=f.facing*(a.kb*.55);
  if(a.super){ opp.vy=-9.5; opp.onGround=false; opp.y-=2; }
  opp.state='hit';
  const vnow=performance.now();
  if(vnow-(opp.voiceCd||0)>480 && chance(.62)){
    playVoice(opp.char.key,'hit',.55,1.02); opp.voiceCd=vnow;
  }
  if(a.knockdown && opp.hp>0){
    opp.state='down'; opp.downT=55; opp.otgUsed=false; opp.otgCount=0;
    opp.vy=-6; opp.onGround=false; opp.hitstun=0;
  }
  f.combo=combo; f.comboT=95;
  G.combo[f.id]=combo; G.comboT[f.id]=95;
  G.maxCombo=Math.max(G.maxCombo,combo);
  f.meter=Math.min(100,f.meter+Math.max(0,a.meter));
  opp.meter=Math.min(100,opp.meter+5);
  const cinematic=!!a.superMove, heavy=!!a.heavy||!!a.super;
  G.freeze=Math.min(40,Math.round(a.hitstop*(cinematic?1.9:heavy?1.35:1.12)));
  G.shake=Math.max(G.shake,a.shake*(cinematic?1.8:heavy?1.35:1.15));
  G.trauma=Math.min(1,G.trauma+(cinematic?1:heavy?.5:.28));
  G.flash=Math.max(G.flash,cinematic?.95:(heavy?.45:(a.small?.12:.3)));
  G.zoom=Math.max(G.zoom,cinematic?1.2:(a.super?1.08:(heavy?1.06:1.045)));
  G.zoomFocusX=clamp(hx,300,1300); G.zoomFocusY=clamp(hy,220,700);
  G.camX=clamp(G.camX+(hx-800)*.035*f.facing,-34,34);
  G.camY=clamp(G.camY+(hy-450)*.025,-22,22);
  rumble(cinematic?.9:.55,cinematic?.65:.32,cinematic?180:90);
  G.impact={x:hx,y:hy,life:cinematic?24:14,max:cinematic?24:14,big:cinematic,color:cinematic?'#fff2b0':'#ffe36b'};
  G.hitFlash=1;
  sfxHit(heavy);
  if(heavy) sfxImpactBoom();
  spawnHit(hx,hy,cinematic?2.2:(heavy?1.7:1),cinematic);
  addText(hx,hy-56,'-'+Math.round(dmg),cinematic?'#fff3a6':'#ffe36b',cinematic?58:(heavy?42:38),38);
  if(!a.noName && a.superMove) addText(hx,hy-112,f.char.superName,f.char.accent,28,50);
  else if(!a.noName && a.super) addText(hx,hy-110,f.char.specialName,f.char.accent,26,44);
  if(opp.hp<=0 && G.mode!=='training') koFighter(f,opp);
}

function spawnProjectile(f,a){
  const dir=f.facing;
  const big=!!a.superMove;
  const p={
    owner:f.id,x:f.x+dir*90,y:a.kind==='quake'?GROUND-18:f.y-190,
    vx:dir*(a.kind==='quake'?(big?11:7):(big?15:10)),vy:0,
    w:big?100:58,h:big?64:38,
    dmg:big?40:20,
    life:a.kind==='quake'?95:80,kind:a.kind,super:big,color:f.char.color,accent:f.char.accent,
    charKey:f.char.key,spin:0,hit:false
  };
  G.projectiles.push(p);
  noise(.12,big?.22:.14,900,'bandpass');
}
function updateProjectiles(){
  for(let i=G.projectiles.length-1;i>=0;i--){
    const p=G.projectiles[i];
    p.x+=p.vx; p.life--; p.spin+=.2;
    const opp=fighters[1-p.owner]; const owner=fighters[p.owner];
    if(!p.hit && opp && !opp.ko){
      const hitX=Math.abs(p.x-opp.x)<(p.w*.6+40);
      const hitY=p.kind==='quake'? (opp.onGround && Math.abs(opp.y-GROUND)<80) : (Math.abs(p.y-(opp.y-155))<120);
      if(hitX&&hitY){
        p.hit=true;
        const a={dmg:p.dmg,hitstun:p.super?40:22,kb:p.super?24:14,meter:0,hitstop:p.super?14:5,shake:p.super?18:7,heavy:true,super:p.super,superMove:p.super,kind:'projectile'};
        applyHit(owner,opp,a,p.x,p.y);
        spawnHit(p.x,p.y,p.super?1.8:1,p.super);
        p.life=0;
      }
    }
    if(p.life<=0||p.x<G.bounds.left-60||p.x>G.bounds.right+60) G.projectiles.splice(i,1);
  }
}
function drawProjectiles(){
  for(const p of G.projectiles){
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    if(p.kind==='quake'){
      ctx.strokeStyle=p.accent; ctx.lineWidth=p.super?10:6;
      ctx.beginPath();
      for(let i=0;i<9;i++){
        const x=p.x-90+i*22, y=GROUND-4-((i%2)?18:4);
        if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.stroke();
      ctx.strokeStyle=p.color; ctx.lineWidth=p.super?5:3; ctx.stroke();
      ctx.fillStyle='rgba(255,150,60,.22)';
      ctx.beginPath(); ctx.ellipse(p.x,GROUND-12,p.w*.7,18,0,0,TAU); ctx.fill();
    } else {
      const R=p.w*.75;
      const g=ctx.createRadialGradient(p.x,p.y,2,p.x,p.y,R*1.5);
      g.addColorStop(0,'#ffffff'); g.addColorStop(.2,p.accent); g.addColorStop(.55,p.color); g.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=g; ctx.beginPath(); ctx.arc(p.x,p.y,R*1.5,0,TAU); ctx.fill();
      if(p.charKey==='p3'){
        // spinning shuriken
        ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.spin);
        ctx.fillStyle=p.accent; ctx.strokeStyle='#fff'; ctx.lineWidth=2;
        for(let k=0;k<4;k++){
          ctx.rotate(TAU/4);
          ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(R*.95,-R*.22); ctx.lineTo(R*.45,0); ctx.lineTo(R*.95,R*.22); ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(0,0,R*.22,0,TAU); ctx.fillStyle='#fff'; ctx.fill();
        ctx.restore();
        ctx.globalAlpha=.45; ctx.strokeStyle=p.color; ctx.lineWidth=7;
        ctx.beginPath(); ctx.moveTo(p.x-p.vx*3.2,p.y); ctx.lineTo(p.x,p.y); ctx.stroke();
      } else {
        ctx.strokeStyle=p.accent; ctx.lineWidth=3;
        ctx.beginPath(); ctx.ellipse(p.x,p.y,p.w*.55,p.h*.5,p.spin,0,TAU); ctx.stroke();
        ctx.globalAlpha=.4;
        ctx.fillStyle=p.color;
        ctx.beginPath(); ctx.ellipse(p.x-p.vx*2.2,p.y,p.w*.7,p.h*.35,0,0,TAU); ctx.fill();
      }
    }
    ctx.restore();
  }
}

function koFighter(winner,loser){
  if(G.phase!=='fight' || G.mode==='training') return;
  loser.hp=0; loser.ko=true; loser.state='ko'; loser.atk=null; loser.koT=0;
  loser.vy=-7; loser.vx=winner.facing*2.5; loser.onGround=false;
  G.lastLoser=loser.id;
  G.phase='ko'; G.announce='K.O.'; G.announceSub=''; G.announceT=170;
  G.roundWinner=winner.id; G.freeze=24; G.shake=34; G.flash=1;
  G.combo[winner.id]=Math.max(G.combo[winner.id],winner.combo);
  G.koCinema={t:0,max:154,winner:winner.id,loser:loser.id,super:!!G.superMove,key:winner.char.key,superName:winner.char.superName};
  G.zoom=1.12;
  sfxKO(); rumble(1,.75,350); duckMusic(.3,2.0);
  playVoice('announcer',G.superMove?'superfinish':'ko',.8);
  playVoice(loser.char.key,'ko',1,1.02);
  setTimeout(()=>{ try{ if(G.screen==='fight') playVoice(winner.char.key,'win',.9); }catch(e){} },1100);
  for(let i=0;i<40;i++) spawnSpark(loser.x+rand(-60,60),loser.y-rand(30,220),rand(-9,9),rand(-13,3),rand(24,50),chance(.35)?'#fff6cf':'#ff9d2e',rand(2,5));
}

// ---------- effects ----------
function addText(x,y,s,color,size,life){
  G.texts.push({x,y,s,color,size:size||28,life:life||40,max:life||40,vy:-1.4});
}
function spawnSpark(x,y,vx,vy,life,color,size){
  G.particles.push({t:'spark',x,y,vx,vy,g:.32,life,max:life,color,size});
}
function spawnDust(x,y,n=8,dir=0){
  for(let i=0;i<n;i++) G.particles.push({t:'dust',x:x+rand(-18,18),y:y-rand(0,12),vx:dir*rand(0,2)+rand(-1.4,1.4),vy:rand(-2.2,-.4),g:.03,life:rand(22,40),max:40,color:chance(.5)?'#c9a06b':'#8b6a52',size:rand(5,13)});
}
function spawnBlock(x,y,dir){
  for(let i=0;i<12;i++) spawnSpark(x+rand(-16,16),y+rand(-30,30),dir*rand(1,5)+rand(-2,2),rand(-4,2),rand(12,22),'#9fe9ff',rand(1.5,3));
  G.rings.push({x,y,r:10,max:70,life:16,maxLife:16,color:'#8fe7ff',w:3});
}
function spawnHit(x,y,power,superAtk){
  const n=superAtk?46:Math.floor(18*power);
  for(let i=0;i<n;i++){
    const a=rand(0,TAU), sp=rand(2,superAtk?18:11)*power;
    spawnSpark(x,y,Math.cos(a)*sp,Math.sin(a)*sp,rand(16,42),chance(.4)?'#ffffff':chance(.5)?'#ffe36b':'#ff8a2e',rand(1.5,superAtk?6:4));
  }
  for(let i=0;i<10;i++) G.particles.push({t:'dust',x:x+rand(-25,25),y:y+rand(-10,30),vx:rand(-3,3),vy:rand(-4,-.5),g:.08,life:rand(18,36),max:36,color:'#d8a66a',size:rand(6,16)});
  G.rings.push({x,y,r:superAtk?30:14,max:superAtk?210:110,life:superAtk?28:18,maxLife:superAtk?28:18,color:superAtk?'#fff1b0':'#ffd36b',w:superAtk?7:4});
  if(superAtk){
    G.rings.push({x,y,r:50,max:320,life:34,maxLife:34,color:'#ff7a2e',w:10});
    for(let i=0;i<30;i++) spawnSpark(x+rand(-80,80),y+rand(-80,80),rand(-3,3),rand(-6,1),rand(30,60),'#fff6cf',rand(2,4));
  }
}
function updateEffects(){
  for(let i=G.particles.length-1;i>=0;i--){
    const p=G.particles[i];
    p.x+=p.vx; p.y+=p.vy; p.vy+=p.g; p.vx*=.992;
    p.life--;
    if(p.life<=0) G.particles.splice(i,1);
  }
  for(let i=G.rings.length-1;i>=0;i--){
    const r=G.rings[i]; r.r+=(r.max-r.r)*.16; r.life--;
    if(r.life<=0) G.rings.splice(i,1);
  }
  for(let i=G.texts.length-1;i>=0;i--){
    const t=G.texts[i]; t.y+=t.vy; t.vy*=.98; t.life--;
    if(t.life<=0) G.texts.splice(i,1);
  }
  for(let i=G.after.length-1;i>=0;i--){ G.after[i].life--; if(G.after[i].life<=0) G.after.splice(i,1); }
  const frozen=G.freeze>0;
  G.shake*=frozen?.96:.86; if(G.shake<.15) G.shake=0;
  G.flash*=frozen?.95:.88; if(G.flash<.01) G.flash=0;
  G.hitFlash*=.9;
  if(!frozen){
    G.trauma*=.9; if(G.trauma<.01) G.trauma=0;
    G.camX*=.82; G.camY*=.82;
    G.zoomFocusX+= (800-G.zoomFocusX)*.12; G.zoomFocusY+=(450-G.zoomFocusY)*.12;
  }
  if(G.rush && !frozen){ G.rush.t++; if(G.rush.t>G.rush.max) G.rush=null; }
  if(G.cracks && !frozen){ G.cracks.t++; if(G.cracks.t>G.cracks.max) G.cracks=null; }
  if(!(G.phase==='ko'&&G.koCinema)){ if(!frozen){ G.zoom += (1-G.zoom)*.14; if(Math.abs(G.zoom-1)<.001) G.zoom=1; } }
  if(G.impact){ G.impact.life--; if(G.impact.life<=0) G.impact=null; }
  for(const f of fighters){
    if(f.trail){ for(let i=f.trail.length-1;i>=0;i--){ f.trail[i].life--; if(f.trail[i].life<=0) f.trail.splice(i,1); } }
    if(f.comboT>0){ f.comboT--; if(f.comboT<=0) f.combo=0; }
    if(G.comboT[f.id]>0){ G.comboT[f.id]--; if(G.comboT[f.id]<=0) G.combo[f.id]=0; }
    f.lagHp += (f.hp-f.lagHp)*.07;
    f.flash*=.9;
  }
}

// ---------- update ----------
function updateFighter(f,opp){
  f.anim++;
  if(f.invuln>0) f.invuln--;
  if(f.ko){
    f.koT=(f.koT||0)+1;
    if(!f.onGround){ f.vy+=.85; f.y+=f.vy; f.x+=f.vx; f.vx*=.985; if(f.y>=GROUND){ f.y=GROUND; f.vy=0; f.onGround=true; f.vx*=.8; } }
    return;
  }
  if(G.phase==='intro'||G.phase==='ko'||G.paused){
    if(G.phase==='intro' && f.getupT>0){ f.getupT--; f.state='getup'; return; }
    if(G.phase==='ko' && f.id===G.roundWinner && !f.ko) f.state='win';
    else f.state=f.onGround?'idle':'jump';
    return;
  }
  if(f.landT>0) f.landT--;
  if(f.tauntT>0) f.tauntT--;
  if(f.throwHeld){
    if(f.throwTechT>0){
      f.throwTechT--;
      if(f.id!==0 && G.mode==='vscpu' && chance([.12,.26,.42][G.settings.difficulty]||.2) && tryThrowTech(f)) return;
    }
    f.state='throwheld'; f.vx=0;
    return;
  }
  if(f.state==='down'){
    f.downT--;
    if(f.id!==0 && G.mode==='vscpu' && f.onGround && f.downT<28 && f.downT>10 && chance([.02,.05,.09][G.settings.difficulty]||.05)) tryUkemi(f);
    if(!f.onGround){
      f.vy+=.9; f.y+=f.vy; f.x+=f.vx; f.vx*=.96;
      f.x=boundX(f.x);
      if(f.y>=GROUND){ f.y=GROUND; f.vy=0; f.onGround=true; f.vx*=.7; }
    }
    if(f.downT<=0 && f.onGround){ f.state='getup'; f.getupT=20; }
    return;
  }
  if(f.state==='getup'){
    f.getupT--;
    if(f.getupT<=0) f.state='idle';
    return;
  }
  if(f.state==='dash'){
    f.dashT--;
    f.x=boundX(f.x+f.dashDir*(f.dashKind==='back'?4.0:6.0));
    if(f.dashT<=0) f.state='idle';
    return;
  }
  if(f.state==='throw'||f.state==='commandthrow'||f.state==='airthrow'){
    f.throwT--;
    const opp=fighters[f.throwTarget];
    const isAir=f.state==='airthrow';
    const isCmd=f.state==='commandthrow';
    if(opp){
      const lift=f.throwT>18?Math.min(isAir?225:165,(32-f.throwT)*11):0;
      const side=f.wallThrow?1:(f.throwBack?-1:1);
      opp.x=boundX(f.x+f.facing*96*side); opp.y=f.y-lift; opp.facing=-f.facing;
      if(!f.throwHit && f.throwT<=18){
        const wall=f.wallThrow;
        opp.x=boundX(f.x+f.facing*(wall?140:112)*side);
        opp.y=GROUND;
        f.throwHit=true;
        opp.throwHeld=false; opp.throwTechT=0; opp.state='down'; opp.downT=wall?72:55;
        opp.otgUsed=false; opp.otgCount=0; opp.onGround=false; opp.vy=wall?-9:-7; opp.vx=f.facing*(wall?7:3)*side;
        const dmg=(isCmd?18:(isAir?16:(f.throwBack?15:14)))+(wall?4:0);
        opp.hp=G.mode==='training'?Math.max(1,opp.hp-dmg):Math.max(0,opp.hp-dmg);
        f.meter=Math.min(100,f.meter+10);
        spawnHit(opp.x,opp.y-140,wall?1.4:1.1,wall);
        addText(opp.x,opp.y-250,wall?'WALL THROW':(isCmd?'COMMAND THROW':(isAir?'AIR THROW':'THROW')),wall?'#ff9d2e':'#ffcf6b',wall?27:24,45);
        G.shake=Math.max(G.shake,wall?24:12);
        if(wall){ G.flash=Math.max(G.flash,.35); G.wallFx={side:f.wallSide,t:0}; }
        if(isAir){ f.y=GROUND; f.vy=0; f.onGround=true; f.landT=8; }
        if(opp.hp<=0) koFighter(f,opp);
      }
    }
    if(f.throwT<=0){ f.state='idle'; f.throwTarget=null; }
    return;
  }
  if(f.hitstun>0){
    f.hitstun--; f.state='hit';
    f.x+=f.vx; f.vx*=.88;
    if(!f.onGround){ f.vy+=.9; f.y+=f.vy; if(f.y>=GROUND){ f.y=GROUND; f.vy=0; f.onGround=true; f.hitstun=Math.max(f.hitstun,6); } }
    f.facing = opp.x>=f.x?1:-1;
    return;
  }
  if(f.blockstun>0){ f.blockstun--; f.state=(f.ctrl.crouch||f.state==='crouchblock')?'crouchblock':'block'; f.x+=f.vx; f.vx*=.8; return; }
  if(f.atk){ updateAttack(f,opp); f.facing = opp.x>=f.x?1:-1; return; }
  if(f.state==='taunt'){
    f.vx=0;
    if(f.tauntT<=0) f.state='idle';
    return;
  }

  // control
  if(f.id===0 || (f.id===1 && G.mode==='vs2p')) readHuman(f);
  else { updateAI(f,opp); if(f.atk) return; }

  const c=f.ctrl;
  if(c.jump && f.onGround && !f.jumpLatch){
    f.vy=f.jumpV; f.onGround=false; f.jumpLatch=true; f.state='jump'; f.landT=0; f.airAtkUsed=false;
    spawnDust(f.x,f.y,6); sfxWhoosh();
  }
  if(!c.jump) f.jumpLatch=false;

  let move=(c.right?1:0)-(c.left?1:0);
  if(c.crouch && f.onGround){ move=0; f.state='crouchblock'; }
  else if(c.block && f.onGround){ move=0; f.state='block'; }
  else if(f.onGround){ f.state=move?'walk':'idle'; }

  f.vx=move*(f.onGround?f.speed:f.speed*.8);
  if(!f.onGround){ f.vy+=.9; f.y+=f.vy; if(f.y>=GROUND){ f.y=GROUND; f.vy=0; f.onGround=true; f.state='idle'; f.landT=6; f.airAtkUsed=false; spawnDust(f.x,f.y,8); } }
  f.x+=f.vx;

  f.x=boundX(f.x);
  if(f.onGround && !f.atk){ f.facing=opp.x>=f.x?1:-1; }
  if(Math.abs(f.vx)>.5 && f.onGround) { f.walk+=.2; f.walkAnim+=.18; }
  else { f.walk*=.9; f.walkAnim=0; }

  // push apart
  if(Math.abs(f.x-opp.x)<168 && Math.abs(f.y-opp.y)<140){
    const push=(168-Math.abs(f.x-opp.x))*.5;
    if(f.x<opp.x){ f.x-=push; opp.x+=push; } else { f.x+=push; opp.x-=push; }
    f.x=boundX(f.x); opp.x=boundX(opp.x);
  }
}

const AI_ROUTES={
  p1:['punch','kick','special'],
  p2:['kick','punch','special'],
  p3:['punch','punch','kick','special'],
  p4:['punch','kick','commandthrow']
};

function updateAI(f,opp){
  const ai=f.ai;
  ai.t--;
  if(ai.t>0) return;
  const diff=G.settings.difficulty;
  ai.t=[18,12,8][diff]+Math.floor(rand(0,8));
  const dist=Math.abs(opp.x-f.x);
  f.ctrl.left=false; f.ctrl.right=false; f.ctrl.jump=false; f.ctrl.block=false; f.ctrl.crouch=false;
  if(f.hitstun>0||f.blockstun>0||f.atk||f.ko) return;
  if(G.mode==='training'){
    if(G.training.dummyBlock) f.ctrl.block=true;
    return;
  }
  const toward=opp.x>f.x?1:-1;
  if(opp.state==='down'){
    if(dist>150){ if(toward>0) f.ctrl.right=true; else f.ctrl.left=true; }
    else if(chance(.75)) tryAttack(f, chance(.55)?'punch':'kick');
    return;
  }
  if(opp.atk && opp.atk.frame>opp.atk.startup+opp.atk.active && dist<235 && chance(.55)){
    if(f.meter>=50 && chance(.45)) tryAttack(f,'special');
    else tryAttack(f, chance(.55)?'kick':'punch');
    return;
  }
  if(!opp.onGround && f.onGround && dist<285 && opp.y<GROUND-80){
    if(chance(.55)) tryAttack(f,'kick');
    else if(f.meter>=50 && chance(.45)) tryAttack(f,'special');
    else f.ctrl.block=true;
    return;
  }
  if(opp.hitstun>0 && dist<240 && f.comboT>0){
    const route=AI_ROUTES[f.char.key]||AI_ROUTES.p1;
    let step=route[(f.ai.routeStep||0)%route.length];
    f.ai.routeStep=(f.ai.routeStep||0)+1;
    if(step==='special' && f.meter>=50){ tryAttack(f,'special'); return; }
    if(step==='commandthrow' && dist<200){ if(tryCommandThrow(f,opp)) return; step='kick'; }
    tryAttack(f, step==='punch'?'punch':'kick');
    return;
  }
  if(opp.hitstun<=0) f.ai.routeStep=0;
  if(f.char.key==='p4' && dist<200 && chance(.16)){ if(tryCommandThrow(f,opp)) return; }
  if(f.char.key==='p2' && dist>220 && f.meter>=50 && chance(.14)){ if(tryAttack(f,'special')) return; }
  if(f.char.key==='p3' && f.onGround && chance(.10)){ f.ctrl.jump=true; return; }
  if(opp.ctrl.block && dist<200 && chance(.42)){ tryThrow(f,opp); return; }
  if(!f.onGround || !opp.onGround){
    if(!f.onGround && !opp.onGround && dist<220 && chance(.35)) tryAirThrow(f,opp);
    else if(chance(.45)) tryAttack(f, chance(.5)?'punch':'kick');
    return;
  }
  if(dist>290){
    if(chance(.75)){ if(toward>0) f.ctrl.right=true; else f.ctrl.left=true; }
    if(chance(.08)&&f.onGround) f.ctrl.jump=true;
    if(chance(.12)&&dist>380) tryDash(f,toward);
    return;
  }
  if(dist>165){
    if(chance(.7)){ if(toward>0) f.ctrl.right=true; else f.ctrl.left=true; }
    if(chance(.18)){
      if(chance(.3)){ f.ctrl.crouch=true; tryAttack(f, chance(.5)?'punch':'kick'); }
      else tryAttack(f, chance(.5)?'punch':'kick');
    }
    if(chance(.12)) f.ctrl.block=true;
    return;
  }
  // close range
  const blockChance=[.25,.42,.55][diff], atkChance=[.28,.38,.48][diff], spChance=[.12,.22,.30][diff];
  if(opp.atk && chance(blockChance)){ f.ctrl.block=true; return; }
  if(f.meter>=50 && chance(spChance)){ tryAttack(f,'special'); return; }
  const r=Math.random();
  if(r<atkChance){
    if(chance(.28)) f.ctrl.crouch=true;
    tryAttack(f, chance(.55)?'punch':'kick');
  }
  else if(r<atkChance+.20){ if(chance(.45)) f.ctrl.crouch=true; else f.ctrl.block=true; }
  else if(dist<200 && chance(.06)) tryCommandThrow(f,opp);
  else if(dist<200 && chance(.10)) tryThrow(f,opp);
  else if(r<atkChance+.32){ if(toward>0) f.ctrl.left=true; else f.ctrl.right=true; }
  else if(r<atkChance+.42 && f.onGround) f.ctrl.jump=true;
  else { if(toward>0) f.ctrl.right=true; else f.ctrl.left=true; }
}

function updateFight(){
  if(G.wallFx) G.wallFx.t++;
  const p1=fighters[0], p2=fighters[1];
  if(G.superMove){ updateSuper(); return; }
  if(G.mode==='training'){
    G.phase='fight';
    if(G.announceT>0) G.announceT--;
    updateFighter(p1,p2); updateFighter(p2,p1);
    updateProjectiles();
    return;
  }
  if(G.phase==='intro'){
    G.announceT--;
    if(G.introQuote) G.introQuote.t++;
    updateFighter(p1,p2); updateFighter(p2,p1);
    if(G.announceT<=0){ G.phase='fight'; G.announce='FIGHT!'; G.announceT=55; playVoice('announcer','fight',.8,1.02); }
    return;
  }
  if(G.phase==='fight'){
    G.announceT--;
    if(G.announceT<=0 && G.announce==='FIGHT!') G.announce='';
    updateFighter(p1,p2); updateFighter(p2,p1);
    updateProjectiles();
    if(isFinite(G.timer)&&G.timer>0) G.timer--;
    if(isFinite(G.timer)&&G.timer<=0) timeUp();
    return;
  }
  if(G.phase==='ko'){
    G.announceT--;
    if(G.koCinema) G.koCinema.t++;
    updateFighter(p1,p2); updateFighter(p2,p1);
    if(G.announceT<=0){
      if(G.roundWinner>=0) G.wins[G.roundWinner]++;
      const need=G.settings.rounds;
      if(G.wins[0]>=need||G.wins[1]>=need){
        G.winner=G.wins[0]>=need?0:1; G.phase='over'; G.announce=''; G.announceT=0;
        let kind='versus';
        if(G.mode==='arcade') kind=(G.winner===0?'arcade_win':'arcade_lose');
        G.result={kind,mode:G.mode,winner:G.winner,maxCombo:G.maxCombo,timeElapsed:Math.floor((G.time-G.startedAt)/60)};
        G.screen='results'; G.zoom=1; G.koCinema=null;
        stopMusic();
      } else {
        G.round++; startRound();
      }
    }
    return;
  }
}

function timeUp(){
  if(G.phase!=='fight'||G.mode==='training') return;
  G.phase='ko'; G.announce='TIME UP'; G.announceT=170; playVoice('announcer','timeup',.8);
  G.roundWinner = fighters[0].hp===fighters[1].hp ? -1 : (fighters[0].hp>fighters[1].hp?0:1);
  G.freeze=10; G.shake=16; G.flash=.5;
  sfxKO();
}

function update(){
  G.time++; G.bgT++;
  pollGamepad();
  if(G.screen==='title'){
    if(G.ambient.length<40 && chance(.25)) G.ambient.push({x:rand(0,W),y:rand(300,H),vx:rand(-.4,.4),vy:rand(-.8,-.2),life:rand(60,180),max:180,size:rand(1,3)});
    for(let i=G.ambient.length-1;i>=0;i--){ const a=G.ambient[i]; a.x+=a.vx; a.y+=a.vy; a.life--; if(a.life<=0) G.ambient.splice(i,1); }
    return;
  }
  if(G.screen==='charselect'||G.screen==='stageselect'||G.screen==='options'||G.screen==='howto'||G.screen==='credits'||G.screen==='ending'){
    updateEffects(); return;
  }
  if(G.screen==='results'){ updateEffects(); return; }
  if(G.paused) return;
  if(G.freeze>0){ G.freeze--; updateEffects(); return; }
  if(G.screen==='fight'){ updateFight(); updateEffects(); }
}

// ---------- rendering: background ----------
const city=[];
(function(){
  let x=-40;
  while(x<W+80){
    const w=rand(35,95), h=rand(60,170);
    city.push({x,w,h,win:Math.floor(rand(1,5)),c:chance(.5)?'#160b24':'#1d0d29'});
    x+=w+rand(6,18);
  }
})();

function drawStageBackground(){
  const t=G.bgT;
  const def=G.stageDef||STAGES[0];
  const img=IMG[def.image]||IMG.stage;
  const mid=fighters.length?((fighters[0].x+fighters[1].x)/2-800):0;
  const pan=clamp(-mid*.025,-18,18);
  if(img && img.complete && img.width){
    const scale=Math.max(W/img.width,H/img.height);
    const dw=img.width*scale, dh=img.height*scale;
    ctx.drawImage(img,(W-dw)/2+pan,(H-dh)/2,dw,dh);
  } else {
    const g=ctx.createLinearGradient(0,0,0,H);
    g.addColorStop(0,'#1a0b12'); g.addColorStop(.5,'#4a1714'); g.addColorStop(1,'#080306');
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    ctx.fillStyle=def.tint||'rgba(255,90,20,.08)'; ctx.fillRect(0,0,W,H);
  }
  if(def.tint){ ctx.fillStyle=def.tint; ctx.fillRect(0,0,W,H); }

  // sun bloom on the harbor stage
  if(def.key==='harbor'){
    ctx.save(); ctx.globalCompositeOperation='screen';
    const sx=W*.58+pan, sy=H*.48;
    const g=ctx.createRadialGradient(sx,sy,20,sx,sy,360);
    g.addColorStop(0,'rgba(255,245,190,.22)'); g.addColorStop(.4,'rgba(255,170,70,.10)'); g.addColorStop(1,'rgba(255,80,20,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(sx,sy,360,0,TAU); ctx.fill();
    ctx.restore();
  }

  // dark bands for HUD legibility
  let top=ctx.createLinearGradient(0,0,0,310);
  top.addColorStop(0,'rgba(4,1,8,.92)'); top.addColorStop(.45,'rgba(7,2,12,.55)'); top.addColorStop(1,'rgba(7,2,12,0)');
  ctx.fillStyle=top; ctx.fillRect(0,0,W,310);
  let bot=ctx.createLinearGradient(0,H-230,0,H);
  bot.addColorStop(0,'rgba(4,1,8,0)'); bot.addColorStop(.55,'rgba(4,1,8,.62)'); bot.addColorStop(1,'rgba(4,1,8,.95)');
  ctx.fillStyle=bot; ctx.fillRect(0,H-230,W,230);

  // speed lines during action
  if(G.screen==='fight' && G.phase!=='intro'){
    ctx.save(); ctx.globalAlpha=.10; ctx.strokeStyle='#ffe4b0'; ctx.lineWidth=1;
    for(let i=0;i<46;i++){
      const a=i*(TAU/46)+.1, r0=430+Math.sin(i*7+t*.01)*70, r1=1100;
      ctx.beginPath(); ctx.moveTo(800+Math.cos(a)*r0,470+Math.sin(a)*r0*.6); ctx.lineTo(800+Math.cos(a)*r1,470+Math.sin(a)*r1*.6); ctx.stroke();
    }
    ctx.restore();
  }

  // ambient embers
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for(let i=0;i<22;i++){
    const x=(i*181+t*.5)%W, y=360+Math.sin(t*.012+i)*170;
    ctx.fillStyle=`rgba(255,190,90,${.06+.07*Math.sin(t*.03+i)})`;
    ctx.beginPath(); ctx.arc(x,y,1.6,0,TAU); ctx.fill();
  }
  ctx.restore();
}

function drawBackground(){
  if(IMG.stage && IMG.stage.complete){ drawStageBackground(); return; }
  const t=G.bgT;
  // sky
  let g=ctx.createLinearGradient(0,0,0,GROUND);
  g.addColorStop(0,'#150a2b'); g.addColorStop(.26,'#3b103e'); g.addColorStop(.52,'#a52a42');
  g.addColorStop(.72,'#ff6a2e'); g.addColorStop(.86,'#ffb35c'); g.addColorStop(1,'#f7d39a');
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);

  // sun
  const sx=800, sy=540, sr=150;
  ctx.save();
  ctx.globalCompositeOperation='screen';
  const sg=ctx.createRadialGradient(sx,sy,10,sx,sy,sr*2.6);
  sg.addColorStop(0,'rgba(255,250,200,.95)'); sg.addColorStop(.22,'rgba(255,210,100,.55)'); sg.addColorStop(.6,'rgba(255,100,40,.12)'); sg.addColorStop(1,'rgba(255,60,20,0)');
  ctx.fillStyle=sg; ctx.beginPath(); ctx.arc(sx,sy,sr*2.6,0,TAU); ctx.fill();
  ctx.restore();
  ctx.fillStyle='#ffe9a0'; ctx.beginPath(); ctx.arc(sx,sy,sr,0,TAU); ctx.fill();
  ctx.fillStyle='#ffd15a'; ctx.beginPath(); ctx.arc(sx,sy,sr*.92,0,TAU); ctx.fill();
  // sun bands
  ctx.save(); ctx.beginPath(); ctx.arc(sx,sy,sr,0,TAU); ctx.clip();
  for(let i=0;i<7;i++){ ctx.fillStyle=`rgba(255,120,50,${.05+i*.012})`; ctx.fillRect(sx-sr,sy-10+i*22,sr*2,3+i*1.2); }
  ctx.restore();

  // clouds
  drawClouds(t);

  // distant city
  ctx.save(); ctx.translate(0,0);
  for(const b of city){
    ctx.fillStyle=b.c;
    ctx.fillRect(b.x,GROUND-170-b.h,b.w,b.h+40);
    ctx.fillStyle='rgba(255,190,90,.55)';
    for(let r=0;r<b.win;r++) for(let c=0;c<2;c++){
      if((r+c)%3===0) continue;
      ctx.fillRect(b.x+8+c*18,GROUND-160-b.h+r*20,5,7);
    }
  }
  // cranes
  ctx.strokeStyle='#120716'; ctx.lineWidth=5; ctx.lineCap='round';
  for(const cx of [180,420,1110,1320,1510]){
    const cy=GROUND-165, h=rand(120,220);
    ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(cx,cy-h); ctx.lineTo(cx+70,cy-h+26); ctx.moveTo(cx+35,cy-h+13); ctx.lineTo(cx+35,cy-h+80); ctx.stroke();
    ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(cx,cy-h); ctx.lineTo(cx+70,cy-h+90); ctx.moveTo(cx+70,cy-h+26); ctx.lineTo(cx+70,cy-h+90); ctx.stroke();
    ctx.lineWidth=5;
  }
  ctx.restore();

  // water
  const wg=ctx.createLinearGradient(0,GROUND-150,0,GROUND);
  wg.addColorStop(0,'#3a1738'); wg.addColorStop(.55,'#1a0d24'); wg.addColorStop(1,'#08040d');
  ctx.fillStyle=wg; ctx.fillRect(0,GROUND-150,W,150);
  ctx.save(); ctx.globalAlpha=.55;
  for(let i=0;i<26;i++){
    const yy=GROUND-145+i*5.5;
    const ww=180+Math.sin(t*.01+i)*90;
    ctx.fillStyle=i%3===0?'rgba(255,170,80,.35)':'rgba(255,90,50,.15)';
    ctx.fillRect(sx-ww/2+Math.sin(t*.008+i)*30,yy,ww,1.5);
  }
  ctx.restore();

  // rooftop
  const fg=ctx.createLinearGradient(0,GROUND-10,0,H);
  fg.addColorStop(0,'#1b0d1a'); fg.addColorStop(.5,'#0d060f'); fg.addColorStop(1,'#050207');
  ctx.fillStyle=fg; ctx.fillRect(0,GROUND-10,W,H-GROUND+10);
  ctx.strokeStyle='rgba(255,150,70,.12)'; ctx.lineWidth=2;
  for(let i=0;i<9;i++){ ctx.beginPath(); ctx.moveTo(800+(i-4)*60,GROUND-10); ctx.lineTo(800+(i-4)*260,H); ctx.stroke(); }
  ctx.strokeStyle='rgba(255,170,90,.16)'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(0,GROUND+30); ctx.lineTo(W,GROUND+30); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0,GROUND+105); ctx.lineTo(W,GROUND+105); ctx.stroke();

  // midground dock props
  drawContainer(120,GROUND-16,230,120,'#1f3540','#4f7d83');
  drawContainer(1230,GROUND-16,250,130,'#3a1b28','#8c3f45');
  drawDockRailing();
  drawLamp(86,GROUND-10); drawLamp(1514,GROUND-10);

  // barrels / crates
  drawBarrel(140,GROUND+55,.9); drawBarrel(1480,GROUND+45,1.1);
  drawBarrel(350,GROUND+18,.72); drawBarrel(1250,GROUND+24,.78);
  drawCrate(260,GROUND+65,.8); drawCrate(1300,GROUND+80,.9);

  // ambient embers
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for(let i=0;i<18;i++){
    const x=(i*193+t*.4)%W, y=300+Math.sin(t*.01+i)*140;
    ctx.fillStyle=`rgba(255,180,80,${.08+.08*Math.sin(t*.03+i)})`;
    ctx.beginPath(); ctx.arc(x,y,1.5,0,TAU); ctx.fill();
  }
  ctx.restore();

  // speed lines during action
  if(G.screen==='fight' && G.phase!=='intro'){
    ctx.save(); ctx.globalAlpha=.12; ctx.strokeStyle='#ffe4b0'; ctx.lineWidth=1;
    for(let i=0;i<50;i++){
      const a=i*(TAU/50)+.1, r0=420+Math.sin(i*7+t*.01)*80, r1=1100;
      ctx.beginPath(); ctx.moveTo(800+Math.cos(a)*r0,470+Math.sin(a)*r0*.6); ctx.lineTo(800+Math.cos(a)*r1,470+Math.sin(a)*r1*.6); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawClouds(t){
  const clouds=[
    {x:80,y:150,w:420,h:90,a:.55,c:'#2b0e2e'},
    {x:520,y:110,w:350,h:70,a:.35,c:'#44132f'},
    {x:950,y:170,w:480,h:110,a:.45,c:'#2a0c2a'},
    {x:1260,y:100,w:380,h:80,a:.32,c:'#3c112c'},
    {x:300,y:270,w:520,h:90,a:.28,c:'#5a1b32'},
  ];
  for(const c of clouds){
    const ox=Math.sin(t*.0015+c.x)*40;
    ctx.save(); ctx.globalAlpha=c.a; ctx.fillStyle=c.c;
    ctx.beginPath();
    ctx.ellipse(c.x+ox,c.y,c.w*.5,c.h*.5,0,0,TAU);
    ctx.ellipse(c.x+c.w*.22+ox,c.y-c.h*.35,c.w*.3,c.h*.55,0,0,TAU);
    ctx.ellipse(c.x-c.w*.26+ox,c.y+c.h*.06,c.w*.28,c.h*.38,0,0,TAU);
    ctx.fill();
    ctx.globalAlpha=c.a*.5; ctx.fillStyle='#ff8a4a';
    ctx.beginPath(); ctx.ellipse(c.x+ox,c.y+c.h*.32,c.w*.42,c.h*.12,0,0,TAU); ctx.fill();
    ctx.restore();
  }
}
function drawBarrel(x,y,s){
  ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
  ctx.fillStyle='#3a1520'; ctx.strokeStyle='#160710'; ctx.lineWidth=5;
  ctx.beginPath(); ctx.ellipse(0,0,34,10,0,0,TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#5b2026'; ctx.beginPath(); ctx.rect(-32,-55,64,55); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#2a0c14'; ctx.beginPath(); ctx.ellipse(0,-55,32,10,0,0,TAU); ctx.fill(); ctx.stroke();
  ctx.strokeStyle='#b56a3a'; ctx.lineWidth=3;
  for(const yy of [-42,-18]){ ctx.beginPath(); ctx.ellipse(0,yy,33,9,0,0,TAU); ctx.stroke(); }
  ctx.restore();
}
function drawCrate(x,y,s){
  ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
  ctx.fillStyle='#2a1720'; ctx.strokeStyle='#0d050a'; ctx.lineWidth=5;
  ctx.beginPath(); ctx.rect(-38,-45,76,45); ctx.fill(); ctx.stroke();
  ctx.strokeStyle='#6b3a2a'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(-38,-45); ctx.lineTo(38,0); ctx.moveTo(38,-45); ctx.lineTo(-38,0); ctx.stroke();
  ctx.restore();
}
function drawContainer(x,y,w,h,c1,c2){
  ctx.save();
  ctx.fillStyle=c1; ctx.strokeStyle='#0a0509'; ctx.lineWidth=6;
  ctx.beginPath(); ctx.rect(x,y-h,w,h); ctx.fill(); ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,.08)'; ctx.lineWidth=3;
  for(let i=10;i<w;i+=22){ ctx.beginPath(); ctx.moveTo(x+i,y-h+6); ctx.lineTo(x+i,y-6); ctx.stroke(); }
  ctx.fillStyle=c2; ctx.fillRect(x+4,y-h+5,w-8,6);
  ctx.fillStyle='rgba(0,0,0,.3)'; ctx.fillRect(x,y-18,w,18);
  ctx.strokeStyle='rgba(255,160,80,.25)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(x,y-h); ctx.lineTo(x+w,y-h); ctx.stroke();
  ctx.restore();
}
function drawDockRailing(){
  ctx.save();
  ctx.strokeStyle='rgba(10,5,9,.95)'; ctx.lineWidth=7; ctx.lineCap='round';
  for(let x=0;x<=W;x+=92){
    ctx.beginPath(); ctx.moveTo(x,GROUND-2); ctx.lineTo(x,GROUND-112); ctx.stroke();
    ctx.strokeStyle='rgba(255,150,70,.22)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(x+3,GROUND-8); ctx.lineTo(x+3,GROUND-108); ctx.stroke();
    ctx.strokeStyle='rgba(10,5,9,.95)'; ctx.lineWidth=7;
  }
  ctx.strokeStyle='rgba(10,5,9,.95)'; ctx.lineWidth=9;
  for(const dy of [-104,-62,-18]){ ctx.beginPath(); ctx.moveTo(0,GROUND+dy); ctx.lineTo(W,GROUND+dy); ctx.stroke(); }
  ctx.strokeStyle='rgba(255,160,80,.28)'; ctx.lineWidth=2;
  for(const dy of [-108,-66,-22]){ ctx.beginPath(); ctx.moveTo(0,GROUND+dy); ctx.lineTo(W,GROUND+dy); ctx.stroke(); }
  ctx.restore();
}
function drawLamp(x,y){
  ctx.save();
  ctx.strokeStyle='#09050a'; ctx.lineWidth=7;
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y-210); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x,y-210); ctx.lineTo(x+30,y-232); ctx.stroke();
  const g=ctx.createRadialGradient(x+34,y-236,4,x+34,y-236,70);
  g.addColorStop(0,'rgba(255,230,160,.55)'); g.addColorStop(.35,'rgba(255,150,60,.22)'); g.addColorStop(1,'rgba(255,90,20,0)');
  ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x+34,y-236,70,0,TAU); ctx.fill();
  ctx.fillStyle='#ffd98a'; ctx.beginPath(); ctx.arc(x+34,y-236,7,0,TAU); ctx.fill();
  ctx.restore();
}
function drawFence(x,y,w,h){
  ctx.save(); ctx.translate(x,y);
  ctx.strokeStyle='rgba(20,10,20,.9)'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,-h); ctx.moveTo(w,0); ctx.lineTo(w,-h); ctx.stroke();
  ctx.strokeStyle='rgba(120,80,70,.35)'; ctx.lineWidth=1;
  for(let i=0;i<w;i+=18){ ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i+18,-h); ctx.moveTo(i+18,0); ctx.lineTo(i,-h); ctx.stroke(); }
  ctx.strokeStyle='rgba(20,10,20,.8)'; ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(0,-h); ctx.lineTo(w,-h); ctx.stroke();
  ctx.restore();
}

// ---------- rendering: fighters ----------
const C1={outline:'#1a0710',skin:'#f3b57e',skinDark:'#c98256',hair:'#ffd447',hairDark:'#c9861b',jacket:'#f1e7d2',jacketDark:'#c9b59a',pants:'#27202b',pantsDark:'#17121b',trim:'#e33b2e',scarf:'#e5342a',scarfDark:'#8d120f',shoe:'#221722',glove:'#e33b2e'};
const C2={outline:'#0f0612',skin:'#d99a68',skinDark:'#a86a45',hair:'#171322',hairDark:'#09060f',jacket:'#1a172c',jacketDark:'#0e0b18',pants:'#14101d',pantsDark:'#0b0811',trim:'#8b2bd6',scarf:'#7b22b8',scarfDark:'#3a0b58',shoe:'#0e0a14',glove:'#2b143d'};

function computePose(f){
  let hip={x:0,y:-96}, chest={x:0,y:-188}, neck={x:0,y:-210}, head={x:0,y:-242};
  let fs={x:18,y:-182}, bs={x:-16,y:-182};
  let fe={x:42,y:-166}, fh={x:54,y:-156}, be={x:-28,y:-170}, bh={x:-38,y:-158};
  let fk={x:34,y:-54}, ff={x:54,y:0}, bk={x:-34,y:-54}, bf={x:-58,y:0};
  let lean=0, crouch=0, scarfWave=Math.sin(f.anim*.09)*12;
  const s=f.state;

  if(s==='idle'){
    const b=Math.sin(f.anim*.07)*1.8;
    hip.y+=b; chest.y+=b; neck.y+=b; head.y+=b;
    fh.y+=b; bh.y+=b;
    fh.x=54+Math.sin(f.anim*.045)*2.5; bh.x=-38-Math.sin(f.anim*.045)*2;
    lean=2;
  } else if(s==='walk'){
    const sw=Math.sin(f.walk);
    fk.x=34+sw*24; ff.x=54+sw*30; fk.y=-54+Math.abs(sw)*4;
    bk.x=-34-sw*24; bf.x=-58-sw*30; bk.y=-54+Math.abs(sw)*4;
    chest.x=5; head.x=2; lean=4;
    fh.x=56+Math.sin(f.walk)*3; bh.x=-40-Math.sin(f.walk)*3;
  } else if(s==='jump'){
    fk={x:44,y:-88}; ff={x:58,y:-60}; bk={x:-46,y:-82}; bf={x:-62,y:-54};
    fe={x:42,y:-176}; fh={x:54,y:-200}; be={x:-30,y:-178}; bh={x:-40,y:-200};
    lean=4;
  } else if(s==='block'){
    crouch=15;
    hip.y+=crouch; chest.y+=crouch; neck.y+=crouch; head.y+=crouch;
    fk.y+=9; bk.y+=9;
    fe={x:30,y:-170+crouch}; fh={x:38,y:-158+crouch};
    be={x:8,y:-180+crouch}; bh={x:22,y:-168+crouch};
    lean=-5;
  } else if(s==='hit'){
    lean=-18; head.x=-9; chest.x=-7;
    fh={x:74,y:-198}; fe={x:54,y:-176};
    bh={x:-68,y:-190}; be={x:-44,y:-170};
    fk.x=24; ff.x=36; bk.x=-46; bf.x=-62;
  } else if(s==='win'){
    fe={x:34,y:-210}; fh={x:28,y:-252}; be={x:-30,y:-210}; bh={x:-26,y:-252};
    lean=-2;
  } else if(s==='attack' && f.atk){
    const a=f.atk;
    const ph=a.frame<=a.startup?0:a.frame<=a.startup+a.active?1:2;
    const k=ph===2?clamp((a.frame-a.startup-a.active)/a.recovery,0,1):0;
    if(a.type==='punch'){
      if(ph===0){ fh={x:22,y:-174}; fe={x:34,y:-178}; lean=-8; }
      else if(ph===1){ fh={x:132,y:-182}; fe={x:78,y:-184}; lean=12; chest.x=9; fk.x=48; ff.x=68; }
      else { const kk=easeOut(k); fh={x:132-(74*kk),y:-182}; fe={x:78-(34*kk),y:-184}; lean=12*(1-kk); chest.x=9*(1-kk); }
    } else if(a.type==='kick'){
      if(ph===0){ fk={x:42,y:-104}; ff={x:58,y:-84}; lean=-5; fh={x:42,y:-166}; bh={x:-46,y:-164}; }
      else if(ph===1){ fk={x:94,y:-132}; ff={x:182,y:-142}; lean=-16; chest.x=-8; fh={x:68,y:-198}; bh={x:-62,y:-184}; bk={x:-30,y:-54}; bf={x:-48,y:0}; }
      else { const kk=easeOut(k); fk={x:94-(46*kk),y:-132+(78*kk)}; ff={x:182-(104*kk),y:-142+(142*kk)}; lean=-16*(1-kk); chest.x=-8*(1-kk); fh={x:68-(24*kk),y:-198+(42*kk)}; bh={x:-62+(14*kk),y:-184+(26*kk)}; }
    } else if(a.type==='special'){
      if(ph===0){ crouch=12; fh={x:14,y:-166}; fe={x:26,y:-176}; lean=-12; fk.y+=7; bk.y+=7; }
      else if(ph===1){ fh={x:206,y:-196}; fe={x:104,y:-194}; lean=22; chest.x=16; fk={x:58,y:-62}; ff={x:86,y:0}; bk={x:-54,y:-56}; bf={x:-88,y:0}; }
      else { const kk=easeOut(k); fh={x:206-(116*kk),y:-196}; fe={x:104-(54*kk),y:-194}; lean=22*(1-kk); chest.x=16*(1-kk); }
    }
  }

  // apply lean to upper body
  chest.x+=lean; neck.x+=lean; head.x+=lean;
  fs.x+=lean; bs.x+=lean; fe.x+=lean; fh.x+=lean; be.x+=lean; bh.x+=lean;
  hip.y+=crouch; chest.y+=crouch; neck.y+=crouch; head.y+=crouch;
  fk.y+=crouch*.45; ff.y+=crouch*.45; bk.y+=crouch*.45; bf.y+=crouch*.45;

  return {hip,chest,neck,head,fs,bs,fe,fh,be,bh,fk,ff,bk,bf,lean,crouch,scarfWave};
}

function strokeLimb(a,b,c,color,width,outline){
  ctx.lineCap='round'; ctx.lineJoin='round';
  ctx.strokeStyle=outline; ctx.lineWidth=width+7;
  ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.lineTo(c.x,c.y); ctx.stroke();
  ctx.strokeStyle=color; ctx.lineWidth=width;
  ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.lineTo(c.x,c.y); ctx.stroke();
}
function drawHand(x,y,r,color,outline){
  ctx.beginPath(); ctx.arc(x,y,r,0,TAU);
  ctx.fillStyle=color; ctx.fill();
  ctx.strokeStyle=outline; ctx.lineWidth=5; ctx.stroke();
}
function drawShoe(x,y,color,outline,dir=1){
  ctx.save(); ctx.translate(x,y); ctx.rotate(dir*.08);
  ctx.beginPath(); ctx.ellipse(5,-2,21,9,0,0,TAU);
  ctx.fillStyle=color; ctx.fill(); ctx.strokeStyle=outline; ctx.lineWidth=5; ctx.stroke();
  ctx.restore();
}

function spriteFrame(f){
  const who=f.char.key;
  let pose='idle', key=`${who}_idle`;
  if(f.ko){
    pose='ko';
    const kt=f.koT||0;
    key=`${who}_ko${kt<10?1:(kt<22?2:(kt<34?3:4))}`;
  } else if(f.state==='hit'){
    pose='hit'; key=`${who}_hit${f.hitstun>9?1:2}`;
  } else if(f.state==='attack' && f.atk){
    const a=f.atk;
    const idx=(()=>{
      if(a.frame<=a.startup) return a.frame<=Math.ceil(a.startup/2)?1:2;
      if(a.frame<=a.startup+a.active) return 3;
      return 4;
    })();
    if(a.type==='special'){
      if(a.air){ pose='airspecial'; key=`${who}_airspecial${a.frame<=a.startup?1:2}`; }
      else { pose='special'; key=`${who}_special${a.frame<=a.startup?1:2}`; }
    }
    else if(a.crouch){ pose=a.type==='kick'?'crouchkick':'crouchpunch'; key=`${who}_${pose}${a.frame<=a.startup?1:2}`; }
    else if(a.air){ pose=a.type==='kick'?'airkick':'airpunch'; key=`${who}_${pose}${idx}`; }
    else { pose=a.type==='kick'?'kick':'punch'; key=`${who}_${pose}${idx}`; }
  } else if(f.state==='down'){
    pose='down'; key=`${who}_down${f.onGround?2:1}`;
  } else if(f.state==='dash'){
    pose=f.dashKind==='back'?'backdash':'dash';
    const di=f.dashKind==='back'?Math.min(2,Math.max(1,Math.ceil(f.dashT/7))):Math.min(4,Math.max(1,Math.ceil(f.dashT/4)));
    key=`${who}_${pose}${di}`;
  } else if(f.state==='throw'||f.state==='commandthrow'||f.state==='airthrow'){
    const ti=clamp(5-Math.ceil(f.throwT/8),1,4);
    if(f.wallThrow && f.state!=='airthrow'){ pose='wallthrow'; key=`${who}_wallthrow${f.wallSide}${ti}`; }
    else if(f.state==='commandthrow'){ pose='commandthrow'; key=`${who}_commandthrow${ti}`; }
    else if(f.state==='airthrow'){ pose='airthrow'; key=`${who}_airthrow${ti}`; }
    else if(f.throwBack){ pose='backthrow'; key=`${who}_backthrow${ti}`; }
    else { pose='throw'; key=`${who}_throw${ti}`; }
  } else if(f.state==='throwheld'){
    pose='hit'; key=`${who}_hit1`;
  } else if(f.state==='jump'){
    pose='jump';
    const ji=f.vy<-7?1:(f.vy<0?2:(f.vy<8?3:4));
    key=`${who}_jump${ji}`;
  } else if(f.landT>0 && f.onGround){
    pose='jump'; key=`${who}_jump4`;
  } else if(f.state==='block'){
    pose='block'; key=`${who}_block${f.blockstun>0?2:1}`;
  } else if(f.state==='crouchblock'){
    pose='crouchblock'; key=`${who}_crouchblock${f.blockstun>0?2:1}`;
  } else if(f.state==='getup'){
    pose='getup'; key=`${who}_getup${f.getupT>14?1:2}`;
  } else if(f.state==='taunt'){
    pose='taunt'; key=`${who}_taunt${f.tauntT>28?1:2}`;
  } else if(f.state==='win'){
    pose='win'; key=`${who}_win${Math.floor(f.anim/32)%2+1}`;
  } else if(f.state==='walk'){
    pose='walk';
    const wi=((Math.floor(f.walkAnim||0)%4)+4)%4;
    key=`${who}_walk${wi+1}`;
  }
  return {key,pose,animFrame:!!(IMG[key]&&IMG[key].complete)};
}

function drawFighterSprite(f,ghost=false,alpha=1){
  const who=f.char.key;
  const {key,pose,animFrame}=spriteFrame(f);
  let img=IMG[key] || IMG[`${who}_${pose}`] || IMG[`${who}_idle`];
  if(!img || !img.complete) return;

  // shadow
  if(!ghost){
    ctx.save(); ctx.translate(f.x,f.y+6); ctx.scale(1,.3);
    const sw=120*(SPRITE_SCALE[who]||1);
    const sg=ctx.createRadialGradient(0,0,10,0,0,sw);
    sg.addColorStop(0,'rgba(0,0,0,.62)'); sg.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=sg; ctx.beginPath(); ctx.arc(0,0,sw,0,TAU); ctx.fill(); ctx.restore();
  }

  let bob=0, rot=0, sx=1, sy=1, lx=0, ly=0;
  if(f.ko){
    if(!animFrame){ rot=-1.15; lx=30; ly=-4; sx=.96; sy=.96; }
  } else if(f.state==='idle'){
    bob=Math.sin(f.anim*.07)*2.6;
    sy=1+Math.sin(f.anim*.07)*.006;
  } else if(f.state==='walk'){
    if(animFrame){ bob=Math.abs(Math.sin(f.walk))*1.5; rot=Math.sin(f.walk)*.008; }
    else { bob=Math.abs(Math.sin(f.walk))*4; rot=Math.sin(f.walk)*.022; sx=1.006; sy=.994; }
  } else if(f.state==='jump'){
    if(!animFrame){ rot=clamp(f.vy*.012,-.1,.1); sx=.98; sy=1.02; }
  } else if(f.state==='block'){
    if(!animFrame){ bob=8; sx=.95; sy=.95; rot=-.02; }
  } else if(f.state==='hit'){
    if(animFrame){ lx=-3; rot=-.04+Math.sin(f.hitstun*.7)*.02; sx=.995; }
    else { lx=-8; rot=-.1+Math.sin(f.hitstun*.7)*.03; sx=.97; }
  } else if(f.state==='attack' && f.atk){
    const a=f.atk;
    const ph=a.frame<=a.startup?0:a.frame<=a.startup+a.active?1:2;
    if(a.air){
      lx=0; rot=0; sx=1; sy=1;
    } else if(a.type==='kick'){
      if(animFrame){ lx=ph===1?4:2; rot=ph===1?-.03:0; sx=1.01; sy=1; }
      else { lx=ph===1?14:6; rot=ph===1?-.07:0; sx=1.03; sy=1.01; }
    } else if(a.type==='special'){
      if(animFrame){ lx=ph===1?5:3; sx=1.02; sy=1; rot=.01; }
      else { lx=ph===1?24:8; sx=1.07; sy=1.03; rot=.02; }
    } else {
      if(animFrame){ lx=ph===1?4:2; sx=1.01; sy=1; rot=.01; }
      else { lx=ph===1?14:7; sx=1.035; sy=1.005; rot=.025; }
    }
    if(!animFrame && ph===2){ const k=clamp((a.frame-a.startup-a.active)/a.recovery,0,1); lx*= (1-k); sx=1+(sx-1)*(1-k); }
  } else if(f.state==='win'){
    bob=Math.sin(f.anim*.08)*(animFrame?1.5:3); sy=animFrame?1:1.01;
  } else if(f.state==='taunt'){
    bob=Math.sin(f.anim*.15)*2.5;
  }

  const scl=SPRITE_SCALE[who]||1;
  const drawW=430*scl, drawH=430*scl;
  ctx.save();
  ctx.globalAlpha=alpha*(ghost?.45:1);
  ctx.translate(f.x+lx, f.y+6+bob+ly);
  if(f.ko) ctx.translate(30,0);
  const artFacing=(f.wallThrow && f.state!=='airthrow')?1:f.facing;
  ctx.scale(artFacing,1);
  if(rot) ctx.rotate(rot);
  ctx.scale(sx,sy);

  // attack smear behind
  if(!ghost && f.state==='attack' && f.atk){
    const a=f.atk;
    if(!animFrame && a.type==='special'){ ctx.globalAlpha=.18; ctx.drawImage(img,-drawW/2-30,-drawH+8,drawW,drawH); ctx.globalAlpha=1; }
    else if(a.frame>a.startup && a.frame<=a.startup+a.active){ ctx.globalAlpha=animFrame?.06:.13; ctx.drawImage(img,-drawW/2-14,-drawH+8,drawW,drawH); ctx.globalAlpha=1; }
  }

  ctx.drawImage(img,-drawW/2,-drawH+8,drawW,drawH);

  // block shield
  if(!ghost && f.state==='block'){
    ctx.globalAlpha=.65;
    ctx.strokeStyle='#8fe7ff'; ctx.lineWidth=4;
    ctx.beginPath(); ctx.ellipse(78*scl,-205*scl,44*scl,105*scl,-.18,-1.25,1.25); ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.7)'; ctx.lineWidth=1.5; ctx.stroke();
    ctx.globalAlpha=1;
  }

  ctx.restore();

  // special aura at the fist
  if(!ghost && f.state==='attack' && f.atk && f.atk.type==='special' && f.atk.frame>f.atk.startup){
    const fx=f.x+f.facing*175*scl, fy=f.y-190*scl;
    const g=ctx.createRadialGradient(fx,fy,4,fx,fy,90);
    g.addColorStop(0,'rgba(255,255,240,.9)');
    g.addColorStop(.4,f.char.color+'88');
    g.addColorStop(1,'rgba(255,80,20,0)');
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.fillStyle=g; ctx.beginPath(); ctx.arc(fx,fy,90,0,TAU); ctx.fill(); ctx.restore();
  }
}

function drawFighter(f,ghost=false,alpha=1){
  const idleImg=IMG[`${f.char.key}_idle`];
  if(idleImg && idleImg.complete){
    drawFighterSprite(f,ghost,alpha); return;
  }
  const p=computePose(f);
  const C=f.char.key==='p2'?C2:C1;
  ctx.save();
  ctx.globalAlpha=alpha;
  // shadow
  if(!ghost){
    ctx.save(); ctx.translate(f.x,f.y+4); ctx.scale(1,.32);
    const sg=ctx.createRadialGradient(0,0,10,0,0,80);
    sg.addColorStop(0,'rgba(0,0,0,.55)'); sg.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=sg; ctx.beginPath(); ctx.arc(0,0,80,0,TAU); ctx.fill(); ctx.restore();
  }
  ctx.translate(f.x,f.y);
  if(f.ko){
    ctx.translate(20,0); ctx.rotate(-1.25);
  }
  ctx.scale(f.facing*CHAR_SCALE,CHAR_SCALE);

  // aura / super
  if(!ghost && f.atk && f.atk.type==='special' && f.atk.frame<=f.atk.startup+f.atk.active){
    const g=ctx.createRadialGradient(40,-160,10,40,-160,150);
    g.addColorStop(0,f.id===0?'rgba(255,230,120,.35)':'rgba(255,70,220,.35)');
    g.addColorStop(1,'rgba(255,80,20,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(40,-160,150,0,TAU); ctx.fill();
  }

  // scarf / coat tails behind
  if(f.id===0) drawScarf(p,C);
  else drawCoatTails(p,C,f);

  // back leg / arm
  strokeLimb(p.hip,p.bk,p.bf,C.pantsDark,14,C.outline);
  drawShoe(p.bf.x,p.bf.y,C.shoe,C.outline,-1);
  strokeLimb(p.bs,p.be,p.bh,C.jacketDark,10,C.outline);
  drawHand(p.bh.x,p.bh.y,9,C.skinDark,C.outline);

  // torso
  drawTorso(p,C,f);

  // front leg / arm
  strokeLimb(p.hip,p.fk,p.ff,C.pants,16,C.outline);
  drawShoe(p.ff.x,p.ff.y,C.shoe,C.outline,1);
  strokeLimb(p.fs,p.fe,p.fh,C.jacket,12,C.outline);
  drawHand(p.fh.x,p.fh.y,10,f.id===0?C.skin:C.glove,C.outline);
  if(f.id===0){
    ctx.strokeStyle=C.trim; ctx.lineWidth=4;
    ctx.beginPath(); ctx.arc(p.fh.x,p.fh.y,10,0,TAU); ctx.stroke();
  }

  // head
  drawHead(p,C,f,ghost);

  ctx.restore();
}

function drawTorso(p,C,f){
  const sL={x:p.chest.x-34,y:p.chest.y-8}, sR={x:p.chest.x+34,y:p.chest.y-6};
  const wL={x:p.hip.x-22,y:p.hip.y+8}, wR={x:p.hip.x+23,y:p.hip.y+8};
  const torsoPath=()=>{
    ctx.beginPath();
    ctx.moveTo(wL.x,wL.y);
    ctx.quadraticCurveTo(sL.x-4,sL.y+34,sL.x,sL.y+4);
    ctx.quadraticCurveTo(p.chest.x-14,p.chest.y-18,p.neck.x-13,p.neck.y+6);
    ctx.lineTo(p.neck.x+17,p.neck.y+6);
    ctx.quadraticCurveTo(p.chest.x+18,p.chest.y-14,sR.x,sR.y+4);
    ctx.quadraticCurveTo(wR.x+4,wR.y-24,wR.x,wR.y);
    ctx.closePath();
  };
  // jacket body
  torsoPath();
  ctx.fillStyle=C.jacket; ctx.fill();
  ctx.strokeStyle=C.outline; ctx.lineWidth=6; ctx.stroke();

  // shadow on the far side
  ctx.save(); torsoPath(); ctx.clip();
  ctx.fillStyle='rgba(0,0,0,.18)';
  ctx.beginPath(); ctx.moveTo(wL.x-4,wL.y-6); ctx.lineTo(p.chest.x-8,p.chest.y-22); ctx.lineTo(p.chest.x-2,p.neck.y+18); ctx.lineTo(p.hip.x-4,wL.y); ctx.closePath(); ctx.fill();
  // highlight
  ctx.fillStyle='rgba(255,255,255,.14)';
  ctx.beginPath(); ctx.moveTo(p.chest.x+8,p.chest.y-20); ctx.lineTo(sR.x-4,sR.y+8); ctx.lineTo(wR.x-4,wR.y-6); ctx.lineTo(p.hip.x+2,p.hip.y-18); ctx.closePath(); ctx.fill();
  ctx.restore();

  // high collar
  ctx.beginPath();
  ctx.moveTo(p.neck.x-16,p.neck.y+10);
  ctx.lineTo(p.neck.x-24,p.chest.y-24);
  ctx.lineTo(p.neck.x-4,p.chest.y-28);
  ctx.lineTo(p.neck.x+2,p.neck.y+10);
  ctx.closePath();
  ctx.fillStyle=f.id===0?'#f7efdc':C.jacketDark; ctx.fill();
  ctx.strokeStyle=C.outline; ctx.lineWidth=4; ctx.stroke();
  ctx.strokeStyle=C.trim; ctx.lineWidth=3; ctx.stroke();

  // inner shirt V
  ctx.beginPath();
  ctx.moveTo(p.neck.x-8,p.neck.y+10);
  ctx.lineTo(p.chest.x+2,p.chest.y+8);
  ctx.lineTo(p.hip.x+2,p.hip.y-4);
  ctx.lineTo(p.hip.x-8,p.hip.y-12);
  ctx.closePath();
  ctx.fillStyle=f.id===0?'#2a111b':'#08050c'; ctx.fill();

  // lapels
  ctx.beginPath();
  ctx.moveTo(p.neck.x-14,p.neck.y+8);
  ctx.lineTo(p.chest.x+6,p.chest.y+16);
  ctx.lineTo(p.hip.x-2,p.hip.y-2);
  ctx.lineTo(p.chest.x-18,p.chest.y-6);
  ctx.closePath();
  ctx.fillStyle=f.id===0?'#fbf4e3':C.jacketDark; ctx.fill();
  ctx.strokeStyle=C.outline; ctx.lineWidth=4; ctx.stroke();
  ctx.strokeStyle=C.trim; ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(p.neck.x-18,p.neck.y+10); ctx.lineTo(p.chest.x+4,p.chest.y+14); ctx.stroke();

  // belt + buckle
  ctx.fillStyle='#120a12'; ctx.fillRect(p.hip.x-24,p.hip.y-2,48,12);
  ctx.strokeStyle=C.outline; ctx.lineWidth=4; ctx.strokeRect(p.hip.x-24,p.hip.y-2,48,12);
  ctx.fillStyle='#d8a54c'; ctx.fillRect(p.hip.x-6,p.hip.y,12,9);
  ctx.strokeStyle='#3a1606'; ctx.lineWidth=1; ctx.strokeRect(p.hip.x-6,p.hip.y,12,9);

  // buttons
  ctx.fillStyle='#ffcf5a';
  for(let i=0;i<3;i++){ ctx.beginPath(); ctx.arc(p.chest.x+8,p.chest.y+30+i*18,4,0,TAU); ctx.fill(); ctx.strokeStyle='#5a2a08'; ctx.lineWidth=1; ctx.stroke(); }
}

function drawHead(p,C,f,ghost){
  const hx=p.head.x, hy=p.head.y, R=27;
  // neck
  ctx.strokeStyle=C.outline; ctx.lineWidth=22; ctx.beginPath(); ctx.moveTo(p.neck.x,p.neck.y+6); ctx.lineTo(hx,hy+20); ctx.stroke();
  ctx.strokeStyle=C.skinDark; ctx.lineWidth=15; ctx.beginPath(); ctx.moveTo(p.neck.x,p.neck.y+6); ctx.lineTo(hx,hy+20); ctx.stroke();

  // hair back silhouette
  ctx.fillStyle=C.hairDark; ctx.strokeStyle=C.outline; ctx.lineWidth=6;
  ctx.beginPath();
  if(f.id===0){
    ctx.moveTo(hx-27,hy+12); ctx.lineTo(hx-44,hy+2); ctx.lineTo(hx-34,hy-12);
    ctx.lineTo(hx-48,hy-26); ctx.lineTo(hx-28,hy-28); ctx.lineTo(hx-34,hy-48);
    ctx.lineTo(hx-12,hy-42); ctx.lineTo(hx-4,hy-60); ctx.lineTo(hx+10,hy-44);
    ctx.lineTo(hx+28,hy-54); ctx.lineTo(hx+24,hy-32); ctx.lineTo(hx+44,hy-24);
    ctx.lineTo(hx+34,hy-8); ctx.lineTo(hx+38,hy+8); ctx.lineTo(hx+24,hy+16);
    ctx.closePath();
  } else {
    ctx.moveTo(hx-28,hy+16); ctx.lineTo(hx-54,hy+12); ctx.lineTo(hx-46,hy-12);
    ctx.lineTo(hx-64,hy-22); ctx.lineTo(hx-42,hy-38); ctx.lineTo(hx-46,hy-62);
    ctx.lineTo(hx-20,hy-52); ctx.lineTo(hx-10,hy-76); ctx.lineTo(hx+8,hy-56);
    ctx.lineTo(hx+30,hy-68); ctx.lineTo(hx+28,hy-42); ctx.lineTo(hx+50,hy-34);
    ctx.lineTo(hx+38,hy-14); ctx.lineTo(hx+48,hy+6); ctx.lineTo(hx+28,hy+18);
    ctx.closePath();
  }
  ctx.fill(); ctx.stroke();

  // face / jaw
  ctx.beginPath();
  ctx.moveTo(hx-R,hy-4);
  ctx.quadraticCurveTo(hx-R+2,hy+20,hx-6,hy+28);
  ctx.quadraticCurveTo(hx+16,hy+34,hx+28,hy+12);
  ctx.quadraticCurveTo(hx+R,hy-2,hx+R-2,hy-10);
  ctx.quadraticCurveTo(hx+12,hy-34,hx-14,hy-28);
  ctx.closePath();
  ctx.fillStyle=C.skin; ctx.fill();
  ctx.strokeStyle=C.outline; ctx.lineWidth=6; ctx.stroke();
  // ear
  ctx.beginPath(); ctx.ellipse(hx-22,hy+2,7,11,-.2,0,TAU); ctx.fillStyle=C.skin; ctx.fill(); ctx.strokeStyle=C.outline; ctx.lineWidth=4; ctx.stroke();
  ctx.beginPath(); ctx.arc(hx-22,hy+2,3,0,TAU); ctx.strokeStyle=C.skinDark; ctx.lineWidth=2; ctx.stroke();

  // front bangs
  ctx.fillStyle=C.hair; ctx.strokeStyle=C.outline; ctx.lineWidth=5;
  ctx.beginPath();
  if(f.id===0){
    ctx.moveTo(hx-28,hy-13); ctx.lineTo(hx-12,hy-38); ctx.lineTo(hx-2,hy-16);
    ctx.lineTo(hx+12,hy-42); ctx.lineTo(hx+20,hy-15); ctx.lineTo(hx+34,hy-30);
    ctx.lineTo(hx+29,hy-2); ctx.lineTo(hx+14,hy-10); ctx.lineTo(hx+2,hy+2);
    ctx.lineTo(hx-10,hy-2); ctx.lineTo(hx-18,hy-8); ctx.closePath();
  } else {
    ctx.moveTo(hx-30,hy-12); ctx.lineTo(hx-10,hy-42); ctx.lineTo(hx+2,hy-18);
    ctx.lineTo(hx+18,hy-44); ctx.lineTo(hx+25,hy-16); ctx.lineTo(hx+40,hy-34);
    ctx.lineTo(hx+31,hy-2); ctx.lineTo(hx+16,hy-11); ctx.lineTo(hx+2,hy+2);
    ctx.lineTo(hx-12,hy-3); ctx.lineTo(hx-20,hy-9); ctx.closePath();
  }
  ctx.fill(); ctx.stroke();

  // eyes: narrow, fierce 3/4 view
  const eyeY=hy-2;
  const eye=(ex,w,h,rot,iris)=>{
    ctx.beginPath(); ctx.ellipse(ex,eyeY,w,h,rot,0,TAU);
    ctx.fillStyle='#fff8e8'; ctx.fill();
    ctx.strokeStyle=C.outline; ctx.lineWidth=2.4; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ex+w*.18,eyeY,w*.52,h*.82,rot,0,TAU);
    ctx.fillStyle=iris; ctx.fill();
    ctx.beginPath(); ctx.arc(ex+w*.18,eyeY,w*.2,h*.42,0,TAU);
    ctx.fillStyle='#10050b'; ctx.fill();
    ctx.beginPath(); ctx.arc(ex+w*.32,eyeY-h*.28,w*.16,h*.2,0,TAU);
    ctx.fillStyle='rgba(255,255,255,.9)'; ctx.fill();
    // heavy upper lid
    ctx.beginPath(); ctx.moveTo(ex-w,eyeY-h*.15);
    ctx.quadraticCurveTo(ex,eyeY-h*1.25,ex+w,eyeY-h*.1);
    ctx.strokeStyle=C.outline; ctx.lineWidth=4; ctx.lineCap='round'; ctx.stroke();
  };
  eye(hx+20,6.1,4.7,-.05,f.id===0?'#a8641f':'#6b26b0');
  eye(hx+6,4.6,3.9,-.05,f.id===0?'#8c5018':'#571a92');

  // angled brows
  ctx.strokeStyle=C.outline; ctx.lineWidth=4.5; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(hx+12,eyeY-10); ctx.lineTo(hx+28,eyeY-6);
  ctx.moveTo(hx+1,eyeY-9); ctx.lineTo(hx+10,eyeY-11); ctx.stroke();

  // nose
  ctx.strokeStyle=C.skinDark; ctx.lineWidth=2.5;
  ctx.beginPath(); ctx.moveTo(hx+27,hy+2); ctx.lineTo(hx+30,hy+7); ctx.lineTo(hx+25,hy+8); ctx.stroke();
  // mouth
  const open=f.state==='attack'||f.state==='hit'||f.state==='ko';
  ctx.beginPath();
  if(open){ ctx.ellipse(hx+16,hy+16,7.5,4.8,.08,0,TAU); ctx.fillStyle='#360810'; ctx.fill(); ctx.strokeStyle=C.outline; ctx.lineWidth=2.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx+11,hy+13); ctx.lineTo(hx+20,hy+13); ctx.strokeStyle='#f5e7d0'; ctx.lineWidth=2; ctx.stroke();
  } else { ctx.moveTo(hx+12,hy+16); ctx.lineTo(hx+22,hy+14); ctx.strokeStyle=C.outline; ctx.lineWidth=2.5; ctx.stroke(); }
  // jaw shadow + cheek marks
  ctx.strokeStyle='rgba(120,45,35,.35)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(hx+8,hy+10); ctx.lineTo(hx+14,hy+9); ctx.stroke();
  if(f.id===0){ ctx.beginPath(); ctx.moveTo(hx+4,hy+4); ctx.lineTo(hx+10,hy+2); ctx.strokeStyle='rgba(150,65,40,.45)'; ctx.stroke(); }
}

function drawScarf(p,C){
  const n=p.neck, w=p.scarfWave;
  ctx.save();
  ctx.strokeStyle=C.outline; ctx.lineWidth=7; ctx.fillStyle=C.scarf;
  // long main tail, flowing high behind the shoulders
  ctx.beginPath();
  ctx.moveTo(n.x-8,n.y+6);
  ctx.bezierCurveTo(n.x-42,n.y-8+w*.5, n.x-82,n.y-34-w*.5, n.x-126,n.y-16+w);
  ctx.lineTo(n.x-118,n.y+6+w*.8);
  ctx.bezierCurveTo(n.x-80,n.y-10-w*.3, n.x-40,n.y+2, n.x-4,n.y+22);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // short tail, lower
  ctx.fillStyle=C.scarfDark;
  ctx.beginPath();
  ctx.moveTo(n.x-10,n.y+12);
  ctx.bezierCurveTo(n.x-38,n.y+18+w*.3, n.x-74,n.y+16-w*.3, n.x-102,n.y+6+w*.6);
  ctx.lineTo(n.x-94,n.y+26+w*.5);
  ctx.bezierCurveTo(n.x-64,n.y+32, n.x-32,n.y+30, n.x-2,n.y+28);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // fold highlight
  ctx.strokeStyle='rgba(255,160,120,.45)'; ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(n.x-24,n.y+8); ctx.bezierCurveTo(n.x-60,n.y-2+w,n.x-96,n.y-12-w,n.x-124,n.y+0+w); ctx.stroke();
  ctx.restore();
}
function drawCoatTails(p,C,f){
  const w=Math.sin(f.anim*.08)*10;
  ctx.save();
  ctx.fillStyle=C.jacketDark; ctx.strokeStyle=C.outline; ctx.lineWidth=6;
  // long tail
  ctx.beginPath();
  ctx.moveTo(p.hip.x-18,p.hip.y);
  ctx.quadraticCurveTo(-64,p.hip.y+54,-90,p.hip.y+146+w);
  ctx.lineTo(-48,p.hip.y+138+w);
  ctx.lineTo(-12,p.hip.y+30);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // short tail
  ctx.beginPath();
  ctx.moveTo(p.hip.x+10,p.hip.y+4);
  ctx.quadraticCurveTo(46,p.hip.y+54,58,p.hip.y+112-w);
  ctx.lineTo(26,p.hip.y+102-w);
  ctx.lineTo(2,p.hip.y+20);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // purple lining
  ctx.fillStyle=C.trim;
  ctx.beginPath(); ctx.moveTo(-52,p.hip.y+126+w); ctx.lineTo(-20,p.hip.y+32); ctx.lineTo(-36,p.hip.y+38); ctx.lineTo(-68,p.hip.y+120+w); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(32,p.hip.y+94-w); ctx.lineTo(8,p.hip.y+26); ctx.lineTo(-2,p.hip.y+34); ctx.lineTo(18,p.hip.y+88-w); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ---------- HUD ----------
function drawPortrait(img,x,y,w,h,accent,id,showTag=true){
  ctx.save();
  const cut=14;
  ctx.beginPath();
  ctx.moveTo(x+cut,y); ctx.lineTo(x+w-cut,y); ctx.lineTo(x+w,y+cut); ctx.lineTo(x+w,y+h-cut);
  ctx.lineTo(x+w-cut,y+h); ctx.lineTo(x+cut,y+h); ctx.lineTo(x,y+h-cut); ctx.lineTo(x,y+cut); ctx.closePath();
  ctx.fillStyle='#0b0309'; ctx.fill();
  ctx.save(); ctx.clip();
  if(img){ ctx.drawImage(img,x+4,y+4,w-8,h-8); }
  else { ctx.fillStyle=accent; ctx.fillRect(x+4,y+4,w-8,h-8); }
  // scanlines
  ctx.globalAlpha=.35; ctx.fillStyle='#000';
  for(let yy=y;yy<y+h;yy+=3) ctx.fillRect(x,yy,w,1);
  ctx.restore();
  ctx.strokeStyle='#e8b45a'; ctx.lineWidth=4; ctx.stroke();
  ctx.strokeStyle='#3a1406'; ctx.lineWidth=1; ctx.stroke();
  // player tag inside the portrait
  if(showTag){
    ctx.fillStyle=accent; ctx.fillRect(x+6,y+h-28,38,21);
    ctx.strokeStyle='#f3d18a'; ctx.lineWidth=1; ctx.strokeRect(x+6,y+h-28,38,21);
    txt(id===0?'1P':'2P',x+25,y+h-17,13,'#fff6de','center','#1b0510',1,'Impact');
  }
  ctx.restore();
}

function hpPoly(x,y,w,h,right=false){
  const cut=14;
  ctx.beginPath();
  if(!right){
    ctx.moveTo(x+cut,y); ctx.lineTo(x+w,y); ctx.lineTo(x+w-cut,y+h); ctx.lineTo(x,y+h);
  } else {
    ctx.moveTo(x,y); ctx.lineTo(x+w-cut,y); ctx.lineTo(x+w,y+h); ctx.lineTo(x+cut,y+h);
  }
  ctx.closePath();
}

function drawHealth(f,x,right){
  const w=520,h=36,y=80;
  const max=f.maxHp||100;
  const pct=f.hp/max, lagPct=Math.max(pct,f.lagHp/max);
  ctx.save();
  // outer black frame
  hpPoly(x-4,y-4,w+8,h+8,right);
  ctx.fillStyle='#070207'; ctx.fill();
  ctx.strokeStyle='#3a1406'; ctx.lineWidth=2; ctx.stroke();
  hpPoly(x,y,w,h,right);
  ctx.fillStyle='#160610'; ctx.fill();
  ctx.clip();
  // lag
  if(right){
    ctx.fillStyle='rgba(255,235,190,.55)'; ctx.fillRect(x+w-w*lagPct,y,w*lagPct,h);
    const g=ctx.createLinearGradient(x+w-w*pct,y,x+w,y+h);
    g.addColorStop(0,'#b70f18'); g.addColorStop(.35,'#ff4a18'); g.addColorStop(.7,'#ffb01f'); g.addColorStop(1,'#fff06a');
    ctx.fillStyle=g; ctx.fillRect(x+w-w*pct,y,w*pct,h);
  } else {
    ctx.fillStyle='rgba(255,235,190,.55)'; ctx.fillRect(x,y,w*lagPct,h);
    const g=ctx.createLinearGradient(x,y,x+w,y+h);
    g.addColorStop(0,'#fff06a'); g.addColorStop(.35,'#ffb01f'); g.addColorStop(.7,'#ff4a18'); g.addColorStop(1,'#b70f18');
    ctx.fillStyle=g; ctx.fillRect(x,y,w*pct,h);
  }
  // gloss + ticks
  ctx.fillStyle='rgba(255,255,255,.22)'; ctx.fillRect(x,y,w,8);
  ctx.fillStyle='rgba(30,4,10,.32)';
  for(let i=1;i<16;i++) ctx.fillRect(x+i*(w/16),y,2,h);
  ctx.restore();
  hpPoly(x,y,w,h,right);
  ctx.strokeStyle='#ffe2a1'; ctx.lineWidth=5; ctx.stroke();
  ctx.strokeStyle='#7a3c10'; ctx.lineWidth=2; ctx.stroke();
  // end cap ticks
  ctx.strokeStyle='#ffd37b'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(x+14,y+2); ctx.lineTo(x+8,y+h-2); ctx.moveTo(x+w-14,y+2); ctx.lineTo(x+w-8,y+h-2); ctx.stroke();
}

function drawTimer(){
  const cx=800,cy=125,r=82;
  ctx.save();
  ctx.beginPath();
  for(let i=0;i<6;i++){ const a=Math.PI/6+i*TAU/6; const x=cx+Math.cos(a)*r, y=cy+Math.sin(a)*r; i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
  ctx.closePath();
  ctx.fillStyle='#e8b45a'; ctx.fill();
  ctx.beginPath();
  for(let i=0;i<6;i++){ const a=Math.PI/6+i*TAU/6; const x=cx+Math.cos(a)*(r-5), y=cy+Math.sin(a)*(r-5); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
  ctx.closePath();
  ctx.fillStyle='#120511'; ctx.fill();
  ctx.strokeStyle='#3a1406'; ctx.lineWidth=2; ctx.stroke();
  txt('TIME',cx,cy-42,13,'#c39a68','center','#000',0,'Consolas');
  const sec=(!isFinite(G.timer)||G.settings.timer===0)?'∞':String(Math.max(0,Math.ceil(G.timer/60))).padStart(2,'0');
  glowText(sec,cx,cy+2,62,'#fff1c6','rgba(255,160,40,.8)','center');
  txt(G.mode==='training'?'TRAINING':'ROUND '+G.round,cx,cy+45,14,'#ffca67','center','#2a0608',0,'Impact');
  // win pips
  const pips=G.settings.rounds;
  for(let side=0;side<2;side++){
    const px=side?cx+r+26:cx-r-26;
    for(let i=0;i<pips;i++){
      ctx.save(); ctx.translate(px,cy-14+i*20-pips*6); ctx.rotate(Math.PI/4);
      const on=G.wins[side]>i;
      ctx.fillStyle=on?'#ffd36b':'#241018'; ctx.fillRect(-6,-6,12,12);
      ctx.strokeStyle='#f4c169'; ctx.lineWidth=2; ctx.strokeRect(-6,-6,12,12);
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawSuper(f,x,right,y=824,h=28,w=480){
  const pct=clamp(f.meter/100,0,1);
  const cut=12;
  const path=()=>{
    ctx.beginPath();
    if(!right){ ctx.moveTo(x+cut,y); ctx.lineTo(x+w,y); ctx.lineTo(x+w-cut,y+h); ctx.lineTo(x,y+h); }
    else { ctx.moveTo(x,y); ctx.lineTo(x+w-cut,y); ctx.lineTo(x+w,y+h); ctx.lineTo(x+cut,y+h); }
    ctx.closePath();
  };
  ctx.save();
  path(); ctx.fillStyle='#050105'; ctx.fill();
  ctx.strokeStyle='#3a1406'; ctx.lineWidth=3; ctx.stroke();
  path(); ctx.clip();
  // dark well
  ctx.fillStyle='#160812'; ctx.fillRect(x,y,w,h);
  // subtle segment wells
  ctx.fillStyle='rgba(255,255,255,.05)';
  for(let i=0;i<3;i++) ctx.fillRect(x+i*(w/3)+4,y+4,w/3-8,h-8);
  const g=ctx.createLinearGradient(x,y,x+w,y+h);
  if(f.char.key==='p1'){ g.addColorStop(0,'#efffff'); g.addColorStop(.32,'#79e8ff'); g.addColorStop(.72,'#15a9ff'); g.addColorStop(1,'#0640ba'); }
  else if(f.char.key==='p2'){ g.addColorStop(0,'#fff3ff'); g.addColorStop(.32,'#ff9df0'); g.addColorStop(.72,'#ff3ec8'); g.addColorStop(1,'#7b0c8f'); }
  else if(f.char.key==='p3'){ g.addColorStop(0,'#fff3f8'); g.addColorStop(.32,'#ff9ac8'); g.addColorStop(.72,'#ff2e86'); g.addColorStop(1,'#9b0a46'); }
  else { g.addColorStop(0,'#fffbe0'); g.addColorStop(.32,'#ffe08a'); g.addColorStop(.72,'#ffb21b'); g.addColorStop(1,'#a85b06'); }
  ctx.fillStyle=g;
  if(!right) ctx.fillRect(x,y,w*pct,h); else ctx.fillRect(x+w-w*pct,y,w*pct,h);
  // gloss
  ctx.fillStyle='rgba(255,255,255,.35)';
  if(!right) ctx.fillRect(x,y,w*pct,5); else ctx.fillRect(x+w-w*pct,y,w*pct,5);
  // 50% threshold + segments
  ctx.strokeStyle='rgba(0,0,0,.55)'; ctx.lineWidth=3;
  for(let i=1;i<3;i++){ ctx.beginPath(); ctx.moveTo(x+i*(w/3),y); ctx.lineTo(x+i*(w/3)-cut,y+h); ctx.stroke(); }
  ctx.strokeStyle='rgba(255,220,140,.55)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(x+w/2,y); ctx.lineTo(x+w/2-cut,y+h); ctx.stroke();
  ctx.restore();
  path(); ctx.strokeStyle='#ffe2a1'; ctx.lineWidth=4; ctx.stroke();
  ctx.strokeStyle='#5a2708'; ctx.lineWidth=1; ctx.stroke();
  txt('SUPER',right?x+w-12:x+12,y-14,18,'#ffd37b',right?'right':'left','#2a0508',3,'Impact');
  if(f.meter>=100){ glowText('MAX',right?x+14:x+w-14,y-14,13,'#fff3a0','rgba(255,220,100,.8)',right?'left':'right'); }
  else txt(String(Math.floor(f.meter)).padStart(2,'0'),right?x+14:x+w-14,y+h/2,12,'#cba77b',right?'left':'right','#000',0,'Consolas');
}

function drawIntroQuote(){
  const q=G.introQuote;
  if(!q || !fighters.length) return;
  const c=fighters[0].char;
  const a=Math.max(0,Math.min(1,q.t/12,(q.dur-q.t)/16));
  if(a<=0) return;
  ctx.save(); ctx.globalAlpha=a;
  const x=230,y=592,w=1140,h=112;
  const gr=ctx.createLinearGradient(x,y,x+w,y);
  gr.addColorStop(0,'rgba(18,8,10,.92)'); gr.addColorStop(.65,'rgba(12,7,10,.86)'); gr.addColorStop(1,'rgba(12,7,10,.25)');
  ctx.fillStyle=gr; ctx.fillRect(x,y,w,h);
  ctx.strokeStyle=c.color; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+w*.72,y); ctx.stroke();
  const por=IMG[`portrait_${c.key}`];
  if(por&&por.complete) ctx.drawImage(por,x+12,y+10,92,92);
  txt(c.name,x+120,y+34,25,'#ffe8b8','left','#1a0507',0,'Impact');
  txt('“'+c.introQuote+'”',x+120,y+78,21,'#e8d4b8','left','#1a0507',0,'"Microsoft YaHei"');
  txt('ROUND 1',x+w-150,y+50,26,c.accent,'right','#1a0507',0,'Impact');
  ctx.restore();
}

function drawHUD(){
  const c0=fighters[0].char, c1=fighters[1].char;
  // portraits
  drawPortrait(IMG[`portrait_${c0.key}`],54,54,108,108,c0.color,0);
  drawPortrait(IMG[`portrait_${c1.key}`],1438,54,108,108,c1.color,1);
  drawHealth(fighters[0],190,false);
  drawHealth(fighters[1],890,true);
  drawTimer();

  // names
  txt(c0.jp+' '+c0.name,190,55,25,'#ffe7b0','left','#2a0508',4,'Impact');
  txt(c1.jp+' '+c1.name,1410,55,25,'#ffe7b0','right','#2a0508',4,'Impact');
  txt('1P',190,73,10,'#ff9a6b','left','#000',0,'Consolas');
  const p2tag=G.mode==='vs2p'?'2P':(G.mode==='training'?(G.training.dummyBlock?'DUMMY · BLOCK':'DUMMY · STAND'):'CPU');
  txt(p2tag,1410,73,10,G.mode==='vs2p'?'#8fd6ff':'#c8a2ff','right','#000',0,'Consolas');

  const stageNo=STAGES.findIndex(s=>s.key===(G.stageDef||STAGES[0]).key)+1;
  const stageName='STAGE 0'+stageNo+' ・ '+(G.stageDef||STAGES[0]).name;
  if(window.__isTouch){
    drawSuper(fighters[0],190,false,146,10,420);
    drawSuper(fighters[1],990,true,146,10,420);
  } else {
    drawSuper(fighters[0],100,false);
    drawSuper(fighters[1],1020,true);

    // stage plate
    ctx.save();
    const sx=600, sy=866, sw=400, sh=28;
    ctx.beginPath(); ctx.moveTo(sx+12,sy); ctx.lineTo(sx+sw-12,sy); ctx.lineTo(sx+sw,sy+sh/2); ctx.lineTo(sx+sw-12,sy+sh); ctx.lineTo(sx+12,sy+sh); ctx.lineTo(sx,sy+sh/2); ctx.closePath();
    ctx.fillStyle='rgba(7,2,9,.9)'; ctx.fill();
    ctx.strokeStyle='#b97a32'; ctx.lineWidth=2; ctx.stroke();
    const arcTag=(G.mode==='arcade'&&G.arcade)?'  ·  '+ (G.arcade.index+1) +'/3':'';
    txt('STAGE 0'+stageNo+' ・ '+(G.stageDef||STAGES[0]).name+arcTag,800,880,13,'#ffd37b','center','#2a0508',3,'Impact');
    if(G.mode==='training') txt('T 木桩 · Y 重置 · U 满气 · C 蹲防 · H 投技 · B 判定框',800,854,11,'#9fd7b0','center','#000',0,'"Microsoft YaHei"');
    ctx.restore();
  }

  // combo counter
  for(const f of fighters){
    const combo=G.combo[f.id];
    if(combo>1 && G.comboT[f.id]>0){
      const age=95-G.comboT[f.id];
      const pop=1+Math.max(0,.35-age*.03);
      const x=f.id===0?246:1354, y=330;
      ctx.save(); ctx.translate(x,y); ctx.rotate(f.id===0?-.07:.07); ctx.scale(pop,pop);
      const size=Math.min(110,58+combo*7);
      glowText(String(combo),0,0,size,'#ffe36b','rgba(255,80,20,.8)',f.id===0?'left':'right');
      txt('HIT',f.id===0?size*.72:-size*.72,-6,34,'#fff5d0',f.id===0?'left':'right','#25040a',5,'Impact');
      txt('COMBO',f.id===0?size*.72:-size*.72,30,30,'#ffcf58',f.id===0?'left':'right','#25040a',5,'Impact');
      ctx.restore();
    }
  }

  // damage texts
  for(const t of G.texts){
    const a=clamp(t.life/20,0,1);
    ctx.save(); ctx.globalAlpha=a;
    txt(t.s,t.x,t.y,t.size,t.color,'center','#26040b',5,'Impact');
    ctx.restore();
  }

  // particles / rings
  drawParticles();

  // announcement
  if(G.announce && G.announceT>0){
    const age=G.announceT;
    const sc=1+Math.max(0,(age-45))*.006;
    ctx.save(); ctx.translate(800,300); ctx.scale(sc,sc);
    if(G.announce==='K.O.'){
      glowText('K.O.',0,0,190,'#fff1c6','rgba(255,40,20,1)','center');
      txt('K.O.',0,0,190,'#ff3b22','center','#26030a',12,'Impact');
    } else if(G.announce==='TIME UP'){
      glowText('TIME UP',0,0,110,'#ffe36b','rgba(255,90,20,.8)','center');
    } else {
      glowText(G.announce,0,0,G.announce==='FIGHT!'?128:96,'#ffe7a8','rgba(255,90,20,.8)','center');
    }
    ctx.restore();
  }
}

function drawImpact(im){
  const k=im.life/im.max;
  const R=im.big?190:110;
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  const g=ctx.createRadialGradient(im.x,im.y,2,im.x,im.y,R*1.4);
  g.addColorStop(0,`rgba(255,255,255,${.9*k})`);
  g.addColorStop(.18,`rgba(255,245,190,${.8*k})`);
  g.addColorStop(.48,`rgba(255,170,60,${.28*k})`);
  g.addColorStop(1,'rgba(255,80,20,0)');
  ctx.fillStyle=g; ctx.beginPath(); ctx.arc(im.x,im.y,R*1.4,0,TAU); ctx.fill();
  // star burst
  ctx.globalAlpha=k;
  ctx.fillStyle=im.color;
  ctx.beginPath();
  const spikes=im.big?18:12;
  for(let i=0;i<spikes;i++){
    const a=i*(TAU/spikes)+G.time*.03;
    const r1=(i%2?R*.45:R*1.25)*(.8+.2*Math.sin(G.time*.2+i));
    const r0=R*.12;
    ctx.lineTo(im.x+Math.cos(a)*r1,im.y+Math.sin(a)*r1*.72);
    ctx.lineTo(im.x+Math.cos(a+TAU/spikes/2)*r0,im.y+Math.sin(a+TAU/spikes/2)*r0*.72);
  }
  ctx.closePath(); ctx.fill();
  // white core
  ctx.fillStyle=`rgba(255,255,255,${.95*k})`;
  ctx.beginPath(); ctx.ellipse(im.x,im.y,R*.22,R*.14,0,0,TAU); ctx.fill();
  // shock ring
  ctx.strokeStyle=`rgba(255,220,140,${.7*k})`; ctx.lineWidth=im.big?8:4;
  ctx.beginPath(); ctx.ellipse(im.x,im.y,R*(1.4-k*.5),R*(1.4-k*.5)*.62,0,0,TAU); ctx.stroke();
  // radial lines
  ctx.strokeStyle=`rgba(255,235,190,${.45*k})`; ctx.lineWidth=2;
  for(let i=0;i<24;i++){
    const a=i*(TAU/24)+.1;
    ctx.beginPath(); ctx.moveTo(im.x+Math.cos(a)*R*.5,im.y+Math.sin(a)*R*.35); ctx.lineTo(im.x+Math.cos(a)*R*1.8,im.y+Math.sin(a)*R*1.25); ctx.stroke();
  }
  ctx.restore();
}

function seeded(n){
  let x=Math.sin(n*127.1+311.7)*43758.5453;
  return x-Math.floor(x);
}
function drawRushFx(){
  const r=G.rush; if(!r) return;
  const p=clamp(r.t/r.max,0,1), k=1-p;
  const cx=800, cy=420;
  ctx.save();
  ctx.globalCompositeOperation='source-over';
  if(p<.2){ ctx.globalAlpha=.42*(1-p/.2); ctx.fillStyle='#fff'; ctx.fillRect(0,0,W,H); ctx.globalAlpha=1; }
  ctx.fillStyle=`rgba(3,1,6,${.94*k})`;
  ctx.fillRect(0,0,W,86*k); ctx.fillRect(0,H-86*k,W,86*k);
  // high-contrast manga burst behind the scene
  ctx.globalAlpha=.18*k; ctx.fillStyle=r.color;
  ctx.beginPath(); ctx.arc(800,420,520,0,TAU); ctx.fill();
  ctx.globalCompositeOperation='lighter';
  // radial rush lines
  for(let i=0;i<78;i++){
    const a=i*(TAU/78)+.08;
    const r0=170+seeded(i+3)*140*(1-p*.35), r1=980+seeded(i+7)*260;
    ctx.globalAlpha=(.12+seeded(i+11)*.2)*k;
    ctx.strokeStyle=i%3===0?'#fff6d0':r.color;
    ctx.lineWidth=1.2+seeded(i+17)*5.5*k;
    ctx.beginPath();
    ctx.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0*.66);
    ctx.lineTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1*.66);
    ctx.stroke();
  }
  // diagonal bands
  ctx.globalAlpha=.10*k; ctx.fillStyle=r.color;
  ctx.save(); ctx.translate(cx,cy); ctx.rotate(-.22);
  for(let i=-5;i<=5;i++) ctx.fillRect(-1100,i*88,2200,18);
  ctx.restore();
  // giant kanji, normal composition so it stays readable
  const c=getChar(r.key);
  ctx.globalCompositeOperation='source-over';
  ctx.globalAlpha=.72*k; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font='900 560px "Yu Gothic","Microsoft YaHei",sans-serif';
  ctx.lineWidth=22; ctx.strokeStyle='#10040a'; ctx.strokeText(c.superKanji,cx,cy+12);
  ctx.lineWidth=5; ctx.strokeStyle='#fff6d0'; ctx.strokeText(c.superKanji,cx,cy+12);
  ctx.fillStyle=c.superColor; ctx.fillText(c.superKanji,cx,cy+12);
  ctx.globalCompositeOperation='lighter';
  // impact core / shockwave
  ctx.globalAlpha=.55*k;
  const g=ctx.createRadialGradient(cx,cy,4,cx,cy,320);
  g.addColorStop(0,'rgba(255,255,255,.95)');
  g.addColorStop(.2,r.accent);
  g.addColorStop(1,'rgba(255,80,20,0)');
  ctx.fillStyle=g; ctx.beginPath(); ctx.arc(cx,cy,320,0,TAU); ctx.fill();
  ctx.globalAlpha=.8*k; ctx.strokeStyle='#fff6d0'; ctx.lineWidth=6;
  ctx.beginPath(); ctx.arc(cx,cy,90+210*p,0,TAU); ctx.stroke();
  ctx.globalAlpha=.42*k; ctx.strokeStyle=r.color; ctx.lineWidth=3;
  ctx.beginPath(); ctx.arc(cx,cy,190+300*p,0,TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx,cy,280+390*p,0,TAU); ctx.stroke();
  // horizontal slash streaks
  ctx.globalAlpha=.5*k; ctx.fillStyle=r.accent;
  for(let i=0;i<7;i++){ const y=cy-180+i*60+seeded(i+31)*30; ctx.fillRect(cx-520-i*40,y,1040+i*120,2+seeded(i+41)*5); }
  ctx.restore();
}
function drawCracksFx(){
  const c=G.cracks; if(!c) return;
  const k=clamp(1-c.t/c.max,0,1);
  ctx.save();
  ctx.globalAlpha=.75*k; ctx.strokeStyle='rgba(255,245,210,.9)'; ctx.lineWidth=2.5;
  for(let i=0;i<7;i++){
    let x=800+(seeded(i+2)-.5)*120, y=420+(seeded(i+9)-.5)*90;
    let ang=seeded(i+13)*TAU;
    ctx.beginPath(); ctx.moveTo(x,y);
    for(let j=0;j<5;j++){
      const len=40+seeded(i*10+j)*110; ang+=(seeded(j+i*7)-.5)*1.2;
      x+=Math.cos(ang)*len; y+=Math.sin(ang)*len*.6; ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle='rgba(0,0,0,.55)'; ctx.lineWidth=5;
  for(let i=0;i<4;i++){
    let x=800+(seeded(i+61)-.5)*80, y=420+(seeded(i+71)-.5)*60, ang=seeded(i+81)*TAU;
    ctx.beginPath(); ctx.moveTo(x,y);
    for(let j=0;j<4;j++){ const len=50+seeded(i*9+j+5)*100; ang+=(seeded(j+i*13)-.5)*1.1; x+=Math.cos(ang)*len; y+=Math.sin(ang)*len*.6; ctx.lineTo(x,y); }
    ctx.stroke();
  }
  ctx.restore();
}

function drawSuperCutin(s){
  const c=getChar(s.key);
  const p=clamp(s.t/16,0,1);
  const out=s.t>58?clamp(1-(s.t-58)/16,0,1):1;
  ctx.save(); ctx.globalAlpha=out;
  ctx.fillStyle='rgba(3,1,6,.92)'; ctx.fillRect(0,0,W,H);
  // diagonal color bands
  ctx.save(); ctx.translate(800,450); ctx.rotate(-.18);
  for(let i=-6;i<=6;i++){ ctx.globalAlpha=.055; ctx.fillStyle=c.superColor; ctx.fillRect(-900,i*76,1800,34); }
  ctx.restore();
  // speed lines
  ctx.save(); ctx.globalAlpha=.18; ctx.strokeStyle=c.accent; ctx.lineWidth=1.5;
  for(let i=0;i<70;i++){ const a=i*(TAU/70)+.1, r0=270+Math.sin(i*4+s.t*.02)*60, r1=1200; ctx.beginPath(); ctx.moveTo(800+Math.cos(a)*r0,420+Math.sin(a)*r0*.62); ctx.lineTo(800+Math.cos(a)*r1,420+Math.sin(a)*r1*.62); ctx.stroke(); }
  ctx.restore();
  // giant kanji
  ctx.save(); ctx.globalAlpha=.16; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font='900 470px "Yu Gothic","Microsoft YaHei",sans-serif';
  ctx.lineWidth=6; ctx.strokeStyle=c.superColor; ctx.strokeText(c.superKanji,1160,470);
  ctx.restore();
  // portrait slide
  const px=lerp(-380,120,easeOut(p));
  ctx.save(); ctx.translate(px,205); ctx.rotate(-.03); drawPortrait(IMG[`portrait_${c.key}`],0,0,360,360,c.color,0,false); ctx.restore();
  // slash
  ctx.save(); ctx.translate(530,300); ctx.transform(1,0,-.3,1,0,0);
  ctx.fillStyle=c.superColor; ctx.fillRect(0,0,740,5);
  ctx.fillStyle=c.accent; ctx.fillRect(0,7,430,2); ctx.restore();
  txt('SUPER ARTS',560,255,22,c.accent,'left','#2a0508',3,'Impact');
  glowText(c.superName,560,320,62,'#fff1c6','rgba(255,80,20,.65)','left');
  txt(c.name+'  ·  100 METER',560,382,18,'#e8d4b8','left','#000',0,'Consolas');
  wrapText(c.superDesc,560,424,560,27,17,'#d8c1a2');
  txt('FINAL ARTS',560,610,14,c.superColor,'left','#000',0,'Consolas');
  ctx.restore();
}
function drawSuperWorld(s){
  const c=getChar(s.key);
  ctx.save();
  ctx.globalAlpha=.10; ctx.fillStyle=c.superColor; ctx.fillRect(0,0,W,H);
  ctx.globalAlpha=.065; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font='900 330px "Yu Gothic","Microsoft YaHei",sans-serif';
  ctx.lineWidth=4; ctx.strokeStyle=c.superColor; ctx.strokeText(c.superKanji,800,420);
  ctx.globalAlpha=1;

  if(s.fx.pillar){
    const p=s.fx.pillar, t=p.t, k=clamp(t/15,0,1);
    const h=640*k, x=p.x, base=GROUND;
    ctx.save(); ctx.globalCompositeOperation='lighter';
    for(let L=0;L<3;L++){
      const maxW=100-L*24, alpha=.62-L*.16;
      const g=ctx.createLinearGradient(0,base,0,base-h);
      g.addColorStop(0,`rgba(255,255,230,${alpha})`);
      g.addColorStop(.18,`rgba(255,235,120,${alpha*.95})`);
      g.addColorStop(.52,`rgba(255,110,30,${alpha*.75})`);
      g.addColorStop(1,'rgba(120,10,0,0)');
      ctx.fillStyle=g; ctx.beginPath();
      // left edge: jagged flame silhouette
      ctx.moveTo(x-maxW*.55,base);
      for(let i=1;i<=13;i++){
        const yy=base-h*(i/13);
        const ww=maxW*(0.45+0.55*(1-i/13))+Math.sin(i*2.1+t*.35+L*1.7)*13;
        ctx.lineTo(x-ww,yy);
      }
      for(let i=13;i>=0;i--){
        const yy=base-h*(i/13);
        const ww=maxW*(0.45+0.55*(1-i/13))+Math.cos(i*1.7+t*.3+L*1.3)*13;
        ctx.lineTo(x+ww,yy);
      }
      ctx.closePath(); ctx.fill();
    }
    // white-hot core
    const cg=ctx.createLinearGradient(0,base,0,base-h*.7);
    cg.addColorStop(0,'rgba(255,255,245,.9)'); cg.addColorStop(.5,'rgba(255,240,170,.5)'); cg.addColorStop(1,'rgba(255,120,20,0)');
    ctx.fillStyle=cg; ctx.beginPath(); ctx.ellipse(x,base-h*.35,30, h*.36,0,0,TAU); ctx.fill();
    ctx.globalAlpha=.9;
    for(let i=0;i<30;i++){ const yy=base-rand(0,h); ctx.fillStyle=chance(.5)?'#fff3a0':'#ff7a2e'; ctx.globalAlpha=rand(.3,.85); ctx.beginPath(); ctx.arc(x+rand(-100,100),yy,rand(1,4.5),0,TAU); ctx.fill(); }
    ctx.globalAlpha=.55; ctx.strokeStyle='#ffd36b'; ctx.lineWidth=5;
    ctx.beginPath(); ctx.ellipse(x,base,180,28,0,0,TAU); ctx.stroke();
    ctx.restore();
  }
  for(const cr of s.fx.crescents){
    const k=clamp(cr.life/cr.max,0,1);
    ctx.save(); ctx.globalAlpha=k; ctx.globalCompositeOperation='lighter';
    ctx.strokeStyle=c.superColor; ctx.lineWidth=cr.big?18:9; ctx.shadowColor=c.accent; ctx.shadowBlur=24;
    ctx.beginPath(); ctx.arc(cr.x,cr.y,cr.r,cr.ang-1.15,cr.ang+1.15); ctx.stroke();
    ctx.strokeStyle='#fff'; ctx.lineWidth=cr.big?5:2; ctx.shadowBlur=10; ctx.stroke();
    ctx.restore();
  }
  for(const sh of s.fx.shurikens){
    const R=sh.big?92:28, k=clamp(sh.life/sh.max,0,1);
    ctx.save(); ctx.translate(sh.x,sh.y); ctx.rotate(sh.rot); ctx.globalAlpha=k; ctx.globalCompositeOperation='lighter';
    // trail
    ctx.strokeStyle=c.superColor; ctx.lineWidth=sh.big?16:6; ctx.globalAlpha=k*.35;
    ctx.beginPath(); ctx.moveTo(-sh.vx*(sh.big?4:2.2),0); ctx.lineTo(0,0); ctx.stroke();
    ctx.globalAlpha=k; ctx.fillStyle=c.accent; ctx.strokeStyle='#fff'; ctx.lineWidth=sh.big?4:2; ctx.shadowColor=c.superColor; ctx.shadowBlur=sh.big?30:12;
    for(let i=0;i<4;i++){ ctx.rotate(TAU/4); ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(R,-R*.24); ctx.lineTo(R*.42,0); ctx.lineTo(R,R*.24); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0,0,R*.18,0,TAU); ctx.fillStyle='#fff'; ctx.fill();
    ctx.restore();
  }
  if(s.fx.quake){
    const q=s.fx.quake, k=clamp(q.t/20,0,1);
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=.9;
    ctx.strokeStyle=c.accent; ctx.lineWidth=8; ctx.shadowColor=c.superColor; ctx.shadowBlur=24;
    ctx.beginPath();
    for(let i=0;i<15;i++){ const x=q.x-300+i*42, y=GROUND-6-((i%2)?28:6); if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); }
    ctx.stroke();
    ctx.strokeStyle=c.superColor; ctx.lineWidth=3; ctx.stroke();
    ctx.restore();
  }
  for(const r of s.fx.rocks){
    ctx.save(); ctx.translate(r.x,r.y); ctx.rotate(r.rot); ctx.globalAlpha=clamp(r.life/30,0,1);
    ctx.fillStyle='#5a3a2a'; ctx.strokeStyle='#1a0a08'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(-r.size,0); ctx.lineTo(-r.size*.5,-r.size); ctx.lineTo(r.size*.6,-r.size*.7); ctx.lineTo(r.size,r.size*.4); ctx.lineTo(0,r.size*.7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawParticles(){
  ctx.save();
  for(const p of G.particles){
    const a=clamp(p.life/p.max,0,1);
    ctx.globalAlpha=a;
    if(p.t==='spark'){
      ctx.fillStyle=p.color;
      ctx.beginPath(); ctx.arc(p.x,p.y,p.size,0,TAU); ctx.fill();
    } else {
      ctx.fillStyle=p.color;
      ctx.globalAlpha=a*.5;
      ctx.beginPath(); ctx.arc(p.x,p.y,p.size*(1.2-a*.4),0,TAU); ctx.fill();
    }
  }
  for(const r of G.rings){
    const a=clamp(r.life/r.maxLife,0,1);
    ctx.globalAlpha=a*.8; ctx.strokeStyle=r.color; ctx.lineWidth=r.w*a+1;
    ctx.beginPath(); ctx.arc(r.x,r.y,r.r,0,TAU); ctx.stroke();
  }
  ctx.restore();
}

// ---------- title / overlays ----------
function drawTitle(){
  const t=G.bgT;
  ctx.save();
  // background with slow zoom
  if(IMG.title){
    const s=1.06+Math.sin(t*.001)*.012;
    const iw=IMG.title.width, ih=IMG.title.height;
    const scale=Math.max(W/iw,H/ih)*s;
    const dw=iw*scale, dh=ih*scale;
    ctx.drawImage(IMG.title,(W-dw)/2+Math.sin(t*.002)*8,(H-dh)/2, dw,dh);
  } else {
    ctx.fillStyle='#1b0b24'; ctx.fillRect(0,0,W,H);
  }
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'rgba(5,2,10,.92)'); g.addColorStop(.35,'rgba(12,3,18,.55)'); g.addColorStop(.7,'rgba(10,2,12,.72)'); g.addColorStop(1,'rgba(4,1,6,.96)');
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  // speed lines
  ctx.save(); ctx.globalAlpha=.12; ctx.strokeStyle='#ffd9a0'; ctx.lineWidth=1;
  for(let i=0;i<70;i++){ const a=i*(TAU/70)+.1, r0=260+Math.sin(i*5+t*.01)*60, r1=1200; ctx.beginPath(); ctx.moveTo(800+Math.cos(a)*r0,360+Math.sin(a)*r0*.6); ctx.lineTo(800+Math.cos(a)*r1,360+Math.sin(a)*r1*.6); ctx.stroke(); }
  ctx.restore();

  // logo
  ctx.save();
  ctx.translate(0,Math.sin(t*.02)*4);
  chromeText('NEON',112,220,170,'left');
  redChromeText('FIST',560,220,170,'left');
  ctx.restore();
  // underline
  ctx.save(); ctx.translate(120,306); ctx.transform(1,0,-.28,1,0,0);
  ctx.fillStyle='#ff3b2e'; ctx.fillRect(0,0,520,7);
  ctx.fillStyle='#ffb52e'; ctx.fillRect(0,7,360,3); ctx.restore();
  txt('烈 拳 伝 説',120,360,38,'#ffe3a0','left','#2a0608',5,'"Yu Gothic", "Microsoft YaHei"');
  txt('80s ANIME ARCADE FIGHTER',122,406,17,'#d7a878','left','#000',0,'Consolas');
  txt('GPT ART  →  COMPLETE ARCADE GAME',122,432,12,'#8f6d58','left','#000',0,'Consolas');

  // menu
  const desc=['街机模式 · 3 场晋级','单人对 CPU','双人本地对战','训练模式 · 无限时间','难度 / 回合 / 计时 / 音效','操作与系统说明','制作人员'];
  for(let i=0;i<TITLE_ITEMS.length;i++){
    const y=458+i*49, on=G.menu===i;
    ctx.save();
    if(on){
      const g2=ctx.createLinearGradient(118,0,620,0);
      g2.addColorStop(0,'rgba(255,60,20,.92)'); g2.addColorStop(.6,'rgba(150,10,18,.6)'); g2.addColorStop(1,'rgba(60,4,10,0)');
      ctx.fillStyle=g2; ctx.fillRect(118,y-22,510,42);
    }
    txt(on?'▶':'',112,y,22,'#ffd36b','right');
    txt(TITLE_ITEMS[i],140,y,30,on?'#fff5cf':'#c7a98c','left',on?'#2a0508':'#12040a',on?4:0,'Impact');
    if(on) txt(desc[i],620,y+1,13,'#ffcf76','right','#2a0508',0,'"Microsoft YaHei"');
    ctx.restore();
  }
  if(SAVE.clears.length){
    txt('CLEARED: '+SAVE.clears.map(k=>getChar(k).name).join(' / '),122,790,11,'#9fd7b0','left','#000',0,'Consolas');
  }

  // controls card
  ctx.save();
  ctx.fillStyle='rgba(8,3,10,.78)'; ctx.strokeStyle='rgba(232,180,90,.5)'; ctx.lineWidth=2;
  ctx.fillRect(1010,485,470,250); ctx.strokeRect(1010,485,470,250);
  txt('CONTROLS',1032,515,20,'#ffd37b','left','#2a0508',3,'Impact');
  const rows=window.__isTouch?[
    ['TOUCH','左侧方向移动 / 跳跃 / 防御'],
    ['TOUCH','右侧 拳 / 腿 / 必杀'],
    ['MENU','A 确认   B 返回'],
    ['SYSTEM','B 暂停   右上角全屏 / 静音'],
    ['NOTE','本地 2P 需要键盘或手柄'],
  ]:[
    ['1P','A / D 移动   W 跳   S 防御'],
    ['1P','J 拳   K 腿   L 必杀'],
    ['2P','← / → 移动   ↑ 跳   ↓ 防御'],
    ['2P','小键盘 1 拳   2 腿   3 必杀'],
    ['系统','M 静音   F 全屏   ESC 暂停   R 重开'],
  ];
  rows.forEach((r,i)=>{ txt(r[0],1032,555+i*32,14,'#ff8b3b','left','#000',0,'Impact'); txt(r[1],1078,555+i*32,14,'#e8d4b8','left','#000',0,'"Microsoft YaHei"'); });
  ctx.restore();

  // press start
  const blink=.55+.45*Math.sin(t*.12);
  ctx.save(); ctx.globalAlpha=blink;
  glowText(window.__isTouch?'TAP  A  /  MENU':'PRESS  ENTER',800,805,34,'#fff3cf','rgba(255,90,20,.8)','center');
  ctx.restore();
  txt('© 1987 NEON FIST PROJECT ・ 2026 EDITION',800,860,11,'#8f6d58','center');
}

function wrapText(str,x,y,maxW,lineH,size,color,align='left'){
  ctx.font=`${size}px "Microsoft YaHei", Arial, sans-serif`;
  ctx.textAlign=align; ctx.textBaseline='top'; ctx.fillStyle=color;
  for(const para of String(str).split('\n')){
    let line='';
    for(const ch of para){
      const test=line+ch;
      if(ctx.measureText(test).width>maxW && line){ ctx.fillText(line,x,y); y+=lineH; line=ch; }
      else line=test;
    }
    ctx.fillText(line,x,y); y+=lineH;
  }
  return y;
}
function drawMenuBg(alpha){
  drawStageBackground();
  ctx.save();
  ctx.fillStyle=`rgba(4,1,8,${alpha})`; ctx.fillRect(0,0,W,H);
  ctx.restore();
}
function drawStatBar(x,y,w,val,color){
  const seg=5, gap=5, sw=(w-gap*(seg-1))/seg;
  for(let i=0;i<seg;i++){
    ctx.fillStyle=i<val?color:'#241018';
    ctx.fillRect(x+i*(sw+gap),y,sw,9);
    ctx.strokeStyle='rgba(232,180,90,.45)'; ctx.lineWidth=1; ctx.strokeRect(x+i*(sw+gap),y,sw,9);
  }
}
function drawCharSelect(){
  G.stageDef=STAGES[0];
  drawMenuBg(.56);
  const modeName=G.mode==='arcade'?'ARCADE':G.mode==='vscpu'?'VS CPU':G.mode==='vs2p'?'VS 2P':'TRAINING';
  glowText('SELECT YOUR FIGHTER',800,62,58,'#fff1c6','rgba(255,80,20,.65)','center');
  txt(modeName+(G.mode==='arcade'?'  ·  3 场晋级':G.mode==='training'?'  ·  无限时间':''),800,112,16,'#ffd37b','center','#2a0508',2,'Consolas');
  if(G.mode==='vscpu' && G.cs.step===1) txt('P1 选择对手',800,138,15,'#ff9a6b','center','#2a0508',0,'"Microsoft YaHei"');

  const cardW=218, cardH=308, gap=20, startX=64, top=172;
  for(let i=0;i<CHARS.length;i++){
    const c=CHARS[i], x=startX+i*(cardW+gap), y=top;
    const p1sel=G.cs.cursor[0]===i;
    const p2sel=(G.mode==='vs2p' && G.cs.cursor[1]===i) || ((G.mode==='vscpu'||G.mode==='arcade') && G.cs.step===1 && G.cs.cursor[1]===i);
    const cur=(G.mode==='vscpu'&&G.cs.step===1)?p2sel:p1sel;
    ctx.save();
    ctx.fillStyle='rgba(8,3,10,.9)'; ctx.fillRect(x,y,cardW,cardH);
    ctx.strokeStyle=cur?c.color:'rgba(232,180,90,.35)'; ctx.lineWidth=cur?5:2; ctx.strokeRect(x,y,cardW,cardH);
    if(cur){ ctx.shadowColor=c.color; ctx.shadowBlur=22; ctx.strokeRect(x,y,cardW,cardH); ctx.shadowBlur=0; }
    if(G.mode==='vs2p' && p2sel && !cur){ ctx.strokeStyle='#8fd6ff'; ctx.lineWidth=4; ctx.strokeRect(x+5,y+5,cardW-10,cardH-10); }
    drawPortrait(IMG[`portrait_${c.key}`],x+9,y+9,cardW-18,206,c.color,0,false);
    txt(c.jp,x+cardW/2,y+230,15,'#ffd37b','center','#2a0508',2,'"Yu Gothic", "Microsoft YaHei"');
    txt(c.name,x+cardW/2,y+260,23,'#fff5d6','center','#2a0508',3,'Impact');
    // mini stats
    drawStatBar(x+18,y+278,cardW-36,c.stats.power,c.color);
    // locks
    if(G.cs.locked[0]&&G.cs.cursor[0]===i){ txt('1P',x+10,y+14,16,'#fff3d0','left','#000',0,'Impact'); }
    if(G.mode==='vs2p' && G.cs.cursor[1]===i){ txt('2P',x+cardW-10,y+14,16,'#bce6ff','right','#000',0,'Impact'); }
    if(SAVE.clears.includes(c.key)){ txt('CLEAR',x+cardW-10,y+cardH-12,10,'#9fe8b0','right','#000',0,'Consolas'); }
    // cursor arrows
    if(p1sel && !(G.mode==='vscpu'&&G.cs.step===1)){ txt('▼',x+cardW/2,y-18,22,c.color,'center','#000',0,'Arial'); }
    if(G.mode==='vs2p' && p2sel){ txt('▲',x+cardW/2,y+cardH+4,20,'#8fd6ff','center','#000',0,'Arial'); }
    if(G.mode==='vscpu' && p2sel){ txt('▼',x+cardW/2,y-18,22,'#ff9a6b','center','#000',0,'Arial'); }
    ctx.restore();
  }

  // preview panel
  const idx=G.mode==='vscpu'?G.cs.cursor[G.cs.step]:G.cs.cursor[0];
  const c=CHARS[idx], px=1030, py=160, pw=500, ph=560;
  ctx.save();
  ctx.fillStyle='rgba(8,3,10,.92)'; ctx.fillRect(px,py,pw,ph);
  ctx.strokeStyle='#b97a32'; ctx.lineWidth=2; ctx.strokeRect(px,py,pw,ph);
  drawPortrait(IMG[`portrait_${c.key}`],px+22,py+24,220,220,c.color,0,false);
  txt(c.jp,px+260,py+42,20,'#ffd37b','left','#2a0508',2,'"Yu Gothic", "Microsoft YaHei"');
  txt(c.name,px+260,py+82,42,'#fff5d6','left','#2a0508',4,'Impact');
  txt('POWER',px+260,py+132,10,'#c7a17a','left','#000',0,'Consolas');
  drawStatBar(px+316,py+130,150,c.stats.power,c.color);
  txt('SPEED',px+260,py+154,10,'#c7a17a','left','#000',0,'Consolas');
  drawStatBar(px+316,py+152,150,c.stats.speed,c.color);
  txt('RANGE',px+260,py+176,10,'#c7a17a','left','#000',0,'Consolas');
  drawStatBar(px+316,py+174,150,c.stats.range,c.color);
  wrapText(c.bio,px+260,py+220,210,22,13,'#d8c1a2');
  txt('SPECIAL',px+22,py+278,11,'#c7a17a','left','#000',0,'Consolas');
  txt(c.specialName,px+22,py+300,18,'#ffe3a0','left','#2a0508',2,'"Yu Gothic", "Microsoft YaHei"');
  txt('SUPER',px+22,py+338,11,'#c7a17a','left','#000',0,'Consolas');
  txt(c.superName,px+22,py+360,18,'#ffe3a0','left','#2a0508',2,'"Yu Gothic", "Microsoft YaHei"');
  txt('50 气槽 = 必杀   100 气槽 = 超必杀',px+22,py+410,13,'#9fd7b0','left','#000',0,'"Microsoft YaHei"');
  if(SAVE.clears.includes(c.key)) txt('ARCADE CLEAR',px+22,py+450,14,'#9fe8b0','left','#000',0,'Consolas');
  ctx.restore();

  if(window.__isTouch){
    txt(G.mode==='vs2p'?'点角色：先 1P 后 2P · A 确认 · B 返回':'点角色选择 · A 确认 · B 返回',800,770,16,'#e8d4b8','center','#000',0,'"Microsoft YaHei"');
  } else {
    txt(G.mode==='vs2p'?'P1: A / D 选择 · J 确认      P2: ← / → 选择 · 小键盘 1 确认':'P1: A / D 选择 · J / ENTER 确认',800,770,16,'#e8d4b8','center','#000',0,'"Microsoft YaHei"');
    txt('ESC / K 返回',800,805,13,'#b99570','center','#000',0,'"Microsoft YaHei"');
  }
}
function drawStageSelect(){
  G.stageDef=STAGES[G.stageMenu];
  drawMenuBg(.42);
  glowText('SELECT STAGE',800,72,68,'#fff1c6','rgba(255,80,20,.65)','center');
  const cw=440, ch=330, gap=40, startX=80, top=220;
  for(let i=0;i<STAGES.length;i++){
    const s=STAGES[i], x=startX+i*(cw+gap), y=top, on=G.stageMenu===i;
    ctx.save();
    ctx.fillStyle='rgba(8,3,10,.9)'; ctx.fillRect(x,y,cw,ch);
    const img=IMG[s.thumb];
    if(img){ ctx.save(); ctx.beginPath(); ctx.rect(x+8,y+8,cw-16,250); ctx.clip(); ctx.drawImage(img,x+8,y+8,cw-16,250); ctx.restore(); }
    ctx.strokeStyle=on?'#ffd36b':'rgba(232,180,90,.4)'; ctx.lineWidth=on?5:2; ctx.strokeRect(x,y,cw,ch);
    if(on){ ctx.shadowColor='#ff8b2e'; ctx.shadowBlur=24; ctx.strokeRect(x,y,cw,ch); ctx.shadowBlur=0; }
    ctx.fillStyle='rgba(4,1,8,.88)'; ctx.fillRect(x+8,y+262,cw-16,60);
    txt(s.name,x+22,y+282,24,'#fff3d0','left','#2a0508',3,'Impact');
    txt(s.jp,x+cw-22,y+282,16,'#ffd37b','right','#2a0508',2,'"Yu Gothic", "Microsoft YaHei"');
    txt('STAGE 0'+(i+1),x+22,y+310,11,'#b99570','left','#000',0,'Consolas');
    if(on) txt('▼',x+cw/2,y-20,24,'#ffd36b','center','#000',0,'Arial');
    ctx.restore();
  }
  txt(window.__isTouch?'点舞台选择 · A 开始 · B 返回':'A / D 选择 · J / ENTER 开始 · ESC 返回',800,780,16,'#e8d4b8','center','#000',0,'"Microsoft YaHei"');
}
function drawOptions(){
  drawMenuBg(.78);
  const px=390, py=150, pw=820, ph=600;
  ctx.save();
  ctx.fillStyle='rgba(8,3,10,.94)'; ctx.fillRect(px,py,pw,ph);
  ctx.strokeStyle='#b97a32'; ctx.lineWidth=2; ctx.strokeRect(px,py,pw,ph);
  glowText('OPTIONS',800,205,58,'#fff1c6','rgba(255,80,20,.65)','center');
  const diff=['EASY','NORMAL','HARD'];
  const rows=[
    ['DIFFICULTY',diff[G.settings.difficulty]],
    ['ROUNDS TO WIN',String(G.settings.rounds)],
    ['TIMER',G.settings.timer===0?'∞':String(G.settings.timer)],
    ['SOUND',G.settings.sound?'ON':'OFF'],
    ['SCANLINES',G.settings.scanlines?'ON':'OFF'],
    ['BACK',''],
  ];
  rows.forEach((r,i)=>{
    const y=290+i*62, on=G.optionRow===i;
    if(on){ ctx.fillStyle='rgba(255,60,20,.22)'; ctx.fillRect(px+40,y-30,pw-80,52); }
    txt(r[0],px+70,y,20,on?'#fff5d6':'#c7a98c','left','#000',0,'Impact');
    if(r[1]) txt((i===0||i===1||i===2||i===3||i===4)&&on?'◀  '+r[1]+'  ▶':r[1],px+pw-70,y,20,on?'#ffd36b':'#a98567','right','#000',0,'Consolas');
  });
  txt(window.__isTouch?'点行选择 · 再点修改 · A 返回 · 自动保存':'← → 修改 ・ ↑ ↓ 选择 ・ ENTER / ESC 返回 ・ 自动保存',800,700,14,'#b99570','center','#000',0,'"Microsoft YaHei"');
  ctx.restore();
}
function drawHowTo(){
  drawMenuBg(.82);
  const px=240, py=110, pw=1120, ph=680;
  ctx.save();
  ctx.fillStyle='rgba(8,3,10,.94)'; ctx.fillRect(px,py,pw,ph);
  ctx.strokeStyle='#b97a32'; ctx.lineWidth=2; ctx.strokeRect(px,py,pw,ph);
  glowText('HOW TO PLAY',800,168,56,'#fff1c6','rgba(255,80,20,.6)','center');
  const lines1=window.__isTouch?[
    '触屏  左侧方向：移动 / 跳跃 / 防御',
    '触屏  右侧：拳 / 腿 / 必杀 / 蹲 / 投',
    '菜单  A 确认   B 返回',
    '暂停  B   ·   全屏 右上角 ⛶',
    '训练  右上角 MAX 直接满气',
    '本地 2P 需要键盘或手柄',
  ]:[
    '1P  A / D 移动   W 跳   S 站防   C 蹲防',
    '1P  J 拳   K 腿   L 必杀 / 空中必杀',
    '2P  ← / → 移动   ↑ 跳   ↓ 防御',
    '2P  小键盘 1 拳   2 腿   3 必杀',
    '系统  M 静音   F 全屏   ESC 暂停   R 重开',
    '手柄  方向 / 左摇杆移动，A 跳，X 拳，Y 腿，B 必杀',
  ];
  lines1.forEach((s,i)=> txt(s,px+60,py+100+i*38,16,'#e8d4b8','left','#000',0,'"Microsoft YaHei"'));
  const lines2=[
    '气槽：命中/被命中都会增长。',
    '50 气槽：必杀技；100 气槽：超必杀。',
    '防御可大幅减伤，但会被磨血。',
    '连续命中会提升 HIT 数，伤害逐段衰减。',
    '空挥、被防御、距离过远都不会增加连击。',
    'H 投技；后+H 后投；C+H 指令投；空中 H 空中投。',
    '被投 H 拆投；倒地 H 受身；近墙投技触发 WALL THROW。',
    '双击方向冲刺/后撤步；蹲防 C+J/K 蹲拳蹲腿。',
    '训练：T 木桩防御，Y 重置，U 满气；OTG 可多次递减。',
  ];
  lines2.forEach((s,i)=> txt(s,px+610,py+100+i*38,15,'#c7e8d0','left','#000',0,'"Microsoft YaHei"'));
  txt('CHARACTER SPECIALS',px+60,py+400,15,'#ffd37b','left','#000',0,'Consolas');
  CHARS.forEach((c,i)=>{
    const y=py+435+i*34;
    txt(c.jp+' '+c.name,px+60,y,14,c.color,'left','#000',0,'Impact');
    txt(c.specialName,px+240,y,13,'#e8d4b8','left','#000',0,'"Microsoft YaHei"');
    txt(c.superName,px+520,y,13,'#ffcf76','left','#000',0,'"Microsoft YaHei"');
    txt('50 / 100',px+860,y,12,'#9fd7b0','left','#000',0,'Consolas');
  });
  txt(window.__isTouch?'A / 点击返回':'ENTER / ESC 返回',800,py+620,16,'#ffd37b','center','#000',0,'"Microsoft YaHei"');
  ctx.restore();
}
function drawCredits(){
  drawMenuBg(.9);
  glowText('CREDITS',800,170,72,'#fff1c6','rgba(255,80,20,.6)','center');
  const rows=[
    ['GAME DESIGN / CODE / UI','小鱼 AI + 你'],
    ['CHARACTER ART / STAGES','GPT Image（ChatGPT 会员）'],
    ['ENGINE','HTML5 Canvas / Web Audio'],
    ['SPECIAL THANKS','80s anime & arcade'],
    ['TESTED ON','Edge / Windows'],
  ];
  rows.forEach((r,i)=>{
    txt(r[0],560,300+i*62,16,'#c7a17a','right','#000',0,'Consolas');
    txt(r[1],600,300+i*62,18,'#ffe3a0','left','#2a0508',2,'"Microsoft YaHei"');
  });
  txt('© 2026 NEON FIST PROJECT',800,700,15,'#b99570','center','#000',0,'Consolas');
  txt(window.__isTouch?'A / 点击返回':'PRESS ENTER / ESC TO RETURN',800,760,14,'#ffd37b','center','#000',0,'"Microsoft YaHei"');
}
function drawEnding(){
  drawStageBackground();
  ctx.save(); ctx.fillStyle='rgba(4,1,8,.66)'; ctx.fillRect(0,0,W,H);
  const c=getChar(G.endingChar||'p1');
  drawPortrait(IMG[`portrait_${c.key}`],130,180,300,300,c.color,0,false);
  glowText('ARCADE CLEAR',800,160,64,'#fff1c6','rgba(255,80,20,.7)','center');
  txt(c.jp+' '+c.name,800,260,38,'#ffd37b','center','#2a0508',4,'Impact');
  wrapText(c.ending,800,340,760,42,22,'#f2dfc2','center');
  txt('THANKS FOR PLAYING',800,650,28,'#fff5d6','center','#2a0508',3,'Impact');
  txt(window.__isTouch?'A / 点击查看制作人员   ·   B 返回':'PRESS ENTER FOR CREDITS   /   ESC TITLE',800,740,15,'#ffd37b','center','#000',0,'"Microsoft YaHei"');
  ctx.restore();
}
function drawKOCinema(k){
  const c=getChar(k.key), t=k.t;
  const p=clamp(t/14,0,1), e=easeOut(p);
  const out=t>120?clamp(1-(t-120)/34,0,1):1;
  const bar=96*e;
  const left=k.winner===0;
  ctx.save(); ctx.globalAlpha=out;
  ctx.fillStyle='rgba(3,1,6,.46)'; ctx.fillRect(0,0,W,H);
  // cinematic bars
  ctx.fillStyle='#050206'; ctx.fillRect(0,0,W,bar); ctx.fillRect(0,H-bar,W,bar);
  // speed lines
  ctx.save(); ctx.globalAlpha=.22; ctx.strokeStyle=c.color; ctx.lineWidth=2;
  for(let i=0;i<54;i++){ const a=i*(TAU/54)+t*.005, r0=200+i*9, r1=1200; ctx.beginPath(); ctx.moveTo(800+Math.cos(a)*r0,430+Math.sin(a)*r0*.6); ctx.lineTo(800+Math.cos(a)*r1,430+Math.sin(a)*r1*.6); ctx.stroke(); }
  ctx.restore();
  // color wash
  ctx.save(); ctx.globalAlpha=.10; ctx.fillStyle=c.color; ctx.fillRect(0,0,W,H); ctx.restore();
  // title
  glowText(k.super?'SUPER FINISH':'K.O.',800,190,k.super?92:150,'#fff1c6','rgba(255,70,20,.75)','center');
  if(k.super){ txt(c.superName,800,275,28,'#ffd37b','center','#2a0508',4,'"Yu Gothic", "Microsoft YaHei"'); }
  // portrait + text
  const px=left?lerp(-340,120,e):lerp(1900,1120,e);
  // text panel
  const pg=ctx.createLinearGradient(500,0,1120,0);
  pg.addColorStop(0,'rgba(4,1,6,.05)'); pg.addColorStop(.3,'rgba(4,1,6,.5)'); pg.addColorStop(1,'rgba(4,1,6,.1)');
  ctx.fillStyle=pg; ctx.fillRect(500,310,620,310);
  ctx.save(); ctx.translate(px,330); ctx.rotate(left?-.03:.03);
  drawPortrait(IMG[`portrait_${c.key}`],0,0,360,360,c.color,0,false); ctx.restore();
  const tx=left?560:1040, al=left?'left':'right';
  txt('WINNER',tx,382,18,c.accent,al,'#000',0,'Consolas');
  glowText(c.name,tx,438,60,'#fff1c6',c.color,al);
  txt('“'+c.winQuote+'”',tx,492,21,'#e8d4b8',al,'#000',2,'"Microsoft YaHei"');
  ctx.save(); ctx.translate(tx,545); ctx.transform(1,0,-.18,1,0,0);
  ctx.fillStyle=c.color; ctx.fillRect(left?0:-440,0,440,4); ctx.restore();
  txt(k.super?'SUPER ARTS FINISH':'K.O.  FINISH',tx,575,15,c.color,al,'#000',0,'Consolas');
  // fade to black
  if(t>120){ ctx.globalAlpha=1; ctx.fillStyle=`rgba(0,0,0,${clamp((t-120)/34,0,1)})`; ctx.fillRect(0,0,W,H); }
  ctx.restore();
}

function drawResults(){
  ctx.save(); ctx.fillStyle='rgba(3,1,5,.64)'; ctx.fillRect(0,0,W,H);
  const r=G.result||{kind:'versus',winner:0,maxCombo:0,timeElapsed:0};
  const wc=getChar(fighters[r.winner]?.char.key||'p1');
  let head='K.O.';
  if(r.kind==='arcade_win') head=(G.arcade && G.arcade.index+1<G.arcade.ladder.length)?'STAGE CLEAR':'ARCADE CLEAR';
  else if(r.kind==='arcade_lose') head='YOU LOSE';
  else head=wc.name+'  WINS';
  glowText(head,800,210,100,'#fff1c6','rgba(255,40,20,.8)','center');
  txt('MAX COMBO  '+r.maxCombo+'     TIME  '+r.timeElapsed+'s',800,320,20,'#ffd37b','center','#000',0,'Impact');
  if(r.kind!=='arcade_lose') txt('“'+wc.winQuote+'”',800,368,18,'#d8c1a2','center','#000',0,'"Microsoft YaHei"');
  if(r.kind==='arcade_win'){
    if(G.arcade && G.arcade.index+1<G.arcade.ladder.length){
      const next=getChar(G.arcade.ladder[G.arcade.index+1]);
      txt('NEXT: '+next.jp+' '+next.name,800,410,34,'#ffe3a0','center','#2a0508',4,'Impact');
      txt('PRESS ENTER TO CONTINUE',800,540,18,'#e8d4b8','center','#000',0,'"Microsoft YaHei"');
    } else {
      txt('ALL STAGES CLEAR',800,410,34,'#9fe8b0','center','#2a0508',4,'Impact');
      txt('PRESS ENTER FOR ENDING',800,540,18,'#e8d4b8','center','#000',0,'"Microsoft YaHei"');
    }
  } else if(r.kind==='arcade_lose'){
    if(G.arcade && G.arcade.continues>0){
      txt('CONTINUE?  '+G.arcade.continues,800,410,36,'#ff9a6b','center','#2a0508',4,'Impact');
      txt('PRESS ENTER TO RETRY   /   ESC TITLE',800,540,18,'#e8d4b8','center','#000',0,'"Microsoft YaHei"');
    } else {
      txt('GAME OVER',800,410,40,'#ff4a3a','center','#2a0508',5,'Impact');
      txt('PRESS ENTER FOR TITLE',800,540,18,'#e8d4b8','center','#000',0,'"Microsoft YaHei"');
    }
  } else {
    txt('PRESS ENTER TO REMATCH   /   C CHARACTER SELECT   /   ESC TITLE',800,430,17,'#e8d4b8','center','#000',0,'"Microsoft YaHei"');
  }
  if(window.__isTouch) txt('A 继续   ·   B 返回',800,620,14,'#b99570','center','#000',0,'"Microsoft YaHei"');
  ctx.restore();
}
function drawPause(){
  ctx.save(); ctx.fillStyle='rgba(3,1,5,.76)'; ctx.fillRect(0,0,W,H);
  glowText('PAUSED',800,220,90,'#fff1c6','rgba(255,80,20,.7)','center');
  const items=['RESUME','RESTART','CHARACTER SELECT','MAIN MENU'];
  for(let i=0;i<items.length;i++){
    const y=360+i*60, on=G.pauseMenu===i;
    if(on){ ctx.fillStyle='rgba(255,60,20,.25)'; ctx.fillRect(540,y-24,520,46); }
    txt(on?'▶':'',560,y,22,'#ffd36b','right');
    txt(items[i],600,y,28,on?'#fff5d6':'#c7a98c','left',on?'#2a0508':'#000',on?3:0,'Impact');
  }
  txt(window.__isTouch?'方向选择   /   A 确认   /   B 返回':'ESC 继续   /   M 静音   /   F 全屏',800,720,15,'#b99570','center','#000',0,'"Microsoft YaHei"');
  ctx.restore();
}

// ---------- render / loop ----------
function drawHitboxes(){
  for(const f of fighters){
    const polys=hurtPolys(f);
    const top=Math.min(...polys.map(p=>Math.min(...p.map(q=>q[1]))));
    ctx.save();
    ctx.lineWidth=2;
    for(const poly of polys){
      ctx.strokeStyle='rgba(120,210,255,.9)';
      ctx.fillStyle='rgba(70,160,255,.10)';
      ctx.beginPath();
      poly.forEach(([x,y],i)=>{ if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); });
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle='#bfe9ff'; ctx.font='12px Consolas,monospace'; ctx.textAlign='center';
    ctx.fillText(f.state.toUpperCase(),f.x,top-8);
    if(f.atk){
      const a=f.atk;
      if(a.frame>a.startup && a.frame<=a.startup+a.active){
        const ab=attackBox(f,a);
        ctx.strokeStyle='rgba(255,90,70,.95)';
        ctx.fillStyle='rgba(255,60,40,.14)';
        ctx.fillRect(ab.x1,ab.y1,ab.x2-ab.x1,ab.y2-ab.y1);
        ctx.strokeRect(ab.x1,ab.y1,ab.x2-ab.x1,ab.y2-ab.y1);
        ctx.fillStyle='#ffd0b0';
        ctx.fillText(`${a.startup}/${a.active}/${a.recovery}  F${a.frame}`,f.x,top-24);
      }
    }
    ctx.restore();
  }
}

function drawStageWalls(){
  const b=G.bounds||{left:120,right:1480};
  const col=G.stageDef?.key==='neon'?'80,150,255':(G.stageDef?.key==='factory'?'255,90,40':'255,150,60');
  const pulse=.12+.04*Math.sin(G.time*.05);
  for(const side of ['left','right']){
    const x=side==='left'?b.left:b.right;
    const g=ctx.createLinearGradient(x,0,x+(side==='left'?44:-44),0);
    g.addColorStop(0,`rgba(${col},${pulse})`); g.addColorStop(1,`rgba(${col},0)`);
    ctx.fillStyle=g; ctx.fillRect(side==='left'?x:x-44,0,44,H);
    ctx.strokeStyle=`rgba(${col},.38)`; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke();
  }
  if(G.wallFx && G.wallFx.t<32){
    const side=G.wallFx.side, x=side==='left'?b.left:b.right;
    const a=Math.max(0,1-G.wallFx.t/32);
    ctx.save(); ctx.globalCompositeOperation='lighter';
    const g=ctx.createRadialGradient(x,GROUND-120,10,x,GROUND-120,220*a+40);
    g.addColorStop(0,`rgba(255,235,170,${.55*a})`); g.addColorStop(1,'rgba(255,90,20,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,GROUND-120,220*a+40,0,TAU); ctx.fill();
    ctx.strokeStyle=`rgba(255,220,140,${.7*a})`; ctx.lineWidth=5;
    ctx.beginPath(); ctx.arc(x,GROUND-120,70+80*(1-a),0,TAU); ctx.stroke();
    ctx.restore();
  }
}

function drawFightScene(withHUD){
  drawBackground();
  drawStageWalls();
  ctx.save();
  if(G.shake>0 || Math.abs(G.camX)>0.1 || Math.abs(G.camY)>0.1) ctx.translate(rand(-G.shake,G.shake)+G.camX,rand(-G.shake,G.shake)+G.camY);
  if(G.trauma>0.02){ ctx.translate(800,450); ctx.rotate(rand(-.0035,.0035)*G.trauma); ctx.translate(-800,-450); }
  if(G.zoom!==1){ const fx=G.zoomFocusX||800, fy=G.zoomFocusY||450; ctx.translate(fx,fy); ctx.scale(G.zoom,G.zoom); ctx.translate(-fx,-fy); }
  for(const f of fighters){
    if(f.trail) for(const t of f.trail){
      if(t.life<=0) continue;
      ctx.save(); ctx.globalAlpha=.14*(t.life/14);
      const fake={...f,x:t.x,y:t.y,facing:t.facing,state:t.state,atk:t.atk,anim:t.anim};
      drawFighter(fake,true,.4);
      ctx.restore();
    }
  }
  const order=fighters.slice();
  if(['throw','commandthrow','airthrow'].includes(fighters[0].state) && fighters[1].throwHeld){ order[0]=fighters[1]; order[1]=fighters[0]; }
  for(const f of order) drawFighter(f);
  if(G.showBoxes) drawHitboxes();
  drawProjectiles();
  if(G.impact) drawImpact(G.impact);
  if(G.superMove && G.superMove.phase==='action') drawSuperWorld(G.superMove);
  ctx.restore();
  if(G.rush) drawRushFx();
  if(G.cracks) drawCracksFx();
  if(withHUD) drawHUD();
  if(withHUD && G.phase==='intro' && G.introQuote) drawIntroQuote();
  if(G.flash>0.01){
    ctx.save(); ctx.globalAlpha=Math.min(.75,G.flash); ctx.fillStyle=G.phase==='ko'?'#fff1c6':'#fff'; ctx.fillRect(0,0,W,H); ctx.restore();
  }
}
function render(){
  updateTouchUI();
  ctx.clearRect(0,0,W,H);
  if(G.screen==='title'){ drawTitle(); return; }
  if(G.screen==='charselect'){ drawCharSelect(); return; }
  if(G.screen==='stageselect'){ drawStageSelect(); return; }
  if(G.screen==='options'){ drawOptions(); return; }
  if(G.screen==='howto'){ drawHowTo(); return; }
  if(G.screen==='credits'){ drawCredits(); return; }
  if(G.screen==='ending'){ drawEnding(); return; }
  if(G.screen==='results'){ drawFightScene(false); drawResults(); return; }
  if(G.screen==='fight'){
    const koCam=G.phase==='ko' && G.koCinema;
    drawFightScene(!koCam);
    if(G.superMove && G.superMove.phase==='cutin') drawSuperCutin(G.superMove);
    if(koCam) drawKOCinema(G.koCinema);
    if(G.paused) drawPause();
    return;
  }
}

let last=performance.now(), acc=0;
function loop(now){
  const dt=Math.min(.08,(now-last)/1000); last=now;
  acc+=dt;
  while(acc>1/FPS){ update(); acc-=1/FPS; }
  render();
  requestAnimationFrame(loop);
}

// boot
window.addEventListener('error', e=>{
  if(!e || !e.error) return;
  const f=document.getElementById('fatal'); if(f) f.style.display='flex';
});
fighters=[makeFighter(0,450,1,'p1'), makeFighter(1,1150,-1,'p2')];
applySettings();
window.__game={ get G(){return G;}, get fighters(){return fighters;}, CHARS, GROUND, hurtBox, hurtBoxes, hurtPolys, attackBox, tryAttack, tryThrow, tryThrowTech, tryDash, tryUkemi, startMatch, startRound, setSelection, confirmChar, confirmStage, resultsAction };
requestAnimationFrame(loop);

})();
