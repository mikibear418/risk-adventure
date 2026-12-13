const test=require('node:test'),assert=require('node:assert/strict'),D=require('../data.js'),E=require('../engine.js');
function completeStrict(s){
 for(const id of E.PERFECT_REQUIRED_NPCS)E.recordWitness(s,id);
 for(const scene of ['school','mountain','sea']){E.enter(s,scene);const q=E.discover(s,'test',()=>0);E.chooseRisk(s,q.id,true);E.resolveRiskEvent(s,q.id,D.riskEvents[q.id].answer);}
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

test('十位NPC及三區支線皆完成，體力75為及格門檻；標記不影響一般成功榜',()=>{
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

test('NPC 證詞不需要答題，重複對話也不重複記錄',()=>{
 const s=E.create('學生','soma');const q=D.mysteries.school;E.observe(s,'school');
 for(const id of q.witnesses){assert.equal(E.recordWitness(s,id),true);assert.equal(E.recordWitness(s,id),false);}
 assert.equal(E.canReason(s,'school'),true);assert.equal(E.deduce(s,'school',q.answer,q.support),'solved');
});
test('九個支線場景資料完整，三區各有三種情境及三個行動',()=>{
 for(const scene of ['school','mountain','sea']){
  const pool=Object.values(D.riskEvents).filter(e=>e.scene===scene);assert.equal(pool.length,3);
  for(const ev of pool){assert.ok(ev.detail.length>50);assert.equal(ev.options.length,3);assert.equal(ev.options.filter(o=>o.id===ev.answer).length,1);}
 }
});
test('第一或第二個不同來源隨機觸發，重複來源、重訪及其它來源不重抽',()=>{
 for(const trigger of [0,.99]){const s=E.create('學生','soma');const first=E.discover(s,'npc',()=>trigger);
  assert.equal(!!first,trigger===0);assert.equal(E.discover(s,'npc',()=>0),null);
  const q=first||E.discover(s,'object',()=>0);assert.equal(q.status,'offered');
  assert.equal(E.discover(s,'other',()=>0),null);assert.equal(E.chooseRisk(s,q.id,false),true);
  assert.equal(E.chooseRisk(s,q.id,true),false);assert.equal(E.resolveRiskEvent(s,q.id,D.riskEvents[q.id].answer).status,'locked');assert.equal(s.energy,80);
  E.enter(s,'mountain');E.enter(s,'school');assert.equal(E.discover(s,'new',()=>0),null);assert.equal(s.sideQuests.school.status,'skipped');
 }
});
test('每區情境及正確行動位置都能隨機改變',()=>{
 for(const scene of ['school','mountain','sea']){
  const ids=new Set(),positions=new Set();
  for(let i=0;i<100;i++){const s=E.create('學生','soma');E.enter(s,scene);const q=E.discover(s,'a')||E.discover(s,'b');ids.add(q.id);positions.add(q.order.indexOf(D.riskEvents[q.id].answer));}
  assert.equal(ids.size,3);assert.equal(positions.size,3);
 }
});
test('接受後只能提交一次；答錯扣10且不可再答、答對不能重複刷紀錄',()=>{
 for(const correct of [false,true]){
  const s=E.create('學生','soma'),q=E.discover(s,'a',()=>0),ev=D.riskEvents[q.id];
  assert.equal(E.resolveRiskEvent(s,q.id,ev.answer).status,'locked');
  assert.equal(E.chooseRisk(s,q.id,true),true);assert.equal(E.chooseRisk(s,q.id,false),false);
  assert.equal(E.resolveRiskEvent(s,q.id,'not-an-option').status,'invalid');
  const chosen=correct?ev.answer:ev.options.find(o=>o.id!==ev.answer).id;
  assert.equal(E.resolveRiskEvent(s,q.id,chosen).status,correct?'passed':'failed');
  assert.equal(E.resolveRiskEvent(s,q.id,ev.answer).status,'locked');assert.equal(s.energy,correct?80:70);assert.equal(s.levelRecords.length,1);assert.equal(s.clues.length,0);assert.equal(E.accuracyPoints(s),0);
 }
});
test('支線跳過仍可取得主線線索並正常救援',()=>{
 const s=E.create('學生','soma');for(const [scene,q] of Object.entries(D.mysteries)){
  E.enter(s,scene);const ev=E.discover(s,'a',()=>0);E.chooseRisk(s,ev.id,false);E.observe(s,scene);q.witnesses.forEach(id=>E.recordWitness(s,id));assert.equal(E.deduce(s,scene,q.answer,q.support),'solved');
 }
 E.rescue(s);assert.equal(s.pendingEnding,'good');assert.equal(E.accuracyPoints(s),3);
});
test('支線錯誤体力耗盡仍有中止結局',()=>{
 const s=E.create('學生','soma');s.energy=5;const q=E.discover(s,'a',()=>0);E.chooseRisk(s,q.id,true);
 E.resolveRiskEvent(s,q.id,D.riskEvents[q.id].options.find(o=>o.id!==D.riskEvents[q.id].answer).id);
 assert.equal(s.energy,0);assert.equal(E.finish(s,'stop',10000),true);
});
