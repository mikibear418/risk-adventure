const test=require('node:test'),assert=require('node:assert/strict'),D=require('../data.js'),E=require('../engine.js');
function completeStrict(s){
 for(const id of E.PERFECT_REQUIRED_NPCS)E.solveNpcRisk(s,id,D.people[id].riskQuiz.answer);
 for(const [id,ev] of Object.entries(D.riskEvents))for(const step of ev.steps)E.resolveRiskEvent(s,id,step.options.filter(o=>o.correct).map(o=>o.id));
}
test('完整三線索 → 專業救援 → 成功結局／計時固定',()=>{const s=E.create('小海','soma',100);for(const id of ['school','mountain','sea']){E.enter(s,id);E.collect(s,id);E.collect(s,id);}assert.equal(s.clues.length,3);assert.equal(s.notes.length,3);E.rescue(s);assert.equal(s.scene,'station');assert.equal(s.pendingEnding,'good');E.finish(s,s.pendingEnding,10100);assert.equal(s.elapsedMs,10000);assert.equal(E.finish(s,'bad',99999),false);assert.equal(E.score(s).ending_type,'good');assert.equal(E.format(10000),'00:10.0');});
test('線索不足但通報 → 普通結局',()=>{const s=E.create('旅人','nagi',0);E.collect(s,'school');E.enter(s,'sea');E.rescue(s);assert.equal(s.pendingEnding,'normal');E.finish(s,'normal',5000);assert.equal(E.score(s).clues_collected,1);});
test('失敗／冒險中止進入獨立紀錄榜，不混入成功排行榜',()=>{for(const type of ['bad','stop']){const s=E.create('旅人','mio',0);s.runId='run-failure-'+type+'-123';E.finish(s,type,60000);const score=E.score(s);assert.equal(score.ending_type,'failed');assert.ok(score.run_id.startsWith(type+'-acc'));assert.equal(score.clues_collected,0);}});
test('十角色技能皆有效，場景內限一次，換場景恢復',()=>{for(const c of D.characters){const s=E.create('旅人',c.id,0);s.energy=40;assert.ok(E.useSkill(s,100));assert.ok(s.energy>40);assert.equal(E.useSkill(s,200),false);E.enter(s,'mountain');assert.ok(E.useSkill(s,300));assert.ok(s.energy<=100);}});
test('速度與夜視技能有效期',()=>{let s=E.create('a','subaru');E.useSkill(s,100);assert.equal(s.speedUntil,20100);s=E.create('a','genya');E.useSkill(s,200);assert.equal(s.lightUntil,25200);});
test('角色被動節省體力，耗盡不低於0',()=>{const a=E.create('a','soma'),b=E.create('b','nagi');E.drain(a,10);E.drain(b,10);assert.ok(b.energy>a.energy);E.drain(a,10000);assert.equal(a.energy,0);});
test('碰撞與地圖邊界',()=>{for(const id of Object.keys(D.scenes)){assert.equal(E.canStand(id,120,480),true);assert.equal(E.canStand(id,-20,480),false);assert.equal(E.canStand(id,120,100),false);for(const [x,y,w,h]of D.scenes[id].blocks)assert.equal(E.canStand(id,x+w/2,y+h/2),false);}});
test('每個NPC與物件皆可由出生點到達互動範圍',()=>{for(const [id,s]of Object.entries(D.scenes)){const q=[[120,500]],seen=new Set(['120,500']);for(let i=0;i<q.length;i++){const [x,y]=q[i];for(const [dx,dy]of [[20,0],[-20,0],[0,20],[0,-20]]){const nx=x+dx,ny=y+dy,k=nx+','+ny;if(!seen.has(k)&&E.canStand(id,nx,ny)){seen.add(k);q.push([nx,ny]);}}}for(const e of [...s.npcs.map(n=>[n[0],n[1],n[2]]),...s.objects.map(o=>[o[0],o[2],o[3]])])assert.ok(q.some(([x,y])=>Math.hypot(x-e[1],y-e[2])<85),id+':'+e[0]);}});

test('隱藏完美結局：完整查證、關鍵證人、三次零失誤推理與足夠體力',()=>{
 const s=E.create('山海守望者','soma',100);
 for(const scene of ['school','mountain','sea']) {
   E.enter(s,scene);E.collect(s,scene);s.observed.push(scene);s.attempts[scene]=1;
 }
 completeStrict(s);s.energy=75;s.runId='run-perfect-test-01';
 assert.equal(E.canPerfect(s),true);
 E.rescue(s);assert.equal(s.pendingEnding,'perfect');
 E.finish(s,'perfect',50100);
 const result=E.score(s);
 assert.equal(result.ending_type,'good');assert.equal(result.clues_collected,3);
 assert.ok(result.run_id.startsWith('perfect-'));
 assert.equal(result.clear_time_ms,50000);
});
test('隱藏結局不能只靠蒐集三條線索；錯誤推理或體力不足回到一般成功',()=>{
 for(const reason of ['wrong','low','missing']) {
  const s=E.create('旅人','soma',0);
  for(const scene of ['school','mountain','sea']) {
   E.enter(s,scene);E.collect(s,scene);s.observed.push(scene);s.attempts[scene]=1;
  }
  completeStrict(s);s.energy=80;
  if(reason==='wrong')s.attempts.sea=2;
  if(reason==='low')s.energy=74;
  if(reason==='missing')s.met=s.met.filter(p=>p!=='student');
  assert.equal(E.canPerfect(s),false);
  E.rescue(s);assert.equal(s.pendingEnding,'good');
 }
});

test('十位NPC與六事件零失誤，體力75為及格門檻；標記不影響一般成功榜',()=>{
 const s=E.create('同學','mio',10);s.runId='run-achievement-0001';
 for(const scene of ['school','mountain','sea']){E.enter(s,scene);E.observe(s,scene);const q=D.mysteries[scene];s.met.push(...q.witnesses);assert.equal(E.deduce(s,scene,q.answer,q.support),'solved');}
 completeStrict(s);
 s.energy=75;assert.equal(E.canPerfect(s),true);E.rescue(s);E.finish(s,s.pendingEnding,10010);
 assert.equal(E.score(s).ending_type,'good');assert.equal(E.score(s).run_id,'perfect-acc3-v46-run-achievement-0001');
 const ordinary=E.create('同學','mio',10);ordinary.runId='run-ordinary-0001';
 for(const scene of ['school','mountain','sea'])E.collect(ordinary,scene);
 E.rescue(ordinary);E.finish(ordinary,'good',10010);
 assert.equal(E.score(ordinary).run_id,'acc0-run-ordinary-0001');
});

test('正確度只算三關首次提交完全正確，不以通關時間加分',()=>{
 const s=E.create('檢驗','soma',1);s.runId='run-accuracy-12345';
 for(const scene of ['school','mountain','sea']){E.enter(s,scene);E.observe(s,scene);s.met.push(...D.mysteries[scene].witnesses);}
 for(const scene of ['school','mountain']){const q=D.mysteries[scene];assert.equal(E.deduce(s,scene,q.answer,q.support),'solved');}
 const q=D.mysteries.sea;
 assert.equal(E.deduce(s,'sea',q.answer,q.supports.find(x=>x.id!==q.support).id),'retry');
 assert.equal(E.deduce(s,'sea',q.answer,q.support),'solved');
 assert.equal(E.accuracyPoints(s),2);
 E.rescue(s);E.finish(s,'good',9999);
 assert.equal(E.score(s).run_id,'acc2-run-accuracy-12345');
});

test('十位 NPC 均有與自身證詞相關的自然或人為風險推理，完整選項與回應',()=>{
 const ids=Object.keys(D.people);
 assert.equal(ids.length,10);
 for(const id of ids){
  const q=D.people[id].riskQuiz;
  assert.ok(q,id+'缺少風險推理題');
  assert.ok(/風險/.test(q.kind),id+'缺少風險分類');
  assert.equal(q.options.length,3);
  assert.ok(q.options.every(o=>o.text.length>8&&o.feedback.length>16));
  assert.ok(q.options.some(o=>o.id===q.answer));
  assert.ok(q.hint.length>20);
 }
});
test('NPC 猜錯扣十點、保留補充解釋，答對才提供完整提示與證人資格',()=>{
 const s=E.create('冒險者','soma',0);const q=D.people.guard.riskQuiz;
 const wrong=q.options.find(x=>x.id!==q.answer);
 const r1=E.solveNpcRisk(s,'guard',wrong.id);
 assert.equal(r1.status,'wrong');assert.equal(r1.loss,10);assert.equal(s.energy,70);
 assert.ok(r1.feedback.length>15);assert.equal(s.met.includes('guard'),false);assert.equal(s.npcQuizSolved.length,0);
 const r2=E.solveNpcRisk(s,'guard',q.answer);
 assert.equal(r2.status,'correct');assert.ok(r2.hint.length>15);
 assert.equal(s.energy,70);assert.ok(s.met.includes('guard'));
 assert.ok(s.npcQuizSolved.includes('guard'));
 assert.equal(E.solveNpcRisk(s,'guard',wrong.id).status,'already');
 assert.equal(s.energy,70);
});
test('答錯十次耗盡體力、所有關鍵證人答對後才可開始主線推理',()=>{
 const s=E.create('冒險者','soma',0);s.energy=100;
 const q=D.people.guard.riskQuiz;const wrong=q.options.find(x=>x.id!==q.answer).id;
 E.observe(s,'school');
 assert.equal(E.canReason(s,'school'),false);
 for(let i=0;i<10;i++)E.solveNpcRisk(s,'guard',wrong);
 assert.equal(s.energy,0);
 assert.equal(E.solveNpcRisk(s,'guard',q.answer).status,'correct');
 assert.equal(E.canReason(s,'school'),true);
});
test('答對十位NPC與三關推理後，還必須完成六事件才有完美資格',()=>{
 const s=E.create('旅人','mio',0);s.runId='npc-riddle-flow-123';
 for(const id of E.PERFECT_REQUIRED_NPCS){
  const result=E.solveNpcRisk(s,id,D.people[id].riskQuiz.answer);
  assert.equal(result.status,'correct',id);
 }
 for(const scene of ['school','mountain','sea']){
  E.enter(s,scene);
  E.observe(s,scene);
  const q=D.mysteries[scene];
  assert.equal(E.deduce(s,scene,q.answer,q.support),'solved');
 }
 s.energy=75;
 assert.equal(E.canPerfect(s),false);completeStrict(s);
 assert.equal(E.canPerfect(s),true);
 E.rescue(s);assert.equal(s.pendingEnding,'perfect');
});

test('途中耗盡體力中止也有獨立可辨識之排名資料',()=>{
 const s=E.create('風險提醒','soma',0);s.runId='run-stop-by-energy-123';s.energy=0;
 E.finish(s,'stop',37000);
 const r=E.score(s);
 assert.equal(r.ending_type,'failed');
 assert.equal(r.clear_time_ms,37000);
 assert.equal(r.run_id,'stop-acc0-run-stop-by-energy-123');
});

test('6種自然與人為複合風險事件均具有兩階段各5選項及迷思陷阱',()=>{
 assert.deepEqual(Object.keys(D.riskEvents).sort(),['barrier','cave','fire','flood','quake','ridge']);
 for(const [id,event] of Object.entries(D.riskEvents)){
  assert.equal(event.steps.length,2,id);
  for(const step of event.steps){
   assert.equal(step.options.length,5,id);
   assert.equal(step.options.filter(x=>x.correct).length,3,id);
   assert.equal(step.options.filter(x=>!x.correct).length,2,id);
   assert.ok(step.options.every(x=>x.why&&x.why.length>10));
  }
 }
});
test('每一風險事件必須複選完整安全條件，才能兩階段平安脫離',()=>{
 for(const [id,ev] of Object.entries(D.riskEvents)){
  const s=E.create('學生','soma',0);const first=ev.steps[0].options.filter(x=>x.correct).map(x=>x.id);
  assert.equal(E.resolveRiskEvent(s,id,first).status,'next',id);
  assert.equal(E.riskEventStep(s,id).index,1,id);
  const second=ev.steps[1].options.filter(x=>x.correct).map(x=>x.id);
  const r=E.resolveRiskEvent(s,id,second);
  assert.equal(r.status,'survived',id);assert.ok(s.riskEventCleared.includes(id));
  assert.ok(s.notes.some(n=>n.includes(ev.title)));
  const after=E.resolveRiskEvent(s,id,second);
  assert.equal(after.status,'already');assert.equal(s.energy,80);
 }
});
test('誤選迷思與漏選都扣10體力、清空階段並強制重新闖關',()=>{
 const s=E.create('學生','soma',0),id='fire',ev=D.riskEvents[id];
 const correct=ev.steps[0].options.filter(x=>x.correct).map(x=>x.id);
 assert.equal(E.resolveRiskEvent(s,id,correct).status,'next');
 const wrong=ev.steps[1].options.filter(x=>x.correct).map(x=>x.id);
 wrong.push(ev.steps[1].options.find(x=>!x.correct).id);
 const r=E.resolveRiskEvent(s,id,wrong);
 assert.equal(r.status,'retry');
 assert.equal(r.loss,10);assert.equal(s.energy,70);
 assert.equal(E.riskEventStep(s,id).index,0);
 assert.ok(r.flaws.some(x=>x.includes('迷思陷阱')));
 assert.equal(E.resolveRiskEvent(s,id,correct.slice(0,2)).status,'retry');
 assert.equal(s.energy,60);assert.equal(s.riskEventFailures.fire,2);
});
test('不可用空白選擇、重複選擇或不存在的道具跳關',()=>{
 const s=E.create('學生','soma',0);
 for(const values of [[],['a','a'],['z']]){
  assert.equal(E.resolveRiskEvent(s,'quake',values).status,'invalid');
  assert.equal(s.energy,80);
  assert.equal(E.riskEventStep(s,'quake').index,0);
 }
});
test('風險關卡體力不低於零且能進入既有冒險中止結局',()=>{
 const s=E.create('學生','soma',0),id='cave',bad=D.riskEvents[id].steps[0].options.find(x=>!x.correct).id;
 for(let i=0;i<9;i++)E.resolveRiskEvent(s,id,[bad]);
 assert.equal(s.energy,0);
 assert.equal(E.finish(s,'stop',10000),true);
 assert.equal(E.resolveRiskEvent(s,id,['a']).status,'invalid');
});

