// 유튜브 공식 API로 순위·신곡을 새로 계산해 data.json에 저장합니다.
// 실행: YOUTUBE_API_KEY=키 node scripts/update.mjs   (키 없이 처음 목록만 만들기: --seed)
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import seed from './seed.mjs';
const P=f=>fileURLToPath(new URL('../'+f,import.meta.url));
const BASE=process.env.YT_BASE||'https://www.googleapis.com/youtube/v3', KEY=process.env.YOUTUBE_API_KEY;

// 자료를 가져올 공식 채널. 가수를 추가하려면 아래 SINGERS에 이름을, 공식 채널이 있으면 SOURCES에도 넣으세요.
const SOURCES=[
 {handle:'trot869',src:'트롯챔피언',pages:6,any:true},
 {handle:'LYW_official',src:'공식 채널',artist:'임영웅',pages:5},
 {handle:'LeeChanWon',src:'공식 채널',artist:'이찬원',pages:4},
 {id:'UCInYIznyqojL4rJc83pSJQA',src:'공식 채널',artist:'박서진',pages:4},
 {id:'UCVhrdMm7JREIT_WOYYlavoQ',src:'공식 채널',artist:'전유진',pages:3},
 {handle:'ONESTACOMPANY',src:'오네스타컴퍼니',pages:3},
 {handle:'1theK',src:'1theK',pages:6},
 {handle:'genie',src:'지니뮤직',pages:4},
 {handle:'missnmr',src:'미스&미스터트롯',pages:5},
 {handle:'tvchosunmusic',src:'TV조선',pages:4},
 {handle:'Music_MBN',src:'MBN 뮤직',pages:5},
 {handle:'trotking_01',src:'트롯가왕',pages:3},
 {handle:'LegendKpop',src:'KBS 불후의 명곡',pages:4},
];
const SINGERS='임영웅 김용빈 이찬원 박지현 영탁 송가인 장윤정 박서진 정동원 전유진 장민호 진성 성리 강혜연 장한별 박상철 김소연 나훈아 양지은 홍진영 홍지윤 박군 강진 손태진 은가은 신승태 김태연 남진 하루 진해성 안성훈 김다현 김희재 신성 강문경 손빈아 주현미 설운도 신유 오유진 최수호 빈예서 박성온 이수연 김수찬 김한율 솔지 김연자 태진아 송대관 현숙 정서주 배아현 마이진 박혜신 에녹 천록담 추혁진 나상도 김중연 황영웅'.split(' ');
const BAD=/teaser|티저|예고|behind|비하인드|메이킹|making|토크|풀버전|모음|메들리|1시간|리액션|reaction|직캠|fancam|cover|커버|shorts|인터뷰|하이라이트|선공개|수상 ?소감|\bAI\b/i;
const MAX_KEEP=3000;

const clean=s=>s.replace(/\p{Extended_Pictographic}|\uFE0F/gu,'').replace(/\s+/g,' ').trim();
const unesc=s=>s.replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const kor=s=>{const m=s.match(/\(([^()]*[가-힣][^()]*)\)/);return clean(m&&!/[가-힣]/.test(s.slice(0,m.index))?m[1]:s.replace(/[(（][^)）]*[)）]/g,''))};
// 제목 끝에 붙은 방송 이름 등을 떼어냅니다. 노래가 아니면 빈 글자를 돌려줍니다.
const SAME={'ULSSIGU':'얼씨구','LONDON BOY':'런던보이','Polaroid':'폴라로이드','Miya':'미야'};
export function tidy(t){
 if(/IM HERO|instrumental|\binst\b|\bmr\b|반주|\btour\b|콘서트|스페셜 메시지/i.test(t))return'';
 const m=t.match(/^[^가-힣(]+\(([^()]*[가-힣][^()]*)\)/);if(m&&!/feat|prod/i.test(m[1]))t=m[1];
 for(let p;p!==t;){p=t;t=t.replace(/[(（][^()（）]*[)）]/g,'')}
 t=clean(t.replace(/\s*(불타는 금요일|금타는 금요일|미스트롯 ?포유|ㅣ|｜|\|).*$/,'').replace(/[(（].*$|[^\s가-힣]*\)$/,'').replace(/[`’‘]/g,"'"));
 return SAME[t]||t;
}
export function parse(raw,source){
 if(BAD.test(raw))return null;
 const isMV=/M\/?V\b|뮤직비디오|music video/i.test(raw), isNew=/신곡/.test(raw);
 let t=clean(raw).split(/\s(?:l|ㅣ|\||｜)\s|[|｜]/)[0].replace(/#\S+/g,'');
 let artist=source.artist,title,m;
 const body=t.replace(/^\s*(\[[^\]]*\]\s*)+/,'');
 if((m=raw.match(/^\[MV\]\s*(.+?)\s*_\s*(.+)$/i))){artist=kor(m[1]);title=kor(m[2])}
 else if((m=raw.match(/['‘“"]([^'’”"]{1,40})['’”"]/))&&source.artist)title=kor(m[1]);
 else if((m=body.match(/^(.{2,30}?)\s+[-–]\s+(.+)$/))){artist=kor(m[1]);title=m[2]}
 else if(source.artist&&(m=t.match(/\[([^\]]{1,30})\]/))&&isMV)title=m[1];
 else return null;
 title=clean(title.replace(/\[[^\]]*\].*$/,'').replace(/금타는 금요일.*$|\d+[화회](\s.*)?$|official.*$|\bM\/?V\b.*$|live clip.*$|TV ?CHOSUN.*$|KBS.*$/i,'').replace(/[(（][^)）]*[)）]/g,'').replace(/['"‘’“”]/g,''));
 if(!title||!artist||title.length>40)return null;
 if(source.artist&&artist!==source.artist)return null;
 if(!source.any&&!SINGERS.includes(artist))return null;
 if(source.any&&!/^[가-힣A-Za-z& ]{1,12}$/.test(artist))return null;
 if(source.artist&&!isMV&&!/official|공식|live clip|신곡/i.test(raw))return null;
 return{artist,title,kind:isMV?'mv':isNew?'new':'stage'};
}
const secs=d=>{const m=d.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)||[];return(+m[1]||0)*86400+(+m[2]||0)*3600+(+m[3]||0)*60+(+m[4]||0)};
async function api(path,q){
 const u=BASE+'/'+path+'?'+new URLSearchParams({...q,key:KEY});
 for(let i=0;;i++){
  const r=await fetch(u);
  if(r.ok)return r.json();
  if(r.status>=500&&i<3){await new Promise(f=>setTimeout(f,1000*2**i));continue}
  const msg=(await r.json().catch(()=>({})))?.error?.message||'';
  throw Error(`유튜브 API 오류 ${r.status}: ${msg.slice(0,200)}`);
 }
}
export function rank(songs,snaps,now){
 // 24시간 전에 가장 가까운 기록과 비교해 하루 동안 늘어난 조회수를 계산. 기록이 없으면 하루 평균.
 const old=snaps.filter(s=>now-s.t>=5*36e5).sort((a,b)=>Math.abs(now-a.t-864e5)-Math.abs(now-b.t-864e5))[0];
 for(const s of songs){
  const age=Math.max(1,(now-Date.parse(s.date))/864e5), p=old?.v[s.id];
  s.score=Math.max(0,Math.round(p!=null?(s.views-p)/((now-old.t)/864e5):s.views/age));
 }
 const by=[...songs].sort((a,b)=>b.score-a.score), seen=new Set, hot=[], tot={};
 for(const s of by){
  (tot[s.artist]??={name:s.artist,score:0,top:s.id,n:0}).score+=s.score;tot[s.artist].n++;
  const k=(s.artist+s.title).replace(/\s/g,'');if(!seen.has(k)){seen.add(k);hot.push(s.id)}
 }
 return{hot:hot.slice(0,50),artists:Object.values(tot).sort((a,b)=>b.score-a.score).slice(0,40),basis:old?'오늘 늘어난 조회수 순':'하루 평균 조회수 순'};
}
async function main(){
 const now=Date.now(), read=(f,d)=>{try{return JSON.parse(fs.readFileSync(P(f),'utf8'))}catch{return d}};
 const prev=read('data.json',null), map=new Map((prev?.songs||seed).map(s=>[s.id,s]));
 let snaps=read('history.json',[]);const topics=read('topics.json',{});
 if(!process.argv.includes('--seed')){
  if(!KEY)throw Error('YOUTUBE_API_KEY가 없습니다.');
  let okSrc=0;const chan=new Map;
  for(const s of SOURCES)try{
   const c=(await api('channels',{part:'contentDetails',...(s.id?{id:s.id}:{forHandle:s.handle})})).items?.[0];
   if(!c)throw Error('채널을 찾지 못함');
   chan.set(c.id,s);let tok='',n=0;
   for(let p=0;p<s.pages;p++){
    const r=await api('playlistItems',{part:'snippet,contentDetails',playlistId:c.contentDetails.relatedPlaylists.uploads,maxResults:50,...(tok&&{pageToken:tok})});
    for(const i of r.items||[]){const x=parse(i.snippet.title,s),id=i.contentDetails.videoId;
     if(x&&!map.has(id)){map.set(id,{id,...x,src:s.src,views:0,date:(i.contentDetails.videoPublishedAt||i.snippet.publishedAt).slice(0,10),dur:0});n++}}
    if(!(tok=r.nextPageToken))break;
   }
   okSrc++;console.log(`${s.src} ${s.artist||''}: 새 영상 ${n}개`);
  }catch(e){console.log(`${s.src} 건너뜀: ${e.message}`)}
  // 가수별로 노래 더 찾기: 하루 무료 한도 안에서 가수를 열 묶음으로 나눠 6시간마다 한 묶음씩.
  // AI로 만든 가짜 영상을 막기 위해 위의 공식 채널과 유튜브 공식 음원(가수 - Topic)만 받습니다.
  let extra=0;
  const addSong=(id,name,t,date)=>{if(id&&!map.has(id)&&tidy(t)&&!/^(private|deleted) video$/i.test(t)){map.set(id,{id,artist:name,title:tidy(t),kind:'song',src:'공식 음원',views:0,date:date.slice(0,10),dur:0});extra++}};
  const isTopic=(c,name)=>/ - (Topic|주제)$/.test(c)&&c.replace(/ - (Topic|주제)$/,'').replace(/\(.*/,'').trim()===name;
  for(const name of SINGERS.filter((n,i)=>i%10===Math.floor(now/216e5)%10))try{
   let cand=topics[name]?[topics[name]]:(await api('search',{part:'snippet',type:'channel',maxResults:15,q:name+' topic'})).items?.filter(c=>isTopic(c.snippet.channelTitle,name)).map(c=>c.id.channelId).slice(0,2)||[];
   // 이름만 같은 다른 가수를 막기 위해, 뮤직비디오나 트롯챔피언에서 확인된 노래가 있는 채널만 받습니다.
   const flat=x=>x.replace(/[^가-힣A-Za-z0-9]/g,'').toLowerCase();
   const own=new Set([...map.values()].filter(x=>x.artist===name&&x.src!=='공식 음원'&&(x.kind!=='stage'||x.src==='트롯챔피언')).map(x=>flat(x.title)));
   for(const id of cand){
    const l=(await api('search',{part:'snippet',type:'video',channelId:id,order:'viewCount',maxResults:50})).items||[];
    if(!topics[name]&&!l.some(i=>own.has(flat(tidy(unesc(i.snippet.title))))))continue;
    topics[name]=id;for(const i of l)addSong(i.id.videoId,name,unesc(i.snippet.title),i.snippet.publishedAt);break;
   }
   if(cand.length)continue;
   const r=await api('search',{part:'snippet',type:'video',videoCategoryId:'10',regionCode:'KR',maxResults:50,q:name+' topic'});
   for(const i of r.items||[]){const id=i.id.videoId,t=unesc(i.snippet.title),c=i.snippet.channelTitle;if(!id||map.has(id))continue;
    const src=chan.get(i.snippet.channelId),x=src&&parse(t,src);
    if(x){map.set(id,{id,...x,src:src.src,views:0,date:i.snippet.publishedAt.slice(0,10),dur:0});extra++}}
  }catch(e){console.log(`${name} 검색 건너뜀: ${e.message}`);if(/403|429/.test(e.message))break}
  console.log(`가수별 검색: 새 노래 ${extra}곡`);
  if(!okSrc)throw Error('모든 채널에서 자료를 받지 못했습니다. API 키를 확인하세요.');
  const ids=[...map.keys()], fresh=new Map;
  for(let i=0;i<ids.length;i+=50){
   const r=await api('videos',{part:'statistics,contentDetails,status,snippet',id:ids.slice(i,i+50).join(','),maxResults:50});
   for(const v of r.items||[]){
    const dur=secs(v.contentDetails.duration);
    if(!v.status.embeddable||v.status.privacyStatus!=='public'||dur<90||dur>600)continue;
    const title=tidy(map.get(v.id).title);if(!title)continue;
    fresh.set(v.id,{...map.get(v.id),title,views:+(v.statistics.viewCount||0),dur,date:v.snippet.publishedAt.slice(0,10)});
   }
  }
  if(!fresh.size)throw Error('영상 정보를 받지 못했습니다.');
  map.clear();for(const[k,v]of fresh)map.set(k,v);
 }
 let songs=[...map.values()];
 const r=rank(songs,snaps,now);
 songs=songs.sort((a,b)=>b.score-a.score).filter((s,i)=>i<MAX_KEEP||now-Date.parse(s.date)<60*864e5);
 const age=s=>(now-Date.parse(s.date))/864e5, latest=(a,b)=>b.date.localeCompare(a.date)||b.score-a.score;
 const uniq=l=>{const k=new Set;return l.filter(s=>{const x=(s.artist+s.title).replace(/\s/g,'');return!k.has(x)&&k.add(x)})};
 const news=uniq(songs.filter(s=>['mv','new'].includes(s.kind)&&age(s)<120).sort(latest)).slice(0,30).map(s=>s.id);
 const stages=uniq(songs.filter(s=>s.kind==='stage'&&age(s)<21).sort(latest)).slice(0,40).map(s=>s.id);
 fs.writeFileSync(P('data.json'),JSON.stringify({updated:new Date(now).toISOString(),basis:r.basis,hot:r.hot,news,stages,artists:r.artists,songs}).replace(/\{"id"/g,'\n{"id"'));
 if(!process.argv.includes('--seed')){
  snaps=[...snaps.filter(s=>now-s.t<3*864e5),{t:now,v:Object.fromEntries(songs.map(s=>[s.id,s.views]))}];
  fs.writeFileSync(P('topics.json'),JSON.stringify(topics));
  fs.writeFileSync(P('history.json'),JSON.stringify(snaps));
 }
 console.log(`완료: 노래 ${songs.length}곡, 신곡 ${news.length}곡, 새 무대 ${stages.length}개, 가수 ${r.artists.length}명`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1)});
