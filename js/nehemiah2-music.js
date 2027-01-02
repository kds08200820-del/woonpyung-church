/* nehemiah2-music.js — 느헤미야 시즌 2의 곡과 효과음. 이 게임을 위해 새로 쓴 가락(중동풍 음계 D Eb F# G A Bb C). 쓰는 법은 js/play-sound.js
 * wall: 첫 화면과 기다릴 때 · battle: 겨룰 때 · boss: 끝판왕 산발랏. 콘솔: [nehemiah2-music.js] v20270103ps1 */
console.log('[nehemiah2-music.js] v20270103ps1');
{
const A='D4 F#4 G4 A4:2 G4 F#4:2 | G4 A4 Bb4 A4:2 G4 F#4 Eb4 | F#4:2 G4 F#4 Eb4:2 F#4 Eb4 | D4:6 -:2',
  A2='D4 F#4 G4 A4:2 G4 F#4:2 | G4 A4 Bb4 A4:2 G4 F#4 Eb4 | F#4:2 G4 A4 G4 F#4 Eb4:2 | D4:4 A4:2 C5:2',
  B='D5:2 C5 Bb4 C5:2 Bb4 A4 | Bb4:2 A4 G4 A4:4 | G4 A4 Bb4 C5 D5:2 C5 Bb4 | A4:3 G4 F#4:2 Eb4:2',
  C='A4:4 Bb4:2 A4:2 | G4:6 F#4:2 | G4:4 A4:2 Bb4:2 | A4:8 | C5:4 Bb4:2 A4:2 | Bb4:4 A4:2 G4:2 | F#4:4 G4:2 Eb4:2 | D4:8',
  X='D4 D4 Eb4 D4 F#4:2 Eb4 D4 | G4:2 F#4 Eb4 F#4:2 D4:2 | D4 D4 Eb4 D4 A4:2 G4 F#4 | Eb4:2 F#4 Eb4 D4:4',
  rest=n=>'-:'+8*n,
  // 화음: 한 마디를 둘로 나누어 적는다. c=C단, e=Eb, g=G단, d=D
  ROOT={d:['D2','A2','F#3+A3'],g:['G2','D3','G3+Bb3'],c:['C2','G2','Eb3+G3'],e:['Eb2','Bb2','Eb3+G3']},
  bass=s=>[...s].map(k=>`${ROOT[k][0]}:3 ${ROOT[k][1]}`).join(' '),walk=s=>[...s].map(k=>`${ROOT[k][0]} ${ROOT[k][0]} ${ROOT[k][1]} ${ROOT[k][0]}`).join(' '),
  comp=s=>[...s].map(k=>`- ${ROOT[k][2]} - ${ROOT[k][2]}`).join(' '),
  a='ddgdddd'+'d',b='gggdggdc',c='ddgdggddccgg'+'dedd',x='ddcdddcd';
PlaySound.add('wall',{bpm:92,parts:[{i:'pluck',v:.5,n:[A,A2,rest(8),A].join(' ')},{i:'flute',v:.17,n:[rest(8),C,rest(4)].join(' ')},{i:'bass',v:.34,n:[a,a,c,a].map(bass).join(' ')},{i:'pluck',v:.13,n:[a,a,c,a].map(comp).join(' ')},{i:'drum',v:.16,n:'D:3 t D:2 t:2'}]});
PlaySound.add('battle',{bpm:122,parts:[{i:'pluck',v:.5,n:[A,A2,B,A,rest(8),B,A].join(' ')},{i:'flute',v:.16,n:[rest(8),B,rest(4),C,B,rest(4)].join(' ')},{i:'bass',v:.36,n:[a,a,b,a,c,b,a].map(bass).join(' ')},{i:'pluck',v:.15,n:[a,a,b,a,c,b,a].map(comp).join(' ')},{i:'drum',v:.34,n:'D T - T D t T t | D T - T D - T T'}]});
PlaySound.add('boss',{bpm:138,parts:[{i:'pluck',v:.52,n:[X,X,B,X,A,B].join(' ')},{i:'bass',v:.42,n:[x,x,b,x,a,b].map(walk).join(' ')},{i:'flute',v:.15,n:[rest(4),X,B,rest(4),A,B].join(' ')},{i:'pluck',v:.15,n:[x,x,b,x,a,b].map(comp).join(' ')},{i:'drum',v:.42,n:'D T D T D t T T | D T D T D T T T'}]});

const UP=['D5','F#5','G5','A5','C6','D6','F#6'];
// k: 무엇, n: 지운 줄 수, c: 잇달아 지운 수
window.nehSound=(k,n=1,c=0)=>PlaySound.fx(s=>{({
  move(){s.noise(0,.03,.1,1800)},
  turn(){s.tone(520,0,.06,'triangle',.07,700)},
  drop(){s.noise(0,.12,.35,900);s.tone(190,0,.14,'sine',.3,70)},
  set(){s.noise(0,.07,.28,700);s.tone(150,0,.1,'sine',.26,80)},
  line(){s.noise(0,.25+n*.06,.25+n*.05,1100);for(let i=0;i<n+2;i++)s.pluck(UP[Math.min(6,i+Math.min(3,Math.max(0,c-1)))],i*.065,.42);if(n>=4){s.tone(110,0,.5,'sine',.4,50);s.pluck('D4',0,.5)}},
  hit(){s.noise(0,.28,.5,420);s.tone(120,0,.25,'sine',.35,50)},
  boom(){s.noise(0,.6,.8,700);s.noise(.03,.25,.4,2400);s.tone(110,0,.55,'sine',.6,34)},
  horn(){for(const[f,t,l]of[[294,0,.22],[440,.2,.6]]){s.tone(f,t,l,'sawtooth',.07);s.tone(f*1.004,t,l,'square',.03)}},
  get(){s.pluck('A5',0,.4);s.pluck('D6',.07,.4)},
  shield(){s.tone(880,0,.5,'sine',.12);s.tone(1318,0,.35,'sine',.08);s.noise(0,.05,.2,3000)},
  count(){s.pluck('D4',0,.55);s.tone(294,0,.12,'triangle',.1)},
  go(){s.pluck('D5',0,.55);s.pluck('A4',0,.4);s.pluck('F#5',.02,.4)},
  win(){['D4','F#4','A4','D5','A4','D5','F#5'].forEach((x,i)=>{s.pluck(x,i*.12,.5);if(i>3)s.pluck('D4',i*.12,.25)});['D5','F#5','A5','D6'].forEach(x=>s.pluck(x,.95,.32));[0,.24,.48,.95].forEach(t=>s.tone(128,t,.3,'sine',.35,58))},
  lose(){['A4','G4','Eb4','D4'].forEach((x,i)=>s.pluck(x,i*.24,.45));s.noise(0,.8,.5,350);s.tone(90,0,.7,'sine',.3,36)},
  draw(){['D4','A4','D5'].forEach((x,i)=>s.pluck(x,i*.16,.45))}
})[k]()});
}
