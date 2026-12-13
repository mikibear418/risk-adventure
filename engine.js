(function(g){
const D=typeof module!=='undefined'?require('./data.js'):g.GameData;
const clueNames={school:'官方天氣與潮汐紀錄',mountain:'標示步道與返回方向',sea:'學生姓名與洞口位置'};
function create(name,character,now=0){return {name:String(name).trim().slice(0,12)||'旅人',character,scene:'school',energy:80,clues:[],notes:[],met:[],skillScenes:[],observed:[],attempts:{},sideQuests:{},discovered:{},inventory:[],levelRecords:[],startedAt:now,elapsedMs:0,ending:null,pendingEnding:null,speedUntil:0,lightUntil:0,saved:false};}
function collect(s,scene){if(!s.clues.includes(scene)){s.clues.push(scene);s.notes.push(clueNames[scene]);s.inventory=s.inventory||[];s.inventory.push({id:'evidence-'+scene,name:clueNames[scene],quantity:1});s.levelRecords=s.levelRecords||[];s.levelRecords.push({id:'mystery-'+scene,status:'solved',attempts:s.attempts[scene]||0});s.energy=Math.max(0,s.energy-2);return true;}return false;}
function enter(s,scene){if(s.ending||!D.scenes[scene])return false;s.scene=scene;return true;}
function useSkill(s,now=0){if(s.ending||s.skillScenes.includes(s.scene))return false;s.skillScenes.push(s.scene);const c=D.characters.find(x=>x.id===s.character);const amount=[6,5,12,25,8,18,10,15,18,8][c.sprite];s.energy=Math.min(100,s.energy+amount);if(c.sprite===1)s.speedUntil=now+20000;if(c.sprite===9)s.lightUntil=now+25000;return c.skill+'：'+D.scenes[s.scene].hint;}
function drain(s,seconds){const c=D.characters.find(x=>x.id===s.character);let rate=.65;if(c.sprite===4||(c.sprite===2&&s.scene==='mountain')||(c.sprite===8&&['mountain','sea'].includes(s.scene)))rate*=.5;s.energy=Math.max(0,s.energy-seconds*rate);return s.energy;}
function finish(s,type,now){if(s.ending)return false;if(!D.endings[type])throw Error('Invalid ending');if(['good','perfect'].includes(type))type=s.scene==='station'&&canPerfect(s)?'perfect':s.clues.length===3?'good':'normal';s.ending=type;s.elapsedMs=Math.max(0,now-s.startedAt);return true;}
const PERFECT_REQUIRED_NPCS=Object.keys(D.people);
const PERFECT_MIN_ENERGY=75;
function canPerfect(s){
  const scenes=['school','mountain','sea'];
  return scenes.every(scene=>s.clues.includes(scene)&&s.observed.includes(scene)&&s.attempts[scene]===1)
    && PERFECT_REQUIRED_NPCS.every(person=>s.met.includes(person))
    && scenes.every(scene=>s.sideQuests[scene]?.status==='passed')
    && s.energy>=PERFECT_MIN_ENERGY;
}
function rescue(s){s.pendingEnding=canPerfect(s)?'perfect':s.clues.length===3?'good':'normal';return enter(s,'station');}
// 首次推理正確度：只有首次提交完整假設＋證據就正確，才算一關。
function accuracyPoints(s){return ['school','mountain','sea'].filter(scene=>s.clues.includes(scene)&&s.attempts[scene]===1).length;}
function score(s,date=new Date()){
 if(!['perfect','good','normal','bad','stop'].includes(s.ending))return null;
 const points=accuracyPoints(s);
 // 既有 Supabase schema 未含正確度欄位；以唯一回合 ID 附帶版本化成績，
 // 避免額外欄位導致 INSERT HTTP 400，並保留先前完美徽章相容性。
 const runId=(s.ending==='perfect'?'perfect-':s.ending==='bad'?'bad-':s.ending==='stop'?'stop-':'')+'acc'+points+'-'+(s.ending==='perfect'?'v46-':'')+String(s.runId);
 return {run_id:runId,player_name:s.name,character_name:D.characters.find(x=>x.id===s.character).name,ending_type:s.ending==='perfect'?'good':['bad','stop'].includes(s.ending)?'failed':s.ending,clear_time_ms:Math.max(1,Math.round(s.elapsedMs)),clues_collected:s.clues.length,created_at:date.toISOString()};
}
function format(ms){const t=Math.max(0,ms)/1000;return String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')+'.'+Math.floor(t*10)%10;}
function canStand(scene,x,y){return x>=40&&x<=920&&y>=295&&y<=505&&!D.scenes[scene].blocks.some(([a,b,w,h])=>x>a-12&&x<a+w+12&&y>b-5&&y<b+h+8);}

function observe(s,scene){if(!D.mysteries[scene]||s.ending)return false;if(!s.observed.includes(scene)){s.observed.push(scene);s.notes.push(D.mysteries[scene].title+'：'+D.mysteries[scene].observation);}return true;}
function canReason(s,scene){const q=D.mysteries[scene];return !!(q&&s.observed.includes(scene)&&q.witnesses.every(id=>s.met.includes(id)));}
function deduce(s,scene,hypothesis,support){const q=D.mysteries[scene];if(s.ending||!q)return 'invalid';if(s.clues.includes(scene))return 'already';if(!canReason(s,scene))return 'missing';if(!q.hypotheses.some(x=>x.id===hypothesis)||!q.supports.some(x=>x.id===support))return 'invalid';s.attempts[scene]=(s.attempts[scene]||0)+1;if(hypothesis!==q.answer||support!==q.support){s.energy=Math.max(0,s.energy-2);return 'retry';}collect(s,scene);s.notes.push(q.note);return 'solved';}
// Evidence sources are counted once, and one random encounter is assigned per region.
function recordWitness(s,id){
 const npc=D.people[id];if(!npc||s.ending||s.met.includes(id))return false;
 s.met.push(id);s.notes.push(npc.name+'證詞：'+npc.text);return true;
}
function discover(s,source,rng=Math.random){
 if(s.ending||!['school','mountain','sea'].includes(s.scene))return null;
 const scene=s.scene,seen=s.discovered[scene]??=[];
 if(seen.includes(source))return null;
 seen.push(source);
 const q=s.sideQuests[scene]??={triggerAt:1+Math.floor(rng()*2),status:'waiting'};
 if(q.status!=='waiting'||seen.length<q.triggerAt)return null;
 const pool=Object.entries(D.riskEvents).filter(([,ev])=>ev.scene===scene);
 q.id=pool[Math.floor(rng()*pool.length)][0];q.status='offered';
 const opts=D.riskEvents[q.id].options.map(o=>o.id);
 for(let i=opts.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[opts[i],opts[j]]=[opts[j],opts[i]];}
 q.order=opts;return q;
}
function chooseRisk(s,id,accept){
 const q=s.sideQuests[s.scene];
 if(s.ending||q?.id!==id||q.status!=='offered'||typeof accept!=='boolean')return false;
 q.status=accept?'accepted':'skipped';
 if(!accept)recordSideQuest(s,q);
 return true;
}
function recordSideQuest(s,q){
 const ev=D.riskEvents[q.id];
 s.levelRecords.push({id:'risk-'+q.id,status:q.status});
 s.notes.push('支線紀錄【'+ev.title+'】：'+({skipped:'已封存，未參與推演',passed:'已完成',failed:'已作出判斷，事件結束'}[q.status]));
}
function resolveRiskEvent(s,id,choiceId){
 const q=s.sideQuests[s.scene],ev=D.riskEvents[id];
 if(s.ending||q?.id!==id||q.status!=='accepted'||!ev)return {status:'locked'};
 const option=ev.options.find(o=>o.id===choiceId);if(!option)return {status:'invalid'};
 q.choice=choiceId;q.status=choiceId===ev.answer?'passed':'failed';
 if(q.status==='failed')s.energy=Math.max(0,s.energy-10);
 recordSideQuest(s,q);s.notes.push('支線結果：'+option.outcome);
 return {status:q.status,outcome:option.outcome,loss:q.status==='failed'?10:0};
}
function order(s,items,salt=''){let hash=0;for(const ch of (s.runId||s.name)+salt)hash=(hash*31+ch.charCodeAt(0))>>>0;const offset=hash%items.length,rows=items.slice(offset).concat(items.slice(0,offset));return hash&4?rows.reverse():rows;}

const api={create,observe,canReason,deduce,order,collect,enter,useSkill,drain,finish,rescue,canPerfect,accuracyPoints,recordWitness,discover,chooseRisk,resolveRiskEvent,PERFECT_REQUIRED_NPCS,PERFECT_MIN_ENERGY,score,format,canStand};if(typeof module!=='undefined')module.exports=api;else g.GameEngine=api;
})(typeof window!=='undefined'?window:globalThis);
