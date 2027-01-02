// 느헤미야 성벽 쌓기 시즌 2 — 규칙 · 컴퓨터와 겨루기 · 게임 목록 (2027-01-02)
import fs from 'fs'; import path from 'path'; import a from 'assert';
const repo = process.argv[2] || '.';
const log = console.log; console.log = () => {};
const { Game, Bot, W, R, GOAL, turn, foeGames, FOES, LEVELS, titleOf } = new Function(fs.readFileSync(path.join(repo, 'js/nehemiah2-rules.js'), 'utf8') + ';return{Game,Bot,W,R,GOAL,turn,foeGames,FOES,LEVELS,titleOf}')(); console.log = log;
const full=(g,n)=>{for(let i=0;i<n;i++)g.rows[R-1-i]=Array.from({length:W},(_,x)=>x===0?0:1)};
const stand=g=>{g.spawn(0);g.rotate();while(g.move(-1));g.hard()};
a.deepEqual(turn([[1,0],[0,0]]),[[0,1],[0,0]]); // 왼쪽 위 → 오른쪽 위 = 시계 방향
for(const[inc,sent,left]of[[0,6,0],[2,4,0],[9,0,3]]){const g=new Game(1);full(g,4);g.incoming=inc;stand(g);a.equal(g.sent,sent);a.equal(g.incoming,left);a.equal(g.lines,4)}
{const g=new Game(1);full(g,1);g.lines=GOAL-1;stand(g);a(g.done&&!g.dead);a.equal(g.move(1),false)}
{const g=new Game(2);g.incoming=3;g.hard();a(g.rows.slice(-3).every(r=>r.filter(v=>v===8).length===W-1));a.equal(g.incoming,0)}
{const x=new Game(7),y=new Game(7);a.deepEqual(x.queue,y.queue);let t=0;while(!x.dead&&t<6e5){x.tick(16);t+=16}a(x.dead);console.log('가만두면 진다',t/1000|0,'초')}
for(let s=0;s<4;s++){const x=new Game(s),b=new Bot(x,2600);let t=0;while(!x.over&&t<4e5){b.tick(16);x.tick(16);t+=16;a(/^[0-8a-gA-F]{162}$/.test(x.cells()))}console.log('연습 상대:',x.done?'완성':'무너짐',t/1000|0,'초')}

{const g=new Game(1,{items:true}),c=()=>g.rows.flat().filter(Boolean).length;
 full(g,6);g.items=[0];a.equal(g.use(0),0);a.equal(c(),16);            // 폭탄: 위 네 줄
 g.items=[1];for(let x=0;x<W;x++)g.rows[R-3-(x%2)*0][x]=x?1:1;g.use(0);a.equal(g.lines,1); // 흙손: 메워서 완성된 줄도 센다
 g.items=[2];g.incoming=5;g.use(0);a.equal(g.incoming,0);g.receive(4);a.equal(g.incoming,0);a.equal(g.suffer(5),false);
 g.shield=0;g.receive(2);g.suffer(5);a.equal(g.incoming,5);const n=c();g.suffer(3);a.equal(c(),n);g.suffer(4);a(g.fog>0);a.equal(g.use(0),null)}
{const g=new Game(1);full(g,2);g.rows[R-1][3]=13;g.rows[R-2]=g.rows[R-2].map((v,x)=>x===1?0:v);stand(g);a.deepEqual(g.items,[3]);a.equal(g.combo,1)} // 아이템 돌이 든 줄을 지우면 얻는다
{const g=new Game(1);for(let k=0;k<2;k++){full(g,1);stand(g);g.rows=g.rows.map(r=>r.map(()=>0))}a.equal(g.sent,3)} // 연속이면 한 줄 더
{ const g = new Game(1); g.y = -3; g.lock(); a(g.dead); } // 천장 밖에 놓여도 멈추지 않는다
a.equal(titleOf(0),'일꾼');a.equal(titleOf(12),'문지기');
// 사람 대신 세운 봇(돌 하나에 2.4초)이 판마다 이기는 비율
for(let lv=0;lv<3;lv++)console.log(LEVELS[lv],FOES.map((f,i)=>{let w=0,T=0;const N=6;for(let s=0;s<N;s++){const{me,it,bot}=foeGames(i,lv,s*991+5),h=new Bot(me,2400);let p=0,q=0,t=0,L=0;
  while(!me.over&&!it.dead&&t<9e5){for(const[b,x,o]of[[h,me,it],[bot,it,me]]){b.tick(16);x.tick(16);const u=b.item(16);if(u>=3)o.suffer(u)}if(me.sent>p){it.receive(me.sent-p);p=me.sent}if(it.sent>q){me.receive(it.sent-q);q=it.sent}t+=16;if(f.letter&&(L+=16)>f.letter){L=0;me.suffer(4)}}
  if(!me.dead)w++;T+=t}return f.n+' '+Math.round(w/N*100)+'% '+Math.round(T/N/1000)+'초'}).join(' · '));


// 게임 목록: 말씀 게임은 첫째 그대로, 시즌 2가 둘째
const lay = fs.readFileSync(path.join(repo, 'js/layout.js'), 'utf8'), list = [...lay.match(/WPC_GAMES = \[([\s\S]*?)\];/)[1].matchAll(/href: "([^"]+)"/g)].map((m) => m[1]);
a.deepEqual(list.slice(0, 2), ['ss-game.html', 'nehemiah2.html']);
a.equal(list.at(-1), 'playground.html');
for (const page of ['nehemiah2.html', 'playground.html']) for (const m of fs.readFileSync(path.join(repo, page), 'utf8').matchAll(/(?:src|href)="((?:js|css|images)\/[^"?]+)/g)) a(fs.existsSync(path.join(repo, m[1])), m[1]);
log('규칙과 목록 통과');
