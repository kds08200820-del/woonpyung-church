/* nehemiah2.js — 느헤미야 성벽 쌓기 시즌 2: 화면 · 조작 · 혼자 하기 (2027-01-02 담임목사 지시)
 * 게셈 → 도비야 → 산발랏을 차례로 이기면 52일 성벽 완성(느 6:15). 깬 곳은 이 기기에만 남는다. 콘솔: [nehemiah2.js] v20270103nb2 */
console.log('[nehemiah2.js] v20270103nb2');
{
const $=i=>document.getElementById(i),el=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e};
const PIC={stone:'images/ssgame/b013.webp',neh:'images/ssgame/neh.webp',cheer:'images/ssgame/neh_cheer.webp',bg:'images/ssgame/bg_wall.webp'};
const SIZE=W*H,EMPTY='0'.repeat(SIZE),CELLS=/^[0-8a-gA-F]+$/,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const seed=()=>Math.random()*2**31|0,sleep=ms=>new Promise(r=>setTimeout(r,ms));
const store={get(k,d){try{return JSON.parse(localStorage.getItem('neh2_'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('neh2_'+k,JSON.stringify(v))}catch{}}};
const VERSES=[['이에 우리가 성을 건축하여 전부가 연결되고 높이가 절반에 이르렀으니 이는 백성이 마음 들여 일을 하였음이니라','느 4:6'],['여호와로 인하여 기뻐하는 것이 너희의 힘이니라','느 8:10'],['우리 하나님이 우리를 위하여 싸우시리라','느 4:20'],['하늘의 하나님이 우리를 형통하게 하시리니 그의 종들인 우리가 일어나 건축하려니와','느 2:20']];

/* ---------- 소리: 음원 없이 그 자리에서 만든다 ---------- */
let AC=null,quiet=store.get('mute',false);
function tone(f,at,len,type='triangle',v=.12){const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+at;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.0008,t+len);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+len+.02)}
function snd(k,n=1){if(quiet)return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();
  if(k==='set')tone(130,0,.09,'square',.04);if(k==='line')for(let i=0;i<n+1;i++)tone(392*2**([0,4,7,12,16][i]/12),i*.06,.22);
  if(k==='hit')tone(150,0,.22,'sine',.16);if(k==='boom'){tone(90,0,.4,'sawtooth',.1);tone(55,.05,.5,'sine',.2)}if(k==='horn'){tone(392,0,.25,'sawtooth',.05);tone(523,.2,.5,'sawtooth',.05)}
  if(k==='get')tone(880,0,.14);if(k==='win')[0,4,7,12,7,12,16].forEach((s,i)=>tone(392*2**(s/12),i*.11,.3));if(k==='lose'){tone(262,0,.25);tone(196,.2,.4)}}catch{}}
function muteLabel(){$('mute').textContent=quiet?'소리 켜기':'소리 끄기'}muteLabel();
$('mute').onclick=()=>{quiet=!quiet;store.set('mute',quiet);muteLabel();snd('get')};

/* ---------- 아이템 그림 ---------- */
const ICON=['M13.500 10.500l2.500-3c1-1.200 2.500-.5 3.500-2M20.500 2.500v1M22.500 5.500h-1M22 8l-.7-.7','M3 21l6.500-6.500M8 12.500l9-9.500 4 4-9.500 9zM8 12.500l3.500 3.500','M12 3l8 3v5.500c0 5-3.500 8-8 9.500-4.500-1.500-8-4.500-8-9.500V6z','M3 10.500v3l4 .5 12 5V5L7 10zM7 14l1.500 5h2.500l-1-4','M3 5.500h18v13H3zM3 6l9 7.500L21 6','M2.500 20h19l-3-6h-5l-2-5h-5l-1 5h-2zM8 14h5M10.500 20v-6'];
const BALL=new Path2D('M4 15a6 6 0 1 0 12 0a6 6 0 1 0-12 0');
const P2=ICON.map(d=>new Path2D(d)),svg=i=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',ICON[i]);p.setAttribute('style','fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round');s.append(p);if(!i){const b=p.cloneNode();b.setAttribute('d','M4 15a6 6 0 1 0 12 0a6 6 0 1 0-12 0');b.setAttribute('style','fill:currentColor');s.append(b)}return s};

/* ---------- 그리기 ---------- */
const TINT=['#d8b27a','#f0e2c2','#c98d5a','#b9b3a4','#e0c08e','#a88462','#cfc4ae'],RUBBLE='#6f6a66',TAG='#fff6de';
const img={};for(const k in PIC){img[k]=new Image();img[k].src=PIC[k]}
const tiles={};
function tile(color){ // 시즌 1의 돌 그림에 성벽 돌빛을 입힌다
  if(tiles[color])return tiles[color];if(!img.stone.complete||!img.stone.naturalWidth)return null;
  const c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d');x.drawImage(img.stone,0,0,96,96);x.globalCompositeOperation='multiply';x.fillStyle=color;x.fillRect(0,0,96,96);x.globalCompositeOperation='destination-in';x.drawImage(img.stone,0,0,96,96);return tiles[color]=c}
function stone(x,X,Y,s,ch){
  const it='ABCDEF'.indexOf(ch),n='abcdefg'.indexOf(ch),color=it>=0?TAG:ch==='8'?RUBBLE:TINT[n>=0?n:+ch-1],t=tile(color);
  if(t)x.drawImage(t,X+.5,Y+.5,s-1,s-1);else{x.fillStyle=color;x.fillRect(X+.5,Y+.5,s-1,s-1)}
  if(it>=0){x.save();x.translate(X+s*.14,Y+s*.14);x.scale(s*.72/24,s*.72/24);x.strokeStyle='#7a2c12';x.lineWidth=s>14?2.6:3.5;x.lineCap=x.lineJoin='round';x.stroke(P2[it]);if(!it){x.fillStyle='#7a2c12';x.fill(BALL)}x.restore()}}
function fit(c,w,h){const d=Math.min(devicePixelRatio||1,3);if(c.w!==w||c.h!==h||c.d!==d){c.w=w;c.h=h;c.d=d;c.width=w*d;c.height=h*d;c.style.width=w+'px';c.style.height=h+'px'}const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);return x}
function board(c,s,str,o={}){
  const w=W*s,h=H*s,x=fit(c,w,h);x.clearRect(0,0,w,h);x.fillStyle='#f5f5f7';x.beginPath();x.roundRect(0,0,w,h,Math.min(8,s*.4));x.fill();
  x.save();if(o.quake>0&&!calm)x.translate((Math.random()-.5)*s*.4,0);
  const g=o.ghost;if(g&&!g.over){const y=g.ghost();if(y!==g.y){x.strokeStyle='#a9a29a';x.lineWidth=1.5;g.m.forEach((r,i)=>r.forEach((v,j)=>{if(v&&y+i>=TOP){x.beginPath();x.roundRect((g.x+j)*s+2,(y+i-TOP)*s+2,s-4,s-4,s*.14);x.stroke()}}))}}
  for(let i=0;i<SIZE;i++)if(str[i]!=='0')stone(x,i%W*s,(i/W|0)*s,s,str[i]);
  if(o.fx){x.globalAlpha=1-o.fx.t/240;x.fillStyle='#fff';for(const r of o.fx.rows)x.fillRect(0,r*s,w,s);x.globalAlpha=1}
  if(o.boom){const k=o.boom.t/350;x.globalAlpha=1-k;x.fillStyle='#ffb84d';x.beginPath();x.arc(w/2,(o.boom.y+2)*s,w*(.2+k*.6),0,7);x.fill();x.globalAlpha=1}
  x.restore();
  if(o.incoming){const q=Math.min(o.incoming,H)*s;x.fillStyle='#c8431f';x.beginPath();x.roundRect(0,h-q,4,q,2);x.fill()}
  if(o.shield>0){x.strokeStyle='#2f6fb5';x.lineWidth=3;x.globalAlpha=o.shield<1500&&o.shield%300<150?.3:1;x.beginPath();x.roundRect(1.5,1.5,w-3,h-3,8);x.stroke();x.globalAlpha=1}
  if(o.fog>0){const y=h*.34;x.fillStyle='#f6e9c8';x.strokeStyle='#b99a5e';x.lineWidth=1.5;x.beginPath();x.roundRect(6,y,w-12,h-y-6,6);x.fill();x.stroke();x.beginPath();x.moveTo(6,y);x.lineTo(w/2,y+(h-y)*.45);x.lineTo(w-6,y);x.stroke();x.fillStyle='#a5321a';x.beginPath();x.arc(w/2,y+(h-y)*.45,s*.8,0,7);x.fill()}
}
function nextUp(c,list,s,w){const h=s*2.5,x=fit(c,w,Math.round(h*list.length));x.clearRect(0,0,w,h*list.length);
  list.forEach((k,n)=>{const cs=[];SHAPES[k].forEach((r,i)=>r.forEach((v,j)=>v&&cs.push([j,i])));const lo=Math.min(...cs.map(p=>p[1]));cs.forEach(([j,i])=>stone(x,j*s,n*h+(i-lo)*s,s,String(k+1)))})}

/* ---------- 화면 ---------- */
const SCREENS=['gate','home','solo','how','game','end'];let screen='gate',deep=false,quietBack=false;
// 휴대폰의 뒤로 가기는 첫 화면으로 한 단계만 돌아간다
function show(id){screen=id;for(const s of SCREENS)$(s).hidden=s!==id;
  if(id!=='home'&&!deep){deep=true;history.pushState({neh2:1},'')}else if(id==='home'&&deep){deep=false;quietBack=true;history.back()}}
addEventListener('popstate',()=>{if(quietBack){quietBack=false;return}if(deep){deep=false;goHome()}});
let cell=20,small=8;
function layout(){
  if($('game').hidden)return;
  const wide=getComputedStyle($('pad')).display==='none',h=innerHeight-44-$('verse').offsetHeight-(wide?$('keys').offsetHeight:$('pad').offsetHeight)-14;
  cell=Math.max(11,Math.floor(Math.min(h/H,(innerWidth-(wide?190:94)-28)/W,38)));
  small=wide?Math.min(16,Math.floor(cell*.5)):Math.min(8.8,Math.max(5,(cell*H-45-148-50)/H));
}
addEventListener('resize',layout);
function say(big,sub='',btns=[],o={}){
  const e=$('say');e.replaceChildren();e.hidden=!big;if(!big)return;
  if(o.pic){const i=new Image();i.src=o.pic;i.alt='';e.append(i)}
  e.append(el('b',big,o.big?'big':''));if(sub)e.append(el('i',sub));
  btns.forEach(([t,f],n)=>{const q=el('button',t,n?'plain':'main');q.onclick=()=>f(q);e.append(q)})}
let toastT=0;function toast(t){const e=$('toast');e.firstChild.textContent=t;e.className='on';clearTimeout(toastT);toastT=setTimeout(()=>e.className='',1900)}
function seg(box,names,val,f){const d=$(box);d.replaceChildren();names.forEach((n,i)=>{const b=el('button',n);b.type='button';b.setAttribute('aria-pressed',i===val);b.onclick=()=>{seg(box,names,i,f);f(i)};d.append(b)})}

/* ---------- 한 판 ---------- */
let M=null;
function begin(o){
  const sd=o.seed;let me,it=null,bot=null;
  if(o.net)me=new Game(sd,{items:o.items});else({me,it,bot}=foeGames(o.foe,o.lv,sd));
  const v=VERSES[sd%VERSES.length];
  M={...o,me,it,bot,view:EMPTY,vlines:0,phase:'count',left:3000,taken:0,botTaken:0,shown:'',letter:0,verse:v[0].split(' '),ref:v[1],lit:-1,pc:1,hits:[]};
  $('where').textContent=o.net?(o.items?'아이템전':'실력전'):LEVELS[o.lv]+' '+(o.foe+1)+'판';$('oname').textContent=o.net?o.net.oppName():FOES[o.foe].n;
  $('items').hidden=!me.useItems;itemSig='';show('game');drawVerse();layout();say('3','',[],{big:true})}
function drawVerse(){
  const n=M.me.done?M.verse.length:Math.floor(Math.min(1,M.me.lines/M.me.goal)*M.verse.length);if(M.lit===M.me.lines)return;M.lit=M.me.lines;
  const d=$('verse');d.replaceChildren();M.verse.forEach((w,i)=>{d.append(el(i<n?'span':'i',w),' ')});if(n===M.verse.length)d.append(el('small',M.ref));
  const p=$('prog');p.replaceChildren();for(let i=0;i<M.me.goal;i++)p.append(el('i',null,i<M.me.lines?'on':''));p.setAttribute('aria-label','성벽 '+M.me.lines+'단')}
const used=t=>ITEMS[t][0]+eul(ITEMS[t][0])+' 썼습니다';
let itemSig='';
function drawItems(){const s=M.me.items.join();if(s===itemSig&&$('items').childElementCount)return;itemSig=s;const d=$('items');d.replaceChildren();
  for(let i=0;i<3;i++){const t=M.me.items[i],b=el('button');if(t==null){b.disabled=true;b.setAttribute('aria-label','빈 아이템 칸')}else{b.append(svg(t),ITEMS[t][0]);b.title=ITEMS[t][1];b.addEventListener('pointerdown',e=>{e.preventDefault();useItem(i)});b.onclick=e=>{if(!e.detail)useItem(i)}}d.append(b)}}
function useItem(i){if(!live())return;const t=M.me.use(i);if(t==null)return;
  snd(t===0?'boom':t===3?'horn':'get');if(t>=3){if(M.net)M.net.throw(t);else toast(M.it.suffer(t)?used(t):'상대가 방패로 막았습니다')}}
function hurt(t,who){if(M.phase!=='play')return;const ok=M.me.suffer(t);toast(ok?who+': '+ITEMS[t][0]:'방패로 막았습니다');snd(t===3?'horn':'hit')}
function finish(result,why=''){if(!M||M.phase==='end')return;M.phase='end';M.result=result;M.shown='';snd(result==='win'?'win':'lose');drawVerse();if(M.net)M.net.settle(result);ending(why)}
function ending(why=''){
  const win=M.result==='win',home=['처음으로',goHome];
  if(!M.net){
    const i=M.foe,lv=M.lv,f=FOES[i];
    if(win){const c=store.get('clear',[0,0,0]);if(c[lv]<i+1){c[lv]=i+1;store.set('clear',c)}if(i===2){setTimeout(finale,1100);return say('산발랏을 이겼습니다','',[],{pic:PIC.cheer})}
      return say(f.n+eul(f.n)+' 이겼습니다','다음은 '+FOES[i+1].n+(i===1?', 끝판왕입니다':'입니다'),[['다음 판',()=>begin({foe:i+1,lv,seed:seed()})],home],{pic:PIC.cheer})}
    return say('성벽이 무너졌습니다','느헤미야는 다시 쌓았습니다',[['다시 하기',()=>begin({foe:i,lv,seed:seed()})],home])}
  const t={win:'이겼습니다',lose:'졌습니다',draw:'비겼습니다'}[M.result],o=win?{pic:PIC.cheer}:{};
  if(M.gone)return say(t,why||'상대가 나갔습니다',[...(M.net.role==='host'?[['새 상대 기다리기',()=>M.net.reopen()]]:[]),home],o);
  say(t,why,[['한 판 더',q=>{q.textContent='상대를 기다리는 중';q.disabled=true;M.net.again()}],home],o)}
const eul=n=>(n.charCodeAt(n.length-1)-44032)%28?'을':'를';
function freeze(){if(document.hidden)return'멈춤';if(M.net&&M.net.away())return M.net.online()?'상대를 기다립니다':'연결이 끊겼습니다';return''}
let last=0;
function frame(t){
  requestAnimationFrame(frame);const dt=Math.min(100,t-last||0);last=t;
  if(screen==='home')return demo(dt);if(screen==='end')return drawEnd(dt);
  if(screen!=='game'||!M)return;
  const g=M.me;
  if(M.phase!=='end'){
    const f=freeze();
    if(f){if(M.shown!==f){M.shown=f;say(f)}M.net&&M.net.watchdog()}
    else if(M.phase==='count'){M.left-=dt;const n=Math.ceil(M.left/1000)+'';if(M.left<=0){M.phase='play';M.shown='';say('')}else if(M.shown!==n){M.shown=n;say(n,M.net?'':FOES[M.foe].d+' '+FOES[M.foe].n,[],{big:true})}}
    else{
      if(M.shown){M.shown='';say('')}
      repeat(dt);const inc=g.incoming;g.tick(dt);
      if(M.bot){
        const o=M.it,f=FOES[M.foe];M.bot.tick(dt);o.tick(dt);const u=M.bot.item(dt);if(u>=3)hurt(u,f.n);
        if(f.letter&&(M.letter+=dt)>f.letter){M.letter=0;hurt(4,f.n)}
        if(g.sent>M.taken){o.receive(g.sent-M.taken);M.taken=g.sent}
        if(o.sent>M.botTaken){g.receive(o.sent-M.botTaken);M.botTaken=o.sent}
      }
      if(g.incoming>inc)snd('hit');
      if(g.pieces!==M.pc){M.pc=g.pieces;if(!g.fx)snd('set')}
      if(M.lit!==g.lines){snd('line',g.fx?g.fx.rows.length:1);if(g.combo>1)toast(g.combo+'번 연속')}
      if(g.got!=null){const k=g.got;g.got=null;snd('get');toast(ITEMS[k][0]+': '+ITEMS[k][1])}
      if(M.net)M.net.push(g);
      if(g.done)finish('win','성벽을 완성했습니다');else if(g.dead)finish('lose');else if(M.it&&M.it.dead)finish('win');
    }
  }
  drawVerse();drawItems();const hide=M.phase==='count';
  board($('c1'),cell,hide?EMPTY:g.cells(),hide?{}:{ghost:g,fx:g.fx,boom:g.boom,incoming:g.incoming,shield:g.shield,fog:g.fog,quake:g.quake});
  board($('c2'),small,M.it?(hide?EMPTY:M.it.cells()):M.view,M.it?{fog:M.it.fog,quake:M.it.quake,shield:M.it.shield}:{});
  nextUp($('nx'),g.queue.slice(0,innerWidth<700?1:2),13,60);
}

/* ---------- 첫 화면: 혼자 도는 시범 ---------- */
let D=null;
function demo(dt){if(!D||D.g.over){const g=new Game(seed(),{items:true});D={g,b:new Bot(g,700)};for(let i=0;i<700;i++){D.b.tick(16);g.tick(16)}}
  if(!calm){D.b.tick(dt);D.g.tick(dt)}board($('d1'),11,D.g.cells(),{fx:D.g.fx})}

/* ---------- 완성 장면 ---------- */
let E=null;function finale(){if(!M||M.net)return;M=null;E={t:0};show('end');snd('win')}
function drawEnd(dt){
  E.t+=dt;const c=$('ec'),w=innerWidth,h=innerHeight,x=fit(c,w,h),k=calm?1:Math.min(1,E.t/5200),b=img.bg,foot=c.nextElementSibling.offsetHeight,H0=h-foot;
  const z=Math.max(w/b.naturalWidth,h/b.naturalHeight);x.drawImage(b,(w-b.naturalWidth*z)/2,Math.min(0,-h*.06),b.naturalWidth*z,b.naturalHeight*z);
  const s=Math.max(26,Math.min(44,w/11)),rows=Math.min(7,Math.floor(H0*.45/s)),cols=Math.ceil(w/s)+1,total=rows*cols;
  for(let i=0;i<total*k;i++){const r=i/cols|0,q=i%cols;stone(x,q*s-(r%2?s/2:0),H0-(r+1)*s,s,String((i*5+r)%7+1))}
  if(k===1)for(let q=0;q<cols;q+=2)stone(x,q*s-(rows%2?s/2:0),H0-(rows+1)*s,s,'2');
  const n=k===1?img.cheer:img.neh,nh=Math.min(190,H0*.34),nw=nh*n.naturalWidth/n.naturalHeight;x.drawImage(n,w/2-nw/2,H0-nh-(k===1?rows*s:Math.floor(rows*k)*s),nw,nh);
  const d=Math.max(1,Math.round(52*k));if(E.d!==d){E.d=d;$('eday').textContent=d<52?d+'일째':'52일 만에 성벽을 완성했습니다'}}

/* ---------- 조작 ---------- */
const act={left:g=>g.move(-1),right:g=>g.move(1),down:g=>{if(!g.down())g.rest+=70},rot:g=>g.rotate(),hard:g=>g.hard()};
const live=()=>screen==='game'&&M&&M.phase==='play'&&!M.shown;
let held=null,heldT=0,heldN=0;
function press(k){if(live())act[k](M.me);if(k==='left'||k==='right'||k==='down'){held=k;heldT=k==='down'?-90:-170;heldN=live()?M.me.pieces:0}}
function release(k){if(held===k)held=null}
// 아래로 계속 내리면 빠르게 떨어진다. 돌이 놓이면 잠깐 쉬어 다음 돌까지 딸려 내려가지 않게 한다
function repeat(dt){if(!held)return;const g=M.me,every=held==='down'?26:45;if(held==='down'&&g.pieces!==heldN){heldN=g.pieces;heldT=-320}heldT+=dt;while(heldT>=every&&held){heldT-=every;act[held](g)}}
{const s=$('stick');let id=null,dir=null;
  const set=d=>{if(d===dir)return;if(dir)release(dir);dir=d;s.querySelectorAll('svg').forEach(v=>v.classList.toggle('on',v.dataset.d===d));if(d)press(d)};
  const at=e=>{const r=s.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,l=Math.hypot(x,y),m=Math.min(1,30/(l||1));s.style.setProperty('--x',x*m+'px');s.style.setProperty('--y',y*m+'px');
    if(l<15)return set(null);const ax=Math.abs(x),ay=Math.abs(y);if(dir&&Math.abs(ax-ay)<l*.18)return; // 비스듬한 곳에서는 누르던 쪽을 지킨다
    set(ax>ay?(x<0?'left':'right'):(y<0?'rot':'down'))};
  const off=e=>{if(e.pointerId!==id)return;id=null;set(null);s.style.setProperty('--x','0px');s.style.setProperty('--y','0px')};
  s.addEventListener('pointerdown',e=>{if(id!=null)return;e.preventDefault();id=e.pointerId;try{s.setPointerCapture(id)}catch{}at(e)});
  s.addEventListener('pointermove',e=>{if(e.pointerId===id)at(e)});for(const v of['pointerup','pointercancel','lostpointercapture'])s.addEventListener(v,off)}
$('turn').addEventListener('pointerdown',e=>{e.preventDefault();press('rot')});$('turn').onclick=e=>{if(!e.detail)press('rot')};
document.addEventListener('contextmenu',e=>{if(screen==='game')e.preventDefault()});
const KEY={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'down',ArrowUp:'rot',Space:'hard'};
addEventListener('keydown',e=>{if(screen!=='game'||!M||M.phase==='end')return;const n={Digit1:0,Digit2:1,Digit3:2}[e.code];if(n!=null&&!e.repeat)return useItem(n);const k=KEY[e.code];if(!k)return;e.preventDefault();if(!e.repeat)press(k)});
addEventListener('keyup',e=>KEY[e.code]&&release(KEY[e.code]));addEventListener('blur',()=>held=null);

/* ---------- 혼자 하기 ---------- */
let lv=store.get('lv',0);
function solo(){const c=store.get('clear',[0,0,0]);seg('lv',LEVELS,lv,i=>{lv=i;store.set('lv',i);solo()});const d=$('foes');d.replaceChildren();
  FOES.forEach((f,i)=>{const li=el('li'),t=el('div'),b=el('button',c[lv]>i?'다시':'겨루기');t.append(el('b',f.n),el('small',f.d+', '+f.r+(c[lv]>i?', 이김':'')));b.disabled=i>c[lv];b.onclick=()=>begin({foe:i,lv,seed:seed()});li.append(el('span',i+1,'n'),t,b);d.append(li)});show('solo')}
$('toSolo').onclick=solo;
ITEMS.forEach((t,i)=>{const li=el('li'),d=el('div');d.append(el('b',t[0]),el('small',t[1]));li.append(svg(i),d);$('inv').append(li)});$('toHow').onclick=()=>show('how');

document.addEventListener('visibilitychange',()=>{held=null});
function goHome(){M=null;E=null;say('');show('home')}
document.querySelectorAll('[data-home]').forEach(b=>b.onclick=goHome);

/* ---------- 들어오기: 정회원만 ---------- */
PlayRoom.gate().then(()=>{show('home');requestAnimationFrame(frame)},e=>{$('gateh').textContent=e.title;$('gatep').textContent=e.message;$('gatea').hidden=false});
}
