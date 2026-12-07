(function(g){
const D=typeof module!=='undefined'?require('./data.js'):g.GameData;
const clueNames={school:'官方天氣與潮汐紀錄',mountain:'標示步道與返回方向',sea:'學生姓名與洞口位置'};
function create(name,character,now=0){return {name:String(name).trim().slice(0,12)||'旅人',character,scene:'school',energy:80,clues:[],notes:[],met:[],skillScenes:[],observed:[],attempts:{},npcQuizAttempts:{},npcQuizSolved:[],riskEventCleared:[],riskEventProgress:{},riskEventFailures:{},inventory:[],levelRecords:[],activeRiskEvent:null,riskSelections:{},startedAt:now,elapsedMs:0,ending:null,pendingEnding:null,speedUntil:0,lightUntil:0,saved:false};}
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
    && PERFECT_REQUIRED_NPCS.every(person=>s.met.includes(person)&&s.npcQuizSolved?.includes(person)&&s.npcQuizAttempts?.[person]===1)
    && Object.entries(D.riskEvents).every(([id,event])=>s.riskEventCleared?.includes(id)&&s.riskEventProgress?.[id]===event.steps.length&&(s.riskEventFailures?.[id]||0)===0)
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
function solveNpcRisk(s,id,choiceId){
 const npc=D.people[id],q=npc?.riskQuiz;
 if(s.ending||!q)return {status:'invalid'};
 const option=q.options.find(x=>x.id===choiceId);
 if(!option)return {status:'invalid'};
 if(s.npcQuizSolved?.includes(id))return {status:'already',feedback:q.hint};
 s.npcQuizAttempts=s.npcQuizAttempts||{};
 s.npcQuizSolved=s.npcQuizSolved||[];
 s.npcQuizAttempts[id]=(s.npcQuizAttempts[id]||0)+1;
 if(choiceId!==q.answer){
   s.energy=Math.max(0,s.energy-10);
   s.notes.push(npc.name+'｜風險推理再查證：'+option.feedback);
   return {status:'wrong',feedback:option.feedback,energy:s.energy,loss:10,attempt:s.npcQuizAttempts[id]};
 }
 s.npcQuizSolved.push(id);
 if(!s.met.includes(id))s.met.push(id);
 s.notes.push(npc.name+'｜風險推理通過：'+option.feedback+' 提示：'+q.hint);
 return {status:'correct',feedback:option.feedback,hint:q.hint,attempt:s.npcQuizAttempts[id]};
}
// 風險事件採兩階段複選：只有剛好選齊所有安全條件、且沒有迷思選項才能過關。
// 未完成第一階段不得跳第二階段；答錯扣10點體力並從該事件第一階段重新判斷。
function riskEventStep(s,id){
 const ev=D.riskEvents?.[id],progress=s.riskEventProgress?.[id]||0;
 return ev&&progress<ev.steps.length?{index:progress,step:ev.steps[progress],total:ev.steps.length}:null;
}
function resolveRiskEvent(s,id,choices){
 const ev=D.riskEvents?.[id];
 if(!ev||s.ending)return {status:'invalid'};
 s.riskEventCleared=s.riskEventCleared||[];
 s.riskEventProgress=s.riskEventProgress||{};
 s.riskEventFailures=s.riskEventFailures||{};
 if(s.riskEventCleared.includes(id))return {status:'already',lesson:ev.lesson};
 const index=s.riskEventProgress[id]||0,step=ev.steps[index];
 if(!step||!Array.isArray(choices)||choices.length===0||new Set(choices).size!==choices.length||choices.some(key=>!step.options.some(o=>o.id===key)))return {status:'invalid'};
 const chosen=new Set(choices),correct=step.options.filter(o=>o.correct),missing=correct.filter(o=>!chosen.has(o.id)),traps=step.options.filter(o=>chosen.has(o.id)&&!o.correct);
 if(missing.length||traps.length){
   s.energy=Math.max(0,s.energy-10);
   s.riskEventFailures[id]=(s.riskEventFailures[id]||0)+1;
   s.riskEventProgress[id]=0;
   const flaws=[...missing.map(o=>'未具備條件：'+o.text+'。'+o.why),...traps.map(o=>'迷思陷阱：'+o.text+'。'+o.why)];
   return {status:'retry',loss:10,energy:s.energy,flaws,attempts:s.riskEventFailures[id],index};
 }
 s.riskEventProgress[id]=index+1;
 if(s.riskEventProgress[id]<ev.steps.length)return {status:'next',index:s.riskEventProgress[id],why:correct.map(o=>o.why)};
 s.riskEventCleared.push(id);
 s.levelRecords=s.levelRecords||[];
 s.levelRecords.push({id:'risk-'+id,status:'survived',failures:s.riskEventFailures[id]||0});
 s.notes.push('成功脫離【'+ev.title+'】：'+ev.lesson);
 return {status:'survived',lesson:ev.lesson,success:ev.success,why:correct.map(o=>o.why)};
}
function order(s,items,salt=''){let hash=0;for(const ch of (s.runId||s.name)+salt)hash=(hash*31+ch.charCodeAt(0))>>>0;const offset=hash%items.length,rows=items.slice(offset).concat(items.slice(0,offset));return hash&4?rows.reverse():rows;}

const api={create,observe,canReason,deduce,order,collect,enter,useSkill,drain,finish,rescue,canPerfect,accuracyPoints,solveNpcRisk,riskEventStep,resolveRiskEvent,PERFECT_REQUIRED_NPCS,PERFECT_MIN_ENERGY,score,format,canStand};if(typeof module!=='undefined')module.exports=api;else g.GameEngine=api;
})(typeof window!=='undefined'?window:globalThis);
