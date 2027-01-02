/* nehemiah2-rules.js — 느헤미야 성벽 쌓기 시즌 2의 규칙(2027-01-02 담임목사 지시). 화면과 통신을 모른다.
 * 시험: node tools/sqltest/nehemiah2.test.mjs · 콘솔: [nehemiah2-rules.js] v20270102nb1 */
console.log('[nehemiah2-rules.js] v20270102nb1');
// 규칙만 담은 부분. 화면과 통신을 모른다.
const W=9,H=18,TOP=2,R=H+TOP;          // 위쪽 두 줄은 보이지 않는다
const GOAL=20;                         // 이만큼 줄을 지우면 성벽 완성
const ATTACK=[0,1,2,4,6];              // 한 번에 지운 줄 수에 따라 상대에게 가는 방해 줄
// 아이템. 앞의 셋은 나를 돕고, 뒤의 셋은 상대를 방해한다.
const ITEMS=[['폭탄','맨 위 네 줄을 날립니다'],['흙손','빈틈을 메웁니다'],['방패','8초 동안 방해를 막습니다'],['나팔','상대 성벽을 흔듭니다'],['편지','상대 화면을 잠깐 가립니다'],['돌무더기','상대에게 방해 줄 셋을 보냅니다']];
const SHAPES=[["0000","1111","0000","0000"],["11","11"],["010","111","000"],["011","110","000"],["110","011","000"],["100","111","000"],["001","111","000"]].map(s=>s.map(r=>[...r].map(Number)));
function rng(a){return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const turn=m=>m.map((_,y)=>m.map((_,x)=>m[m.length-1-x][y]));  // 시계 방향
class Game{
  constructor(seed,o={}){
    this.useItems=!!o.items;this.goal=o.goal||GOAL;this.items=[];this.got=null;this.combo=0;this.shield=0;this.fog=0;this.quake=0;this.boom=null;this.itemRand=rng(seed^0x5bd1e995);
    this.rows=Array.from({length:R},()=>Array(W).fill(0));
    this.rand=rng(seed);this.queue=[];
    this.sent=0;this.incoming=0;this.lines=0;this.dead=false;this.time=0;this.fx=null;this.pieces=0;this.spawn();
  }
  get done(){return this.lines>=this.goal}
  fill(){while(this.queue.length<5){const b=[0,1,2,3,4,5,6];for(let i=6;i;i--){const j=this.rand()*(i+1)|0;[b[i],b[j]]=[b[j],b[i]]}this.queue.push(...b)}}
  spawn(k){
    this.fill();if(k==null)k=this.queue.shift();this.fill();
    this.k=k;this.m=SHAPES[k].map(r=>r.slice());
    if(this.useItems&&this.pieces%4===2){const c=[];this.m.forEach((r,i)=>r.forEach((v,j)=>v&&c.push([i,j])));const[i,j]=c[this.itemRand()*4|0];this.m[i][j]=10+(this.itemRand()*ITEMS.length|0)}
    this.x=(W-this.m.length)>>1;this.y=0;
    this.fall=this.rest=this.slides=0;this.pieces++;
    if(this.hit(this.m,this.x,this.y))this.dead=true;
  }
  hit(m,x,y){for(let r=0;r<m.length;r++)for(let c=0;c<m.length;c++)if(m[r][c]){const X=x+c,Y=y+r;if(X<0||X>=W||Y>=R||(Y>=0&&this.rows[Y][X]))return true}return false}
  get over(){return this.dead||this.done}
  move(d){if(this.over||this.hit(this.m,this.x+d,this.y))return false;this.x+=d;this.nudge();return true}
  rotate(){
    if(this.over)return false;const m=turn(this.m);
    for(const[dx,dy]of[[0,0],[-1,0],[1,0],[0,-1],[-1,-1],[1,-1],[-2,0],[2,0],[0,-2]])if(!this.hit(m,this.x+dx,this.y+dy)){this.m=m;this.x+=dx;this.y+=dy;this.nudge();return true}
    return false}
  nudge(){if(this.slides<12){this.rest=0;this.slides++}}
  down(){if(this.over||this.hit(this.m,this.x,this.y+1))return false;this.y++;this.fall=0;return true}
  hard(){if(this.over)return;while(this.down());this.lock()}
  ghost(){let y=this.y;while(!this.hit(this.m,this.x,y+1))y++;return y}
  lock(){
    let seen=false,out=false;
    this.m.forEach((r,i)=>r.forEach((v,j)=>{if(!v)return;const Y=this.y+i;if(Y<0)out=true;else{this.rows[Y][this.x+j]=v>1?v:this.k+1;if(Y>=TOP)seen=true}}));
    if(out){this.dead=true;return}  // 방해로 밀려 올라가 천장 밖에 놓이면 진다
    const full=[];this.rows.forEach((r,i)=>{if(r.every(Boolean))full.push(i)});
    if(full.length){
      this.combo++;for(const i of full)for(const v of this.rows[i])if(v>=10){this.got=v-10;if(this.items.length<3)this.items.push(v-10)}
      this.rows=this.rows.filter((_,i)=>!full.includes(i));
      while(this.rows.length<R)this.rows.unshift(Array(W).fill(0));
      this.fx={rows:full.map(i=>i-TOP),t:0};this.lines+=full.length;
      let a=ATTACK[full.length]+(this.combo>1?1:0);const c=Math.min(a,this.incoming);this.incoming-=c;this.sent+=a-c; // 먼저 막고, 남은 만큼 보낸다
      if(this.done)return;
    }else{
      this.combo=0;if(!seen){this.dead=true;return}
      if(this.incoming){
        const n=Math.min(this.incoming,8),h=Math.random()*W|0;this.incoming-=n;
        for(let i=0;i<n;i++){if(this.rows.shift().some(Boolean))this.dead=true;this.rows.push(Array.from({length:W},(_,x)=>x===h?0:8))}
        if(this.dead)return;
      }
    }
    this.spawn();
  }
  receive(n){if(this.shield<=0)this.incoming+=n}
  use(i){ // 쓴 아이템 번호를 돌려준다. 3 이상이면 상대에게 전한다
    if(this.over||this.items[i]==null)return null;const t=this.items.splice(i,1)[0];
    if(t===0){let n=4,f=this.rows.findIndex(r=>r.some(Boolean));if(f>=0){this.boom={y:f-TOP,t:0};for(;n--&&f<R;f++)this.rows[f]=Array(W).fill(0)}}
    if(t===1){for(let x=0;x<W;x++){const c=this.rows.map(r=>r[x]).filter(Boolean);for(let y=0;y<R;y++)this.rows[y][x]=c[y-(R-c.length)]||0}
      const k=this.rows.filter(r=>!r.every(Boolean)),n=R-k.length;if(n){this.fx={rows:Array.from({length:n},(_,i)=>H-1-i),t:0};this.lines+=n}while(k.length<R)k.unshift(Array(W).fill(0));this.rows=k}
    if(t===2){this.incoming=0;this.shield=8000}
    this.clear();return t}
  suffer(t){ // 상대가 쓴 방해 아이템. 방패가 있으면 막는다
    if(this.over)return false;if(this.shield>0)return false;
    if(t===3){this.quake=500;this.rows=this.rows.map(r=>{const d=Math.random()<.5?1:W-1;return r.map((_,x)=>r[(x+d)%W])});this.clear()}
    if(t===4)this.fog=4500;if(t===5)this.incoming+=3;return true}
  clear(){let n=0;while(!this.over&&this.hit(this.m,this.x,this.y)&&n++<6)this.y--}
  speed(){return Math.max(120,820*Math.pow(.87,this.time/20000))}
  tick(dt){
    if(this.fx&&(this.fx.t+=dt)>240)this.fx=null;
    if(this.boom&&(this.boom.t+=dt)>350)this.boom=null;if(this.quake>0)this.quake-=dt;
    if(this.over)return;this.time+=dt;if(this.shield>0)this.shield-=dt;if(this.fog>0)this.fog-=dt;
    if(this.hit(this.m,this.x,this.y+1)){if((this.rest+=dt)>=480)this.lock();return}
    this.fall+=dt;const s=this.speed();while(this.fall>=s){this.fall-=s;if(this.hit(this.m,this.x,this.y+1))break;this.y++}
  }
  cells(){ // 보이는 칸을 글자로. 0 빈칸, 1~7 놓인 돌, 8 방해 돌, a~g 내려오는 돌, A~F 아이템이 든 돌
    const g=this.rows.slice(TOP).map(r=>r.map(v=>v>=10?'ABCDEF'[v-10]:v));
    if(!this.over)this.m.forEach((r,i)=>r.forEach((v,j)=>{const y=this.y+i-TOP;if(v&&y>=0)g[y][this.x+j]=v>1?'ABCDEF'[v-10]:'abcdefg'[this.k]}));
    return g.map(r=>r.join('')).join('')}
}
class Bot{ // 연습 상대
  constructor(game,ms){this.g=game;this.ms=ms;this.n=0;this.wait=0}
  item(dt){ // 얻은 아이템은 조금 있다가 쓴다. 폭탄과 흙손은 돌이 높을 때만
    const g=this.g;if(!g.items.length||g.over)return null;if((this.wait+=dt)<2500)return null;
    const high=g.rows.findIndex(r=>r.some(Boolean))<R-9,i=g.items.findIndex(t=>t>1||high);if(i<0&&g.items.length<3)return null;this.wait=0;return g.use(Math.max(0,i))}
  plan(){
    const g=this.g;let best=-1e9,m=g.m;this.to={r:0,x:g.x};
    for(let r=0;r<4;r++){
      for(let x=-2;x<W;x++){if(g.hit(m,x,g.y))continue;let y=g.y;while(!g.hit(m,x,y+1))y++;
        const b=g.rows.map(r=>r.slice());m.forEach((q,i)=>q.forEach((v,j)=>{if(v)b[y+i][x+j]=1}));
        const k=b.filter(r=>!r.every(Boolean)),n=R-k.length,hs=[];let holes=0,bump=0;
        for(let c=0;c<W;c++){let t=k.findIndex(r=>r[c]);if(t<0)t=k.length;hs.push(k.length-t);for(let i=t;i<k.length;i++)if(!k[i][c])holes++}
        for(let c=1;c<W;c++)bump+=Math.abs(hs[c]-hs[c-1]);
        const s=.76*n-.51*hs.reduce((a,b)=>a+b)-.9*holes-.18*bump;
        if(s>best){best=s;this.to={r,x}}}
      m=turn(m)}
  }
  tick(dt){
    const g=this.g;if(g.over)return;
    if(this.n!==g.pieces){this.n=g.pieces;this.t=this.r=this.step=0;this.plan()}
    this.t+=dt;this.step+=dt;if(this.step<this.ms/10)return;this.step=0;
    if(this.r<this.to.r){g.rotate();this.r++}
    else if(g.x!==this.to.x&&g.move(Math.sign(this.to.x-g.x))){}
    else if(this.t>=this.ms)g.hard();
  }
}
// 혼자 하기. 느헤미야를 방해한 세 사람(느 2:19, 4:1-8, 6:1-7). ms는 돌 하나를 놓는 데 걸리는 시간
const LEVELS=['쉬움','보통','어려움'];
const FOES=[{n:'게셈',d:'아라비아 사람',r:'느헤미야 2:19',ms:[4300,3100,2200]},{n:'도비야',d:'암몬 사람',r:'느헤미야 4:3',ms:[3500,2400,1700],rubble:2},{n:'산발랏',d:'끝판왕',r:'느헤미야 4:1, 6:5',ms:[2800,1900,1250],rubble:3,letter:20000}];
function foeGames(i,lv,seed){
  const f=FOES[i],me=new Game(seed,{items:true}),it=new Game(seed^77,{items:true,goal:1e9});
  for(let n=0;n<(f.rubble||0);n++){const h=Math.random()*W|0;me.rows.shift();me.rows.push(Array.from({length:W},(_,x)=>x===h?0:8))}
  return{me,it,bot:new Bot(it,f.ms[lv])}}
// 계급은 사람을 이긴 횟수로
const TITLES=[[0,'일꾼'],[3,'석공'],[10,'문지기'],[25,'파수꾼'],[50,'총독']];
const titleOf=n=>TITLES.filter(t=>n>=t[0]).pop()[1];
